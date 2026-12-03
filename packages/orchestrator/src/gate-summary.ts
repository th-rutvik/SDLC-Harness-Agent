import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ChangeStore, forgePaths, GATE_STATE, type GateId } from '@sprintforge/core';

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

/** G6: approved changes and tickets that this release would ship without. */
async function releaseWarnings(project: Project): Promise<string[]> {
  const open = (await project.tickets.list()).filter((t) => t.status !== 'done');
  const changes = (await new ChangeStore(project.root).list()).filter(
    (c) => c.status === 'approved',
  );
  if (open.length === 0 && changes.length === 0) return [];
  const label = (t: { id: string; status: string }) => `${t.id} (${t.status})`;
  const lines = ['', 'Not in this release yet:'];
  for (const c of changes) {
    const tickets = open.filter((t) => t.changeRequest === c.id).map(label);
    lines.push(
      `  ${c.id} ${c.title}: ${tickets.length > 0 ? tickets.join(', ') : 'no tickets yet'}`,
    );
  }
  const other = open.filter((t) => !changes.some((c) => c.id === t.changeRequest));
  if (other.length > 0) lines.push(`  Tickets: ${other.map(label).join(', ')}`);
  lines.push('  Approving G6 releases without them; they stay open for the next release.');
  return lines;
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
  if (gate === 'G6') lines.push(...(await releaseWarnings(project)));
  if (assumptions > 0)
    lines.push('', `Assumptions to check: ${String(assumptions)} (see ${forgePaths.assumptions})`);
  return lines.join('\n');
}
