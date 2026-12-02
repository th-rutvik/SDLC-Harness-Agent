import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { checkDefinitionOfReady, forgePaths, planOrder, type Ticket } from '@sprintforge/core';
import { parse as parseYaml } from 'yaml';

import { delegate, EscalationError } from '../delegate.js';
import { docs } from '../steps/paths.js';
import {
  abs,
  commitLeftovers,
  next,
  sprintTickets,
  type SprintContext,
  type SprintStep,
} from './context.js';
import { devTestFeedback, runDevTest } from './dev-test.js';
import { saveSprintRun, sprintDir } from './sprint-run.js';

const MAX_DEV_TEST_FIXES = 2;
const BUILDABLE = new Set(['ready', 'changes_requested', 'in_progress']);

/** PLANNING (§15.1): the scrum-master confirms the sprint; only Definition-of-Ready tickets enter. */
export const planning: SprintStep = async (ctx) => {
  const sprint = ctx.run.sprint;
  await delegate(ctx.deps, {
    agent: 'scrum-master',
    mode: 'planning',
    task: `Confirm the goal and tickets for sprint ${String(sprint)}; mark ready tickets "ready".`,
    inputs: [docs.roadmap, `${forgePaths.tickets}/`, docs.prd],
    outputs: [join(sprintDir(sprint), 'plan.md')],
    template: join(ctx.deps.project.pluginDir, 'templates', 'sprint-plan.template.md'),
  });
  const all = await ctx.deps.project.tickets.list();
  const candidates = all.filter((t) => t.sprint === sprint && t.status !== 'done');
  const byId = new Map(all.map((t) => [t.id, t]));
  const planned = new Set(candidates.map((t) => t.id));
  const ready = candidates.filter(
    (t) =>
      checkDefinitionOfReady(t, {
        requirements: new Set(t.linkedRequirements),
        latestVersions: {},
        tickets: byId,
        plannedBefore: planned,
      }).ready,
  );
  if (ready.length === 0)
    throw new EscalationError('scrum-master', [`no ready tickets for sprint ${String(sprint)}`]);
  for (const t of ready.filter((x) => x.status === 'todo' || x.status === 'stale')) {
    await ctx.deps.project.tickets.transition(
      t.id,
      'ready',
      'orchestrator',
      'Definition of Ready passed',
    );
  }
  ctx.run.tickets = planOrder(ready);
  await saveSprintRun(ctx.deps.project.root, ctx.run);
  return next(`sprint ${String(sprint)}: ${String(ready.length)} ticket(s) planned`);
};

/** CONTRACT_LOCK (§15.2): the architect freezes the API contract version for the sprint. */
export const contractLock: SprintStep = async (ctx) => {
  const locked = await delegate(ctx.deps, {
    agent: 'solution-architect',
    mode: 'contract-lock',
    task: `Lock the API contract for sprint ${String(ctx.run.sprint)}; report any breaking change.`,
    inputs: [docs.apiContract],
    outputs: [docs.apiContract],
  });
  const contract = parseYaml(await readFile(abs(ctx, docs.apiContract), 'utf8')) as {
    info?: { version?: unknown };
  } | null;
  ctx.run.contractVersion =
    typeof contract?.info?.version === 'string' ? contract.info.version : null;
  const breaking = locked.data.breakingChanges;
  ctx.run.measurements.unapprovedBreakingChanges = Array.isArray(breaking) ? breaking.length : 0;
  await saveSprintRun(ctx.deps.project.root, ctx.run);
  return next(`contract locked at ${ctx.run.contractVersion ?? 'unknown'}`);
};

