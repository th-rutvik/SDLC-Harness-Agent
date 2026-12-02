---
name: threat-modeling-stride
description: How to build and review a STRIDE threat model per trust boundary with mitigations mapped to code and tests. Use in ARCHITECTURE and security review.
user-invocable: false
metadata:
  category: design
---

# STRIDE threat modeling

**When to use:** writing `THREAT_MODEL.md` (architect), and checking it against the code (security-reviewer).

## Steps

1. **Draw the data flow:** actors, processes, data stores, and **trust boundaries** (browser ↔ API, API ↔ DB, API ↔ third parties).
2. **For each element that crosses a boundary**, consider every STRIDE category:

| Threat                     | Property broken | Typical mitigation                                   |
| -------------------------- | --------------- | ---------------------------------------------------- |
| **S**poofing               | Authentication  | Strong auth, MFA for admins, signed tokens           |
| **T**ampering              | Integrity       | Input validation, signed payloads, DB constraints    |
| **R**epudiation            | Non-repudiation | Audit log of who did what and when                   |
| **I**nformation disclosure | Confidentiality | Authorization checks, encryption, no secrets in logs |
| **D**enial of service      | Availability    | Rate limits, pagination, timeouts, quotas            |
| **E**levation of privilege | Authorization   | Role checks on the server, least privilege           |

3. **Record each threat** as `TH-NN`, with: element, category, scenario, likelihood, impact, mitigation, and **verification** (the test ID or scanner rule that proves it).

## Rules

- Each mitigation names where it lives in the code, once the code exists, and how it is tested.
- Each high or critical threat must have a test or a check before release.

**Good:** `TH-03` | API `/orders/{id}` | Information disclosure | A user reads another user's order by guessing IDs | L: high, I: high | Ownership check in the order service | E2E test `E2E-ORD-07`.

**Bad:** "Use HTTPS everywhere." That is real, but it isn't a threat with a verification.
