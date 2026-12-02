import { describe, expect, it } from 'vitest';

import { planSteps } from './format-lint.ts';

const both = { prettier: true, eslint: true };

describe('format-lint: planSteps', () => {
  it('formats and lints TypeScript files', () => {
    expect(planSteps('/repo/packages/core/src/a.ts', both).map((s) => s.tool)).toEqual([
      'prettier',
      'eslint',
    ]);
  });

  it('only formats Markdown and JSON', () => {
    expect(planSteps('/repo/README.md', both).map((s) => s.tool)).toEqual(['prettier']);
    expect(planSteps('/repo/package.json', both).map((s) => s.tool)).toEqual(['prettier']);
  });

  it('makes only lint failures blocking', () => {
    const steps = planSteps('/repo/src/a.tsx', both);
    expect(steps.find((s) => s.tool === 'prettier')?.blocking).toBe(false);
    expect(steps.find((s) => s.tool === 'eslint')?.blocking).toBe(true);
  });

  it('skips tools that are not installed', () => {
    expect(
      planSteps('/repo/src/a.ts', { prettier: false, eslint: true }).map((s) => s.tool),
    ).toEqual(['eslint']);
    expect(planSteps('/repo/src/a.ts', { prettier: false, eslint: false })).toEqual([]);
  });

  it.each([
    '/repo/node_modules/x/index.js',
    '/repo/packages/core/dist/index.js',
    '/repo/.git/config',
    '/repo/image.png',
  ])('skips %s', (file) => {
    expect(planSteps(file, both)).toEqual([]);
  });
});
