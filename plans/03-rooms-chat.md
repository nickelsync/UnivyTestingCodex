# Plan 03 — Rooms and Chat (Stages 9–12, FR-11 to FR-17)

**Goal:** the room learning experience and direct messaging.

**Approach**
- Permission matrix from PRD section 5 lives in `packages/shared`.
- Messages: REST write → database trigger → private Realtime channel.
- Tables: D4, D5, `room_resources`.
- Quiz answer keys are separate and server-only.

**API:** roles and members, channels, messages (CRUD, react, pin), conversations, attachment upload URLs, quizzes, attempts, grading, resources.

**Screens:** room tabs, member panel, chat list, conversation, quiz builder, quiz player, grading, resources.

**Risks:** removed members still receiving events; duplicate messages; answer leaks; large history performance.

**Exit:** FR-11 to FR-17 pass with all five roles tested.
