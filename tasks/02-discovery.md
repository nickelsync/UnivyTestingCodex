# Increment 2 — Discovery

## Stage 5 — Discovery schema
- [x] T5.1 [DB] swipes, matches, user_blocks, reports, notifications with RLS. Applied locally and verified canonical match uniqueness, data constraints, RLS and Prisma schema parity.
- [x] T5.2 [DB] rooms, room_members, room_invite_codes, room_invites, room_join_requests, room_channels. Verified local migration, capacity bounds, membership and invitation constraints, RLS, and Prisma schema parity.
- [x] T5.3 [DB] Seed users and rooms. Verified repeatable local seeding, three sign-ins, and public/private rooms with owners and general channels.
- [x] T5.4 [QA] RLS test suite for new tables. Verified direct access denial on all 11 tables and reverified that account deletion requires room ownership transfer.

## Stage 6 — Swipe, match, safety (FR-05, FR-06, FR-07)
- [x] T6.1 [API] People candidates and swipe with transactional match. Verified cursor pagination, candidate privacy, idempotent swipes, and one match with two notifications under concurrent likes on local Supabase.
- [x] T6.2 [WEB] Swipe deck with gestures, buttons, keyboard; match dialog. Verified touch, keyboard and button actions, offline and retry states, and match dialog focus in Chromium at mobile and desktop widths.
- [x] T6.3 [API] Unmatch, block, report. Verified match ownership, bilateral block visibility, concurrent block and swipe, and deduplicated user reports on local Supabase.
- [x] T6.4 [WEB] Confirmation dialogs and blocked-users list. Verified cancellation, unmatch, report validation, block, and unblock in Chromium against local Supabase.
- [x] T6.5 [QA] Simultaneous likes create one match; block hides both ways. Verified one match and two notifications with concurrent lock waiters, bilateral visibility, and Chromium regressions for an open deck after a block and keyboard focus after card or list row removal.

## Stage 7 — Rooms (FR-09, FR-10)
- [x] T7.1 [API] Create room (Mentor tag only), Owner and `#general` created together. Verified input validation, consent and account gates, and persisted room, Owner, and channel on local Supabase.
- [x] T7.2 [API] Public join, code, invitation, approval, capacity lock, leave. Verified last-seat contention, private credentials, admission roles, approval rollback when full, and Owner leave protection on local Supabase.
- [x] T7.3 [WEB] Room list, create form, room detail, join flows. Verified creation, private detail access, public join, code, approval, invitation, and leave in Chromium against local Supabase.
- [x] T7.4 [WEB] Room swipe tab: right opens detail. Verified public nonmember candidates, keyboard tab navigation, and opening room details by swipe before joining separately in Chromium.
- [x] T7.5 [QA] Last-seat race; private room access denied without permission. Verified PostgreSQL contention, private detail denial before join and after leave, localized HTTP 404 responses, and keyboard focus after join and approval.

## Stage 8 — Home and search (FR-08)
- [x] T8.1 [API] User and public room search with filters and pagination; code lookup. Verified visibility filters, cursor pagination, and exact active-code lookup on local Supabase.
- [x] T8.2 [WEB] Home and search screens with debounce. Verified responsive Home, debounced filters and pagination, offline feedback, and exact-code preview and join in Chromium.
- [x] T8.3 [QA] Hidden profiles and private rooms never leak. Verified visibility, RLS, rejection of overlong codes, and accessible exact-code previews in Chromium against local Supabase.
