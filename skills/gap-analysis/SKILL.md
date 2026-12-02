---
name: gap-analysis
description: How to find what a requirement document is missing, contradicts or leaves untestable, and turn gaps into a GAP_REPORT.md with grouped, answerable questions.
user-invocable: false
metadata:
  category: process
---

# Gap analysis

**When to use:** after requirement extraction. Also use it when reviewing a PRD before G1.

## Checklist: look for each of these

1. **Actors and roles:** who can do what? Is admin vs user vs guest stated?
2. **Auth:** sign-up, login method, password reset, session length, MFA.
3. **Data:** entities, ownership, retention, deletion, import and export.
4. **Error and edge cases:** empty states, limits, concurrency, duplicate submits.
5. **NFRs:** performance, availability, scale, accessibility, browsers and devices, localization.
6. **Compliance:** personal data (GDPR), health data (HIPAA), card data (PCI).
7. **Integrations:** payment, email, identity, analytics, plus credentials and environments.
8. **Acceptance criteria:** missing, vague ("fast", "user-friendly") or untestable.
9. **Contradictions:** two statements that can't both be true.
10. **Scope edges:** what is explicitly out of scope?

## Output: `.forge/docs/GAP_REPORT.md`

```markdown
## Summary

7 gaps: 3 blocking, 4 non-blocking.

## Blocking questions

### Auth

- **Q1** Can shoppers check out as guests? Options: Guest checkout / Account required. (Affects FR-004, FR-009)

## Non-blocking gaps (assumption if unanswered)

- **G4** No browser support stated → assume the last 2 versions of evergreen browsers.

## Contradictions

- **C1** §2 says "single vendor"; §5 mentions "vendor payouts". Clarify.
```

## Rules

- A gap is **blocking** if the answer changes the data model, auth, scope or cost. Everything else gets a stated default assumption.
- At most about 10 blocking questions, grouped by topic. Give each question 2–4 options and name the requirements it affects.

**Bad:** "Please clarify the payment requirements." This is not answerable.

**Good:** "Which payment methods are needed at launch? Options: Card only / Card + PayPal / Card + bank transfer."
