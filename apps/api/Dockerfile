# ==============================================================================
# Imagen de la API — build multi-etapa
# Etapa 1 (build): instala todo y compila. Etapa 2 (runtime): solo lo necesario
# para ejecutar. Como una cocina de producción: los utensilios de preparación no
# viajan al comedor, solo el plato terminado.
# ==============================================================================

FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo

# 1) Primero solo los manifiestos: si no cambian, Docker reutiliza la capa de
#    instalación en caché y los builds siguientes son mucho más rápidos.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @restaurante/api...

# 2) Luego el código fuente y la compilación
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @restaurante/api build \
 && pnpm --filter @restaurante/api deploy --prod --legacy /salida

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /salida/package.json ./
COPY --from=build /salida/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
# Archivos SQL de migración: dist/migrar.js los busca en ./migrations (junto a él)
COPY --from=build /repo/apps/api/src/db/migrations ./dist/migrations

# Nunca ejecutar como root dentro del contenedor
USER node
EXPOSE 3000
# Al arrancar: primero las migraciones pendientes y, SOLO si salen bien, el
# servidor. Así funciona igual en Render (cuyo plan gratuito no tiene
# "pre-deploy command"), en docker compose y en el CI: la imagen trae su forma
# de arrancar y ninguna plataforma tiene que repetirla (ni citar comillas a su
# manera). Si una migración falla, el contenedor termina con error y la
# plataforma conserva la versión anterior.
# `exec`: el servidor REEMPLAZA al shell y recibe directo la señal de apagado
# (SIGTERM) para cerrar ordenadamente.
CMD ["/bin/sh", "-c", "node dist/migrar.js && exec node --enable-source-maps dist/server.js"]
