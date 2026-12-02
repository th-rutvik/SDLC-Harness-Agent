---
description: Compare two versions of a SprintForge artifact side by side, including Mermaid diagram changes.
argument-hint: '<artifact> <v1> <v2>'
---

# /forge:diff

Arguments: `$ARGUMENTS`, for example `PRD 1.0.0 1.2.0` or `API_CONTRACT 1.1.0 2.0.0`.

1. Find the artifact's file under `.forge/docs/`.
2. Find the commits where its front matter had `version: <v1>` and `version: <v2>`. Use `git log -p --follow -- <file>` and match the version line.
3. Show:
   - The changelog entries between the two versions, and the CRs they reference.
   - A unified diff (`git diff <c1> <c2> -- <file>`), summarized by section for long files.
   - For `API_CONTRACT.yaml`, the breaking and non-breaking changes. Use `oasdiff` when it is installed; otherwise describe them by hand.
   - For changed Mermaid blocks, show the old and new diagrams next to each other.

(From build-plan Phase 7, the artifact store answers this directly. The dashboard shows rendered diffs.)
