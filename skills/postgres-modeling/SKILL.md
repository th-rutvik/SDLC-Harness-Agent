---
name: postgres-modeling
description: PostgreSQL schema modeling rules — types, keys, constraints, indexes justified by queries, multi-tenancy, soft delete and PII tagging. Use when the chosen database is PostgreSQL (or MySQL with adjustments).
user-invocable: false
metadata:
  category: design
---

# PostgreSQL modeling

**When to use:** designing `ERD.md` and `DB_SCHEMA.md` for a relational database.

## Rules

- **Keys:** `id uuid primary key default gen_random_uuid()` (or `bigint generated always as identity` for internal tables). Never expose sequential IDs in public URLs.
- **Timestamps:** `created_at timestamptz not null default now()` and `updated_at timestamptz not null`. Always use `timestamptz`.
- **Money:** `numeric(12,2)`, or integer minor units plus a currency column. **Never `float`.**
- **Text:** `text` with a `check (char_length(x) <= n)`, rather than `varchar(n)`. Use `citext` or a lower-case unique index for emails.
- **Enums:** prefer a lookup table, or a `check` constraint. Postgres enums are hard to change.
- **Constraints:** `not null` by default; foreign keys with an explicit `on delete` behavior; `unique` for business keys; `check` for invariants (`quantity > 0`).
- **Indexes:**
  - one per real query pattern, and write the query next to it in `DB_SCHEMA.md`
  - an index on every foreign key
  - composite indexes ordered by equality columns first, then the range column
  - partial indexes for soft-delete filters
- **Multi-tenancy:** a `tenant_id` on every tenant-owned table, first in composite indexes. Consider row-level security.
- **Soft delete:** `deleted_at timestamptz null`, only where the PRD needs restore or audit.
- **PII:** tag the columns in `DB_SCHEMA.md` (`pii: email`), and state retention and erasure for each.
- **Search and vector:** use `pg_trgm` or full-text search before adding a search service, and `pgvector` before a separate vector database.

**Bad:** `orders.total float`, with no index on `orders.user_id` and a `status varchar(255)` with no check constraint.
