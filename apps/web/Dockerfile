# ==============================================================================
# Imagen de la web — build multi-etapa
# Etapa 1: Vite genera archivos estáticos (HTML, JS, CSS).
# Etapa 2: nginx los sirve. En producción real los servirá Cloudflare Pages o
# Vercel; esta imagen sirve para probar el sistema completo en local.
# ==============================================================================

FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @restaurante/web...

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web

# Vite "hornea" las variables VITE_* dentro del JS en tiempo de build
# Vacío = misma dirección que la web (el proxy de nginx pasa /api a la API)
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
RUN pnpm --filter @restaurante/web build

FROM nginx:1.27-alpine AS runtime
# Plantilla: al arrancar, nginx reemplaza ${API_URL_INTERNA} por su valor
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template
ENV API_URL_INTERNA=http://api:3000
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
