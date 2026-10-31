# syntax=docker/dockerfile:1
FROM node:22-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* && corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
# `postinstall` corre `prisma generate`; no necesita conexión a la BD.
RUN pnpm install --frozen-lockfile

COPY . .

# NEXT_PUBLIC_* se incrustan en el JS del cliente al compilar: hay que pasarlas como build args.
ARG NEXT_PUBLIC_BASE_URL
ARG NEXT_PUBLIC_MAPBOX_TOKEN=""
ARG NEXT_PUBLIC_IS_SELF_HOST=TRUE
ENV NEXT_PUBLIC_BASE_URL=$NEXT_PUBLIC_BASE_URL \
    NEXT_PUBLIC_MAPBOX_TOKEN=$NEXT_PUBLIC_MAPBOX_TOKEN \
    NEXT_PUBLIC_IS_SELF_HOST=$NEXT_PUBLIC_IS_SELF_HOST \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 MAP_TILES_DIR=self-host-map RUNTIME=nodejs
EXPOSE 3000
CMD ["pnpm", "start"]
