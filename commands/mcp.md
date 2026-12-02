---
description: Recommend, configure and health-check the MCP servers, CLIs and stack packs each agent needs; write .mcp.json (secrets via env vars only) and .forge/toolchain.json.
---

# /forge:mcp

1. Load the `forge:forge-workflow` skill. Read the PRD, `TECH_STACK.md` and `intake.json` (integrations).
2. **Recommend** MCP servers, with a one-line reason for each and the agents that use it. Start from `${CLAUDE_PLUGIN_ROOT}/.mcp.json.example`. Before adding any server that isn't in that file, **check that it exists and find its current install command and config**, and say that you checked.
3. **Select** the stack packs (`stack-packs/<pack>/pack.yaml`) and their skills. Copy each pack's `skills/` into the target project's `.claude/skills/`.
4. **Write `.mcp.json`.** Use env-var placeholders only (`"${GITHUB_TOKEN}"`). Never write secret values, and make sure `.mcp.json` is git-ignored if it holds anything private. Add each env-var name to `.env.example`.
5. **Write `.forge/toolchain.json`:**
   ```json
   { "mcpServers": [], "clis": [], "packs": [], "skills": [], "checkedAt": "<ISO>" }
   ```
6. **Health check** each server and CLI. Run `<cli> --version`, and check that each MCP server is listed and connected. Report a table of name, status (ready / missing / misconfigured) and how to fix it.
7. If a Figma file exists, record it as the visual source of truth. Otherwise, note that the ui-ux-designer will produce wireframes.
