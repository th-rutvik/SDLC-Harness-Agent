---
name: graphql-design
description: GraphQL SDL design rules — schema-first contract, naming, nullability, pagination (connections), errors, N+1 avoidance, query limits and evolution. Use only when GraphQL is the chosen API style.
user-invocable: false
metadata:
  category: design
---

# GraphQL design

**When to use:** when the architect chooses GraphQL in an ADR. The binding contract is then `schema.graphql` (SDL) instead of OpenAPI.

## Rules

- **Schema-first:** the SDL is versioned like the API contract. Generate the code types from it.
- **Naming:** types are PascalCase, fields camelCase, enum values UPPER_SNAKE. Mutations are verbs (`createOrder`), each with one `input` argument and a payload type.
- **Nullability:** make fields non-null (`!`) only when they can never fail independently. Lists are `[Item!]!`.
- **Pagination:** Relay-style connections (`first/after`, `edges { node }`, `pageInfo`).
- **Errors:** expected business errors go in the payload union (`CreateOrderPayload = OrderCreated | InsufficientStock`). Reserve top-level `errors` for unexpected failures.
- **Performance:** a DataLoader for every resolver that loads related data (no N+1). Limit query depth and complexity, and persist queries in production.
- **AuthZ:** check permissions in the resolver or service layer, not only at the gateway.
- **Evolution:** add fields and deprecate with `@deprecated(reason:)`. Never remove a field without a MAJOR bump and an approved CR. Check breaking changes with `graphql-inspector`.

**Bad:** `orders: [Order]` (nullable everything, no pagination) on a top-level query.
