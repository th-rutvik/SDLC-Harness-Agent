---
name: performance-budget
description: How to set and check performance budgets — Lighthouse CI for the web, k6 for APIs, bundle-size limits — tied to NFR.md. Use in architecture (setting budgets) and QA (checking them).
user-invocable: false
metadata:
  category: quality
---

# Performance budget

**When to use:** the architect sets budgets in `NFR.md`. QA checks them every sprint, and release runs the k6 smoke test.

## Default budgets (override in NFR.md and .forge/config.json)

| Check                        | Tool                        | Default                                        |
| ---------------------------- | --------------------------- | ---------------------------------------------- |
| Lighthouse performance score | Lighthouse CI (`@lhci/cli`) | ≥ 85 on key pages                              |
| LCP, CLS, INP                | Lighthouse or web-vitals    | LCP < 2.5 s, CLS < 0.1, INP < 200 ms           |
| Initial JS (gzip)            | Bundle analyzer             | < 200 KB per route                             |
| API latency                  | k6                          | p95 < 300 ms at the NFR's RPS, error rate < 1% |

## Rules

- Measure on the **preview** environment with seeded synthetic data, not on a dev server.
- Lighthouse runs at least 3 times per URL, and the median counts.
- k6 scripts live in `tests/perf/`, with `thresholds` that encode the NFR so the run fails on its own.
- A regression of more than 10% from the last sprint is a P1 bug, even if it is still under budget.

**Bad:** a single Lighthouse run against `vite dev` on a laptop, reported as "Performance: good".
