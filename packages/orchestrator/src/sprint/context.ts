import { join } from 'node:path';

import type { Ticket } from '@sprintforge/core';
import { simpleGit } from 'simple-git';

import type { DelegateDeps } from '../delegate.js';
import type { CommandRunner } from './dev-test.js';
import type { SprintRun } from './sprint-run.js';
import type { WorktreeManager } from './worktrees.js';

export type SprintEvent =
  | { type: 'NEXT' }
  | { type: 'REVIEW_CHANGES_REQUESTED' }
  | { type: 'QA_BUGS_FOUND' }
  | { type: 'SPRINT_RESULT'; green: boolean };

export interface SprintStepResult {
  event: SprintEvent;
  summary: string;
}

export interface SprintContext {
  deps: DelegateDeps;
  run: SprintRun;
  worktrees: WorktreeManager;
  commandRunner?: CommandRunner;
}

export type SprintStep = (ctx: SprintContext) => Promise<SprintStepResult>;

export const next = (summary: string): SprintStepResult => ({ event: { type: 'NEXT' }, summary });

/** The sprint's tickets in planned (dependency) order, so reviews and merges follow dependencies. */
export async function sprintTickets(ctx: SprintContext): Promise<Ticket[]> {
  const order = ctx.run.tickets;
  const all = await ctx.deps.project.tickets.list();
  return all
    .filter((t) => order.includes(t.id))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export const abs = (ctx: SprintContext, path: string): string => join(ctx.deps.project.root, path);

/** Commits anything an agent left uncommitted in its worktree, so nothing is lost at merge. */
export async function commitLeftovers(ctx: SprintContext, ticket: Ticket): Promise<void> {
  const wt = ctx.run.worktrees[ticket.id];
  if (!wt) return;
  const git = simpleGit({ baseDir: abs(ctx, wt.path) });
  const status = await git.status();
  if (status.isClean()) return;
  await git.add(['-A']);
  await git.commit(`chore(${ticket.id}): commit remaining agent changes [${ticket.id}]`);
}
