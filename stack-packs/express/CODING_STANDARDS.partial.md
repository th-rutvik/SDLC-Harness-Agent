## Backend: Express 5 + TypeScript (express pack)

- **Runtime:** Node.js ≥ 24, ESM (`"type": "module"`), TypeScript strict (`~6.0`).
- **Layout:** `src/modules/<name>/{index,routes,service,repo,schemas}.ts`. `src/lib/` holds cross-cutting code and never imports modules.
- **Validation:** Zod at every boundary (HTTP, env, queues). Schemas mirror `API_CONTRACT.yaml` and are named after the `operationId`.
- **Errors:** RFC 9457 `application/problem+json` through `HttpError` and `problemHandler`. Use 404 for resources the caller doesn't own.
- **Security:** `helmet()`, a 100 KB JSON body limit, `x-powered-by` disabled, auth middleware plus service-level ownership checks.
- **Config:** only through `loadConfig()`, which fails fast on invalid env. Every variable is documented in `.env.example`.
- **Logging:** pino and pino-http, structured JSON, through `req.log`. No PII or secrets.
- **Tests:** Vitest. supertest for routes. Testcontainers for database integration. At least 80% coverage on changed files.
- **Quality gates:** ESLint with sonarjs (cognitive ≤ 15, cyclomatic ≤ 10, files ≤ 300 lines), and dependency-cruiser with 0 violations.
