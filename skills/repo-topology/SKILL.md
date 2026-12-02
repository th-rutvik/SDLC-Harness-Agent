---
name: repo-topology
description: How to recommend repository setup (single repo, monorepo, several repos, hybrid) and application architecture (modular monolith, microservices, micro-frontends, serverless) with costs and an ADR. Use in STACK_PROPOSAL.
user-invocable: false
metadata:
  category: design
---

# Repository and architecture topology

**When to use:** alongside stack selection, before G2. Record the choice in its own ADR.

## Repository setup

| Option                                 | Recommend when                                                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single repo, single app                | Prototype, one deployable                                                                                                                                         |
| **Monorepo** (pnpm + Turborepo, or Nx) | **The default.** Shared types and contracts, one CI, atomic FE+BE changes. Layout: `apps/web`, `apps/api`, `packages/contracts`, `packages/ui`, `packages/config` |
| Several repos                          | Separate teams or owners, separate release cycles, or the client requires it. The contract is published as a versioned package (`@org/contracts`)                 |
| Hybrid                                 | A monorepo per domain, plus a shared contracts repo                                                                                                               |

## Application architecture

| Option               | Recommend when                                                                     | Cost to state in the ADR                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Modular monolith** | **The default for MVPs.** Enforce boundaries with dependency-cruiser               | Low. Easy to split later                                                                                     |
| Microservices        | Several independent domains, scaling or deploys, several teams                     | Ops overhead, network latency, eventual consistency, contract tests, distributed tracing, one DB per service |
| Micro-frontends      | Several teams own separate UI areas, need independent UI deploys or mix frameworks | Shell + remotes (Module Federation or single-spa), a shared design system, version skew                      |
| Serverless           | Spiky or event-driven load, a small ops team                                       | Cold starts, IaC required, harder local development                                                          |

## Guardrail

For a small MVP (≤ ~2 teams, ≤ ~10 sprints, one domain), **warn against** microservices and micro-frontends. If they are still chosen, the ADR must cover all four costs: ops, latency, consistency and testing.

## Output

A section in `TECH_STACK.md`, plus `ADR-000N-repo-and-architecture.md`. Each ticket then carries `repo` and `service`. CI is one pipeline per deployable.
