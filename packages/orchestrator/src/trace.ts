import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  buildTraceability,
  forgePaths,
  TicketStore,
  type DemoRef,
  type Priority,
  type RequirementRef,
  type TestResultRef,
  type Traceability,
} from '@sprintforge/core';
import { z } from 'zod';

import { writeJsonFile } from './project.js';
import { loadSprintRun } from './sprint/sprint-run.js';
import { docs } from './steps/paths.js';

const PRIORITIES = new Set<string>(['must', 'should', 'could', 'wont']);

const ExtractSchema = z
  .object({
    requirements: z
      .array(z.object({ id: z.string(), priorityHint: z.string().nullable().optional() }).loose())
      .default([]),
  })
  .loose();

/** Tests the qa-engineer reports, each with the requirements it verifies. */
export const QaTestsSchema = z
  .array(
    z.object({
      id: z.string(),
      result: z.enum(['pass', 'fail', 'not_run']),
      requirements: z.array(z.string()).default([]),
    }),
  )
  .catch([]);

const asPriority = (value: string | null | undefined): Priority | null => {
  const v = value?.trim().toLowerCase().replace(/[’']/g, '') ?? '';
  return PRIORITIES.has(v) ? (v as Priority) : null;
};

/** Requirement rows of the PRD table: `| FR-001 | text | Must | ...`. */
export function prdRequirements(prd: string): RequirementRef[] {
  const refs: RequirementRef[] = [];
  for (const line of prd.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    const id = cells[1] ?? '';
    if (!/^N?FR-\d{3,}$/.test(id)) continue;
    refs.push({ id, priority: asPriority(cells[3]) ?? 'should' });
  }
  return refs;
}

/** The approved PRD decides; the document extraction fills in anything it lacks. */
async function requirements(root: string): Promise<RequirementRef[]> {
  const fromPrd = prdRequirements(await readFile(join(root, docs.prd), 'utf8').catch(() => ''));
  const raw = await readFile(join(root, docs.extract), 'utf8').catch(() => '{}');
  const parsed = ExtractSchema.safeParse(JSON.parse(raw));
  const fromExtract = parsed.success
    ? parsed.data.requirements.map((r) => ({
        id: r.id,
        priority: asPriority(r.priorityHint) ?? 'should',
      }))
    : [];
  const ids = new Set(fromPrd.map((r) => r.id));
  return [...fromPrd, ...fromExtract.filter((r) => !ids.has(r.id))];
}

async function sprintNumbers(root: string): Promise<number[]> {
  const names = await readdir(join(root, forgePaths.sprints)).catch(() => []);
  return names
    .map((n) => /^sprint-(\d+)$/.exec(n)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number)
    .toSorted((a, b) => a - b);
}

/**
 * TRACEABILITY.json (§12) built in code, never by an agent: requirements from the
 * extraction, tickets from the ticket store, tests from each sprint's QA results, and
 * demos from sprints whose demo was written.
 */
export async function computeTraceability(
  root: string,
  now: Date = new Date(),
): Promise<Traceability> {
  // Sprints run in order, so a later run of the same test replaces the earlier result.
  const tests = new Map<string, TestResultRef>();
  const demos: DemoRef[] = [];
  for (const sprint of await sprintNumbers(root)) {
    const run = await loadSprintRun(root, sprint);
    for (const test of QaTestsSchema.parse(run.tests ?? [])) tests.set(test.id, test);
    const demoWritten = await readFile(
      join(root, forgePaths.sprints, `sprint-${String(sprint)}`, 'demo.md'),
    ).then(
      () => true,
      () => false,
    );
    if (demoWritten) demos.push({ sprint, tickets: run.merged });
  }
  return buildTraceability({
    requirements: await requirements(root),
    tickets: await new TicketStore(root).list(),
    tests: [...tests.values()],
    demos,
    now,
  });
}

export async function writeTraceability(
  root: string,
  now: Date = new Date(),
): Promise<Traceability> {
  const trace = await computeTraceability(root, now);
  await writeJsonFile(join(root, forgePaths.traceability), trace);
  return trace;
}
