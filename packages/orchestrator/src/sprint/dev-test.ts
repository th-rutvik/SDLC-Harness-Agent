import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const DEV_TEST_STEPS = ['lint', 'typecheck', 'test', 'build'] as const;
export type DevTestStep = (typeof DEV_TEST_STEPS)[number];
export type StepOutcome = 'pass' | 'fail' | 'skipped';

export interface DevTestResult {
  steps: Record<DevTestStep, StepOutcome>;
  /** Tail of the output of each failed step, to send back to the author agent. */
  failures: Partial<Record<DevTestStep, string>>;
  passed: boolean;
}

export type CommandRunner = (
  command: string,
  args: readonly string[],
  cwd: string,
) => Promise<{ code: number; output: string }>;

/** Runs a command and never throws; a non-zero exit is returned as `code`. */
export const runCommand: CommandRunner = (command, args, cwd) =>
  new Promise((resolve) => {
    execFile(
      command,
      [...args],
      { cwd, timeout: 15 * 60_000, maxBuffer: 20 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const exitCode = typeof error?.code === 'number' ? error.code : 1;
        const code = error ? exitCode : 0;
        resolve({ code, output: `${stdout}${stderr}` });
      },
    );
  });

async function scriptsOf(cwd: string): Promise<Record<string, string>> {
  try {
    const pkg = JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    return pkg.scripts ?? {};
  } catch {
    return {};
  }
}

const tail = (text: string, lines = 40) => text.split('\n').slice(-lines).join('\n');

/**
 * The dev-test loop (§15 step 5): lint → typecheck → test → build, using the
 * project's own package.json scripts. Missing scripts are "skipped", not passed.
 */
export async function runDevTest(
  cwd: string,
  run: CommandRunner = runCommand,
): Promise<DevTestResult> {
  const scripts = await scriptsOf(cwd);
  const steps = {} as Record<DevTestStep, StepOutcome>;
  const failures: DevTestResult['failures'] = {};
  for (const step of DEV_TEST_STEPS) {
    if (!(step in scripts)) {
      steps[step] = 'skipped';
      continue;
    }
    const { code, output } = await run('pnpm', ['run', '--silent', step], cwd);
    steps[step] = code === 0 ? 'pass' : 'fail';
    if (code !== 0) failures[step] = tail(output);
  }
  const passed = DEV_TEST_STEPS.every((s) => steps[s] !== 'fail') && steps.test !== 'skipped';
  return { steps, failures, passed };
}

/** The feedback a developer agent gets when dev-test fails. */
export function devTestFeedback(result: DevTestResult): string {
  const parts = Object.entries(result.failures).map(
    ([step, output]) => `### ${step} failed\n\n\`\`\`\n${output}\n\`\`\``,
  );
  return [
    'Dev-test failed. Fix these, then run lint, typecheck, test and build again:',
    ...parts,
  ].join('\n\n');
}
