FROM node:22-bookworm-slim AS build

WORKDIR /app

RUN corepack enable

ENV PORT=10000
ENV BASE_PATH=/

COPY . .

RUN pnpm install --frozen-lockfile
RUN pnpm --filter @workspace/moviebox run build
RUN pnpm --filter @workspace/api-server run build

FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable

COPY --from=build /app ./

ENV NODE_ENV=production
ENV BASE_PATH=/

EXPOSE 10000

CMD ["pnpm", "--filter", "@workspace/api-server", "run", "start"]