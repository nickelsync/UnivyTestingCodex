# Univy — Tech Stack

Revision of the original `TechStack.md`, checked in December 2026. The approved core is unchanged.
The project owner approved the additions in section 2 during Stage 0.

## 1. Stack

| Layer | Choice | Version to pin |
|---|---|---|
| Runtime | Node.js LTS | 24 or newer LTS |
| Package manager | pnpm workspaces | latest stable |
| Web | Next.js (App Router), React, TypeScript | Next 16.x, latest security patch |
| Styling | Tailwind CSS, shadcn/ui, Lucide | Tailwind 4.x |
| State | Zustand (client), TanStack Query (server) | latest stable |
| API | NestJS, REST | 12.x, **CommonJS** project (keeps Jest) |
| Database | Supabase PostgreSQL | managed |
| ORM | Prisma | **7.x, pinned. Do not install `prisma@latest`** |
| Auth / Storage / Realtime | Supabase | current SDK |
| Tests | Jest + Supertest (API), Vitest (web), Playwright (E2E) | |
| Deploy | Docker, Nginx, Linux VPS | |

> **Prisma warning:** as of December 2026, `npm install prisma` installs an 8.0 release candidate. Always use `prisma@7` and `@prisma/client@7`.

## 2. Approved additions required by the FRs

| Need | Proposal | Why | FR |
|---|---|---|---|
| Voice/video | **LiveKit** (Cloud free plan first, self-host later) | Handles media server and TURN; not covered by the original stack | 21 |
| Whiteboard | **`@excalidraw/excalidraw`** | MIT licence; tldraw needs a production licence key | 22 |
| PWA and offline | **Serwist** (service worker), **Dexie** (IndexedDB) | Cache and outbox | 20 |
| Push | **Web Push** with VAPID (`web-push` in NestJS) | Replaces Android native push | 18 |
| Localization | **next-intl** | ID/EN | NFR-07 |
| Validation | **Zod**, shared between web and API | One schema, two sides | all |
| Email | Custom SMTP (for example Resend or Brevo) | Supabase's built-in sender is for testing only, with a very low hourly limit | 1 |

**Not used now:** Socket.IO (Supabase Realtime covers the needs) and Redis (no proven need). Add them only with a measured reason.

## 3. Architecture

```
Browser (Next.js PWA)
  ├── REST + Bearer JWT ───────► NestJS API ── Prisma ──► Supabase PostgreSQL
  ├── Supabase Auth (session)         ├── service role ──► Auth admin, Storage
  ├── Realtime (subscribe) ◄──────────┼───────────────── database triggers
  ├── Storage (signed URLs) ◄─────────┤ issues URLs
  └── LiveKit (media) ◄───────────────┘ issues room tokens
```

### Boundary rules
1. **All writes of business data go through NestJS.** The browser never inserts or updates tables directly.
2. The browser uses Supabase only for: auth session, Realtime subscribe/presence, and upload/download with signed URLs.
3. Prisma connects with a privileged database role and **bypasses RLS**. NestJS guards and services are therefore the primary authorization layer.
4. RLS is still enabled on every table (deny by default), protecting everything reachable through Supabase.
5. The service role key, LiveKit secret, VAPID private key, and SMTP password exist only on the server.

## 4. Repository layout

```
apps/web        Next.js   (src/app, src/features/<name>, src/components, src/lib, messages/)
apps/api        NestJS    (src/modules/<name>, src/common, prisma/)
packages/shared Zod schemas, types, enums, permission matrix
```

API modules: `auth, users, profiles, discovery, matching, safety, rooms, roles, chat, quizzes, resources, notifications, moderation, calls, whiteboard, uploads`.

## 5. Authentication

- Web uses `@supabase/ssr` with cookie sessions.
- API calls send the access token; NestJS verifies it against the project's JWKS.
- A global guard also checks: email verified, terms accepted, account not suspended.

## 6. Data model

