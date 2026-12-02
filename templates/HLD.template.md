---
artifact: HLD
version: 1.0.0
status: draft
updated: YYYY-MM-DD
changelog:
  - version: 1.0.0
    date: YYYY-MM-DD
    summary: Initial high-level design.
    cr: null
---

# High-level design

Built against: PRD <x.y.z>, TECH_STACK <x.y.z>.

## 1. System context (C4 level 1)

```mermaid
flowchart LR
  user([User]) -->|HTTPS| system[System]
```

## 2. Containers (C4 level 2)

```mermaid
flowchart LR
```

| Container | Technology | Responsibility | Owns data |
| --------- | ---------- | -------------- | --------- |

## 3. Deployment view (local and preview)

```mermaid
flowchart TB
```

## 4. Modules and boundaries

| Module | Responsibility | Depends on | LLD |
| ------ | -------------- | ---------- | --- |

## 5. Cross-cutting concerns

- **Authentication and authorization:**
- **Validation and errors:**
- **Logging and observability** (structured logs, OpenTelemetry, error tracking):
- **Caching:**
- **Security** (see THREAT_MODEL.md):
- **Configuration and secrets:**

## 6. Key flows

See `SEQUENCE/*.md` and `USER_FLOWS.md`.

## 7. Decisions

ADR-0001 …
