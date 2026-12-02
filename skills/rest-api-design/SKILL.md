---
name: rest-api-design
description: REST + OpenAPI 3.1 design rules for the binding API contract — resources, operationIds, errors (RFC 9457), pagination, validation, versioning and breaking-change policy. Use when writing or implementing API_CONTRACT.yaml.
user-invocable: false
metadata:
  category: design
---

# REST API design (OpenAPI 3.1)

**When to use:** the architect writing `API_CONTRACT.yaml`, developers implementing it, and reviewers checking it.

## Rules

- **Resources** are plural nouns: `/orders`, `/orders/{orderId}/items`. Use HTTP verbs correctly. No verbs in paths, except for real actions (`POST /orders/{id}:cancel`).
- **Every operation** has a unique `operationId` (`createOrder`), a summary, tags, a request schema, every response code, and `security`.
- **Schemas** live in `components/schemas`, reused through `$ref`. Mark `required` explicitly. Set `additionalProperties: false` on requests.
- **Errors:** `application/problem+json` (RFC 9457) with `type`, `title`, `status`, `detail`, and `errors[]` for field errors. Use 400 for validation, 401 for unauthenticated, 403 for forbidden, 404 for not found (also for "not yours"), 409 for conflicts and 422 for business-rule errors.
- **Pagination:** cursor-based (`?cursor=&limit=`, max 100), returning `{ data, nextCursor }`.
- **Filtering and sorting:** explicit query parameters (`?status=paid&sort=-createdAt`).
- **IDs** are opaque strings (UUID). Times are ISO 8601 UTC. Money is a decimal string or integer minor units, plus currency.
- **Idempotency:** creates that charge money or send things accept an `Idempotency-Key` header.
- **Versioning:** the contract follows semver. A breaking change means a MAJOR bump, an approved CR, and oasdiff showing the break. Within MAJOR v1, changes are additive only.

## What counts as breaking

- removing or renaming a field or endpoint
- making an optional field required
- narrowing a type or enum
- changing a status code or auth requirement

**Good:** `POST /orders` → `201` with a `Location` header; `422` problem+json when stock is insufficient.

**Bad:** `POST /getOrders`, returning `200 {"success": false, "msg": "error"}`.
