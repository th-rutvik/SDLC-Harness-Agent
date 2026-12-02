## Frontend: React 19 + Vite + TypeScript (react-vite pack)

- **Toolchain:** Vite 8, TypeScript strict `~6.0`, ESM. Lint with ESLint, sonarjs, react-hooks and react-refresh (not oxlint, so the §16 gates apply).
- **Layout:** `src/app`, `src/features/<name>` (public API through `index.ts`), `src/components` (shared, never imports features), `src/lib`, `src/api/generated`.
- **API:** orval generates TanStack Query hooks, types and MSW mocks from the contract. Regenerate on every contract bump. Never hand-write API types.
- **State:** server state in TanStack Query, URL state in the router, small shared UI state in Zustand, local state in `useState`.
- **UI:** every data view renders loading, empty and error states. Use design tokens. Props are `Readonly`. Components stay under about 150 lines.
- **Accessibility:** WCAG 2.1 AA. Semantic elements, labels, keyboard support, visible focus, 4.5:1 contrast.
- **Tests:** Vitest, React Testing Library, user-event and MSW. Query by role. At least 80% coverage on changed files.
- **Quality gates:** cognitive complexity ≤ 15, cyclomatic ≤ 10, files ≤ 300 lines, 0 dependency-cruiser violations, 0 serious or critical axe violations.