| Store | Tables |
|---|---|
| D1 Account | profiles, profile_skills, profile_interests, user_preferences, terms_acceptance, platform_roles |
| D2 Swipe and match | swipes, matches, user_blocks |
| D3 Rooms | rooms, room_members, room_invite_codes, room_invites*, room_join_requests*, room_channels, room_resources |
| D4 Messages | room_messages, message_reactions, message_attachments, direct_conversations, conversation_members, direct_messages, direct_message_reactions |
| D5 Quizzes | quizzes, quiz_questions, quiz_options, quiz_answer_keys*, quiz_attempts, quiz_answers |
| D6 Notifications | notifications, notification_mutes*, push_subscriptions* |
| D7 Moderation | reports, moderation_actions, room_audit_logs |
| D8 Calls and board | call_sessions, call_participants, whiteboard_sessions |

\* Added because FR-10, FR-16, or FR-18 cannot be implemented safely without them.

### Database rules
- Unique match per pair: store `user_low < user_high` with a unique constraint.
- Unique `(room_id, user_id)` membership.
- Capacity: lock the room row (`SELECT ... FOR UPDATE`) inside the join transaction.
- Messages have a client-generated `client_message_id`, unique per sender.
- Answer keys live in their own table with **no client policy**. RLS filters rows, not columns.
- Schema changes only through Prisma migrations; RLS, triggers, and grants are raw SQL inside them.
- Supabase no longer exposes new `public` tables to its Data API automatically: add explicit `GRANT`s only where the browser needs them.
- Use the pooled connection URL for the app and the direct URL for migrations.

## 7. Real time

- Flow: REST write → database commit → trigger broadcasts to a **private** Realtime channel → clients update the TanStack Query cache.
- Channel names: `room:{channelId}`, `dm:{conversationId}`, `user:{userId}`, `board:{roomId}`.
- Channel access is enforced with RLS policies on Realtime messages.
- Removed or blocked users must lose access; verify this with tests.
- Presence and typing use Realtime Presence/Broadcast.

## 8. Calls and whiteboard

- **Calls:** API checks membership or active match, then issues a short-lived LiveKit token. LiveKit free plan has hard caps (about 5,000 WebRTC participant-minutes per month and 100 concurrent connections). An 8-person, 1-hour call uses 480 minutes.
- **Whiteboard:** broadcast throttled element changes; merge by element version; save a debounced snapshot through the API. Check current Realtime quotas and keep message rates low.

## 9. Offline

- Service worker caches the app shell. Dexie stores recent conversations, rooms, and profile.
- Outbox stores pending messages and retries with the same `client_message_id`.
- Clear all local data on logout.

## 10. Testing

Every feature ships with tests. Priority: auth and consent, permissions, RLS, mutual-match race, capacity race, block/unmatch, quiz secrecy, offline retry.

## 11. Deployment and cost

| Item | Note |
|---|---|
| Local development and testing | Local Supabase via Supabase CLI and Docker Desktop, plus the LiveKit dev server |
| Supabase Free | 500 MB database; project pauses after a week of inactivity; no automatic backups |
| VPS + domain | **Paid.** Conflicts with the free-only goal (NFR-08); needs approval |
| HTTPS | Required for service worker, push, camera, and microphone |

The Supabase cloud project and custom SMTP setup are deferred. Use open-source tools and free tiers for now.

## 12. Environment variables

```
# web
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_API_URL=
NEXT_PUBLIC_LIVEKIT_URL=
NEXT_PUBLIC_VAPID_PUBLIC_KEY=

# api
DATABASE_URL=
DIRECT_URL=
SUPABASE_URL=
SUPABASE_SECRET_KEY=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
VAPID_PRIVATE_KEY=
WEB_ORIGIN=

# Supabase dashboard (not in the repo): SMTP credentials
```

## 13. Change control

Changing an approved technology or adding a paid service requires explicit owner approval. Record each decision in `docs/decisions/`.
