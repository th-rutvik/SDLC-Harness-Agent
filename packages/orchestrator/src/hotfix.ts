import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { forgePaths, type Ticket } from '@sprintforge/core';
import { simpleGit } from 'simple-git';

import { delegate, type DelegateDeps } from './delegate.js';
import { latestReleaseTag, RELEASE_DIR, writePendingRelease } from './release.js';
import { devTestFeedback, runDevTest, type CommandRunner } from './sprint/dev-test.js';
import { branchSlug, WorktreeManager, type Worktree } from './sprint/worktrees.js';
import { docs } from './steps/paths.js';

const MAX_FIXES = 2;

/** The slice of the Orchestrator a hotfix needs. */
export interface HotfixRunner {
  readonly state: { state: string };
  delegateDeps(): DelegateDeps;
  send(event: { type: 'HOTFIX' }, summary: string, by: string): Promise<void>;
}

export interface HotfixOptions {
  agent?: Ticket['assignee'];
  priority?: 'P0' | 'P1';
  commandRunner?: CommandRunner;
}

export type HotfixOutcome =
  | { status: 'awaiting_g6'; ticket: string; branch: string; version: string }
  | { status: 'blocked'; ticket: string; reason: string };

export function nextPatch(tag: string): string {
  const [major = 0, minor = 0, patch = 0] = tag.replace(/^v/, '').split(/[.-]/, 3).map(Number);
  return `${String(major)}.${String(minor)}.${String(patch + 1)}`;
}

async function createBugTicket(
  deps: DelegateDeps,
  description: string,
  opts: HotfixOptions,
): Promise<Ticket> {
  const { tickets } = deps.project;
  const bugs = (await tickets.list()).filter((t) => t.id.startsWith('BUG-')).length;
  const id = `BUG-${String(bugs + 1).padStart(3, '0')}`;
  const title = description.length > 72 ? `${description.slice(0, 69)}...` : description;
  await tickets.save({
    id,
    type: 'bug',
    epic: null,
    title,
    description,
    acceptanceCriteria: [`Given the reported bug, When the fixed flow runs, Then: ${description}`],
    linkedRequirements: [],
    builtAgainst: {},
    repo: 'app',
    service: 'app',
    assignee: opts.agent ?? 'backend-developer',
    storyPoints: 1,
    actualEffort: null,
    priority: opts.priority ?? 'P0',
    sprint: null,
    dependsOn: [],
    status: 'todo',
    branch: null,
    worktree: null,
    prUrl: null,
    changeRequest: null,
    history: [],
  });
  await tickets.transition(id, 'ready', 'orchestrator', 'hotfix');
  return tickets.transition(id, 'in_progress', 'orchestrator', 'hotfix');
}

async function fix(
  deps: DelegateDeps,
  ticket: Ticket,
  wt: Worktree,
  cwd: string,
  feedback?: string,
): Promise<void> {
  await delegate(deps, {
    agent: ticket.assignee,
    task: `Implement ${ticket.id}: ${ticket.title}. Write a failing test first, then the fix. Commit on branch ${wt.branch}.`,
    inputs: [join(deps.project.root, forgePaths.tickets, `${ticket.id}.json`)],
    outputs: [`a regression test and the fix in this worktree (${wt.path})`],
    cwd,
    ...(feedback ? { feedback } : {}),
  });
  const git = simpleGit({ baseDir: cwd });
  if (!(await git.status()).isClean()) {
    await git.add(['-A']);
    await git.commit(`fix(${ticket.id}): ${ticket.title}`);
  }
}

