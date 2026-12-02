import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

/**
 * Proves the repo's ESLint config really enforces the PROJECT_BRIEF.md §16
 * thresholds through eslint-plugin-sonarjs (DECISIONS.md D-008).
 */
describe('quality gates: ESLint + sonarjs', () => {
  it('flags cognitive and cyclomatic complexity in an over-complex function', async () => {
    const eslint = new ESLint({ cwd: repoRoot, ignore: false });
    const [result] = await eslint.lintFiles(['tests/fixtures/too-complex.js']);
    const ruleIds = new Set(result?.messages.map((m) => m.ruleId));

    expect(ruleIds).toContain('sonarjs/cognitive-complexity');
    expect(ruleIds).toContain('complexity');
    expect(ruleIds).toContain('sonarjs/no-nested-conditional');
  }, 60_000);
});
