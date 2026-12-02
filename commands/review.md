---
description: Run an independent code review on a PR or branch with the code-reviewer agent (fresh context) and save the report.
argument-hint: '[pr-number | branch]'
---

# /forge:review

Arguments: `$ARGUMENTS`. With no argument, review the current branch against the default branch.

1. Load the `forge:forge-workflow` skill.
2. **Collect the review inputs:**
   - the diff (`git diff <base>...<branch>`, or the PR diff through the GitHub MCP or `gh pr diff`)
   - the ticket, found from the branch name `feat/<ID>-…`
   - `CODING_STANDARDS.md`, `API_CONTRACT.yaml` and `REUSE_REGISTRY.md`
   - the pack's `review-rules.md`
3. **Start `forge:code-reviewer`** with only those inputs. Never include your own reasoning or the author's.
4. **Save the result** as `.forge/sprints/sprint-N/reviews/<TICKET>.md`, using `templates/pr-review.template.md`. If the review ran on a PR and the GitHub MCP is configured, offer to post the findings as PR comments.
5. **Update the ticket:**
   - **approved:** status `dev_tested`, ready to merge
   - **changes_requested:** status `changes_requested`

   Add a history entry either way.
