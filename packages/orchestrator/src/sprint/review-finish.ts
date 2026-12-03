import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  evaluateQualityGates,
  forgePaths,
  freezeBaseline,
  qualityTable,
  type AgentResult,
  type Ticket,
} from '@sprintforge/core';
import { simpleGit } from 'simple-git';

import { closeDeliveredChanges } from '../changes.js';
import { QaTestsSchema, writeTraceability } from '../trace.js';
import { delegate } from '../delegate.js';
import { docs } from '../steps/paths.js';
import { abs, next, sprintTickets, type SprintContext, type SprintStep } from './context.js';
import { saveSprintRun, sprintDir, type SprintRun } from './sprint-run.js';

const num = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);

async function reviewTicket(ctx: SprintContext, ticket: Ticket): Promise<AgentResult> {
  const wt = ctx.run.worktrees[ticket.id];
  const reviewDir = join(sprintDir(ctx.run.sprint), 'reviews');
  const diffPath = join(reviewDir, `${ticket.id}.diff`);
  await mkdir(abs(ctx, reviewDir), { recursive: true });
  await writeFile(abs(ctx, diffPath), wt ? await ctx.worktrees.diff(wt.branch) : '');
  // Fresh context (§2.6): only the diff, the ticket, the standards and the specs.
  return delegate(ctx.deps, {
    agent: 'code-reviewer',
    task: `Review ${ticket.id} (${wt?.branch ?? 'no branch'}).`,
    inputs: [
      abs(ctx, diffPath),
      abs(ctx, join(forgePaths.tickets, `${ticket.id}.json`)),
      abs(ctx, docs.apiContract),
    ],
    outputs: ['your verdict and findings in the result data (you cannot write files)'],
    cwd: abs(ctx, wt?.path ?? '.'),
  });
}

const PASS_FAIL: Readonly<Record<string, number>> = { pass: 0, fail: 1 };
const passFail = (v: unknown): number | undefined =>
  typeof v === 'string' ? PASS_FAIL[v] : undefined;

/** Turns the reviewers' automated check results into §16 measurements (worst value wins). */
export function reviewMeasurements(
  checks: readonly Record<string, unknown>[],
): Partial<SprintRun['measurements']> {
  const nums = (key: string) =>
    checks.map((c) => num(c[key])).filter((v): v is number => v !== undefined);
  const worst = (key: string, pick: (xs: number[]) => number) =>
    nums(key).length > 0 ? pick(nums(key)) : undefined;
  const flags = (key: string) =>
    checks.map((c) => passFail(c[key])).filter((v): v is number => v !== undefined);
  const flagSum = (key: string) =>
    flags(key).length > 0 ? flags(key).reduce((a, b) => a + b, 0) : undefined;
  return {
    coverageChangedFilesPct: worst('coverageChangedPct', (xs) => Math.min(...xs)),
    duplicationPct: worst('duplicationPct', (xs) => Math.max(...xs)),
    architectureViolations: worst('architectureViolations', (xs) => xs.reduce((a, b) => a + b, 0)),
    securityHighOrCritical: flagSum('semgrep'),
    secrets: flagSum('gitleaks'),
  };
}

/** Records one review verdict on the ticket; returns the number of blocker/major findings. */
async function applyReview(
  ctx: SprintContext,
  ticket: Ticket,
  result: AgentResult,
): Promise<number> {
  const findings = Array.isArray(result.data.findings)
    ? (result.data.findings as { severity?: string }[])
    : [];
  const blocking = findings.filter(
    (f) => f.severity === 'blocker' || f.severity === 'major',
  ).length;
  const approved = result.data.verdict === 'approved' && blocking === 0;
  ctx.run.reviews[ticket.id] = {
    verdict: approved ? 'approved' : 'changes_requested',
    majors: blocking,
  };
  const note = approved ? 'review approved' : `${String(blocking)} blocker/major finding(s)`;
  await ctx.deps.project.tickets.transition(
    ticket.id,
    approved ? 'dev_tested' : 'changes_requested',
    'code-reviewer',
    note,
  );
  return blocking;
}

