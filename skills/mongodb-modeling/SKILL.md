---
name: mongodb-modeling
description: MongoDB document modeling rules — embed vs reference, schema validation, indexes for access patterns, and bounded arrays. Use when the chosen database is MongoDB or another document store.
user-invocable: false
metadata:
  category: design
---

# MongoDB modeling

**When to use:** designing collections for a document database.

## Start from access patterns

List every read and write pattern from the stories, with how often it happens, _before_ you design collections. Model for the hot paths.

## Embed or reference

| Embed when                           | Reference when                          |
| ------------------------------------ | --------------------------------------- |
| Read together almost always          | Read independently                      |
| One-to-few, bounded (≤ ~100)         | One-to-many, unbounded, or many-to-many |
| Owned by the parent (lifecycle tied) | Shared by several parents               |
| Rarely updated independently         | Updated often on its own                |

## Rules

- **Never use an unbounded array** (comments, events). Use a separate collection, or the bucket pattern.
- **Validation:** a `$jsonSchema` validator on every collection, with `validationLevel: "strict"`. Mirror it in Zod or Mongoose in the app.
- **Indexes:** compound indexes follow ESR order (Equality, Sort, Range). Use TTL indexes for expiring data and unique indexes for business keys.
- **Duplicated (denormalized) fields:** list each one, its source of truth and how it stays in sync.
- **Transactions:** if many stories need cross-document transactions, recommend a relational database instead, and record that in an ADR.
- Document size stays well under 16 MB. Plan for growth.

**Bad:** embedding every order inside the user document. The array is unbounded, and every order update rewrites the user.
