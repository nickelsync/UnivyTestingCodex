---
name: verify-stage
description: Run the QA and security gate for one Univy stage. Use when the user asks to verify, review or close a stage.
---

1. Identify the stage in `tasks/` and its FRs.
2. Spawn the `qa_security` subagent for that stage and wait for its report.
3. Show pass or fail per FR, with reproduction steps for failures.
4. Do not fix anything until the user asks.
