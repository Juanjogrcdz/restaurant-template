/**
 * SLICE #5 — crear-o-editar-plato (solo ADMIN)
 *   POST /api/v1/admin/platos        crear (nace disponible)
 *   PUT  /api/v1/admin/platos/:id    reemplazar sus datos y etiquetas
 *
 * Reglas:
 *   - El precio es mayor que cero (Zod y, por si acaso, un CHECK en la BD).
 *   - La categoría debe existir.
 *   - Las etiquetas se eligen entre las EXISTENTES (en V1 solo las crea el
 *     seed); un slug desconocido se rechaza en vez de ignorarlo en silencio.
 *   - Cambiar el precio NO toca los pedidos ya hechos: cada pedido guardó su
 *     propia copia del precio (congelamiento histórico, Fase 2).
 *   - La disponibilidad no se cambia aquí: tiene su propia ruta (#6).
 *
 * Todo ocurre en una transacción: o se guardan el plato Y sus etiquetas, o nada.
 */
import { type PlatoAdmin, type PlatoEntrada, platoEntradaSchema } from '@restaurante/shared';
import { eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { categorias, etiquetas, platoEtiquetas, platos } from '../../../../db/schema/catalogo';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { enTransaccion } from '../../../../shared/db/transaccion';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { parametroIdPlatoSchema } from '../../parametros';
import { leerPlatoAdmin, platoNoEncontrado } from '../../platos-admin';

/** Comprueba la categoría y convierte los slugs en ids (o lanza 422). */
async function validarReferencias(
  tx: BaseDeDatos,
  categoriaId: number,
  slugs: string[],
): Promise<number[]> {
  const [categoria] = await tx
    .select({ id: categorias.id })
    .from(categorias)
    .where(eq(categorias.id, categoriaId));
  if (!categoria) {
    throw new ErrorDeAplicacion(422, 'CATEGORIA_INVALIDA', 'La categoría elegida no existe.', {
      categoriaId,
    });
  }

  if (slugs.length === 0) return [];
  const encontradas = await tx
    .select({ id: etiquetas.id, slug: etiquetas.slug })
    .from(etiquetas)
    .where(inArray(etiquetas.slug, slugs));
  const conocidas = new Set(encontradas.map((etiqueta) => etiqueta.slug));
  const desconocidas = slugs.filter((slug) => !conocidas.has(slug));
  if (desconocidas.length > 0) {
    throw new ErrorDeAplicacion(
      422,
      'ETIQUETA_INEXISTENTE',
      `No existen estas etiquetas: ${desconocidas.join(', ')}.`,
      { slugs: desconocidas },
    );
  }
  return encontradas.map((etiqueta) => etiqueta.id);
}

async function guardarEtiquetas(tx: BaseDeDatos, platoId: string, etiquetaIds: number[]) {
  await tx.delete(platoEtiquetas).where(eq(platoEtiquetas.platoId, platoId));
  if (etiquetaIds.length > 0) {
    await tx
      .insert(platoEtiquetas)
      .values(etiquetaIds.map((etiquetaId) => ({ platoId, etiquetaId })));
  }
}

export async function crearPlato(db: BaseDeDatos, entrada: PlatoEntrada): Promise<PlatoAdmin> {
  const { etiquetas: slugs, precio, ...datos } = platoEntradaSchema.parse(entrada);

  return enTransaccion(db, async (tx) => {
    const etiquetaIds = await validarReferencias(tx, datos.categoriaId, slugs);
    const [creado] = await tx
      .insert(platos)
      .values({ ...datos, precioActual: precio })
      .returning({ id: platos.id });
    await guardarEtiquetas(tx, creado!.id, etiquetaIds);
    return leerPlatoAdmin(tx, creado!.id);
  });
}

export async function editarPlato(
  db: BaseDeDatos,
  id: string,
  entrada: PlatoEntrada,
): Promise<PlatoAdmin> {
  const { etiquetas: slugs, precio, ...datos } = platoEntradaSchema.parse(entrada);

  return enTransaccion(db, async (tx) => {
    // FOR UPDATE: dos ediciones simultáneas del mismo plato van en fila, así
    // sus etiquetas no terminan mezcladas
    const [existente] = await tx
      .select({ id: platos.id })
      .from(platos)
      .where(eq(platos.id, id))
      .for('update');
    if (!existente) throw platoNoEncontrado();

    const etiquetaIds = await validarReferencias(tx, datos.categoriaId, slugs);
    await tx
      .update(platos)
      .set({ ...datos, precioActual: precio })
      .where(eq(platos.id, id));
    await guardarEtiquetas(tx, id, etiquetaIds);
    return leerPlatoAdmin(tx, id);
  });
}

export function registrarCrearOEditarPlato(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  const soloAdmin = { preHandler: seguridad.exigirRol('ADMIN') };

  app.post('/api/v1/admin/platos', soloAdmin, async (request, reply) => {
    const creado = await crearPlato(db, request.body as PlatoEntrada);
    return reply.code(201).send(creado);
  });

  app.put('/api/v1/admin/platos/:id', soloAdmin, (request) => {
    const { id } = parametroIdPlatoSchema.parse(request.params);
    return editarPlato(db, id, request.body as PlatoEntrada);
  });
}
