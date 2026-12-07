import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTardanza } from './usar-tardanza';

// Relojes falsos: la prueba "adelanta el tiempo" sin esperar segundos reales
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useTardanza (aviso de cold start)', () => {
  it('no avisa en una carga rápida', () => {
    const { result } = renderHook(() => useTardanza(true, 3000));

    act(() => {
      vi.advanceTimersByTime(2999);
    });

    expect(result.current).toBe(false);
  });

  it('avisa cuando la carga supera el tiempo', () => {
    const { result } = renderHook(() => useTardanza(true, 3000));

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current).toBe(true);
  });

  it('deja de avisar en cuanto termina la carga', () => {
    const { result, rerender } = renderHook(({ activo }) => useTardanza(activo, 3000), {
      initialProps: { activo: true },
    });
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    rerender({ activo: false });

    expect(result.current).toBe(false);
  });

  it('no parpadea: ni un solo render muestra el aviso después de terminar la carga', () => {
    // Se registra el valor de CADA render, no solo el final
    const historial: { activo: boolean; aviso: boolean }[] = [];
    const { rerender } = renderHook(
      ({ activo }) => {
        const aviso = useTardanza(activo, 3000);
        historial.push({ activo, aviso });
        return aviso;
      },
      { initialProps: { activo: true } },
    );
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    rerender({ activo: false });

    const rendersSinCarga = historial.filter((render) => !render.activo);
    expect(rendersSinCarga.length).toBeGreaterThan(0);
    expect(rendersSinCarga.every((render) => !render.aviso)).toBe(true);
  });

  it('no avisa si nunca estuvo cargando', () => {
    const { result } = renderHook(() => useTardanza(false, 3000));

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(result.current).toBe(false);
  });
});
