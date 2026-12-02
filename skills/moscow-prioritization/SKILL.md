---
name: moscow-prioritization
description: How to prioritize requirements with MoSCoW (Must, Should, Could, Won't) and derive the MVP. Use when writing the PRD and re-planning after change requests.
user-invocable: false
metadata:
  category: process
---

# MoSCoW prioritization

**When to use:** to set a priority on every FR in the PRD, and again when a CR changes the scope.

| Priority              | Meaning                              | Test                                                  |
| --------------------- | ------------------------------------ | ----------------------------------------------------- |
| **Must**              | The MVP fails without it             | "Would we delay launch for this?" Yes.                |
| **Should**            | Important, but there is a workaround | Painful to leave out, but it can ship the next sprint |
| **Could**             | Nice to have                         | It would be dropped first if time runs short          |
| **Won't (this time)** | Explicitly out of scope              | Stated, so nobody builds it by accident               |

## Rules

- The MVP is the Must items only. Aim for **Must ≤ about 60%** of the estimated effort, so there is buffer for discovery and bugs.
- Security, privacy and legal requirements are Must, even if they are invisible to users.
- A Must FR can't depend on a Should or Could FR. If it does, promote that dependency.
- Use the user's words when the document states a priority. When you infer one, record it in `assumptions`.
- In the PRD, Priority maps to tickets as: Must → P0, Should → P1, Could → P2.

**Good:** "FR-012 Export orders to CSV: Could. Admins can copy from the table for now (workaround)."

**Bad:** marking 18 of 20 FRs as Must. That isn't prioritizing; ask the user which ones are truly launch-blocking.
