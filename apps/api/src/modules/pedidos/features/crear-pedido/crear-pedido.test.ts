/**
 * Pruebas de INTEGRACIÓN del slice #7 (PostgreSQL con datos demo).
 * Cada prueba corre dentro de una transacción desechable: los pedidos que crea
 * no quedan en la base de datos.
 */
import {
  type CrearPedidoEntrada,
  crearPedidoSchema,
  errorApiSchema,
  pedidoCreadoSchema,
} from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { detallePedidos, pedidos } from '../../../../db/schema/pedidos';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import { cambiarPrecioDePlato, idDePlato } from '../../../../shared/pruebas/datos-de-catalogo';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';
import { crearCatalogoContract } from '../../../catalogo/contracts/catalogo-contract';
import { crearRestauranteContract } from '../../../restaurante/contracts/restaurante-contract';
import { crearPedido, MAX_INTENTOS_CODIGO } from './crear-pedido';

const MARTES_MEDIODIA = () => new Date('2026-12-01T12:00:00-05:00'); // abierto
const LUNES_MEDIODIA = () => new Date('2026-11-30T12:00:00-05:00'); // día de descanso
const ID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

const BANDEJA = await idDePlato(db, 'Bandeja paisa'); // $32.000
const LIMONADA = await idDePlato(db, 'Limonada de coco'); // $9.000
const CAZUELA = await idDePlato(db, 'Cazuela de mariscos'); // agotada en la demo

function pedidoDe(cambios: Partial<CrearPedidoEntrada> = {}): CrearPedidoEntrada {
  return {
    nombreCliente: 'Ana Pérez',
    telefonoContacto: '3001112233',
    tipoEntrega: 'RECOGER',
    items: [
      { platoId: BANDEJA, cantidad: 2, notas: 'Sin cebolla' },
      { platoId: LIMONADA, cantidad: 1 },
    ],
    ...cambios,
  };
}

async function enviar(cuerpo: unknown, baseDeDatos: BaseDeDatos, reloj = MARTES_MEDIODIA) {
  const app = await construirApp({ db: baseDeDatos, reloj });
  try {
    return await app.inject({ method: 'POST', url: '/api/v1/pedidos', payload: cuerpo as object });
  } finally {
    await app.close();
  }
}

afterAll(async () => {
  await cerrarConexion();
});

