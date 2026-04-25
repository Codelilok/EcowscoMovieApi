# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Hosts **ECOWSCO MOVIES API** — a free, developer-facing REST API that wraps the MovieBox v2 provider (`h5-api.aoneroom.com`) so anyone can browse, search, and resolve streamable / downloadable movie and TV content. Inspired by the `Simatwa/moviebox-api` Python project (v2 module).

## Artifacts

- `artifacts/moviebox` — React + Vite landing page for ECOWSCO MOVIES API. Documents the public endpoints and includes an in-page "Try it" console that fires live requests against the API.
- `artifacts/api-server` — Express API exposing the public ECOWSCO MOVIES API endpoints under `/api`:
  - `GET /api/homepage` — homepage feed (banners + rails)
  - `GET /api/search` — search by keyword (with pagination + subjectType)
  - `GET /api/detail` — full title metadata (cast, seasons, episodes, related); accepts `subjectId` (preferred) or `detailPath`
  - `GET /api/stream` — best playable stream URL (supports `redirect=true` for 302)
  - `GET /api/download` — every downloadable variant + caption tracks

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