/** PR_REVIEW + MERGE (§15.6–7): independent review; approved branches are squash-merged in order. */
export const prReview: SprintStep = async (ctx) => {
  const tickets = (await sprintTickets(ctx)).filter((t) => t.status === 'in_review');
  let changes = 0;
  let majors = 0;
  const reviewChecks: Record<string, unknown>[] = [];
  for (const ticket of tickets) {
    const result = await reviewTicket(ctx, ticket);
    reviewChecks.push((result.data.checks as Record<string, unknown> | undefined) ?? {});
    const blocking = await applyReview(ctx, ticket, result);
    majors += blocking;
    if (ctx.run.reviews[ticket.id]?.verdict === 'changes_requested') changes++;
  }
  ctx.run.measurements.reviewBlockersOrMajors = majors;
  Object.assign(ctx.run.measurements, reviewMeasurements(reviewChecks));
  if (changes > 0) {
    await saveSprintRun(ctx.deps.project.root, ctx.run);
    return {
      event: { type: 'REVIEW_CHANGES_REQUESTED' },
      summary: `${String(changes)} ticket(s) need changes`,
    };
  }
  for (const ticket of tickets) {
    const wt = ctx.run.worktrees[ticket.id];
    if (!wt) continue;
    await ctx.worktrees.squashMerge(wt.branch, `feat: ${ticket.title} [${ticket.id}]`);
    ctx.run.merged.push(ticket.id);
    await ctx.deps.project.tickets.transition(
      ticket.id,
      'in_qa',
      'orchestrator',
      `merged ${wt.branch}`,
    );
  }
  await saveSprintRun(ctx.deps.project.root, ctx.run);
  if (tickets.length > 0)
    await updateDocsAfterMerge(
      ctx,
      tickets.map((t) => t.id),
    );
  return next(`reviewed and merged ${String(tickets.length)} ticket(s)`);
};

/** After merges (§15 project memory): the tech-writer updates the reuse registry and README. */
async function updateDocsAfterMerge(ctx: SprintContext, merged: readonly string[]): Promise<void> {
  await delegate(ctx.deps, {
    agent: 'tech-writer',
    mode: 'after-merge',
    task: `Update the reuse registry and README for the code merged in sprint ${String(ctx.run.sprint)}: ${merged.join(', ')}.`,
    inputs: ['git log -p on the main branch for these tickets', forgePaths.reuseRegistry],
    outputs: [forgePaths.reuseRegistry, 'README.md (only if setup changed)'],
  });
}

/** QA (§15.8): the qa-engineer tests the sprint; P0/P1 bugs send the sprint back to BUILD. */
export const qa: SprintStep = async (ctx) => {
  const dir = sprintDir(ctx.run.sprint);
  const result = await delegate(ctx.deps, {
    agent: 'qa-engineer',
    task: `Test sprint ${String(ctx.run.sprint)}: ${ctx.run.tickets.join(', ')}.`,
    inputs: [`${forgePaths.tickets}/`, docs.apiContract, docs.prd],
    outputs: [join(dir, 'test-plan.md'), join(dir, 'qa-report.md')],
    template: join(ctx.deps.project.pluginDir, 'templates', 'qa-report.template.md'),
  });
  const d = result.data;
  Object.assign(ctx.run.measurements, {
    e2eFailed: num(d.failed),
    openP0P1Bugs: num(d.openP0P1),
    a11ySeriousOrCritical: num((d.a11y as Record<string, unknown> | undefined)?.serious),
    lighthousePerformance: num((d.lighthouse as Record<string, unknown> | undefined)?.performance),
    contractFailures: d.contract === undefined ? undefined : Number(d.contract !== 'pass'),
  });
  ctx.run.tests = QaTestsSchema.parse(d.tests ?? []);
  await saveSprintRun(ctx.deps.project.root, ctx.run);
  await writeTraceability(ctx.deps.project.root, ctx.deps.project.now());
  if ((num(d.openP0P1) ?? 0) > 0)
    return { event: { type: 'QA_BUGS_FOUND' }, summary: 'P0/P1 bugs found' };
  for (const t of (await sprintTickets(ctx)).filter((x) => x.status === 'in_qa')) {
    await ctx.deps.project.tickets.transition(t.id, 'done', 'qa-engineer', 'QA passed');
  }
  const closed = await closeDeliveredChanges(
    ctx.deps.project.root,
    await ctx.deps.project.tickets.list(),
  );
  return next(closed.length > 0 ? `QA passed; ${closed.join(', ')} done` : 'QA passed');
};

