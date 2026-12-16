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

Install Playwright's Chromium once per browser version. `pnpm test` runs Jest and Supertest for the API and Vitest for the web. With local Supabase running, `pnpm test:e2e` applies the Prisma migrations and starts the web app on port 3100 and the API on port 3101.

## API foundation

Set `API_PORT` and `WEB_ORIGIN` in `apps/api/.env` or in the process environment. `WEB_ORIGIN` is the exact browser origin, including its port when applicable. With `NODE_ENV=development` or `test`, Swagger UI is at `/docs` and the OpenAPI JSON is at `/openapi.json`. Both routes are disabled with `NODE_ENV=production`.

Pass shared Zod schemas as the `schema` option on controller bodies, queries, and path parameters. Nest validates those parameters and uses the same schemas for the OpenAPI document. API errors use `{ code, message, details? }`. The default limit for controller requests is 120 per minute per IP and handler. Limits are stored in the API process, and IPs come from the direct connection by default.

Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `DATABASE_URL` in `apps/api/.env` to enable protected API routes. The global guard verifies the bearer token, checks the verified email and account status, and looks up stored consent for that user. A handler marked `@AllowWithoutConsent()` still requires a verified account in good standing. Use `@Public()` on handlers intended for anonymous access.

With local Supabase running, apply the database migrations and run `pnpm build` followed by `pnpm test:integration`. The runner reads the local Supabase settings from the CLI and uses temporary accounts to test authorization, profile privacy, avatar Storage, and account deletion. CI runs this suite after the browser tests.

## Web design foundation

The web workspace keeps Tailwind tokens and the light and dark palettes in `apps/web/src/app/globals.css`. The root layout defaults to dark and applies the saved light, dark, or system preference. The variable fonts are bundled with the app.

The shadcn configuration is in `apps/web/components.json`. UI primitives live in `apps/web/src/components/ui` and use the shared `cn` helper at `@/lib/utils` to merge token-aware classes.

The `(app)` route group shares the header and navigation. The bottom bar is used below 768 px, the icon rail starts at 768 px, and the sidebar starts at 1200 px.

The shell uses `next-intl` with the catalogs in `apps/web/messages`. Existing URLs such as `/rooms` use Indonesian by default. English URLs use `/en`, for example `/en/rooms`. The header language button keeps the current destination and its URL parameters. Use the navigation helpers in `apps/web/src/i18n/navigation.ts` for links within the localized app.

## Local authentication

Copy `apps/web/.env.example` to `apps/web/.env.local`. Set the publishable key to the value from `pnpm exec supabase status`. Open the web app at `http://localhost:3000` and view verification and recovery emails in Mailpit at `http://127.0.0.1:54324`. Open each link in the same browser that requested it. Browser tests use the local Supabase stack and Mailpit.

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `apps/api/.env` as well. The API reads its own environment when it starts, so restart it after editing that file. For a consent request that returns 503, check the API log for the missing setting.

After email verification, users accept the current Terms and Privacy versions and confirm their age before entering the app. The web server checks the NestJS API at `API_ORIGIN`, which defaults to `http://localhost:3001`. To require fresh consent after updating either legal document, increment its version in `packages/shared/src/index.ts`.

After consent, users can set a nickname and a Student or Mentor profile tag, or skip to Home. Accounts that skip can return to setup from Swipe or Chats, where a nickname is required.

### Profile and settings API

Open Profile from the app navigation to edit your profile or upload an avatar. The Settings link opens privacy, language, theme, and password-confirmed account deletion.

- Read or patch your profile at `/me` and preferences at `/me/preferences`. A profile patch can replace the ordered `skills` or `interests` lists, with up to 10 names of at most 120 characters each. Send an empty list to clear it.
- `GET /users/:id` makes another account's profile available when it has opted into discovery and has a nickname. Its skills and interests require a separate visibility preference.
- `POST /uploads/avatar` accepts one multipart field named `file` containing a JPEG, PNG, or WebP of up to 5 MiB. The server decodes and re-encodes the image as WebP without input metadata and returns an `avatarUrl` signed for five minutes. Legacy avatars are upgraded before a new signed URL is issued.
- `DELETE /me` takes a JSON body with the current `password`. Room Owners must transfer ownership first. After that, deletion removes the account's avatar objects and Auth account. Database foreign keys remove the profile, preferences, and related account data.

Set `SUPABASE_SECRET_KEY` in `apps/api/.env` to the local secret or service role key for signed avatar access and Auth administration. Keep it on the API server.

A saved account theme takes precedence when signed in. Accounts without saved preferences use the current browser theme, which defaults to dark.

## Local database

After applying migrations, set a local test password of at least eight characters in `UNIVY_SEED_PASSWORD` in `apps/api/.env` and run `pnpm db:seed`. Sign in as `univy-seed-mentor@example.test`, `univy-seed-student@example.test`, or `univy-seed-private@example.test`. Rerunning the seed preserves existing passwords, profiles, and rooms.

Use Node.js 24 LTS for the Prisma tooling. Start Docker Desktop, then run `pnpm exec supabase start` from the repository root. The first start downloads the local Supabase images.

Local Analytics is disabled so the log collector does not require TCP access to the Docker daemon.

Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL` and `DIRECT_URL` to the local database URL shown by `pnpm exec supabase status`. Keep `DIRECT_URL` pointed at PostgreSQL when using a pooled runtime URL for `DATABASE_URL`.

```sh
pnpm --filter @univy/api db:migrate
pnpm --filter @univy/api db:status
pnpm exec supabase test db
```

Apply Univy's checked-in migrations through Prisma. Keep local Supabase Storage enabled so the migrations can provision the private `avatars` bucket. The API authorizes avatar access and will issue signed URLs. Profile skills, interests, and preferences are accessed through the API. Discoverability and visibility of skills and interests default to off.

For a new migration, use `pnpm --filter @univy/api exec prisma migrate dev --create-only --name <name>` against the local database and include the reviewed migration SQL in the same change as its schema. The Prisma config declares Supabase Auth tables and enums as external. Refresh that list if a Supabase update adds Auth objects, and keep Auth DDL out of Univy migrations. The account database tests roll back their fixtures and temporary grants. Run `pnpm exec supabase stop` to stop the local stack and keep its data.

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
