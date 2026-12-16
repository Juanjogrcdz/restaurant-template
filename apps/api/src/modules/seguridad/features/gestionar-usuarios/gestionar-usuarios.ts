/**
 * SLICE #12 — gestionar-usuarios (solo ADMIN). El "departamento de personal"
 * del panel:
 *
 *   GET  /api/v1/admin/usuarios                  la lista del equipo
 *   POST /api/v1/admin/usuarios                  crear (email, rol, contraseña inicial)
 *   PATCH /api/v1/admin/usuarios/:id             cambiar rol y/o activar/desactivar
 *   PUT  /api/v1/admin/usuarios/:id/contrasena   restablecer la contraseña
 *
 * Reglas (ADR-19):
 *   - Nadie se modifica a sí mismo: así siempre queda al menos un ADMIN activo
 *     (quien hace el cambio lo es, y lo sigue siendo).
 *   - DESACTIVAR y RESTABLECER LA CONTRASEÑA suben version_sesion: los pases
 *     anteriores mueren. Si desactivar solo cambiara `activo`, al reactivar a
 *     alguien revivirían sus pases viejos (incluida una copia robada).
 *   - No se borra a nadie: se desactiva (se conserva quién era quién).
 */
import {
  type CambioUsuario,
  cambioUsuarioSchema,
  restablecerContrasenaSchema,
  type UsuarioPanel,
  usuarioNuevoSchema,
} from '@restaurante/shared';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { usuariosAdmin } from '../../../../db/schema/seguridad';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { enTransaccion } from '../../../../shared/db/transaccion';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../contracts/seguridad-contract';
import { hashearContrasena } from '../../domain/contrasenas';

const parametroIdUsuarioSchema = z.object({ id: z.uuid() });

const columnasPublicas = {
  id: usuariosAdmin.id,
  email: usuariosAdmin.email,
  rol: usuariosAdmin.rol,
  activo: usuariosAdmin.activo,
  creadoEn: usuariosAdmin.creadoEn,
};

const aPanel = (u: { creadoEn: Date } & Omit<UsuarioPanel, 'creadoEn'>): UsuarioPanel => ({
  ...u,
  creadoEn: u.creadoEn.toISOString(),
});

const usuarioNoEncontrado = () =>
  new ErrorDeAplicacion(404, 'USUARIO_NO_ENCONTRADO', 'Ese usuario no existe.');

const noPuedesModificarte = () =>
  new ErrorDeAplicacion(
    409,
    'NO_PUEDES_MODIFICARTE',
    'No puedes cambiar tu propio rol, estado o contraseña aquí. Pídeselo a otro administrador.',
  );

const sinPermiso = () =>
  new ErrorDeAplicacion(403, 'SIN_PERMISO', 'No tienes permiso para esta acción.');

/**
 * Bloquea las filas de quien actúa y de quien recibe el cambio, y vuelve a
 * comprobar que quien actúa siga siendo un ADMIN activo.
 *
 * ¿Por qué? Condición de carrera: dos ADMIN se quitan el rol AL MISMO TIEMPO.
 * Cada uno pasó el guardia ("sí, soy ADMIN") antes de que el otro guardara, y
 * sin esto ambos cambios se aplicarían: cero administradores. Con el bloqueo,
 * el segundo espera a que el primero termine y, al revisar de nuevo, ya no es
 * ADMIN → 403.
 *
 * Se bloquea en ORDEN de id: si cada petición bloqueara primero "su" fila, las
 * dos podrían quedarse esperando a la otra para siempre (interbloqueo).
 */
async function bloquearYVerificar(tx: BaseDeDatos, idActor: string, idObjetivo: string) {
  const filas = await tx
    .select({ id: usuariosAdmin.id, rol: usuariosAdmin.rol, activo: usuariosAdmin.activo })
    .from(usuariosAdmin)
    .where(inArray(usuariosAdmin.id, [idActor, idObjetivo]))
    .orderBy(asc(usuariosAdmin.id))
    .for('update');
  const actor = filas.find((f) => f.id === idActor);
  if (!actor?.activo || actor.rol !== 'ADMIN') throw sinPermiso();
  if (!filas.some((f) => f.id === idObjetivo)) throw usuarioNoEncontrado();
}

