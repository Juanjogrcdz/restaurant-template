# Restaurant Template

Plantilla **white-label** para restaurantes: menú, horarios, pedidos que se confirman por WhatsApp y panel administrativo.

> 🚧 En construcción (V1, Fase 0 completada). La documentación técnica completa llegará en la Fase 4.
> Diseño, decisiones de arquitectura (ADR) y hoja de ruta: [`docs/ESPECIFICACION.md`](docs/ESPECIFICACION.md).

**Stack:** TypeScript · Fastify · PostgreSQL + Drizzle ORM · React + Vite · Zod · Vitest · Docker · pnpm workspaces
**Arquitectura:** Monolito Modular + Vertical Slice Architecture

## Requisitos

- [Node.js 22 LTS](https://nodejs.org) (trae `corepack`, que activa la versión correcta de pnpm)
- [Docker Desktop](https://www.docker.com/products/docker-desktop) (en Windows requiere WSL2)

## Inicio rápido

```bash
corepack enable          # una sola vez por equipo
pnpm install
cp .env.example .env     # configuración local (no se versiona)
pnpm db:up               # PostgreSQL en Docker
pnpm db:setup            # migraciones + datos demo
pnpm dev                 # API en :3000 y web en :5173
```

Verifica que todo funcione en <http://localhost:3000/api/v1/salud>.

Usuarios demo del panel (definidos en `.env`): `admin@demo.com` / `Admin-demo-2026` (ADMIN) y `operador@demo.com` / `Operador-demo-2026` (OPERADOR). Mínimo 12 caracteres, la misma regla del panel.

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev` | API y web en modo desarrollo (recarga al guardar) |
| `pnpm test` | Pruebas unitarias, de integración y de arquitectura (requiere `pnpm db:up`) |
| `pnpm lint` | Calidad de código y fronteras entre módulos |
| `pnpm format` | Formatea el código con Prettier |
| `pnpm typecheck` | Verificación de tipos en modo estricto |
| `pnpm build` | Build de producción |
| `pnpm db:up` / `pnpm db:down` | Enciende / apaga PostgreSQL (los datos se conservan) |
| `pnpm db:generate` | Genera una migración a partir de cambios en el esquema |
| `pnpm db:migrate` | Aplica las migraciones pendientes |
| `pnpm db:seed` | ⚠️ Borra la base de datos y carga los datos demo |
| `pnpm db:studio` | Explorador visual de la base de datos |
| `docker compose --profile completo up --build` | Sistema completo en contenedores (simula producción) |
