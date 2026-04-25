# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Hosts MovieBox — a web app that browses, searches, and resolves streamable/downloadable media from the MovieBox v2 provider (`h5-api.aoneroom.com`). Inspired by the `Simatwa/moviebox-api` Python project (v2 module).

## Artifacts

- `artifacts/moviebox` — React + Vite web frontend (cinematic dark theme, home/search/title pages with built-in player and downloads)
- `artifacts/api-server` — Express API that proxies and normalizes MovieBox v2 endpoints into the project's OpenAPI contract (homepage, search, trending, detail, downloads)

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
