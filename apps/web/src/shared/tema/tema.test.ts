import { afterEach, describe, expect, it } from 'vitest';
import {
  aplicarTema,
  CLAVE_TEMA,
  colorDeTextoLegible,
  guardarTema,
  leerTemaGuardado,
  type Tema,
  TEXTO_CLARO,
  TEXTO_OSCURO,
} from './tema';

const tema: Tema = {
  nombreComercial: 'La Fonda',
  colorPrimarioHex: '#EA580C',
  colorAcentoHex: '#1E293B',
};

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('style');
});

describe('colorDeTextoLegible', () => {
  it.each([
    ['negro', '#000000', TEXTO_CLARO],
    ['azul oscuro', '#1E293B', TEXTO_CLARO],
    ['blanco', '#FFFFFF', TEXTO_OSCURO],
    // Contra la intuición: blanco sobre este naranja da 3.6:1 (no pasa AA, que pide 4.5:1);
    // el texto oscuro da 4.9:1. La fórmula decide, no el gusto.
    ['naranja de marca', '#EA580C', TEXTO_OSCURO],
    ['amarillo (blanco sería ilegible)', '#FACC15', TEXTO_OSCURO],
    ['verde lima', '#A3E635', TEXTO_OSCURO],
  ])('sobre %s (%s) usa %s', (_nombre, fondo, esperado) => {
    expect(colorDeTextoLegible(fondo)).toBe(esperado);
  });
});

describe('aplicarTema', () => {
  it('escribe las variables CSS en <html> y cambia el título de la pestaña', () => {
    aplicarTema(tema);
    const estilo = document.documentElement.style;

    expect(estilo.getPropertyValue('--tema-primario')).toBe('#EA580C');
    expect(estilo.getPropertyValue('--tema-acento')).toBe('#1E293B');
    expect(estilo.getPropertyValue('--tema-sobre-primario')).toBe(TEXTO_OSCURO);
    expect(estilo.getPropertyValue('--tema-sobre-acento')).toBe(TEXTO_CLARO);
    expect(document.title).toBe('La Fonda');
  });
});

describe('caché del tema en localStorage', () => {
  it('lee lo que guardó (ida y vuelta)', () => {
    guardarTema(tema);

    expect(leerTemaGuardado()).toEqual(tema);
  });

  it('devuelve null si no hay nada guardado (primera visita)', () => {
    expect(leerTemaGuardado()).toBeNull();
  });

  it('ignora y borra una caché con colores inválidos', () => {
    localStorage.setItem(CLAVE_TEMA, JSON.stringify({ ...tema, colorPrimarioHex: 'red; x' }));

    expect(leerTemaGuardado()).toBeNull();
    expect(localStorage.getItem(CLAVE_TEMA)).toBeNull();
  });

  it('ignora una caché que no es JSON', () => {
    localStorage.setItem(CLAVE_TEMA, '{esto no es json');

    expect(leerTemaGuardado()).toBeNull();
  });

  it('no rompe la página si el almacenamiento está bloqueado', () => {
    const almacenBloqueado = {
      getItem: () => {
        throw new DOMException('Bloqueado', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('Lleno', 'QuotaExceededError');
      },
    } as unknown as Storage;

    expect(() => guardarTema(tema, almacenBloqueado)).not.toThrow();
    expect(leerTemaGuardado(almacenBloqueado)).toBeNull();
  });
});
