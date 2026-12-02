/**
 * PostToolUse hook for Edit/Write (PROJECT_BRIEF.md §19 Hooks).
 *
 * Formats the changed file with Prettier and lints it with ESLint, using the
 * project's own installed tools. Lint failures exit with code 2 so Claude
 * Code feeds them back to the agent. Missing tools are skipped silently.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

import {
  BLOCK_EXIT_CODE,
  isMainModule,
  parseHookInput,
  readStdin,
  toolInputString,
} from './lib/io.ts';

export type Tool = 'prettier' | 'eslint';

export interface Step {
  tool: Tool;
  args: string[];
  /** When true, a non-zero exit is reported back to the agent. */
  blocking: boolean;
}

const PRETTIER_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.css',
  '.yml',
  '.yaml',
  '.html',
]);
const ESLINT_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const SKIPPED_PATH = /(?:^|[/\\])(?:node_modules|dist|coverage|\.turbo|\.git)(?:[/\\]|$)/;

/** Decides which tools to run on a changed file, given which tools are installed. */
export function planSteps(filePath: string, available: Record<Tool, boolean>): Step[] {
  if (SKIPPED_PATH.test(filePath)) return [];
  const ext = extname(filePath).toLowerCase();
  const steps: Step[] = [];

  if (available.prettier && PRETTIER_EXTENSIONS.has(ext)) {
    steps.push({
      tool: 'prettier',
      args: ['--write', '--log-level=warn', filePath],
      blocking: false,
    });
  }
  if (available.eslint && ESLINT_EXTENSIONS.has(ext)) {
    steps.push({ tool: 'eslint', args: ['--fix', '--max-warnings=0', filePath], blocking: true });
  }
  return steps;
}

function binPath(projectDir: string, tool: Tool): string {
  return join(projectDir, 'node_modules', '.bin', tool);
}

function runStep(projectDir: string, step: Step): string | undefined {
  const result = spawnSync(binPath(projectDir, step.tool), step.args, {
    cwd: projectDir,
    encoding: 'utf8',
    timeout: 60_000,
  });
  if (result.status === 0 || !step.blocking) return undefined;
  return `${step.tool} reported problems in the file you just changed:\n${result.stdout}${result.stderr}`;
}

async function main(): Promise<void> {
  const input = parseHookInput(await readStdin());
  const filePath = toolInputString(input, 'file_path');
  if (filePath === undefined) return;

  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd();
  const projectDir = resolve(process.env.CLAUDE_PROJECT_DIR ?? cwd);
  const available: Record<Tool, boolean> = {
    prettier: existsSync(binPath(projectDir, 'prettier')),
    eslint: existsSync(binPath(projectDir, 'eslint')),
  };

  const failures = planSteps(resolve(projectDir, filePath), available)
    .map((step) => runStep(projectDir, step))
    .filter((message): message is string => message !== undefined);

  if (failures.length > 0) {
    console.error(failures.join('\n'));
    process.exitCode = BLOCK_EXIT_CODE;
  }
}

if (isMainModule(import.meta.url)) {
  await main();
}
