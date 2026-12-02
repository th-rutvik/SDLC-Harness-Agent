---
name: c4-modeling
description: How to draw C4 context, container and deployment views in Mermaid for HLD.md and the as-is overview. Use when writing architecture docs.
user-invocable: false
metadata:
  category: design
---

# C4 modeling (Mermaid)

**When to use:** writing `HLD.md` (context, container and deployment) or `as-is/OVERVIEW.md`.

## Levels

1. **Context:** the system as one box, plus the people and external systems it talks to.
2. **Container:** each deployable or data store (web app, API, worker, database, cache, queue), with technology and protocols.
3. **Component:** only in `LLD/<module>.md`, for complex modules.
4. **Deployment:** where containers run in local and preview environments.

## Example (container view)

```mermaid
flowchart LR
  shopper([Shopper]) -->|HTTPS| web[Web app<br/>React + Vite]
  web -->|REST/JSON| api[API<br/>Express]
  api -->|SQL| db[(PostgreSQL)]
  api -->|SMTP| mail[[Email provider]]
```

## Rules

- Every arrow is labeled with its protocol or purpose. Every box names its technology.
- External systems use a distinct shape (`[[ ]]`), and data stores use `[( )]`.
- Keep each diagram to about 12 boxes or fewer. Split it if it gets bigger.
- Use Mermaid `flowchart` for C4. The dashboard renders it to SVG with mermaid-cli. Structurizr is optional.

**Bad:** a single diagram mixing classes, tables and servers. That mixes levels; split it.
