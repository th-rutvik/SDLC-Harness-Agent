/** Architecture rules for the react-vite pack. 0 violations allowed. */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'features-talk-through-public-api',
      comment: 'A feature may only import another feature through its index.ts.',
      severity: 'error',
      from: { path: '^src/features/([^/]+)/' },
      to: { path: '^src/features/([^/]+)/(?!index\\.tsx?$)', pathNot: '^src/features/$1/' },
    },
    {
      name: 'shared-does-not-depend-on-features',
      severity: 'error',
      from: { path: '^src/(components|lib)/' },
      to: { path: '^src/(features|app)/' },
    },
    {
      name: 'generated-api-is-read-only',
      comment: 'Only generated code lives in src/api/generated; nothing there imports app code.',
      severity: 'error',
      from: { path: '^src/api/generated/' },
      to: { path: '^src/(features|app|components)/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
};