async function buildTicket(ctx: SprintContext, ticket: Ticket, feedback?: string): Promise<void> {
  const wt = await ctx.worktrees.create(ticket.id, ticket.title);
  ctx.run.worktrees[ticket.id] = { branch: wt.branch, path: wt.path };
  if (ticket.status !== 'in_progress') {
    await ctx.deps.project.tickets.transition(ticket.id, 'in_progress', 'orchestrator', wt.branch);
  }
  await delegate(ctx.deps, {
    agent: ticket.assignee,
    task: `Implement ${ticket.id}: ${ticket.title}. Commit on branch ${wt.branch}.`,
    inputs: [
      abs(ctx, join(forgePaths.tickets, `${ticket.id}.json`)),
      abs(ctx, docs.apiContract),
      abs(ctx, docs.dbSchema),
    ],
    outputs: [`code and tests in this worktree (${wt.path})`],
    context: {
      contractVersion: ctx.run.contractVersion,
      buildOrder: ctx.deps.project.config.buildOrder,
    },
    cwd: abs(ctx, wt.path),
    ...(feedback ? { feedback } : {}),
  });
  await commitLeftovers(ctx, ticket);
}

/** BUILD (§15.3): one agent per ticket in its own worktree; tickets without open deps run in parallel. */
export const build: SprintStep = async (ctx) => {
  const tickets = (await sprintTickets(ctx)).filter((t) => BUILDABLE.has(t.status));
  const done = new Set<string>();
  let pending = tickets;
  while (pending.length > 0) {
    const wave = pending.filter((t) =>
      t.dependsOn.every((d) => done.has(d) || !pending.some((p) => p.id === d)),
    );
    if (wave.length === 0)
      throw new EscalationError('orchestrator', ['dependency cycle inside the sprint']);
    await Promise.all(wave.map((t) => buildTicket(ctx, t)));
    for (const t of wave) done.add(t.id);
    pending = pending.filter((t) => !done.has(t.id));
  }
  await saveSprintRun(ctx.deps.project.root, ctx.run);
  return next(`built ${String(tickets.length)} ticket(s)`);
};

/** INTEGRATION (§15.4): frontend tickets switch from contract mocks to the real API. */
export const integration: SprintStep = async (ctx) => {
  const fe = (await sprintTickets(ctx)).filter(
    (t) => t.assignee === 'frontend-developer' && t.status === 'in_progress',
  );
  for (const ticket of fe) {
    await delegate(ctx.deps, {
      agent: 'frontend-developer',
      mode: 'integration',
      task: `Switch ${ticket.id} from mocks to the real API and fix contract mismatches.`,
      inputs: [abs(ctx, join(forgePaths.tickets, `${ticket.id}.json`)), abs(ctx, docs.apiContract)],
      outputs: ['updated code in this worktree'],
      cwd: abs(ctx, ctx.run.worktrees[ticket.id]?.path ?? '.'),
    });
    await commitLeftovers(ctx, ticket);
  }
  return next(`integration: ${String(fe.length)} frontend ticket(s)`);
};

/** DEV_TEST (§15.5): lint, typecheck, test, build per worktree; failures go back to the author. */
export const devTest: SprintStep = async (ctx) => {
  const tickets = (await sprintTickets(ctx)).filter((t) => t.status === 'in_progress');
  for (const ticket of tickets) {
    const cwd = abs(ctx, ctx.run.worktrees[ticket.id]?.path ?? '.');
    let result = await runDevTest(cwd, ctx.commandRunner);
    for (let fix = 1; !result.passed && fix <= MAX_DEV_TEST_FIXES; fix++) {
      await buildTicket(ctx, ticket, devTestFeedback(result));
      result = await runDevTest(cwd, ctx.commandRunner);
    }
    ctx.run.devTest[ticket.id] = result;
    if (!result.passed)
      throw new EscalationError(ticket.assignee, [
        `${ticket.id} still fails dev-test after ${String(MAX_DEV_TEST_FIXES)} fixes`,
      ]);
    await ctx.deps.project.tickets.transition(
      ticket.id,
      'in_review',
      'orchestrator',
      'dev-test passed',
    );
  }
  await saveSprintRun(ctx.deps.project.root, ctx.run);
  return next(`dev-test passed for ${String(tickets.length)} ticket(s)`);
};
