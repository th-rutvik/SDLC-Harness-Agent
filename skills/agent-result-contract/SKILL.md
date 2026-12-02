---
name: agent-result-contract
description: The JSON result every SprintForge specialist agent must return at the end of its work. Load before finishing any forge agent task.
user-invocable: false
---

# Agent result contract

End **every** run with exactly one fenced `json` block in the shape below. It must be the last thing in your reply. The Orchestrator parses it, checks it against a schema and rejects anything that doesn't fit. A rejected result is sent back to you with the error, at most twice.

```json
{
  "agent": "product-manager",
  "status": "done",
  "summary": "Wrote PRD 1.0.0 covering 14 functional requirements; 2 open questions remain non-blocking.",
  "artifacts": [
    { "path": ".forge/docs/PRD.md", "artifact": "PRD", "version": "1.0.0", "change": "created" }
  ],
  "questions": [],
  "assumptions": ["Single currency (USD) for the MVP."],
  "data": {}
}
```

| Field         | Rules                                                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent`       | Your agent name, without the `forge:` prefix.                                                                                                                                     |
| `status`      | `done` (finished), `blocked` (you need an answer to continue) or `failed` (you cannot finish; explain why in `summary`).                                                          |
| `summary`     | One to three sentences, factual. No marketing language.                                                                                                                           |
| `artifacts`   | Every file you created or changed. `version` is required for versioned artifacts and `null` otherwise. `change` is `created`, `updated` or `deleted`.                             |
| `questions`   | Required when `blocked`: `{ "id": "Q1", "question": "...", "options": ["A", "B"], "blocking": true }`. Each question must be specific and answerable, with options when possible. |
| `assumptions` | Every assumption you made that the user didn't confirm.                                                                                                                           |
| `data`        | Role-specific fields listed in your agent definition. Use `{}` if your agent defines none.                                                                                        |

## Rules

- Write the files first, then report them. Never report a file you didn't write.
- If you are `blocked`, write nothing partial unless your agent definition allows a draft.
- Don't paste artifact content into `summary`; the Orchestrator reads the files.

**Good:** `"status": "blocked"`, plus `"questions": [{"id":"Q1","question":"Do sellers need to manage their own inventory, or is inventory admin-only?","options":["Sellers manage","Admin only"],"blocking":true}]`

**Bad:** `"status": "done"`, with `"summary": "I wrote a PRD, but it is unclear who manages inventory, so I guessed."` The guess should be listed in `assumptions`, or the run should be `blocked`.
