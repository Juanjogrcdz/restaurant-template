/**
 * Seed: reinicia la base de datos y la llena con los datos demo.
 *   pnpm db:seed
 *
 * ⚠️ DESTRUCTIVO: borra TODOS los datos (incluidos los pedidos). Por eso se
 * niega a correr con NODE_ENV=production.
 *
 * Es un script de infraestructura: por eso, a diferencia de los módulos, sí
 * puede escribir en las tablas de todos los módulos.
 */
import { contrasenaNuevaSchema } from '@restaurante/shared';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { hashearContrasena } from '../../modules/seguridad/domain/contrasenas';
import { env } from '../../shared/config/env';
import { cerrarConexion, db } from '../../shared/db/cliente';
import {
  categorias,
  configuracionRestaurante,
  etiquetas,
  horarios,
  mesas,
  platoEtiquetas,
  platos,
  usuariosAdmin,
} from '../schema';
import { datosDemo } from './datos-demo';

// Las credenciales iniciales vienen del entorno, nunca escritas en el código.
// Las contraseñas siguen la MISMA política que el panel (mínimo 12): si no,
// el dueño no podría volver a ponerla desde "Cambiar mi contraseña".
const esquemaCredenciales = z.object({
  SEED_ADMIN_EMAIL: z.email(),
  SEED_ADMIN_PASSWORD: contrasenaNuevaSchema,
  SEED_OPERADOR_EMAIL: z.email(),
  SEED_OPERADOR_PASSWORD: contrasenaNuevaSchema,
});

/** Busca un valor en un mapa y falla con un mensaje claro si no existe. */
function obtenerOFallar<T>(mapa: Map<string, T>, clave: string, contexto: string): T {
  const valor = mapa.get(clave);
  if (valor === undefined) {
    throw new Error(`${contexto}: "${clave}" no existe en datos-demo.ts`);
  }
  return valor;
}

async function sembrar(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('El seed borra todos los datos: no se permite con NODE_ENV=production');
  }

  const credenciales = esquemaCredenciales.safeParse(process.env);
  if (!credenciales.success) {
    throw new Error(`Credenciales de seed inválidas:\n${z.prettifyError(credenciales.error)}`);
  }
  const cred = credenciales.data;

  // Se calculan ANTES de abrir la transacción: Argon2 es lento a propósito y no
  // conviene mantener la transacción abierta mientras tanto.
  const [hashAdmin, hashOperador] = await Promise.all([
    hashearContrasena(cred.SEED_ADMIN_PASSWORD),
    hashearContrasena(cred.SEED_OPERADOR_PASSWORD),
  ]);

  // Transacción: o se aplica TODO o NADA. Si algo falla a mitad de camino, la
  // base de datos no queda a medio llenar.
  await db.transaction(async (tx) => {
    console.log('🧹 Vaciando tablas...');
    await tx.execute(sql`
      truncate table
        detalle_pedidos, pedidos,
        plato_etiquetas, platos, etiquetas, categorias,
        horarios, configuracion_restaurante,
        usuarios_admin,
        reserva_mesas, reservas, mesas, uniones
      restart identity cascade
    `);

    console.log('🏪 Configuración del restaurante...');
    await tx.insert(configuracionRestaurante).values({ id: 1, ...datosDemo.configuracion });

    console.log('🕒 Horarios...');
    await tx.insert(horarios).values(datosDemo.horarios);

    console.log('📂 Categorías y etiquetas...');
    const categoriasCreadas = await tx
      .insert(categorias)
      .values(datosDemo.categorias)
      .returning({ id: categorias.id, nombre: categorias.nombre });
    const etiquetasCreadas = await tx
      .insert(etiquetas)
      .values(datosDemo.etiquetas)
      .returning({ id: etiquetas.id, slug: etiquetas.slug });

    const idPorCategoria = new Map(categoriasCreadas.map((c) => [c.nombre, c.id]));
    const idPorEtiqueta = new Map(etiquetasCreadas.map((e) => [e.slug, e.id]));

    console.log('🍽️  Platos...');
    const platosCreados = await tx
      .insert(platos)
      .values(
        datosDemo.platos.map((plato) => ({
          categoriaId: obtenerOFallar(idPorCategoria, plato.categoria, `Plato "${plato.nombre}"`),
          nombre: plato.nombre,
          descripcion: plato.descripcion,
          precioActual: plato.precio,
          disponible: plato.disponible,
        })),
      )
      .returning({ id: platos.id, nombre: platos.nombre });

    const idPorPlato = new Map(platosCreados.map((p) => [p.nombre, p.id]));
    const relaciones = datosDemo.platos.flatMap((plato) =>
      plato.etiquetas.map((slug) => ({
        platoId: obtenerOFallar(idPorPlato, plato.nombre, 'Plato'),
        etiquetaId: obtenerOFallar(idPorEtiqueta, slug, `Etiqueta del plato "${plato.nombre}"`),
      })),
    );
    await tx.insert(platoEtiquetas).values(relaciones);

    console.log('🪑 Mesas del salón...');
    await tx
      .insert(mesas)
      .values(datosDemo.mesas.map((mesa, posicion) => ({ ...mesa, ordenVisual: posicion })));

    console.log('👤 Usuarios del panel...');
    await tx.insert(usuariosAdmin).values([
      { email: cred.SEED_ADMIN_EMAIL, passwordHash: hashAdmin, rol: 'ADMIN' },
      { email: cred.SEED_OPERADOR_EMAIL, passwordHash: hashOperador, rol: 'OPERADOR' },
    ]);

    console.log(
      `✅ Seed completo: ${categoriasCreadas.length} categorías, ${platosCreados.length} platos, ` +
        `${etiquetasCreadas.length} etiquetas, ${relaciones.length} relaciones plato-etiqueta, ` +
        `${datosDemo.horarios.length} horarios, ${datosDemo.mesas.length} mesas y 2 usuarios.`,
    );
  });
}

try {
  await sembrar();
} catch (error) {
  console.error('❌ Error en el seed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await cerrarConexion();
}