export async function listarUsuarios(db: BaseDeDatos): Promise<UsuarioPanel[]> {
  const filas = await db
    .select(columnasPublicas)
    .from(usuariosAdmin)
    // Primero los activos, luego por email: el equipo actual arriba
    .orderBy(sql`${usuariosAdmin.activo} desc`, asc(usuariosAdmin.email));
  return filas.map(aPanel);
}

export async function crearUsuario(db: BaseDeDatos, entrada: unknown): Promise<UsuarioPanel> {
  const { email, rol, contrasena } = usuarioNuevoSchema.parse(entrada);
  const passwordHash = await hashearContrasena(contrasena);
  // Sin consultar antes "¿existe?": si dos peticiones crean el mismo email a la
  // vez, las dos dirían "no existe". El índice único de la base de datos decide,
  // y ON CONFLICT DO NOTHING devuelve vacío en vez de un error
  const [creado] = await db
    .insert(usuariosAdmin)
    .values({ email, rol, passwordHash })
    .onConflictDoNothing()
    .returning(columnasPublicas);
  if (!creado) {
    throw new ErrorDeAplicacion(409, 'EMAIL_EN_USO', 'Ya existe un usuario con ese email.', {
      campo: 'email',
    });
  }
  return aPanel(creado);
}

export async function cambiarUsuario(
  db: BaseDeDatos,
  idActor: string,
  id: string,
  entrada: unknown,
): Promise<UsuarioPanel> {
  const cambio: CambioUsuario = cambioUsuarioSchema.parse(entrada);
  if (id === idActor) throw noPuedesModificarte();

  return enTransaccion(db, async (tx) => {
    await bloquearYVerificar(tx, idActor, id);
    const [actualizado] = await tx
      .update(usuariosAdmin)
      .set({
        ...cambio,
        // Desactivar = además, invalidar todos sus pases (ver arriba)
        ...(cambio.activo === false && {
          versionSesion: sql`${usuariosAdmin.versionSesion} + 1`,
        }),
      })
      .where(eq(usuariosAdmin.id, id))
      .returning(columnasPublicas);
    return aPanel(actualizado!);
  });
}

export async function restablecerContrasena(
  db: BaseDeDatos,
  idActor: string,
  id: string,
  entrada: unknown,
): Promise<void> {
  const { contrasena } = restablecerContrasenaSchema.parse(entrada);
  // Cambiar la PROPIA contraseña debe pedir la actual: eso es otro flujo
  if (id === idActor) throw noPuedesModificarte();
  // El hash (lento a propósito) se calcula ANTES de bloquear filas
  const passwordHash = await hashearContrasena(contrasena);

  await enTransaccion(db, async (tx) => {
    await bloquearYVerificar(tx, idActor, id);
    await tx
      .update(usuariosAdmin)
      .set({ passwordHash, versionSesion: sql`${usuariosAdmin.versionSesion} + 1` })
      .where(eq(usuariosAdmin.id, id));
  });
}

export function registrarGestionarUsuarios(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  const soloAdmin = { preHandler: seguridad.exigirRol('ADMIN') };

  app.get('/api/v1/admin/usuarios', soloAdmin, () => listarUsuarios(db));

  app.post('/api/v1/admin/usuarios', soloAdmin, async (request, reply) => {
    return reply.code(201).send(await crearUsuario(db, request.body));
  });

  app.patch('/api/v1/admin/usuarios/:id', soloAdmin, (request) => {
    const { id } = parametroIdUsuarioSchema.parse(request.params);
    return cambiarUsuario(db, seguridad.usuarioDe(request).id, id, request.body);
  });

  app.put('/api/v1/admin/usuarios/:id/contrasena', soloAdmin, async (request, reply) => {
    const { id } = parametroIdUsuarioSchema.parse(request.params);
    await restablecerContrasena(db, seguridad.usuarioDe(request).id, id, request.body);
    return reply.code(204).send();
  });
}
