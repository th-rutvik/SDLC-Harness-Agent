import { defineConfig } from 'orval';

/**
 * Generates typed TanStack Query hooks and MSW mock handlers from the binding
 * API contract. Never hand-write API types. Re-run after every contract bump.
 */
export default defineConfig({
  api: {
    input: { target: process.env.OPENAPI_PATH ?? '../../packages/contracts/openapi.yaml' },
    output: {
      mode: 'tags-split',
      target: 'src/api/generated',
      client: 'react-query',
      mock: true,
      clean: true,
    },
  },
});
