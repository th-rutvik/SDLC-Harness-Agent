---
description: Generate the sprint demo — recorded Playwright video/GIF, screenshots, how to run, acceptance status per story and preview URL.
argument-hint: '[n]'
---

# /forge:demo

Arguments: `$ARGUMENTS` (the sprint number; defaults to the current sprint).

1. Load the `forge:forge-workflow` skill.
2. Start `forge:qa-engineer` to record the demo. Run the sprint's E2E journeys with `video: 'on'`, and save the media under `.forge/sprints/sprint-N/demo/`.
3. Start `forge:product-manager` (`demo-acceptance`) with the media, the QA report and the tickets.
4. Write `.forge/sprints/sprint-N/demo.md` from `templates/demo.template.md`:
   - the sprint goal
   - what was built, per story
   - the acceptance status per story
   - media links, how to run it locally, and the preview URL
   - the baseline (artifact versions)
