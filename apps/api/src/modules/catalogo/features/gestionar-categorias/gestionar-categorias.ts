/**
 * SLICE #4 — gestionar-categorias (solo ADMIN)
 *   POST /api/v1/admin/categorias          crear (queda al final del menú)
 *   PUT  /api/v1/admin/categorias/:id      renombrar y activar/desactivar
 *   PUT  /api/v1/admin/categorias/orden    reordenar todas de una vez
 *
 * No hay "borrar": una categoría con platos no se puede borrar (la base de
 * datos lo impide, ON DELETE RESTRICT) y ocultarla tiene el mismo efecto para
 * el cliente sin perder nada.
 */
import {
  type CategoriaAdmin,
  type CategoriaEntrada,
  categoriaEntradaSchema,
  type OrdenCategorias,
  ordenCategoriasSchema,
} from '@restaurante/shared';
import { asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { categorias } from '../../../../db/schema/catalogo';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { enTransaccion } from '../../../../shared/db/transaccion';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { parametroIdCategoriaSchema } from '../../parametros';

const columnas = {
  id: categorias.id,
  nombre: categorias.nombre,
  ordenVisual: categorias.ordenVisual,
  activa: categorias.activa,
};

export async function crearCategoria(
  db: BaseDeDatos,
  entrada: CategoriaEntrada,
): Promise<CategoriaAdmin> {
  const { nombre, activa } = categoriaEntradaSchema.parse(entrada);
  const [creada] = await db
    .insert(categorias)
    .values({
      nombre,
      activa,
      // Al final: una más que la última (0 si es la primera)
      ordenVisual: sql`(SELECT COALESCE(MAX(${categorias.ordenVisual}) + 1, 0) FROM ${categorias})`,
    })
    .returning(columnas);
  return creada!;
}

export async function editarCategoria(
  db: BaseDeDatos,
  id: number,
  entrada: CategoriaEntrada,
): Promise<CategoriaAdmin> {
  const { nombre, activa } = categoriaEntradaSchema.parse(entrada);
  const [editada] = await db
    .update(categorias)
    .set({ nombre, activa })
    .where(eq(categorias.id, id))
    .returning(columnas);
  if (!editada) {
    throw new ErrorDeAplicacion(404, 'CATEGORIA_NO_ENCONTRADA', 'La categoría no existe.');
  }
  return editada;
}

/**
 * Reordena TODAS las categorías: la lista debe traer cada id exactamente una
 * vez. Pedir la lista completa (y no "sube esta una posición") evita que dos
 * pestañas abiertas dejen el orden a medias: gana la última, completa.
 */
export async function reordenarCategorias(
  db: BaseDeDatos,
  entrada: OrdenCategorias,
): Promise<CategoriaAdmin[]> {
  const { ids } = ordenCategoriasSchema.parse(entrada);

  return enTransaccion(db, async (tx) => {
    // FOR UPDATE: mientras se reordena, nadie crea ni cambia categorías
    const existentes = await tx.select({ id: categorias.id }).from(categorias).for('update');
    const idsExistentes = new Set(existentes.map((fila) => fila.id));
    if (ids.length !== idsExistentes.size || ids.some((id) => !idsExistentes.has(id))) {
      throw new ErrorDeAplicacion(
        422,
        'ORDEN_INCOMPLETO',
        'El nuevo orden debe incluir todas las categorías, cada una una sola vez.',
      );
    }

    for (const [posicion, id] of ids.entries()) {
      await tx.update(categorias).set({ ordenVisual: posicion }).where(eq(categorias.id, id));
    }

    return tx
      .select(columnas)
      .from(categorias)
      .orderBy(asc(categorias.ordenVisual), asc(categorias.id));
  });
}

export function registrarGestionarCategorias(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  const soloAdmin = { preHandler: seguridad.exigirRol('ADMIN') };

  app.post('/api/v1/admin/categorias', soloAdmin, async (request, reply) => {
    const creada = await crearCategoria(db, request.body as CategoriaEntrada);
    return reply.code(201).send(creada);
  });

  // Ruta fija: Fastify la prefiere sobre /:id, así "orden" nunca se toma por un id
  app.put('/api/v1/admin/categorias/orden', soloAdmin, (request) =>
    reordenarCategorias(db, request.body as OrdenCategorias),
  );

  app.put('/api/v1/admin/categorias/:id', soloAdmin, (request) => {
    const { id } = parametroIdCategoriaSchema.parse(request.params);
    return editarCategoria(db, id, request.body as CategoriaEntrada);
  });
}
