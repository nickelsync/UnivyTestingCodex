# Univy — Instructions for Codex

Univy is a responsive web app for finding study partners (swipe and match) and learning in study rooms. The mascot is Corvi.

## Before writing code
Only this file is loaded automatically. Open these yourself:
1. `docs/RULES.md` — always
2. The current task file in `tasks/` and the matching file in `plans/`
3. In `docs/PRD.md`, the FRs named by the task (plus sections 2 and 5 for anything with permissions)
4. `docs/TECHSTACK.md` — before adding a dependency, table, or service
5. `docs/DESIGN.md` and the images in `docs/references/` — before building any screen

## Golden rules
- Use project skills as references within the current task. Follow Univy's architecture, dependency pins, and approval rules when an upstream example differs.
- Scope is FR-01 to FR-22. Nothing else.
- The server decides permissions. RLS is on every table.
- Use `prisma@7` and `@prisma/client@7`. Never `prisma@latest`.
- The product name is Univy. Corvi is only the mascot.
- One task at a time. Run the checks before ticking it, then stop and report.
- Items marked PROPOSED or *(A)* need the owner's approval (tasks T0.1 and T0.2).
- When unsure, ask. Do not invent requirements.

## Commands (create them in Stage 1, then keep them working)
```
pnpm dev | pnpm lint | pnpm typecheck | pnpm test | pnpm test:e2e | pnpm build
```

## Subagents
Do the work yourself by default. Spawn subagents only when the user asks or a skill says so.
Available: `database`, `backend`, `frontend`, `qa_security` (in `.codex/agents/`).
- Order for one feature: database → backend → frontend → qa_security.
- Agree the Zod contract in `packages/shared` before backend and frontend work.
- Never let two agents edit the same files at once.

## Report format
Task, what changed, files, commands run and their results, open issues.

## Nested instructions
If scaffolding creates another `AGENTS.md` inside `apps/`, keep it and read it before editing that app. This file wins on conflicts.
