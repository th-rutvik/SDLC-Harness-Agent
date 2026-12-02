---
description: Show the project timeline — artifact versions, change requests, gates, baselines and sprint tags — in date order.
---

# /forge:history

**Read only.** Build the timeline from:

- `.forge/logs/events.jsonl`: state transitions and gate decisions
- the `changelog` in each `.forge/docs/**` artifact's front matter
- `.forge/changes/CR-*.md`: status and dates
- `.forge/baselines/*.json`
- `git tag --list 'sprint-*' 'v*'`

Output a table of date, kind, item and detail, newest first. For example:

```
2026-12-10 | gate     | G4 approved      | baseline G4-2026-12-10 (PRD 1.1.0, API 1.0.0, DB 1.0.0)
2026-12-09 | artifact | PRD 1.1.0        | CR-001: add guest checkout
2026-12-09 | cr       | CR-001 approved  | MINOR, +5 pts, sprint 2
```
