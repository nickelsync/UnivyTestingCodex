# Univy — Product Requirements Document (PRD)

**Tagline:** Swipe. Match. Learn.
**Type:** Responsive web application (installable PWA)
**Mascot:** Corvi, a raven. The product name is always **Univy**; "Corvi" is only the mascot.

## 1. Problem and goal

Learning works best with partners and communities, but:
1. Finding a study partner with matching interests and skills depends on luck.
2. Many study groups are closed and need a private ID or invite link.
3. Discussion, practice questions, and resources are spread across different apps.

**Goal:** let learners discover partners and study rooms without prior contacts, then learn together in one place (chat, quizzes, resources, calls, whiteboard).

## 2. Users and roles

Three separate role concepts. Never mix them in code or UI copy.

| Concept | Values | Meaning |
|---|---|---|
| Profile tag | `student`, `mentor` | Any user can choose the Mentor tag on their profile and then create rooms. |
| Room role | `owner`, `admin`, `mentor`, `moderator`, `member` | Permissions inside one room. |
| Platform role | `user`, `platform_admin` | `platform_admin` reviews reports. Same login flow as users. |

## 3. Scope

**In scope:** FR-01 to FR-22 below. This list is final and comes from the requirements and DFD document.

**Out of scope:**
- Google/social login, guest mode, username login
- Leaderboards, streaks, study reminders
- Followers/following, popularity ranking
- Campus or student-ID verification, verified certificates
- Events, social feed (posts, likes, comments)
- File upload in Resources (links only)
- AI moderation and paid APIs

## 4. Functional requirements

Items marked *(A)* are **assumptions** approved by the project owner during Stage 0.

### Account and profile

**FR-01 Registration and login** — email and password, including password reset. No guest or Google login.
- Register: email, password, confirm password, inline validation, show/hide password.
- *(A)* Password has at least 8 characters. Email must be verified before using the app.

**FR-02 Consent** — the user must accept Terms and Privacy and confirm they are at least 17.
- Both checkboxes are unticked by default. Store document version and timestamp.
- The API rejects every feature request from an account without a stored acceptance.

**FR-03 Profile** — nickname, bio, skills, interests, Student/Mentor tag, optional avatar.
- Onboarding is short and skippable; a nickname is required before swiping or chatting.
- *(A)* Nickname 3–30 characters; bio up to 300; up to 10 skills and 10 interests.

**FR-04 Settings** — privacy, language (ID/EN), theme (dark/light/system), delete account.
- *(A)* Privacy options: discoverable in Swipe and Search (on/off), show skills and interests (on/off).
- *(A)* Delete account asks for the password, removes profile and avatar, and shows old messages as "Deleted user".

### Discovery and safety

**FR-05 Swipe People and Rooms** — right = interested, left = pass. Like/Pass buttons are always available.
- Right swipe on a **room** opens its detail page. It does not join the room.
- Do not show yourself, blocked users, hidden profiles, or cards already swiped.

**FR-06 Mutual match** — a match is active only when both users like each other; one match per pair.
- Two simultaneous likes must still create exactly one match. Both users are notified.

**FR-07 Unmatch, block, report** — each with a confirmation step.
- Unmatch closes the DM. *(A)* History stays readable to both; nobody can send.
- Block also removes the match and hides both users from each other in swipe, search, DM, calls, and group invites.

**FR-08 Search** — users and public rooms by name, tag, level, or room code, with filters.
- *(A)* "Level" is a room attribute: beginner, intermediate, advanced.
- A private room appears only when its exact code is entered. Input is debounced; results are paginated.

### Rooms

**FR-09 Create room** — only users with the Mentor tag; the creator becomes Owner.
- *(A)* Fields: name, description, category, tags, level, public/private, capacity.

**FR-10 Join** — public rooms: immediately. Private rooms: code, invitation, or approved request.
- Capacity is enforced even when users join at the same moment.
- *(A)* Default capacity 50, maximum 200.

**FR-11 Five room roles** with different permissions (matrix in section 5).

**FR-12 Three areas** in every room: Discussion, Practice Questions, Resources.

### Chat

**FR-13 Room chat** — real-time, multiple channels: send, edit, delete, reply, react, mention, pin.
- Default channel `#general`. Owner, Admin, and Mentor create channels.
- Users edit or delete only their own messages; moderation deletion follows the matrix.

**FR-14 Direct and group messages** — DM only after a mutual match; group chat; attachments with type and size limits.
- *(A)* A group creator can add only users they are matched with; maximum 20 members; blocked pairs cannot share a new group.
- *(A)* Images (JPG, PNG, WebP) up to 5 MB; PDF, DOCX, PPTX up to 10 MB; maximum 5 files per message.

### Learning

**FR-15 Quizzes** — Owner or Mentor creates and publishes: multiple choice, true/false, short answer, essay.

**FR-16 Grading** — multiple choice and true/false are automatic; essays are manual; users see only their own score.
- *(A)* Short answer is graded manually, because the source only lists two automatic types.
- *(A)* One attempt per user per quiz. Room Owner and Mentor can see submissions in order to grade them.
- Correct answers are never sent to the browser before submission.

