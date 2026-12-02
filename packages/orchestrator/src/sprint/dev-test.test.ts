import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { devTestFeedback, runDevTest, type CommandRunner } from './dev-test.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'forge-devtest-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const pkg = (scripts: Record<string, string>) =>
  writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts }));

describe('runDevTest', () => {
  it('runs every script in order and passes when all pass', async () => {
    await pkg({ lint: 'x', typecheck: 'x', test: 'x', build: 'x' });
    const seen: string[] = [];
    const run: CommandRunner = (_cmd, args) => {
      seen.push(String(args[2]));
      return Promise.resolve({ code: 0, output: '' });
    };
    const result = await runDevTest(dir, run);
    expect(seen).toEqual(['lint', 'typecheck', 'test', 'build']);
    expect(result).toEqual({
      steps: { lint: 'pass', typecheck: 'pass', test: 'pass', build: 'pass' },
      failures: {},
      passed: true,
    });
  });

  it('reports failures with the output tail, and the feedback for the author', async () => {
    await pkg({ lint: 'x', test: 'x' });
    const run: CommandRunner = (_cmd, args) =>
      Promise.resolve(
        args[2] === 'lint'
          ? { code: 1, output: 'src/a.ts\n  3:1 error no-explicit-any' }
          : { code: 0, output: '' },
      );
    const result = await runDevTest(dir, run);
    expect(result.steps).toEqual({
      lint: 'fail',
      typecheck: 'skipped',
      test: 'pass',
      build: 'skipped',
    });
    expect(result.passed).toBe(false);
    expect(devTestFeedback(result)).toContain('### lint failed');
    expect(devTestFeedback(result)).toContain('no-explicit-any');
  });

  it('is not green without a test script', async () => {
    await pkg({ lint: 'x' });
    const result = await runDevTest(dir, () => Promise.resolve({ code: 0, output: '' }));
    expect(result.passed).toBe(false);
  });

  it('runs real commands through pnpm', async () => {
    await pkg({ test: 'node -e "process.exit(0)"', build: 'node -e "process.exit(3)"' });
    const result = await runDevTest(dir);
    expect(result.steps).toMatchObject({ test: 'pass', build: 'fail' });
  }, 60_000);
});
