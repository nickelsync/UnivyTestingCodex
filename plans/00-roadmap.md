# Roadmap

Incremental model: design → implement → test → fix, repeated per stage. A stage must pass before the next starts.

The original plan had 17 stages. Two stages were added for calls and whiteboard (FR-21, FR-22), giving **19 stages in 6 increments**.

| Increment | Stages | FR | Result |
|---|---|---|---|
| 1 Foundation and Account | 1–4 | 01–04 | Users register, sign in, manage profile |
| 2 Discovery | 5–8 | 05–10 | People and rooms can be found; matches form |
| 3 Rooms and Chat | 9–12 | 11–17 | Study rooms work end to end |
| 4 Safety and Availability | 13–15 | 18–20 | Notifications, moderation, offline |
| 5 Collaboration | 16–17 | 21–22 | Calls and whiteboard |
| 6 Release | 18–19 | all | Polished, tested, deployed |

**Minimum demo if time is short:** increments 1–3. The other FRs remain in scope and are still required.

Calls and whiteboard carry the highest technical risk. Run a one-day LiveKit and Excalidraw spike during Increment 3 so problems appear early.
