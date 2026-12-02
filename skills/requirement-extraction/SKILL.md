---
name: requirement-extraction
description: How to extract requirements from a converted requirement document into REQUIREMENTS_EXTRACT.json with stable IDs and source references. Use in intake path A.
user-invocable: false
metadata:
  category: process
---

# Requirement extraction

**When to use:** after a requirement document has been converted to Markdown, before you write the gap report.

## Output: `.forge/docs/REQUIREMENTS_EXTRACT.json`

```json
{
  "schemaVersion": 1,
  "version": "1.0.0",
  "sources": [
    {
      "file": "examples/online-store-prd.pdf",
      "converted": ".forge/docs/source/online-store-prd.md",
      "pages": 6
    }
  ],
  "actors": [{ "id": "ACT-01", "name": "Shopper", "description": "Buys products" }],
  "requirements": [
    {
      "id": "FR-001",
      "type": "functional",
      "title": "Add product to cart",
      "statement": "A shopper can add an in-stock product to their cart from the product page.",
      "actors": ["ACT-01"],
      "acceptanceCriteria": [
        "Given an in-stock product, When the shopper clicks Add to cart, Then the cart count increases by 1"
      ],
      "priorityHint": "must",
      "source": {
        "file": "online-store-prd.pdf",
        "page": 2,
        "section": "3.1 Cart",
        "quote": "Shoppers must be able to add items to a cart"
      }
    }
  ],
  "diagrams": [
    {
      "source": { "file": "...", "page": 4 },
      "description": "Checkout flow: cart → address → payment → confirmation"
    }
  ]
}
```

## Rules

- **ID prefixes:**
  - `FR-` functional
  - `NFR-` non-functional (performance, security, availability, accessibility, compliance)
  - `CON-` constraint (technology, budget, deadline, legal)
- Number IDs in document order, without gaps. Once a PRD exists, IDs never change.
- **One requirement per statement.** Split "and"-joined behaviors into separate requirements.
- Copy the acceptance criteria the document states. Don't invent them; missing criteria go in the gap report.
- `priorityHint` comes only from the document's words ("must", "should", "nice to have"). If the document doesn't say, use `null`.
- Tables: one requirement per row when the rows are features. Read diagrams and screenshots with vision, and describe them in `diagrams`.

**Good:** `FR-007` "Admin can refund an order up to its paid amount", with its source on page 5, section 4.2.

**Bad:** `FR-007` "Payments", with the statement "Handle payments, refunds and invoices". That is three requirements, and none of them can be tested.
