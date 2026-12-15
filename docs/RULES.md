# Univy — Project Rules

These rules apply to every human and AI contributor. Priority: `PRD.md` > `RULES.md` > `TECHSTACK.md` > `DESIGN.md` > plans and tasks. Report conflicts; do not resolve them silently.

## Workflow
1. Work on **one task at a time**, in order, from `tasks/`.
2. Read the task's FR in the PRD and its plan file before coding.
3. Build only what the task asks. No extra features or speculative abstractions.
4. Never build on a failing stage: lint, type-check, tests, and build must pass first.
5. Tick the task and add a short note only after verification.

## Stop and ask the owner before
- Adding or replacing a technology, or upgrading a major version
- Adding a paid service
- Changing the permission matrix, scope, or an *(A)* assumption
- A destructive migration or deleting data
- Weakening any security rule

## TypeScript and code
- `strict: true`; no `any` without a comment explaining why; no `@ts-ignore`.
- Files `kebab-case`; components and classes `PascalCase`; database `snake_case`.
- Organize by feature. Share types and Zod schemas through `packages/shared`.
- Code, comments, and commits in English.

## Web
- Server Components by default; `"use client"` only when needed.
- Server data in TanStack Query; UI state in Zustand. Never copy server data into Zustand.
- No business or permission decisions that exist only in the client.
- No hard-coded UI text or colors; use message files and design tokens.
- Never render user content as raw HTML. External links use `rel="noopener noreferrer"`.

## API
- Controllers are thin; logic in services.
- Validate every body, query, and parameter.
- Every endpoint is authenticated unless explicitly marked public.
- Check membership, role, block, and suspension **on the server** for every action.
- Errors: `{ code, message, details? }`; no stack traces to clients.
- Cursor pagination for all lists (default 30, maximum 100).
- Rate limit auth, swipe, search, messages, reports, invites, and tokens.

## Database
- Every new table has, in the same migration: constraints, indexes, `ENABLE ROW LEVEL SECURITY`, policies, and grants if needed.
- Never edit an applied migration. Never change the schema in the dashboard.
- Multi-step consistency uses transactions.

## Security and privacy
- Secrets only in environment variables; never commit `.env`; keep `.env.example` current.
- Validate upload type by content and enforce size; store in private buckets; serve signed URLs.
- Never log passwords, tokens, or message content.
- No GPS or location collection.
- Quiz answer keys never reach the client before submission.

## Quality
- Tests cover success, permission denial, and edge cases.
- Keyboard and screen-reader support are part of the feature, not later polish.

## Git
- Branch `feat/T<stage>.<number>-short-name`; Conventional Commits.
- Small pull requests that list the FR and task IDs.

## Definition of done
- [ ] Acceptance criteria of the FR met
- [ ] Authorization enforced and tested (API and RLS)
- [ ] Loading, empty, error, and offline states
- [ ] Indonesian and English strings
- [ ] Works at 360 px and desktop, keyboard usable
- [ ] Lint, type-check, tests, build pass
- [ ] Docs and `.env.example` updated
