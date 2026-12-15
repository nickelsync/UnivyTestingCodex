# Univy — Design Guide

## 1. References

| File | Use for |
|---|---|
| `references/login-desktop.png` | Desktop login and register layout |
| `references/dashboard-desktop.png` | Home, room list, profile, call, whiteboard, sidebar |
| `references/mobile-screens.png` | Mobile home, room list, profile, room detail |
| `references/mascot-board.png` | Palette, mascot poses and expressions, app icon |

Mockups show the **style**, not the scope. Where a mockup and `PRD.md` differ, the PRD wins (see section 9).

## 2. Direction

Modern, minimal, friendly, supportive. A night study session: dark surfaces, one electric lime accent, and Corvi as the companion. Lime means "action" or "active". Do not use it as decoration.

## 3. Color tokens

Brand: Obsidian `#0F1115`, Electric Lime `#B7FF3B`, Charcoal `#2A2E34`, Off White `#F7F7F2`.

| Token | Dark (default) | Light |
|---|---|---|
| `background` | `#0F1115` | `#F7F7F2` |
| `surface` | `#171A1F` | `#FFFFFF` |
| `surface-raised` | `#2A2E34` | `#ECEDE7` |
| `border` | `#2A2E34` | `#D9DBD3` |
| `text` | `#F7F7F2` | `#0F1115` |
| `text-muted` | `#A7ADB5` | `#55595F` |
| `primary` (fill) | `#B7FF3B` | `#B7FF3B` |
| `on-primary` | `#0F1115` | `#0F1115` |
| `accent-text` (links, active) | `#B7FF3B` | `#3F6B00` |
| `danger` | `#FF6B6B` | `#B3261E` |

**Contrast rule:** lime text on Off White is only 1.1:1. In light mode use lime **only as a fill** with Obsidian text; use `accent-text` for colored text. Never show state with color alone.

## 4. Type, shape, motion

- Font: **Plus Jakarta Sans** (UI and headings). Code: **JetBrains Mono**. A handwritten face (Caveat) only for short banner phrases.
- Scale (px): 12, 14, 16 (body), 20, 24, 32, 40. Use `rem`.
- Spacing on a 4 px grid. Radius: inputs and buttons 10, cards 14, sheets 20, chips and avatars full.
- Depth comes from surface steps and 1 px borders, not heavy shadows.
- Motion 150–250 ms; swipe cards follow the finger. Respect `prefers-reduced-motion`.

## 5. Layout

| Width | Navigation | Content |
|---|---|---|
| < 768 | Bottom bar: Home, Swipe, Rooms, Chats, Profile; bell in header | One column |
| 768–1199 | Icon rail | One or two panes |
| ≥ 1200 | Persistent sidebar, global search in header | Two or three panes (list, conversation, members) |

Touch targets at least 44 px. Do not stretch the phone layout on desktop.

## 6. Components

Button (primary, secondary, ghost, danger), Input, Chip/Tag, Avatar, RoomCard, ProfileCard, SwipeDeck, MessageItem, Composer, MemberList, Tabs, Dialog, BottomSheet, Toast, NotificationItem, QuizQuestion, CallTile, CallControls, WhiteboardToolbar, EmptyState, OfflineBanner.

## 7. Screens

| Route | Screen | Key content | FR |
|---|---|---|---|
| `/register`, `/login`, `/reset-password` | Auth | Split layout on desktop, mascot panel on the left | 01, 02 |
| `/onboarding` | Onboarding and profile setup | Skippable steps; nickname, interests, tag | 02, 03 |
| `/home` | Home | Greeting, search, shortcuts, my rooms, recommended rooms | 08 |
| `/swipe` | People / Rooms tabs | Card stack, Like and Pass buttons, match dialog | 05, 06 |
| `/search` | Search | Users and Rooms tabs, filters, room code | 08 |
| `/rooms`, `/rooms/new` | Room list and create | Category chips, tags, member count | 09 |
| `/rooms/[id]` | Room detail / room | Tabs: Discussion, Practice, Resources; channels; members | 10–13, 15–17 |
| `/rooms/[id]/call`, `/rooms/[id]/board` | Call and whiteboard | Board with side chat and call bar; stacked on mobile | 21, 22 |
| `/chats`, `/chats/[id]` | DM and groups | List and conversation, attachments, call button | 14, 21 |
| `/notifications` | Inbox | Grouped by day, mark as read | 18 |
| `/profile`, `/users/[id]` | Profile | Banner, avatar, bio, skills, interests, tag; unmatch/block/report | 03, 07 |
| `/settings` | Settings | Privacy, language, theme, blocked users, delete account | 04, 07 |
| `/admin/reports` | Moderation | Queue, detail, warn/suspend, audit log | 19 |

Swipe, quiz, settings, search, notifications, and admin have **no mockup**. Build them from these tokens and components.

Every data screen has **loading, empty, error, and offline** states.

## 8. Mascot Corvi

| Pose / expression | Use |
|---|---|
| Greeting | Login, onboarding, home |
| Studying | Quizzes, resources, empty study content |
| Excited | Match, quiz completed |
| Walking | Loading and progress |
| Curious | Empty search, not found |
| Focus / normal | Neutral helpers, avatar fallback |

One mascot per screen at most. Never place it over controls or text. Use empty `alt` when decorative. Do not redraw, recolor, or distort it.

App icon: Corvi head on lime (primary) or the lime feather on Obsidian.

**Assets to produce** (the references are flattened images, so export clean files): transparent PNG/WebP or SVG for each pose and expression, the feather logo as SVG, PWA icons 192 and 512 px plus a maskable icon.

## 9. Mockup elements not to build

| In mockups | Do instead |
|---|---|
| Name "Corvi" as the product | "Univy" |
| Google login, "email or username", "Remember me" | Email and password; session persists by default |
| Login only | Also build register with confirm password, consent, and age check |
| Certificates, "Verified", university, location | Omit |
| Followers, following, popularity | Omit |
| Events, streak, courses, social feed | Omit |
| File upload, PDF library, YouTube player in Media | Resources are external links |
| Navigation without Swipe, center "+" button | Five destinations from section 5; "Create room" lives in Rooms |

## 10. Copy and accessibility

- Friendly and direct. Indonesian uses "kamu". All strings live in `messages/id.json` and `messages/en.json`.
- Buttons state the action; keep the same word in the confirmation toast.
- Errors say what happened and how to fix it.
- Visible focus ring, logical tab order, dialog focus trap, ARIA live region for new messages, text scaling to 200%.
- Swiping always has button and keyboard alternatives (← pass, → like).
