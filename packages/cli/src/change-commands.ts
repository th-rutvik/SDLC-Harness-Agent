import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import {
  ArtifactStore,
  ChangeStore,
  listBaselines,
  readEvents,
  SimpleGitPort,
} from '@sprintforge/core';
import {
  decideProposedChange,
  Orchestrator,
  rollback,
  runChangeRequest,
  runHotfix,
  type ChangeDecision,
  type ChangeOutcome,
} from '@sprintforge/orchestrator';
import { InvalidArgumentError, type Command } from 'commander';

import type { CliDeps } from './program.js';

const run = promisify(execFile);

const DECISIONS: Readonly<Record<string, ChangeDecision>> = {
  now: 'approve_now',
  later: 'approve_later',
  reject: 'reject',
};

const parseDecision = (value: string): ChangeDecision => {
  const decision = DECISIONS[value];
  if (!decision) throw new InvalidArgumentError('use now, later or reject');
  return decision;
};

/** One timeline row per event, CR and baseline, oldest first (/forge:history). */
export async function historyLines(root: string): Promise<string[]> {
  const rows: [string, string][] = [];
  for (const e of await readEvents(root)) {
    const gate = e.gate ? ` [${e.gate} ${e.decision ?? ''}]` : '';
    rows.push([e.at, `event     ${e.from} → ${e.to}: ${e.summary}${gate}`]);
  }
  for (const b of await listBaselines(root)) {
    const versions = Object.entries(b.artifacts)
      .map(([p, v]) => `${p.split('/').pop() ?? p} ${v}`)
      .join(', ');
    rows.push([b.createdAt, `baseline  ${b.name}: ${versions}`]);
  }
  for (const cr of await new ChangeStore(root).list()) {
    rows.push([
      `${cr.requestedAt}T00:00:00.000Z`,
      `change    ${cr.id} ${cr.status} (${cr.classification}): ${cr.title}`,
    ]);
  }
  return rows
    .toSorted((a, b) => a[0].localeCompare(b[0]))
    .map(([at, text]) => `${at.slice(0, 16).replace('T', ' ')}  ${text}`);
}

/** Unified diff of two committed versions of an artifact (/forge:diff). */
export async function artifactDiff(
  root: string,
  path: string,
  from: string,
  to: string,
): Promise<string> {
  const store = new ArtifactStore({ root, git: new SimpleGitPort(root) });
  const dir = await mkdtemp(join(tmpdir(), 'forge-diff-'));
  try {
    await writeFile(join(dir, from), await store.readVersion(path, from));
    await writeFile(join(dir, to), await store.readVersion(path, to));
    const result = await run('git', ['diff', '--no-index', '--no-color', from, to], {
      cwd: dir,
    }).catch((error: unknown) => ({ stdout: (error as { stdout?: string }).stdout ?? '' }));
    return result.stdout;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function resumeForge(deps: CliDeps, root: string): Promise<Orchestrator> {
  const pluginDir = deps.pluginDir();
  return Orchestrator.resume({
    root,
    pluginDir,
    runner: deps.makeRunner(pluginDir),
    interaction: deps.makeInteraction(true),
    now: deps.now,
  });
}

function printOutcome(deps: CliDeps, outcome: ChangeOutcome): void {
  deps.out(`${outcome.cr}: ${outcome.status} (${outcome.classification})`);
  if (outcome.staleTickets.length > 0)
    deps.out(`Stale tickets: ${outcome.staleTickets.join(', ')}`);
  if (outcome.status === 'proposed')
    deps.out(`Decide with: sprintforge decide ${outcome.cr} <now|later|reject>`);
}

export function addChangeCommands(program: Command, deps: CliDeps, root: () => string): void {
  program
    .command('hotfix <bug>')
    .description('Fast-path fix from the latest release tag; waits at G6 for a PATCH release.')
    .action(async (bug: string) => {
      const forge = await resumeForge(deps, root());
      const outcome = await runHotfix(forge, bug);
      if (outcome.status === 'blocked') {
        deps.out(`${outcome.ticket} blocked: ${outcome.reason}`);
        process.exitCode = 1;
        return;
      }
      deps.out(`${outcome.ticket} fixed on ${outcome.branch}; v${outcome.version} is ready.`);
      deps.out('A person approves the release with: sprintforge approve');
    });
  program
    .command('rollback <target>')
    .description('Restore a sprint tag or baseline on a new branch (never rewrites history).')
    .requiredOption('--reason <text>', 'why you are rolling back (recorded in a CR)')
    .action(async (target: string, opts: { reason: string }) => {
      const result = await rollback(root(), target, opts.reason, deps.now());
      deps.out(`${result.cr}: restored ${target} on branch ${result.branch}`);
      deps.out(`Review it with: git diff HEAD ${result.branch}`);
    });
  program
    .command('change <description>')
    .description('Open a change request: impact analysis, then approve now / later / reject.')
    .option(
      '--decision <now|later|reject>',
      'decide right away (otherwise autopilot decides, never MAJOR)',
      parseDecision,
    )
    .action(async (description: string, opts: { decision?: ChangeDecision }) => {
      const forge = await resumeForge(deps, root());
      const outcome = await runChangeRequest(
        forge,
        description,
        opts.decision ? { decision: opts.decision } : {},
      );
      printOutcome(deps, outcome);
    });

  program
    .command('decide <cr> <decision>')
    .description('Decide a proposed change request: now, later or reject.')
    .action(async (cr: string, decision: string) => {
      const forge = await resumeForge(deps, root());
      printOutcome(deps, await decideProposedChange(forge, cr, parseDecision(decision)));
    });

  program
    .command('history')
    .description('Timeline of state changes, gates, baselines and change requests.')
    .action(async () => {
      for (const line of await historyLines(root())) deps.out(line);
    });

  program
    .command('diff <artifact> <from> <to>')
    .description('Compare two versions of an artifact, e.g. diff .forge/docs/PRD.md 1.0.0 1.1.0')
    .action(async (artifact: string, from: string, to: string) => {
      deps.out(await artifactDiff(root(), artifact, from, to));
    });
}
