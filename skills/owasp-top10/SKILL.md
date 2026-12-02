---
name: owasp-top10
description: OWASP Top 10 (2021) review checklist with what to look for in code and which scanner catches it. Use in security review, PR review of security-sensitive code, and NFR.md.
user-invocable: false
metadata:
  category: quality
---

# OWASP Top 10 review

**When to use:** security-reviewer on every release and on security-sensitive PRs. The architect copies this into `NFR.md` as a checklist.

| ID  | Risk                            | Look for in code                                                                         | Tooling                       |
| --- | ------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------- |
| A01 | Broken access control           | Missing ownership or role checks; IDs trusted from the client; CORS `*` with credentials | Semgrep, tests                |
| A02 | Cryptographic failures          | Plain-text secrets; weak hashing (use argon2 or bcrypt); HTTP; secrets in logs           | gitleaks, Semgrep             |
| A03 | Injection                       | SQL, HTML or shell built from strings; `eval`; unsafe `dangerouslySetInnerHTML`          | Semgrep, Schemathesis         |
| A04 | Insecure design                 | No rate limits on auth; business rules enforced only in the UI                           | Threat model                  |
| A05 | Security misconfiguration       | Debug on; verbose errors; missing security headers (CSP, HSTS); default credentials      | ZAP baseline, Trivy           |
| A06 | Vulnerable components           | Outdated dependencies with high or critical CVEs                                         | osv-scanner, npm audit, Trivy |
| A07 | Auth failures                   | No lockout or rate limit; weak session handling; JWT without expiry; no MFA for admins   | Tests, review                 |
| A08 | Integrity failures              | Unsigned updates; untrusted deserialization; CI pulling unpinned actions                 | Semgrep, review               |
| A09 | Logging and monitoring failures | No audit log for sensitive actions; PII or secrets in logs                               | Review                        |
| A10 | SSRF                            | Server fetching user-supplied URLs without an allowlist                                  | Semgrep, review               |

## Rules

- Report each finding with its ID (`A01`), file and line, severity, and a concrete fix.
- Release thresholds: **0 high or critical findings, 0 secrets** (brief §16).
- Never paste a secret value into a report.
