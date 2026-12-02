---
description: Start a SprintForge project — intake, then document analysis (path A) or discovery (path B), ending with PRD 1.0.0 at gate G1.
argument-hint: '[--doc <path|url>] [--idea "<text>"] [--existing <repo>] [--mode supervised|checkpoint|autopilot] [--intake <file.json>] [--yes]'
---

# /forge:start

Arguments: `$ARGUMENTS`

1. **Load the `forge:forge-workflow` skill** with the Skill tool, and follow it for everything below.
2. **Check state.** If `.forge/state.json` exists and its state is not `INTAKE`, stop. Tell the user to run `/forge:resume`, or to remove `.forge/` to start over.
3. **Initialize.**
   - If the folder is not a git repository, run `git init`.
   - Create the `.forge/` tree from the forge-workflow skill.
   - Copy `${CLAUDE_PLUGIN_ROOT}/templates/config.default.json` to `.forge/config.json`.
   - Write `state.json` with state `INTAKE`.
4. **Intake (§3).** Prefill answers from the arguments:
   - `--doc` → input type `document`
   - `--idea` → input type `idea`, with the summary
   - `--existing` → project type `existing`
   - `--mode` → delivery mode
   - `--intake <file>` → read every answer from that JSON file

   For each answer still missing:
   - **Interactive:** ask with AskUserQuestion, in short groups and multiple choice where possible:
     1. What do you want to build? (a one-line summary)
     2. Do you have a requirement document (give the path or URL) or only an idea?
     3. New project or existing codebase?
     4. Delivery mode: supervised (default), checkpoint or autopilot
     5. Constraints: deadline or number of sprints, sprint capacity, stack preferences, hosting and budget, compliance, AI cost budget
     6. Integrations: Figma, Jira/Linear, GitHub/GitLab, an existing database, Slack, Confluence/Notion
   - **Headless or `--yes`** (nobody to ask): use the defaults from `templates/intake.example.json`, and log each one in `.forge/ASSUMPTIONS.md`.

   Write `.forge/intake.json` following `templates/intake.example.json`, then commit (`forge(INTAKE): intake recorded`).

5. **Existing codebase:** go to `CODEBASE_ANALYSIS` and start `forge:codebase-analyst`. Its output is used by every later phase.
6. **Go to `DISCOVERY`.**
   - **Path A (document):**
     1. Start `forge:document-analyst` with the document path(s).
     2. If it returns blocking questions, ask the user (or record assumptions when headless).
     3. Start `forge:product-manager` in `prd` mode, with the extract, the gap report, the answers and `templates/PRD.template.md`.
   - **Path B (idea):**
     1. Start `forge:product-manager` in `discovery` mode.
     2. Relay its questions to the user and send back the answers. Repeat until it writes the PRD (usually three rounds).
     3. When headless, answer the questions with reasonable assumptions and log them.
7. **Check the result.** `.forge/docs/PRD.md` must exist, with front matter `artifact: PRD`, `version: 1.0.0`, `status: draft`, and a Version history section.
8. **Go to `PRD_REVIEW`** (gate G1). Show the gate summary using `forge:gate-summary`.
   - **Supervised or checkpoint:** ask Approve / Request changes.
   - **Autopilot, or headless with `--yes`:** record G1 as auto-approved in `events.jsonl`, freeze the baseline, and stop with a status. The next command is `/forge:resume`.
9. **Finish with a short status:** the state, the files written, the open assumptions, and the next step.
