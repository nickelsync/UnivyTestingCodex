# Plan 05 — Collaboration (Stages 16–17, FR-21 and FR-22)

**Goal:** talk and draw together.

**Approach**
- Calls: LiveKit; the API issues short-lived tokens after checking room membership or active match and block status.
- Disconnect participants who are removed, blocked, or suspended.
- Whiteboard: Excalidraw, Realtime Broadcast, versioned merge, debounced snapshots.
- Tables: D8.

**API:** start/join/leave call, LiveKit webhook (verified), get/save/clear board.

**Screens:** room call, DM call, incoming call, whiteboard with side chat (stacked on mobile).

**Risks:** free-tier limits, networks blocking WebRTC, microphone permissions, lost strokes on concurrent edits.

**Exit:** two devices on different networks can call; two users draw together and the board survives reload.
