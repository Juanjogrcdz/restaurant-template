/**
 * Llamadas del panel al slice #12 (gestionar-usuarios, solo ADMIN). Como todo
 * lo del panel, vive bajo la clave ['admin', ...]: se borra al cerrar sesión.
 */
import {
  type CambioUsuario,
  type UsuarioNuevoEntrada,
  usuarioPanelSchema,
} from '@restaurante/shared';
import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { pedirApi } from '../../../shared/api/cliente';

export const consultaEquipo = queryOptions({
  queryKey: ['admin', 'usuarios'],
  queryFn: ({ signal }) =>
    pedirApi('/api/v1/admin/usuarios', z.array(usuarioPanelSchema), { signal }),
});

export function crearUsuario(usuario: UsuarioNuevoEntrada) {
  return pedirApi('/api/v1/admin/usuarios', usuarioPanelSchema, {
    metodo: 'POST',
    cuerpo: usuario,
  });
}

export function cambiarUsuario(id: string, cambio: CambioUsuario) {
  return pedirApi(`/api/v1/admin/usuarios/${id}`, usuarioPanelSchema, {
    metodo: 'PATCH',
    cuerpo: cambio,
  });
}

export function restablecerContrasena(id: string, contrasena: string) {
  // Responde 204 sin cuerpo
  return pedirApi(`/api/v1/admin/usuarios/${id}/contrasena`, z.unknown(), {
    metodo: 'PUT',
    cuerpo: { contrasena },
  });
}

export function refrescarEquipo(consultas: QueryClient) {
  return consultas.invalidateQueries({ queryKey: consultaEquipo.queryKey });
}

export const NOMBRE_DE_ROL = { ADMIN: 'Administrador', OPERADOR: 'Operador' } as const;
