# Plan 04 — Safety and Availability (Stages 13–15, FR-18 to FR-20)

**Goal:** users are informed, protected, and can read and write during weak connectivity.

**Approach**
- Inbox over `notifications`; Web Push via service worker and VAPID; mutes respected.
- Admin area guarded by `platform_admin`; every action is audited. The first admin is set by a seed script.
- Serwist caches the shell; Dexie holds cache and outbox.

**API:** notifications, push subscriptions, mutes, admin reports and actions.

**Screens:** notifications, admin reports, offline banner and pending states.

**Risks:** private data left in cache after logout; suspended users keeping a valid session; push permission refused.

**Exit:** push arrives on Android Chrome; a suspension applies immediately; offline messages send once.
