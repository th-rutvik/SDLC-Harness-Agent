# Review rules: express pack

Add these to `forge:pr-review-checklist` for backend PRs on this pack.

- [ ] Request input is parsed with a Zod schema named after its `operationId`, before it is used.
- [ ] No `process.env` reads outside `src/config.ts`.
- [ ] Routes are thin. Business rules live in `*.service.ts`, data access in `*.repo.ts`.
- [ ] Modules import other modules only through their `index.ts` (dependency-cruiser passes).
- [ ] Expected errors throw `HttpError`. No `res.status(500)` written by hand, and no stack traces in responses.
- [ ] Protected routes have auth middleware, and services check ownership.
- [ ] `req.log` is used for logging. No `console.log`, and no PII or secrets in logs.
- [ ] New environment variables are added to `.env.example` and to the `loadConfig` schema.
- [ ] Each route has supertest tests: happy path, validation (400), auth (401/403) and not found (404).
- [ ] SQL is parameterized or goes through the ORM. No string-built queries.
