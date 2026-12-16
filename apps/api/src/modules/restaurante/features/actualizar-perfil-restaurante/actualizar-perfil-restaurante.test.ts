/**
 * Pruebas de INTEGRACIÓN del slice #2. Cada una corre en una transacción
 * desechable: la configuración demo queda intacta.
 */
import {
  errorApiSchema,
  type PerfilEntrada,
  pedidoCreadoSchema,
  perfilRestauranteSchema,
} from '@restaurante/shared';
import { count } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { configuracionRestaurante, horarios } from '../../../../db/schema/restaurante';
import { datosDemo } from '../../../../db/seed/datos-demo';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
import { idDePlato } from '../../../../shared/pruebas/datos-de-catalogo';
import { comoUsuario, type Pedir } from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

const LUNES_MEDIODIA = () => new Date('2026-11-30T12:00:00-05:00'); // descanso en la demo

afterAll(async () => {
  await cerrarConexion();
});

/** El perfil demo, en el formato del cuerpo del PUT. */
function perfilDemo(cambios: Partial<PerfilEntrada> = {}): PerfilEntrada {
  const { configuracion, horarios: turnos } = datosDemo;
  return {
    nombreComercial: configuracion.nombreComercial,
    eslogan: configuracion.eslogan,
    telefonoWhatsapp: configuracion.telefonoWhatsapp,
    direccionTexto: configuracion.direccionTexto,
    urlGoogleMaps: configuracion.urlGoogleMaps,
    colorPrimarioHex: configuracion.colorPrimarioHex,
    colorAcentoHex: configuracion.colorAcentoHex,
    monedaCodigo: configuracion.monedaCodigo,
    zonaHoraria: configuracion.zonaHoraria,
    formatoRegional: configuracion.formatoRegional,
    horarios: turnos.map((turno) => ({ ...turno })),
    ...cambios,
  };
}

function comoAdmin(prueba: (pedir: Pedir, tx: typeof db) => Promise<void>, reloj = LUNES_MEDIODIA) {
  return enTransaccionDesechable(db, (tx) =>
    comoUsuario(tx, 'ADMIN', (pedir) => prueba(pedir, tx), reloj),
  );
}

function guardar(pedir: Pedir, perfil: unknown) {
  return pedir({ method: 'PUT', url: '/api/v1/admin/restaurante', payload: perfil as object });
}

async function perfilPublico(pedir: Pedir) {
  return perfilRestauranteSchema.parse(
    (await pedir({ method: 'GET', url: '/api/v1/restaurante' })).json(),
  );
}

