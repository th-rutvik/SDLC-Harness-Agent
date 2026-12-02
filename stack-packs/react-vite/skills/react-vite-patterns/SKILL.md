---
name: react-vite-patterns
description: React 19 + Vite + TypeScript patterns for SprintForge web apps — feature folders, generated API hooks (orval + TanStack Query), state placement, forms, accessibility and the loading/empty/error contract. Use when implementing or reviewing frontend tickets on the react-vite pack.
---

# React + Vite patterns (react-vite pack)

## Layout

```
src/
  app/              App shell, providers, routing
  features/<name>/  index.ts (public API), components, hooks, tests — one folder per feature
  components/       shared presentational components (never import features)
  lib/              cross-cutting helpers (query client, formatters)
  api/generated/    orval output — never edit by hand
  test/setup.ts
```

## Rules

- **API:** run `pnpm api:generate` (orval) after every contract bump. Use the generated hooks (`useListOrders()`) and types. While building in parallel, use the generated MSW handlers (`*.msw.ts`). In integration mode, switch to the real API through the Vite `/api` proxy.
- **State placement:**
  - server data → TanStack Query
  - URL state (filters, page) → the router or search params
  - small shared UI state → Zustand
  - local UI state → `useState`

  Never copy server data into a store.

- **Every data view renders loading, empty and error** (see `components/StatusMessage`).
- **Forms:** use react-hook-form with a Zod resolver when a form has more than 2 fields. Show validation errors next to the field and announce them.
- **Props** are `Readonly<…>`. Components stay small, under about 150 lines. Extract hooks for logic.
- **Styling:** use design tokens from `ui/TOKENS.json`. Never hard-code colors or spacing.
- **Accessibility:** follow `forge:accessibility-wcag`. Tests query by role.
- **Routing:** the architect picks the router in an ADR (TanStack Router is preferred for type-safe routes).

**Bad:** `fetch('/api/orders').then(r => r.json()).then(setOrders)` inside `useEffect`, with no types, no loading or error state, and drift from the contract.
