# Univy

Use Node.js 24 LTS or a newer LTS release and pnpm 12.29.0. From the repository root, run:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The web app runs on port 3000 and the API defaults to port 3001. Set `API_PORT` to change the API port. Run `pnpm build` to build all three workspace packages.

## Checks

Use a current Node.js 24 LTS release to match CI. Run these checks from the repository root:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install --only-shell chromium
pnpm test:e2e
```

Install Playwright's Chromium once per browser version. `pnpm test` runs Jest and Supertest for the API and Vitest for the web. `pnpm test:e2e` builds the workspace and starts the production web app on port 3100 for the browser test.

## API foundation

Set `API_PORT` and `WEB_ORIGIN` in `apps/api/.env` or in the process environment. `WEB_ORIGIN` is the exact browser origin, including its port when applicable. With `NODE_ENV=development` or `test`, Swagger UI is at `/docs` and the OpenAPI JSON is at `/openapi.json`. Both routes are disabled with `NODE_ENV=production`.

Pass shared Zod schemas as the `schema` option on controller bodies, queries, and path parameters. Nest validates those parameters and uses the same schemas for the OpenAPI document. API errors use `{ code, message, details? }`. The default limit for controller requests is 120 per minute per IP and handler. Limits are stored in the API process, and IPs come from the direct connection by default.

## Web design foundation

The web workspace keeps Tailwind tokens and the light and dark palettes in `apps/web/src/app/globals.css`. The root layout defaults to dark and applies the saved light, dark, or system preference. The variable fonts are bundled with the app.

The shadcn configuration is in `apps/web/components.json`. UI primitives live in `apps/web/src/components/ui` and use the shared `cn` helper at `@/lib/utils` to merge token-aware classes.

The `(app)` route group shares the header and navigation. The bottom bar is used below 768 px, the icon rail starts at 768 px, and the sidebar starts at 1200 px.

The shell uses `next-intl` with the catalogs in `apps/web/messages`. Existing URLs such as `/rooms` use Indonesian by default. English URLs use `/en`, for example `/en/rooms`. The header language button keeps the current destination and its URL parameters. Use the navigation helpers in `apps/web/src/i18n/navigation.ts` for links within the localized app.

## Local database

Use Node.js 24 LTS for the Prisma tooling. Start Docker Desktop, then run `pnpm exec supabase start` from the repository root. The first start downloads the local Supabase images.

Local Analytics is disabled so the log collector does not require TCP access to the Docker daemon.

Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL` and `DIRECT_URL` to the local database URL shown by `pnpm exec supabase status`. Keep `DIRECT_URL` pointed at PostgreSQL when using a pooled runtime URL for `DATABASE_URL`.

```sh
pnpm --filter @univy/api db:migrate
pnpm --filter @univy/api db:status
```

Apply Univy's checked-in migrations through Prisma. For a new migration, use `pnpm --filter @univy/api exec prisma migrate dev --name <name>` against the local database and include the migration SQL in the same change as its schema. Run `pnpm exec supabase stop` to stop the local stack and keep its data.

## Using this pack with Codex

1. Copy **everything** here, including the hidden `.codex/` and `.agents/` folders, into your project root.
2. Run `git init`, open the folder in Codex, and trust the project when asked.
3. Check it loaded: ask "Which instructions are you following?"
4. Answer the Stage 0 decisions in `tasks/01-foundation-account.md`.
5. Type `$next-task`. Repeat. At the end of each stage, type `$verify-stage`.

Start a new session for each task or two to keep the context clean.

## Project skills

Open `univy/` in Codex to use the skills in `.agents/skills/`. Codex can load them for relevant tasks or when you name them explicitly.

| Skill | Use in Univy | GitHub source revision |
| --- | --- | --- |
| `$vercel-react-best-practices` | Review Next.js App Router and React performance, data fetching, and bundle size. | [Vercel](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-best-practices) |
| `$shadcn` | Compose accessible UI components with Univy's design tokens and web workspace configuration. | [shadcn/ui](https://github.com/shadcn-ui/ui/tree/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/skills/shadcn) |
| `$supabase-postgres-best-practices` | Review PostgreSQL schema, indexes, query plans, and row-level security for Prisma-managed migrations. | [Supabase](https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices) |
| `$prisma-client-api` | Write Prisma 7 queries, filters, and transactions in the API. | [Prisma](https://github.com/prisma/skills/tree/4d24bca610f6abe794a3f973c906d1fa0526a366/prisma-client-api) |
| `$nestjs-testing` | Test services, guards, and API endpoints with Jest and Supertest. | [NestJS](https://github.com/nestjs/agent-skills/tree/5e70f0b0b142d79a3da6004b0e6fd09fb8c260d9/plugins/nestjs/skills/nestjs-testing) |

The local shadcn skill reads project configuration on demand from the web workspace and uses a CLI version selected for that workspace.
