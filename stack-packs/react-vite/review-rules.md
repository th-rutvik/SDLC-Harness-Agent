# Review rules: react-vite pack

Add these to `forge:pr-review-checklist` for frontend PRs on this pack.

- [ ] API calls go through the orval-generated hooks and types. No hand-written `fetch` or API types.
- [ ] `src/api/generated/` is regenerated, not edited by hand, and matches the locked contract version.
- [ ] Server state lives in TanStack Query, not copied into `useState` or Zustand.
- [ ] Each data view renders loading, empty and error states, and each one has a test.
- [ ] Interactive elements are native or have a role and an accessible name. Keyboard and focus work.
- [ ] Props are `Readonly<…>`. No `any`. Components are under about 150 lines, with logic in hooks.
- [ ] Design tokens are used. No hard-coded colors or spacing values.
- [ ] Features import other features only through `index.ts` (dependency-cruiser passes).
- [ ] Tests use role or label queries, user-event and MSW. No implementation-detail assertions.
- [ ] No secrets or environment values in client code, except `import.meta.env.VITE_*` values that are safe to expose.
