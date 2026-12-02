---
name: express-api-patterns
description: Express 5 + TypeScript patterns for SprintForge APIs — module layout, Zod validation at the edge, problem+json errors, auth middleware, config and logging. Use when implementing or reviewing backend tickets on the express pack.
---

# Express API patterns (express pack)

## Module layout (modular monolith)

```
src/
  app.ts                 createApp(config): middleware, routers, 404, problemHandler
  server.ts              listen + graceful shutdown
  config.ts              Zod-validated env
  lib/                   cross-cutting code (http-error, auth, db, logger); never imports modules
  modules/<name>/
    index.ts             the module's public API (the only thing other modules may import)
    <name>.routes.ts     HTTP only: parse, call the service, send
    <name>.service.ts    business rules; no req/res
    <name>.repo.ts       data access
    <name>.schemas.ts    Zod schemas that mirror API_CONTRACT.yaml
    *.test.ts
```

## Rules

- **Validate at the edge:** `const body = CreateOrderBody.parse(req.body)`. The `problemHandler` turns a ZodError into a 400 problem+json. Express 5 forwards rejected async handlers to the error handler, so no try/catch wrappers are needed.
- **Throw `HttpError`** for expected failures (`throw new HttpError(422, 'Insufficient stock')`). Return 404 for resources that exist but belong to someone else.
- **Routes stay thin.** Business rules live in services, which can be unit-tested without HTTP.
- **Authorization** runs in middleware (`requireRole('admin')`), _and_ ownership checks run in the service.
- **Config** comes only from `loadConfig()`. Never read `process.env` elsewhere.
- **Logging:** use `req.log` (pino-http). Never log bodies that contain PII or secrets.
- **Contract:** response shapes match `API_CONTRACT.yaml`. The Zod schemas are named after the `operationId` (`CreateOrderBody`, `CreateOrderResponse`).

**Bad:** a route handler that queries the database, applies discounts and formats the response in 80 lines. Split it into repo, service and route.
