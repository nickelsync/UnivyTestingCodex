# Plan 01 — Foundation and Account (Stages 1–4, FR-01 to FR-04)

**Goal:** a working monorepo and complete account lifecycle.

**Approach**
- pnpm workspace: `apps/web`, `apps/api`, `packages/shared`. Use local Supabase with Docker Desktop for development and testing.
- Design tokens, themes, app shell, and next-intl from the start.
- Supabase Auth in the web; NestJS verifies the JWT and enforces consent.
- Tables: D1 (all with RLS).

**API:** `GET/PATCH /me`, `POST /me/consent`, `GET/PATCH /me/preferences`, `DELETE /me`, `GET /users/:id`, `POST /uploads/avatar`.

**Screens:** register, login, reset password, onboarding, profile, settings.

**Risks:** session handling between server and client components. Email delivery limits will need review when the Supabase cloud project and custom SMTP are set up later.

**Exit:** a new user can register, verify, consent, set up a profile, switch language and theme, reset a password, and delete the account. CI is green.
