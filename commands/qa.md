---
description: Run QA for sprint n — test plan, E2E, visual, accessibility, contract and performance checks on the preview environment — and file bug tickets.
argument-hint: '[n]'
---

# /forge:qa

Arguments: `$ARGUMENTS` (the sprint number; defaults to the current sprint).

1. Load the `forge:forge-workflow` skill.
2. Check that a preview environment is reachable. If it isn't, start `forge:devops-engineer` in `environments` mode.
3. Start `forge:qa-engineer`. Its inputs:
   - the sprint's tickets and their acceptance criteria
   - `API_CONTRACT.yaml`, the UI spec and Figma map, and `NFR.md`
   - the thresholds in `.forge/config.json`
   - `templates/qa-report.template.md`
4. Check the result: `test-plan.md` and `qa-report.md` exist, every failure has a bug ticket, and every test in `data.tests` names the requirements it verifies.
5. Report the open P0 and P1 bugs. They must be fixed within the sprint before DEMO.
