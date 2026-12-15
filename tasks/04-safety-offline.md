# Increment 4 — Safety and Availability

## Stage 13 — Notifications (FR-18)
- [ ] T13.1 [DB] notification_mutes, push_subscriptions
- [ ] T13.2 [API] Inbox, read state, mutes, Web Push sender
- [ ] T13.3 [WEB] Inbox, badge, permission prompt, service worker push
- [ ] T13.4 [QA] Push on Android Chrome; mutes respected; no private content leaked

## Stage 14 — Moderation (FR-19)
- [ ] T14.1 [DB] moderation_actions and admin policies; seed first admin
- [ ] T14.2 [API] Report queue, warn, suspend, audit log
- [ ] T14.3 [WEB] Admin reports pages
- [ ] T14.4 [QA] Non-admins denied; suspension is immediate; DMs stay private

## Stage 15 — Offline (FR-20)
- [ ] T15.1 [WEB] Installable PWA and app-shell cache
- [ ] T15.2 [WEB] Read-only Dexie cache, cleared on logout
- [ ] T15.3 [WEB] Pending outbox with retry
- [ ] T15.4 [QA] Offline → online sends once; server wins on conflict