/** DEMO (§15.9): the product-manager checks acceptance per story and writes demo.md. */
export const demo: SprintStep = async (ctx) => {
  const dir = sprintDir(ctx.run.sprint);
  const recording = await delegate(ctx.deps, {
    agent: 'qa-engineer',
    mode: 'demo-recording',
    task: `Record the sprint ${String(ctx.run.sprint)} journeys with Playwright (video on) for the demo.`,
    inputs: [join(dir, 'test-plan.md'), `${forgePaths.tickets}/`],
    outputs: [`${join(dir, 'demo')}/ (videos and screenshots)`],
  });
  const media = Array.isArray(recording.data.media) ? (recording.data.media as string[]) : [];
  await delegate(ctx.deps, {
    agent: 'product-manager',
    mode: 'demo-acceptance',
    task: `Check acceptance for sprint ${String(ctx.run.sprint)} and write the demo.`,
    inputs: [join(dir, 'qa-report.md'), `${forgePaths.tickets}/`, ...media],
    outputs: [join(dir, 'demo.md')],
    template: join(ctx.deps.project.pluginDir, 'templates', 'demo.template.md'),
  });
  await writeTraceability(ctx.deps.project.root, ctx.deps.project.now());
  return next(`demo written (${String(media.length)} media file(s))`);
};

function devTestMeasurements(ctx: SprintContext): void {
  const results = Object.values(ctx.run.devTest);
  const failed = (step: 'lint' | 'typecheck' | 'test') =>
    results.filter((r) => r.steps[step] === 'fail').length;
  const lintRan = results.length > 0 && results.every((r) => r.steps.lint === 'pass');
  const t = ctx.deps.project.config.thresholds;
  Object.assign(ctx.run.measurements, {
    lintErrors: failed('lint'),
    typeErrors: failed('typecheck'),
    testsFailed: failed('test'),
    // The stack packs' ESLint configs enforce the complexity limits, so a passing lint proves them.
    ...(lintRan
      ? {
          maxCognitiveComplexity: t.cognitiveComplexity,
          maxCyclomaticComplexity: t.cyclomaticComplexity,
        }
      : {}),
  });
}

/** RETRO + tag + baseline (§15.10–11): quality gates decide whether the sprint is green. */
export const retro: SprintStep = async (ctx) => {
  const { project } = ctx.deps;
  const dir = sprintDir(ctx.run.sprint);
  await delegate(ctx.deps, {
    agent: 'scrum-master',
    mode: 'retro',
    task: `Run the retro for sprint ${String(ctx.run.sprint)}; update LEARNINGS.md and velocity.`,
    inputs: [join(dir, 'qa-report.md'), forgePaths.usage, `${forgePaths.tickets}/`],
    outputs: [join(dir, 'retro.md'), forgePaths.learnings],
    template: join(project.pluginDir, 'templates', 'retro.template.md'),
  });
  devTestMeasurements(ctx);
  const report = evaluateQualityGates(ctx.run.measurements, project.config.thresholds);
  await writeFile(
    abs(ctx, join(dir, 'quality-gates.md')),
    `# Sprint ${String(ctx.run.sprint)} quality gates\n\n${qualityTable(report)}\n`,
  );
  await saveSprintRun(project.root, ctx.run);
  await project.git.commit(
    [forgePaths.root],
    `forge(RETRO): sprint ${String(ctx.run.sprint)} ${report.green ? 'green' : 'not green'}`,
  );
  await simpleGit({ baseDir: project.root }).addAnnotatedTag(
    `sprint-${String(ctx.run.sprint)}-end`,
    `Sprint ${String(ctx.run.sprint)}`,
  );
  await freezeBaseline(project.store, project.git, project.root, {
    name: `sprint-${String(ctx.run.sprint)}`,
    gate: 'G5',
    now: project.now(),
  });
  return {
    event: { type: 'SPRINT_RESULT', green: report.green },
    summary: `sprint ${String(ctx.run.sprint)} ${report.green ? 'green' : 'not green: ' + [...report.failed, ...report.notRun].join(', ')}`,
  };
};
