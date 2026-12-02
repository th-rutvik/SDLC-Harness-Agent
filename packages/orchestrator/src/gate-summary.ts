import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { forgePaths, GATE_STATE, type GateId } from '@sprintforge/core';

import type { Project } from './project.js';

const GATE_TITLE: Readonly<Record<GateId, string>> = {
  G1: 'PRD approval',
  G2: 'Stack and repo setup approval',
  G3: 'Architecture approval',
  G4: 'Backlog and roadmap approval',
  G5: 'Sprint review',
  G6: 'Release sign-off',
};

async function assumptionCount(root: string): Promise<number> {
  try {
    return (await readFile(join(root, forgePaths.assumptions), 'utf8'))
      .split('\n')
      .filter((l) => l.startsWith('- [')).length;
  } catch {
    return 0;
  }
}

/** A short, file-based gate summary (skills/gate-summary), for the CLI and Slack. */
async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

/** G5 adds the sprint's quality gates and the demo link. */
async function sprintReviewLines(project: Project, sprint: number | null): Promise<string[]> {
  if (sprint === null) return [];
  const dir = join(forgePaths.sprints, `sprint-${String(sprint)}`);
  const gates = await readOptional(join(project.root, dir, 'quality-gates.md'));
  return [
    '',
    `Sprint ${String(sprint)} — demo: ${join(dir, 'demo.md')}, QA: ${join(dir, 'qa-report.md')}`,
    ...(gates
      ? ['', gates.replace(/^# .*\n+/, '').trimEnd()]
      : ['', 'Quality gates: not evaluated']),
  ];
}

export async function gateSummary(
  project: Project,
  gate: GateId,
  sprint: number | null = null,
): Promise<string> {
  const artifacts = await project.store.list();
  const assumptions = await assumptionCount(project.root);
  const lines = [
    `Gate ${gate} — ${GATE_TITLE[gate]} (state ${GATE_STATE[gate]})`,
    '',
    'Artifacts:',
    ...(artifacts.length > 0
      ? artifacts.map((a) => `  ${a.artifact} ${a.version} (${a.status})  ${a.path}`)
      : ['  (none)']),
  ];
  if (gate === 'G4') lines.push('', `Tickets: ${String((await project.tickets.list()).length)}`);
  if (gate === 'G5') lines.push(...(await sprintReviewLines(project, sprint)));
  if (assumptions > 0)
    lines.push('', `Assumptions to check: ${String(assumptions)} (see ${forgePaths.assumptions})`);
  return lines.join('\n');
}
