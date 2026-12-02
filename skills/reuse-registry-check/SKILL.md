---
name: reuse-registry-check
description: How to find existing components, hooks, services and utils before writing new code, and how to flag duplication in review. Use before implementing a ticket and during PR review.
user-invocable: false
metadata:
  category: quality
---

# Reuse registry check

**When to use:** developers, before writing a new component, hook, service or utility. Reviewers, on every PR.

## Steps

1. Read `.forge/REUSE_REGISTRY.md`. Entries look like `- **useCart** (\`apps/web/src/hooks/useCart.ts\`): cart state + totals. Example: …`
2. Search the codebase by **behavior**, not just by name: `grep -ri "format.*price\|currency" src/`. Look for similar function signatures and JSX structure.
3. Run `npx --yes jscpd --min-lines 5 --reporters console <changed dirs>` for copy-paste.
4. Decide:
   - **Reuse** as it is.
   - **Extend** it with a backward-compatible option.
   - **Write new** only with a one-line reason ("existing `formatPrice` is locale-fixed to en-US").

## Rules

- Developers list what they reused and what new reusable code they created in their result `data` (`reused`, `newReusable`). The tech-writer adds the new code to the registry after merge.
- Reviewers: duplicating something already in the registry is a **major** finding.
- Shared code across apps goes in `packages/*` in a monorepo, never copied between apps.

**Bad:** a second `Button` component in `features/checkout/` with the same props as `packages/ui/Button`.
