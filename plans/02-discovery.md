# Plan 02 — Discovery (Stages 5–8, FR-05 to FR-10)

**Goal:** find people and rooms safely.

**Approach**
- Tables: D2, D3, plus `reports` and `notifications` (rows are written now; inbox and review come in Increment 4).
- Candidate queries exclude self, blocked, hidden, suspended, and already swiped.
- Swipe and match creation run in one transaction.
- Join runs in one transaction with a room row lock.

**API:** `GET /discovery/people|rooms`, `POST /swipes`, `GET/DELETE /matches`, `POST/DELETE /blocks`, `POST /reports`, `GET /search/users|rooms`, `POST /rooms`, `POST /rooms/:id/join`, join-request, invite, and code endpoints.

**Screens:** home, swipe, search, room list, create room, room detail.

**Risks:** duplicate match, over-capacity join, leaking private rooms or hidden profiles.

**Exit:** two users match exactly once; blocked users are invisible to each other; the last seat cannot be taken twice.
