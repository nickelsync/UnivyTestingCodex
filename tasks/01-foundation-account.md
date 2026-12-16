# Increment 1 — Foundation and Account

## Stage 0 — Decisions
- [x] T0.1 [OWNER] Approve the proposed items in TECHSTACK.md. Approved, with free tiers and open-source tools for now.
- [x] T0.2 [OWNER] Confirm the permission matrix and *(A)* items in PRD.md. Approved. Any user can choose the Mentor tag and then create rooms.
- [-] T0.3 [OWNER] **Deferred.** Create the Supabase cloud project and set up custom SMTP later. Use Docker Desktop and local Supabase for development and testing.

See the [Stage 0 decision record](../docs/decisions/stage-0.md).

## Stage 1 — Bootstrap
- [x] T1.1 [API][WEB] Create pnpm monorepo with web, api (CommonJS), shared. Verified frozen-lockfile install, production build, and development HTTP responses for both apps.
- [x] T1.2 [DB] Set up local Supabase and Prisma 7 with a first migration. Verified Docker startup, client generation, migration persistence after restart, and RLS and grants on local PostgreSQL.
- [x] T1.3 [QA] Add lint, type-check, test, build scripts and CI. Verified the frozen install, lint, typecheck, Jest/Supertest, Vitest, build, and Playwright on Node 24, plus the workflow with actionlint.

## Stage 2 — Base configuration
- [x] T2.1 [WEB] Design tokens, dark/light themes, fonts, shadcn/ui. Verified local fonts, dark/light/system modes, token contrast, and the Radix Button with lint, typecheck, tests, build, and Chromium.
- [x] T2.2 [WEB] App shell: sidebar, rail, bottom nav, header. Verified responsive breakpoints, working route links, current-page indicators, keyboard navigation, and the full local checks.
- [x] T2.3 [WEB] next-intl with `id` and `en`. Verified both catalogs, locale-aware navigation, and language switching that preserves the route, query, and fragment in Chromium.
- [x] T2.4 [API] Config validation, error filter, request validation, rate limit, CORS, OpenAPI. Verified startup settings, the HTTP error contract, Zod request validation, throttling, allowed origin, and OpenAPI in Supertest and the built API.
- [x] T2.5 [QA] Shell works at 360 px and 1440 px, keyboard and both languages. Verified localized HTTP 404 responses with the correct document language and language-switcher names containing EN or ID in Chromium and Edge.

## Stage 3 — Authentication and onboarding (FR-01, FR-02)
- [x] T3.1 [DB] profiles, terms_acceptance, platform_roles with RLS. Verified the local migration, schema drift checks, and 17 database tests for consent, account constraints, and denied Data API access.
- [x] T3.2 [WEB] Register, login, logout, reset password, email verification. Verified protected routes and the complete password and email flow against local Supabase and Mailpit.
- [x] T3.3 [API] JWT guard, consent guard, account status check. Verified default denial and the transition from missing consent to allowed access to suspension with a real Supabase access token.
- [x] T3.4 [WEB] Consent and age checkboxes, Terms and Privacy pages. Verified both locales, keyboard input at 360 px, API enforcement, and versioned consent with local Supabase.
- [x] T3.5 [WEB] Skippable onboarding. Verified saving in English, skipping in Indonesian, and requiring a nickname for Swipe and Chats with local Supabase.
- [x] T3.6 [QA] E2E register → consent → home; API blocks users without consent. Verified the Mailpit registration flow and 403 CONSENT_REQUIRED on authenticated onboarding reads and writes before consent.

## Stage 4 — Profile and settings (FR-03, FR-04)
- [x] T4.1 [DB] profile_skills, profile_interests, user_preferences, avatar bucket. Applied locally and verified Prisma schema parity, RLS, list limits, and private Storage with signed URLs.
- [x] T4.2 [API] Profile, preferences, avatar upload, delete account. Verified profile visibility, signed avatar replacement, password confirmation, and retryable account deletion against local Supabase.
- [x] T4.3 [WEB] Profile view/edit and settings. Verified editing, avatar upload, privacy and appearance preferences, offline controls, and password-confirmed deletion in Chromium.
- [x] T4.4 [QA] Privacy, validation, deletion, RLS tests. Reverified avatar metadata removal, legacy avatar upgrade, theme persistence, privacy, account deletion, and direct-access denial on local Supabase.
