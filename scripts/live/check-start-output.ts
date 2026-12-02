/**
 * Checks what `/forge:start` left in a target project (build-plan Phase 2 "done when").
 * Usage: node scripts/live/check-start-output.ts <project-dir> <document|idea>
 * Exits 1 with a list of problems if any check fails.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type InputType = 'document' | 'idea';

function readJson(path: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function checkIntake(dir: string, expected: InputType): string[] {
  const intake = readJson(join(dir, '.forge', 'intake.json'));
  if (!intake) return ['.forge/intake.json is missing or not valid JSON'];
  const problems: string[] = [];
  if (intake.inputType !== expected) {
    problems.push(`intake.inputType is ${String(intake.inputType)}, expected ${expected}`);
  }
  if (typeof intake.summary !== 'string' || intake.summary.length === 0) {
    problems.push('intake.summary is empty');
  }
  if (!['supervised', 'checkpoint', 'autopilot'].includes(String(intake.mode))) {
    problems.push(`intake.mode is invalid: ${String(intake.mode)}`);
  }
  return problems;
}

function checkPrd(dir: string): string[] {
  const path = join(dir, '.forge', 'docs', 'PRD.md');
  if (!existsSync(path)) return ['.forge/docs/PRD.md is missing'];
  const text = readFileSync(path, 'utf8');
  const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
  const problems: string[] = [];
  if (!/^artifact:\s*PRD\s*$/m.test(front)) problems.push('PRD front matter lacks "artifact: PRD"');
  if (!/^version:\s*["']?1\.0\.0["']?\s*$/m.test(front))
    problems.push('PRD front matter lacks "version: 1.0.0"');
  if (!/^changelog:/m.test(front)) problems.push('PRD front matter lacks a changelog');
  if (!/version history/i.test(text)) problems.push('PRD has no Version history section');
  if (!/FR-\d{3}/.test(text)) problems.push('PRD has no FR-NNN requirements');
  if (!/Given .+When .+Then /s.test(text)) problems.push('PRD has no Given/When/Then criteria');
  return problems;
}

function checkState(dir: string): string[] {
  const state = readJson(join(dir, '.forge', 'state.json'));
  if (!state) return ['.forge/state.json is missing or not valid JSON'];
  const reached = ['PRD_REVIEW', 'AWAITING_APPROVAL', 'STACK_PROPOSAL'];
  return reached.includes(String(state.state))
    ? []
    : [`state is ${String(state.state)}, expected one of ${reached.join(', ')}`];
}

function checkEvents(dir: string): string[] {
  const path = join(dir, '.forge', 'logs', 'events.jsonl');
  if (!existsSync(path)) return ['.forge/logs/events.jsonl is missing'];
  const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
  if (lines.length === 0) return ['events.jsonl is empty'];
  const bad = lines.filter((l) => readJsonLine(l) === undefined).length;
  return bad > 0 ? [`events.jsonl has ${bad} invalid line(s)`] : [];
}

function readJsonLine(line: string): unknown {
  try {
    return JSON.parse(line) as unknown;
  } catch {
    return undefined;
  }
}

/** Returns every problem found; an empty list means the run met the Phase 2 check. */
export function checkStartOutput(dir: string, expected: InputType): string[] {
  const problems = [
    ...checkIntake(dir, expected),
    ...checkPrd(dir),
    ...checkState(dir),
    ...checkEvents(dir),
  ];
  if (
    expected === 'document' &&
    !existsSync(join(dir, '.forge', 'docs', 'REQUIREMENTS_EXTRACT.json'))
  ) {
    problems.push('path A: .forge/docs/REQUIREMENTS_EXTRACT.json is missing');
  }
  return problems;
}

const isMain =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [dir, kind] = process.argv.slice(2);
  if (!dir || (kind !== 'document' && kind !== 'idea')) {
    console.error('usage: check-start-output.ts <project-dir> <document|idea>');
    process.exit(2);
  }
  const problems = checkStartOutput(dir, kind);
  if (problems.length > 0) {
    console.error(`FAIL (${problems.length}):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log('PASS: intake.json, versioned PRD.md, state and events are present');
}
