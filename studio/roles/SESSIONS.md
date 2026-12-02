<!--
  studio/roles/SESSIONS.md
  Directory of the standing Video Studio sessions and their ids, used with SendMessage for hand-offs.
  If a session is archived or replaced, update its id here.
-->

# Video Studio sessions

All live in the Claude desktop sidebar section **Video Studio** and work in this folder (no worktrees).

| Role | Session title | SendMessage `to` |
|---|---|---|
| Orchestrator | Video Studio · Orchestrator | `local_1e8b6b66-c2f4-4bd7-b934-1d2893670b21` |
| Script | Video Studio · Script | `local_df2ea217-8c27-4396-9750-671977470eb0` |
| Creator | Video Studio · Creator | `local_b6687128-bf02-4449-ad95-e68edbc302df` |
| Assets | Video Studio · Assets | `local_4f4df4fc-e352-4d5d-95d7-2476b6cc506f` |
| Sound | Video Studio · Sound | `local_e9d259af-2949-466e-83cb-81f5dfdf527c` |
| QA | Video Studio · QA | `local_ec492634-706a-44e5-ac9b-93fa2b3e468b` |

## Hand-off message format (Orchestrator → role)
- **Project:** `projects/<client>/<date>-<slug>/`
- **Step:** which WORKFLOW step and what done looks like
- **Inputs:** files to read
- **Next gate:** which approval follows, so the role stops there
- Roles reply to the Orchestrator with what they made, where, and what still needs a gate.