describe('POST /api/v1/pedidos — pedido válido', () => {
  it('responde 201 con código, total y enlace de WhatsApp (contrato compartido)', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const respuesta = await enviar(pedidoDe(), tx);

      expect(respuesta.statusCode).toBe(201);
      const creado = pedidoCreadoSchema.parse(respuesta.json());
      expect(creado.codigoCorto).toMatch(/^PED-[A-HJKMNP-Z2-9]{5}$/);
      expect(creado.total).toBe('73000.00'); // 2 × 32.000 + 9.000
    });
  });

  it('el enlace abre el WhatsApp del restaurante con el pedido escrito', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const creado = pedidoCreadoSchema.parse((await enviar(pedidoDe(), tx)).json());

      const url = new URL(creado.whatsappUrl);
      expect(`${url.origin}${url.pathname}`).toBe('https://wa.me/573001234567');
      const mensaje = url.searchParams.get('text')!.replace(/[\u00A0\u202F]/g, ' ');
      expect(mensaje).toContain(`*Pedido ${creado.codigoCorto}*`);
      expect(mensaje).toContain('• 2 × Bandeja paisa: $ 64.000');
      expect(mensaje).toContain('Nota: Sin cebolla');
      expect(mensaje).toContain('*Total: $ 73.000*');
    });
  });

  it('guarda el pedido y sus líneas con nombre y precio congelados', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const { codigoCorto } = pedidoCreadoSchema.parse((await enviar(pedidoDe(), tx)).json());

      const [guardado] = await tx
        .select()
        .from(pedidos)
        .where(eq(pedidos.codigoCorto, codigoCorto));
      expect(guardado).toMatchObject({
        nombreClienteTemporal: 'Ana Pérez',
        telefonoContacto: '3001112233',
        tipoEntrega: 'RECOGER',
        direccionEntrega: null,
        totalCalculado: '73000.00',
        estado: 'PENDIENTE_PAGO',
        clienteId: null, // gancho V2: siempre NULL en V1
      });

      const lineas = await tx
        .select()
        .from(detallePedidos)
        .where(eq(detallePedidos.pedidoId, guardado!.id));
      expect(lineas).toHaveLength(2);
      expect(lineas).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            platoId: BANDEJA,
            nombrePlatoHistorico: 'Bandeja paisa',
            precioUnitarioHistorico: '32000.00',
            cantidad: 2,
            notasPlato: 'Sin cebolla',
          }),
        ]),
      );
    });
  });

  it('si después cambia el precio del plato, el pedido conserva el original', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const { codigoCorto } = pedidoCreadoSchema.parse((await enviar(pedidoDe(), tx)).json());
      await cambiarPrecioDePlato(tx, BANDEJA, '99000.00');

      const [guardado] = await tx
        .select()
        .from(pedidos)
        .where(eq(pedidos.codigoCorto, codigoCorto));
      const [linea] = await tx
        .select()
        .from(detallePedidos)
        .where(eq(detallePedidos.platoId, BANDEJA));
      expect(guardado?.totalCalculado).toBe('73000.00');
      expect(linea?.precioUnitarioHistorico).toBe('32000.00');
    });
  });

  it('ignora cualquier precio que intente enviar el navegador', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const tramposo = {
        ...pedidoDe(),
        total: '1.00',
        items: [{ platoId: BANDEJA, cantidad: 2, precio: '1.00', precioUnitario: '1.00' }],
      };

      const creado = pedidoCreadoSchema.parse((await enviar(tramposo, tx)).json());

      expect(creado.total).toBe('64000.00');
    });
  });

  it('domicilio guarda la dirección; recoger la descarta aunque venga', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const domicilio = pedidoCreadoSchema.parse(
        (
          await enviar(
            pedidoDe({ tipoEntrega: 'DOMICILIO', direccionEntrega: 'Calle 1 # 2-3' }),
            tx,
          )
        ).json(),
      );
      const recoger = pedidoCreadoSchema.parse(
        (await enviar(pedidoDe({ direccionEntrega: 'Calle 9 # 9-9' }), tx)).json(),
      );

      const direccionDe = async (codigo: string) =>
        (await tx.select().from(pedidos).where(eq(pedidos.codigoCorto, codigo)))[0]
          ?.direccionEntrega;
      expect(await direccionDe(domicilio.codigoCorto)).toBe('Calle 1 # 2-3');
      expect(await direccionDe(recoger.codigoCorto)).toBeNull();
    });
  });
});