**FR-17 Resources** — Owner, Admin, or Mentor manage external links. Only valid `http`/`https` URLs.

### Notifications, moderation, offline

**FR-18 Notifications** — in-app inbox and push notifications on Android (Web Push); mute per conversation or room.
- *(A)* Events: match, DM, mention, reply, join request and result, quiz published, essay graded, incoming call, moderation action.

**FR-19 Moderation** — reports about content or users are reviewed by a platform admin: warn, suspend, audit log.
- A suspended user loses access immediately.
- Moderators cannot read DMs. *(A)* When a user reports a DM message, only that message is copied into the report.

**FR-20 Offline** — read-only cache; messages written offline show **Pending** and are sent when online.
- Retry never creates duplicates. Other write actions are disabled offline with an explanation.

### Collaboration

**FR-21 Voice and video calls** — in study rooms, and in DMs after a mutual match.
- Join, leave, mute, camera on/off, participant list, clear permission-denied state.
- *(A)* Up to 25 participants for voice, 8 with video. No recording.

**FR-22 Collaborative whiteboard** — real-time, inside a room.
- Draw, shapes, text, erase, undo own actions, zoom and pan; state is saved and restored.
- Owner, Admin, Mentor, or Moderator can clear the board (with confirmation).

## 5. Room permission matrix

The project owner approved this matrix during Stage 0.

| Action | Owner | Admin | Mentor | Moderator | Member |
|---|:-:|:-:|:-:|:-:|:-:|
| Delete room, transfer ownership | ✓ | | | | |
| Edit room settings | ✓ | ✓ | | | |
| Change member roles (only below own role) | ✓ | ✓ | | | |
| Invite, approve join requests, manage codes | ✓ | ✓ | | ✓ | |
| Create and manage channels | ✓ | ✓ | ✓ | | |
| Pin messages | ✓ | ✓ | ✓ | ✓ | |
| Delete others' messages, remove members | ✓ | ✓ | | ✓ | |
| Create and publish quizzes, grade | ✓ | | ✓ | | |
| Manage resources | ✓ | ✓ | ✓ | | |
| Clear whiteboard | ✓ | ✓ | ✓ | ✓ | |
| Chat, react, take quizzes, join calls, draw | ✓ | ✓ | ✓ | ✓ | ✓ |

Nobody can remove or demote the Owner. The Owner must transfer ownership before leaving.

## 6. Non-functional requirements

| ID | Area | Requirement (adapted for web) |
|---|---|---|
| NFR-01 | Security | RLS on every table; authorization on the server, never only in the client. |
| NFR-02 | Privacy | Private data is never public; no GPS; moderators cannot read DMs. |
| NFR-03 | Performance | Paginated lists and chat history; debounced search. *(A)* LCP under 2.5 s on a mid-range phone. |
| NFR-04 | Reliability | Honest message status; retry without duplicates; server wins on conflict. |
| NFR-05 | Accessibility | Text scaling to 200%, semantic labels, sufficient contrast, full keyboard use. Target WCAG 2.2 AA. |
| NFR-06 | Compatibility | Current Chrome and Edge on Android 12+ and Windows, adaptive layout from 360 px. Other browsers: best effort. |
| NFR-07 | Localization | Indonesian and English; no hard-coded UI text. |
| NFR-08 | Cost | Open source and free tiers; structured, tested code. Any paid service needs approval. |

## 7. Navigation and main flows

Five main destinations: **Home, Swipe, Rooms, Chats, Profile**. Notifications open from the header bell.

- Start: Register → verify email → onboarding (skippable) → profile setup → Home
- Partner: Swipe People → mutual match → notification → DM → call
- Community: Search or Swipe Rooms → room detail → join → Discussion / Practice / Resources → call / whiteboard

## 8. Processes and data stores (from DFD Level 1)

| Process | Requirements | Data store |
|---|---|---|
| P1 Account and Profile | FR-01–04 | D1 |
| P2 Discovery and Match | FR-05–08 | D2 |
| P3 Messages and Chat | FR-13, 14, 20 | D4 |
| P4 Room Management | FR-09–12, 17 | D3 |
| P5 Quiz and Grading | FR-15, 16 | D5 |
| P6 Notifications | FR-18 | D6 |
| P7 Reports and Moderation | FR-19 (reports from FR-07) | D7 |
| P8 Calls and Whiteboard | FR-21, 22 | D8 |

External entities: User, Platform Admin, Email Service, Push Notification Service.

## 9. Differences from the earlier documents

| Earlier | Now |
|---|---|
| Flutter app for Android and Windows | Web app (PWA) for mobile and desktop browsers |
| Presentation: 20 FRs; calls and whiteboard outside MVP | **22 FRs**; calls and whiteboard are included |
| Android native push | Web Push |
| ARB/intl localization | `next-intl` message files |
| Offline cache in the native app | Service worker and IndexedDB |
| Mockups named "Corvi" | Product is "Univy" |

## 10. Open questions

1. Which email sender and domain will be used for verification and password reset when cloud SMTP is set up?
2. Who writes the Terms of Service and Privacy Policy text?
