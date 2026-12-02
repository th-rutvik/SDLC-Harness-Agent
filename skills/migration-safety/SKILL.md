---
name: migration-safety
description: Rules for safe, forward-only schema migrations with rollback scripts and expand–migrate–contract for destructive changes. Use whenever a migration is written or reviewed.
user-invocable: false
metadata:
  category: design
---

# Migration safety

**When to use:** writing or reviewing any schema migration, including the DB parts of change requests.

## Rules

- **Forward-only:** never edit a migration that has been applied. Write a new one.
- **Rollback:** write a down script wherever the tool supports it (Prisma: a documented manual SQL down; Drizzle and Flyway: undo scripts). Test that down works on the dev database.
- **One concern per migration**, named `NNNN_<verb>_<thing>` (for example, `0007_add_orders_discount_code`).
- **No data loss in one step.** Destructive changes use **expand → migrate → contract** across at least two releases:
  1. **Expand:** add the new column or table (nullable or with a default). The code writes to both.
  2. **Migrate:** backfill in batches. The code reads from the new one.
  3. **Contract:** drop the old column in a later release, once nothing reads it.
- **Locking:** create indexes on big tables `concurrently` (Postgres). Avoid `alter type` rewrites at peak.
- **Defaults:** when adding a `not null` column to an existing table, add a default or a backfill first.
- **Seeds** are synthetic and repeatable. Never use production data.

## Review checklist

- Does it run on an empty DB and on a seeded DB?
- Does the down script restore the previous schema?
- Is anything dropped or renamed? If so, is it expand/contract?
- Do new queries have indexes?

**Bad:** `ALTER TABLE orders RENAME COLUMN price TO unit_price;` in one release. Running code breaks, and rollback loses writes.
