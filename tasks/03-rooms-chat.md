# Increment 3 — Rooms and Chat

## Stage 9 — Roles and channels (FR-11, FR-12)
- [x] T9.1 [API] Permission matrix in shared package and role guard. Verified room membership, role and account denials, and admission regressions on local Supabase.
- [x] T9.2 [API] Member management, ownership transfer, channels, audit log. Verified permission denials, ownership contention, transactional audit events, and audit-table RLS on local Supabase.
- [x] T9.3 [WEB] Room layout with three areas, channel list, member panel. Verified keyboard tabs, authenticated channel and member panels, and the 360 px layout in Chromium.
- [x] T9.4 [QA] Every matrix cell tested. Verified 65 permission-role combinations, 14 route mappings, member rank rules, and preservation of the active room tab across channel and member pagination.

## Stage 10 — Discussion and DM (FR-13, FR-14)
- [ ] T10.1 [DB] Message, reaction, attachment, conversation tables; RLS; broadcast triggers
- [ ] T10.2 [API] Send, edit, delete, reply, react, mention, pin; idempotency
- [ ] T10.3 [API] DM after match, group chat, attachment upload URLs
- [ ] T10.4 [WEB] Chat UI, pagination, message status, attachments
- [ ] T10.5 [QA] Removed and blocked users receive nothing; no duplicates
- [ ] T10.6 [WEB] Spike: prove LiveKit and Excalidraw work (throwaway)

## Stage 11 — Practice Questions (FR-15, FR-16)
- [ ] T11.1 [DB] Quiz tables with separate answer keys
- [ ] T11.2 [API] Create, publish, attempt, auto-grade, manual grade
- [ ] T11.3 [WEB] Builder, player, grading, own score
- [ ] T11.4 [QA] Answers never exposed; scores private

## Stage 12 — Resources (FR-17)
- [ ] T12.1 [DB] room_resources with RLS
- [ ] T12.2 [API] CRUD with http/https validation
- [ ] T12.3 [WEB] Resources tab
- [ ] T12.4 [QA] Reject `javascript:` and `data:` URLs; role checks
