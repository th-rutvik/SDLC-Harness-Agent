---
name: express-testing
description: Testing patterns for the express pack — Vitest unit tests for services, supertest for routes, Testcontainers for database integration, and coverage on changed files. Use for backend tests.
---

# Express testing (express pack)

| Layer       | Tool                                  | What                                                  |
| ----------- | ------------------------------------- | ----------------------------------------------------- |
| Unit        | Vitest                                | Services and pure functions, with the repo faked      |
| Route       | supertest on `createApp(config)`      | Status codes, problem+json, validation, auth, headers |
| Integration | Vitest + `@testcontainers/postgresql` | Repo and migrations against a real Postgres in Docker |
| Contract    | Schemathesis (run by QA)              | API vs `API_CONTRACT.yaml`                            |

## Rules

- Build the app with `createApp(loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }))`. Never call `listen` in tests.
- Name each test after its acceptance criterion: `it('IT-ORD-02 returns 422 when stock is insufficient', ...)`.
- Integration tests start one container per test file (`beforeAll`), run the migrations, and use synthetic seed data. When Docker isn't available, skip them with a clear message, and never fake them.
- Coverage on changed files is at least 80%: `vitest run --coverage`.

**Bad:** mocking Express `req` and `res` objects by hand to test a route. Use supertest instead.