/** Fix, dev-test (with retries) and a fresh-context review. Returns a reason when it fails. */
async function buildAndReview(
  deps: DelegateDeps,
  ticket: Ticket,
  worktrees: WorktreeManager,
  wt: Worktree,
  commandRunner?: CommandRunner,
): Promise<string | null> {
  const cwd = join(deps.project.root, wt.path);
  await fix(deps, ticket, wt, cwd);
  let result = await runDevTest(cwd, commandRunner);
  for (let n = 1; !result.passed && n <= MAX_FIXES; n++) {
    await fix(deps, ticket, wt, cwd, devTestFeedback(result));
    result = await runDevTest(cwd, commandRunner);
  }
  if (!result.passed) return 'dev-test still failing';
  await deps.project.tickets.transition(ticket.id, 'in_review', 'orchestrator', 'dev-test passed');

  // Fresh context (§2.6): the reviewer sees only the diff and the ticket.
  const reviewDir = join(deps.project.root, RELEASE_DIR, 'reviews');
  const diffPath = join(reviewDir, `${ticket.id}.diff`);
  await mkdir(reviewDir, { recursive: true });
  await writeFile(diffPath, await worktrees.diff(wt.branch));
  const review = await delegate(deps, {
    agent: 'code-reviewer',
    task: `Review hotfix ${ticket.id} (${wt.branch}).`,
    inputs: [diffPath, join(deps.project.root, forgePaths.tickets, `${ticket.id}.json`)],
    outputs: ['your verdict and findings in the result data (you cannot write files)'],
    cwd,
  });
  if (review.data.verdict !== 'approved') return 'code review requested changes';
  await deps.project.tickets.transition(
    ticket.id,
    'dev_tested',
    'code-reviewer',
    'review approved',
  );
  return null;
}

/**
 * `/forge:hotfix` (§13.4): the fast path after a release. A BUG ticket, a branch from the
 * latest release tag, test-first fix, dev-test, fresh-context review, QA smoke, then a PATCH
 * release that waits at G6 for a person. Approving G6 tags it and merges it back.
 */
export async function runHotfix(
  forge: HotfixRunner,
  description: string,
  opts: HotfixOptions = {},
): Promise<HotfixOutcome> {
  if (forge.state.state !== 'MAINTENANCE')
    throw new Error(`A hotfix needs a released project (state is ${forge.state.state})`);
  const deps = forge.delegateDeps();
  const tag = await latestReleaseTag(deps.project.root);
  if (!tag) throw new Error('No release tag (v<semver>) to branch from');

  const ticket = await createBugTicket(deps, description, opts);
  const worktrees = new WorktreeManager(deps.project.root, tag);
  await worktrees.ignoreWorktrees();
  const wt = await worktrees.create(
    ticket.id,
    ticket.title,
    `hotfix/${ticket.id}-${branchSlug(ticket.title)}`,
  );
  const current = await deps.project.tickets.get(ticket.id);
  await deps.project.tickets.save({ ...current, branch: wt.branch, worktree: wt.path });

  const blocked = await buildAndReview(deps, ticket, worktrees, wt, opts.commandRunner);
  if (blocked) {
    await deps.project.tickets.transition(ticket.id, 'blocked', 'orchestrator', blocked);
    return { status: 'blocked', ticket: ticket.id, reason: blocked };
  }

  const qa = await delegate(deps, {
    agent: 'qa-engineer',
    mode: 'smoke',
    task: `Smoke-test the journeys affected by hotfix ${ticket.id} on ${wt.branch}.`,
    inputs: [join(deps.project.root, forgePaths.tickets, `${ticket.id}.json`), docs.prd],
    outputs: ['test results in the result data'],
    cwd: join(deps.project.root, wt.path),
  });
  if (Number(qa.data.failed ?? 0) > 0) {
    await deps.project.tickets.transition(
      ticket.id,
      'changes_requested',
      'qa-engineer',
      'smoke failed',
    );
    return { status: 'blocked', ticket: ticket.id, reason: 'QA smoke failed' };
  }
  await deps.project.tickets.transition(ticket.id, 'in_qa', 'qa-engineer', 'smoke passed');

  const version = nextPatch(tag);
  await delegate(deps, {
    agent: 'release-manager',
    mode: 'hotfix',
    task: `Prepare PATCH release v${version} for ${ticket.id} (from ${tag}). Write the release notes.`,
    inputs: [join(deps.project.root, forgePaths.tickets, `${ticket.id}.json`)],
    outputs: [`.forge/release/RELEASE_NOTES-${version}.md`],
  });
  await writePendingRelease(deps.project.root, {
    kind: 'hotfix',
    version,
    branch: wt.branch,
    ticket: ticket.id,
  });
  await forge.send({ type: 'HOTFIX' }, `hotfix ${ticket.id} ready for v${version}`, 'orchestrator');
  return { status: 'awaiting_g6', ticket: ticket.id, branch: wt.branch, version };
}