describe('POST /api/v1/pedidos — rechazos', () => {
  /** Ejecuta la petición y verifica que NO se guardó ningún pedido. */
  async function rechazo(cuerpo: unknown, reloj = MARTES_MEDIODIA) {
    let resultado: { estado: number; cuerpo: ReturnType<typeof errorApiSchema.parse> } | undefined;
    await enTransaccionDesechable(db, async (tx) => {
      const antes = (await tx.select({ id: pedidos.id }).from(pedidos)).length;
      const respuesta = await enviar(cuerpo, tx, reloj);
      const despues = (await tx.select({ id: pedidos.id }).from(pedidos)).length;

      expect(despues).toBe(antes);
      resultado = { estado: respuesta.statusCode, cuerpo: errorApiSchema.parse(respuesta.json()) };
    });
    return resultado!;
  }

  it('409 RESTAURANTE_CERRADO fuera del horario', async () => {
    const { estado, cuerpo } = await rechazo(pedidoDe(), LUNES_MEDIODIA);

    expect(estado).toBe(409);
    expect(cuerpo.error.codigo).toBe('RESTAURANTE_CERRADO');
  });

  it('409 PLATO_AGOTADO con los ids para marcarlos en el carrito', async () => {
    const { estado, cuerpo } = await rechazo(
      pedidoDe({
        items: [
          { platoId: BANDEJA, cantidad: 1 },
          { platoId: CAZUELA, cantidad: 1 },
        ],
      }),
    );

    expect(estado).toBe(409);
    expect(cuerpo.error).toMatchObject({
      codigo: 'PLATO_AGOTADO',
      mensaje: 'Ya no tenemos disponible: Cazuela de mariscos.',
      detalles: { platoIds: [CAZUELA] },
    });
  });

  it('422 PLATO_NO_ENCONTRADO si un plato no existe', async () => {
    const { estado, cuerpo } = await rechazo(
      pedidoDe({ items: [{ platoId: ID_INEXISTENTE, cantidad: 1 }] }),
    );

    expect(estado).toBe(422);
    expect(cuerpo.error).toMatchObject({
      codigo: 'PLATO_NO_ENCONTRADO',
      detalles: { platoIds: [ID_INEXISTENTE] },
    });
  });

  it('400 VALIDACION con el campo que falla (domicilio sin dirección)', async () => {
    const { estado, cuerpo } = await rechazo(pedidoDe({ tipoEntrega: 'DOMICILIO' }));

    expect(estado).toBe(400);
    expect(cuerpo.error.codigo).toBe('VALIDACION');
    expect(JSON.stringify(cuerpo.error.detalles)).toContain('direccionEntrega');
  });

  it('400 si el cuerpo no es JSON válido', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const app = await construirApp({ db: tx, reloj: MARTES_MEDIODIA });
      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/pedidos',
        headers: { 'content-type': 'application/json' },
        payload: '{"nombreCliente": ',
      });
      await app.close();

      expect(respuesta.statusCode).toBe(400);
    });
  });
});

describe('crearPedido — código único', () => {
  function dependencias(tx: BaseDeDatos, codigos: string[]) {
    const reloj = MARTES_MEDIODIA;
    return {
      db: tx,
      restaurante: crearRestauranteContract({ db: tx, reloj }),
      catalogo: crearCatalogoContract({ db: tx }),
      generarCodigo: () => codigos.shift() ?? 'PED-ZZZZZ',
    };
  }

  it('si el código ya existe, reintenta con otro sin perder el pedido', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const pedido = crearPedidoSchema.parse(pedidoDe());
      await crearPedido(pedido, dependencias(tx, ['PED-AAAAA']));

      // El generador "choca" dos veces con PED-AAAAA antes de dar uno libre
      const segundo = await crearPedido(
        pedido,
        dependencias(tx, ['PED-AAAAA', 'PED-AAAAA', 'PED-BBBBB']),
      );

      expect(segundo.codigoCorto).toBe('PED-BBBBB');
      const lineas = await tx.select().from(detallePedidos);
      const [segundoGuardado] = await tx
        .select()
        .from(pedidos)
        .where(eq(pedidos.codigoCorto, 'PED-BBBBB'));
      // La transacción fallida no dejó líneas huérfanas: solo 2 por pedido
      expect(lineas.filter((l) => l.pedidoId === segundoGuardado!.id)).toHaveLength(2);
    });
  });

  it(`se rinde después de ${MAX_INTENTOS_CODIGO} colisiones seguidas`, async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const pedido = crearPedidoSchema.parse(pedidoDe());
      await crearPedido(pedido, dependencias(tx, ['PED-AAAAA']));

      const siempreElMismo = Array.from({ length: MAX_INTENTOS_CODIGO }, () => 'PED-AAAAA');
      await expect(crearPedido(pedido, dependencias(tx, siempreElMismo))).rejects.toThrow(
        'No se pudo generar un código único',
      );
    });
  });
});