describe('PUT /api/v1/admin/restaurante', () => {
  it('guarda colores y WhatsApp normalizados, y la tienda los ve de inmediato', async () => {
    await comoAdmin(async (pedir) => {
      const respuesta = await guardar(
        pedir,
        perfilDemo({
          telefonoWhatsapp: '+57 (310) 555-0101',
          colorPrimarioHex: '#0a7d3b',
          colorAcentoHex: '#111827',
          eslogan: '   ',
        }),
      );

      expect(respuesta.statusCode).toBe(200);
      const esperado = {
        telefonoWhatsapp: '573105550101',
        colorPrimarioHex: '#0A7D3B',
        colorAcentoHex: '#111827',
        eslogan: null,
      };
      expect(perfilRestauranteSchema.parse(respuesta.json())).toMatchObject(esperado);
      expect(await perfilPublico(pedir)).toMatchObject(esperado);
    });
  });

  it('el siguiente pedido abre el WhatsApp NUEVO', async () => {
    const MARTES_MEDIODIA = () => new Date('2026-12-01T12:00:00-05:00');
    await comoAdmin(async (pedir, tx) => {
      await guardar(pedir, perfilDemo({ telefonoWhatsapp: '573105550101' }));

      const pedido = await pedir({
        method: 'POST',
        url: '/api/v1/pedidos',
        payload: {
          nombreCliente: 'Ana Pérez',
          telefonoContacto: '3001112233',
          tipoEntrega: 'RECOGER',
          items: [{ platoId: await idDePlato(tx, 'Bandeja paisa'), cantidad: 1 }],
        },
      });

      expect(pedidoCreadoSchema.parse(pedido.json()).whatsappUrl).toMatch(
        /^https:\/\/wa\.me\/573105550101\?text=/,
      );
    }, MARTES_MEDIODIA);
  });

  it('el horario nuevo cambia "abierto ahora" en la misma respuesta (lunes sin descanso)', async () => {
    await comoAdmin(async (pedir) => {
      expect((await perfilPublico(pedir)).abiertoAhora).toBe(false);

      const lunesAbierto = perfilDemo().horarios.map((turno) =>
        turno.diaSemana === 1
          ? { diaSemana: 1, horaApertura: '11:00', horaCierre: '15:00', cerrado: false }
          : turno,
      );
      const respuesta = await guardar(pedir, perfilDemo({ horarios: lunesAbierto }));

      expect(perfilRestauranteSchema.parse(respuesta.json()).abiertoAhora).toBe(true);
      expect((await perfilPublico(pedir)).horarios[1]).toEqual({
        diaSemana: 1,
        horaApertura: '11:00',
        horaCierre: '15:00',
        cerrado: false,
      });
    });
  });

  it('acepta los días en cualquier orden y guarda la zona con su nombre canónico', async () => {
    await comoAdmin(async (pedir, tx) => {
      const respuesta = await guardar(
        pedir,
        perfilDemo({ horarios: perfilDemo().horarios.reverse(), zonaHoraria: 'america/bogota' }),
      );

      const perfil = perfilRestauranteSchema.parse(respuesta.json());
      expect(perfil.zonaHoraria).toBe('America/Bogota');
      expect(perfil.horarios.map((turno) => turno.diaSemana)).toEqual([0, 1, 2, 3, 4, 5, 6]);
      const [fila] = await tx.select({ total: count() }).from(horarios);
      expect(fila?.total).toBe(7);
    });
  });

  it('si la configuración no existía (instalación sin seed), el PUT la crea', async () => {
    await comoAdmin(async (pedir, tx) => {
      await tx.delete(configuracionRestaurante);
      expect((await pedir({ method: 'GET', url: '/api/v1/restaurante' })).statusCode).toBe(503);

      const respuesta = await guardar(pedir, perfilDemo());

      expect(respuesta.statusCode).toBe(200);
      expect((await perfilPublico(pedir)).nombreComercial).toBe(
        datosDemo.configuracion.nombreComercial,
      );
    });
  });

  it.each([
    ['color sin #', { colorPrimarioHex: 'EA580C' }],
    ['color de 3 dígitos', { colorAcentoHex: '#FFF' }],
    ['teléfono corto', { telefonoWhatsapp: '300 12' }],
    ['teléfono con letras', { telefonoWhatsapp: '57300ABC4567' }],
    ['zona inventada', { zonaHoraria: 'Marte/Base' }],
    ['zona como desfase fijo', { zonaHoraria: '+05:00' }],
    ['moneda inventada', { monedaCodigo: 'XYZ' }],
    ['formato regional inválido', { formatoRegional: 'Colombia' }],
    ['mapa con http', { urlGoogleMaps: 'http://maps.google.com/x' }],
    ['mapa con javascript:', { urlGoogleMaps: 'javascript:alert(1)' }],
    ['nombre vacío', { nombreComercial: '  ' }],
    ['solo 6 días', { horarios: perfilDemo().horarios.slice(1) }],
    [
      'un día repetido',
      {
        horarios: perfilDemo().horarios.map((t) =>
          t.diaSemana === 6 ? { ...t, diaSemana: 5 } : t,
        ),
      },
    ],
    [
      'hora inválida',
      { horarios: perfilDemo().horarios.map((t) => ({ ...t, horaCierre: '24:00' })) },
    ],
  ])('400 VALIDACION y nada cambia: %s', async (_caso, cambio) => {
    await comoAdmin(async (pedir) => {
      const antes = (await pedir({ method: 'GET', url: '/api/v1/restaurante' })).body;

      const respuesta = await guardar(pedir, perfilDemo(cambio));

      expect(respuesta.statusCode).toBe(400);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('VALIDACION');
      expect((await pedir({ method: 'GET', url: '/api/v1/restaurante' })).body).toBe(antes);
    });
  });
});

describe('Permisos de PUT /api/v1/admin/restaurante', () => {
  it.each([
    ['sin sesión', 401, null],
    ['OPERADOR', 403, 'OPERADOR'],
  ] as const)('%s → %i, y el perfil no cambia', async (_quien, esperado, rol) => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, rol, async (pedir) => {
        const respuesta = await guardar(pedir, perfilDemo({ colorPrimarioHex: '#000000' }));

        expect(respuesta.statusCode).toBe(esperado);
        expect((await perfilPublico(pedir)).colorPrimarioHex).toBe(
          datosDemo.configuracion.colorPrimarioHex,
        );
      }),
    );
  });
});
