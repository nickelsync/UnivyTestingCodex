# Increment 2 — Discovery

## Stage 5 — Discovery schema
- [x] T5.1 [DB] swipes, matches, user_blocks, reports, notifications with RLS. Applied locally and verified canonical match uniqueness, data constraints, RLS and Prisma schema parity.
- [x] T5.2 [DB] rooms, room_members, room_invite_codes, room_invites, room_join_requests, room_channels. Verified local migration, capacity bounds, membership and invitation constraints, RLS, and Prisma schema parity.
- [x] T5.3 [DB] Seed users and rooms. Verified repeatable local seeding, three sign-ins, and public/private rooms with owners and general channels.
- [x] T5.4 [QA] RLS test suite for new tables. Verified direct access denial on all 11 tables and reverified that account deletion requires room ownership transfer.

## Stage 6 — Swipe, match, safety (FR-05, FR-06, FR-07)
- [ ] T6.1 [API] People candidates and swipe with transactional match
- [ ] T6.2 [WEB] Swipe deck with gestures, buttons, keyboard; match dialog
- [ ] T6.3 [API] Unmatch, block, report
- [ ] T6.4 [WEB] Confirmation dialogs and blocked-users list
- [ ] T6.5 [QA] Simultaneous likes create one match; block hides both ways

## Stage 7 — Rooms (FR-09, FR-10)
- [ ] T7.1 [API] Create room (Mentor tag only), Owner and `#general` created together
- [ ] T7.2 [API] Public join, code, invitation, approval, capacity lock, leave
- [ ] T7.3 [WEB] Room list, create form, room detail, join flows
- [ ] T7.4 [WEB] Room swipe tab: right opens detail
- [ ] T7.5 [QA] Last-seat race; private room access denied without permission

## Stage 8 — Home and search (FR-08)
- [ ] T8.1 [API] User and public room search with filters and pagination; code lookup
- [ ] T8.2 [WEB] Home and search screens with debounce
- [ ] T8.3 [QA] Hidden profiles and private rooms never leak
