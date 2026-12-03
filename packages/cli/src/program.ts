import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import {
  budgetState,
  DeliveryModeSchema,
  forgePaths,
  readUsage,
  StateFileSchema,
  summarizeUsage,
  type DeliveryMode,
} from '@sprintforge/core';
import {
  buildIntake,
  HeadlessInteraction,
  Orchestrator,
  recordAssumption,
  SdkAgentRunner,
  type AgentRunner,
  type Interaction,
  type RunOutcome,
} from '@sprintforge/orchestrator';
import { prepareSources } from '@sprintforge/parsers';
import { Command, InvalidArgumentError } from 'commander';

import { addChangeCommands } from './change-commands.js';
import { addServeCommand } from './serve-command.js';
import { modelAccessProblem, resolvePluginDir } from './environment.js';
import { describeOutcome } from './output.js';

export interface CliDeps {
  /** Builds the agent runner; tests inject a scripted one. */
  makeRunner: (pluginDir: string) => AgentRunner;
  /** Interactive prompts when a person is present. */
  makeInteraction: (headless: boolean) => Interaction;
  checkModelAccess: () => string | null;
  pluginDir: () => string;
  out: (line: string) => void;
  now: () => Date;
  /** Throw instead of calling process.exit (tests). Must be set before commands are defined. */
  throwOnExit?: boolean;
}

export const defaultDeps = (overrides: Partial<CliDeps> = {}): CliDeps => ({
  makeRunner: (pluginDir) => new SdkAgentRunner({ pluginDir }),
  makeInteraction: (headless) => new HeadlessInteraction({ approveGates: headless }),
  checkModelAccess: () => modelAccessProblem(),
  pluginDir: () => resolvePluginDir(),
  out: (line) => {
    console.log(line);
  },
  now: () => new Date(),
  ...overrides,
});

const parseMode = (value: string): DeliveryMode => {
  const mode = DeliveryModeSchema.safeParse(value);
  if (!mode.success) throw new InvalidArgumentError('use supervised, checkpoint or autopilot');
  return mode.data;
};

const parseUsd = (value: string): number => {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0)
    throw new InvalidArgumentError('give a positive dollar amount');
  return n;
};

export function requireModelAccess(deps: CliDeps): void {
  const problem = deps.checkModelAccess();
  if (problem) throw new Error(problem);
}

async function finish(deps: CliDeps, outcome: RunOutcome, spentUsd: number): Promise<void> {
  deps.out(describeOutcome(outcome));
  deps.out(`Spent so far: $${spentUsd.toFixed(2)}`);
  if (outcome.status === 'blocked') process.exitCode = 1;
  return Promise.resolve();
}

export function createProgram(deps: CliDeps = defaultDeps()): Command {
  const program = new Command('sprintforge')
    .description('SprintForge: a multi-agent Agile delivery harness for Claude.')
    .version('0.0.0', '-v, --version')
    .option('-p, --project <dir>', 'target project folder', process.cwd())
    .showHelpAfterError();
  if (deps.throwOnExit) program.exitOverride();
  const root = () => resolve(program.opts<{ project: string }>().project);

  program
    .command('start')
    .description('Start a project: intake, then document analysis or discovery, up to the gates.')
    .option('--doc <paths...>', 'requirement document(s): PDF, DOCX, XLSX, PPTX, images, Markdown')
    .option('--idea <text>', 'a one-paragraph idea, when there is no document')
    .option('--existing <repo>', 'path to an existing codebase to analyze first')
    .option('--mode <mode>', 'supervised | checkpoint | autopilot', parseMode)
    .option('--budget <usd>', 'AI budget for the whole run, in US dollars', parseUsd)
    .option('-y, --yes', 'no questions: approve gates the mode allows and log assumptions')
    .option('--until <point>', 'stop at "roadmap" (before sprints) or run to "release"', 'release')
    .action(
      async (opts: {
        doc?: string[];
        idea?: string;
        existing?: string;
        mode?: DeliveryMode;
        budget?: number;
        yes?: boolean;
        until: string;
      }) => {
        requireModelAccess(deps);
        const pluginDir = deps.pluginDir();
        const { intake, assumptions } = buildIntake({
          root: root(),
          ...(opts.doc ? { docs: opts.doc } : {}),
          ...(opts.idea ? { idea: opts.idea } : {}),
          ...(opts.existing ? { existingRepo: opts.existing } : {}),
          ...(opts.mode ? { mode: opts.mode } : {}),
          ...(opts.budget ? { aiBudgetUsd: opts.budget } : {}),
          now: deps.now(),
        });
        const forge = await Orchestrator.start({
          root: root(),
          pluginDir,
          runner: deps.makeRunner(pluginDir),
          interaction: deps.makeInteraction(opts.yes === true),
          intake,
          now: deps.now,
          stopAtSprints: opts.until === 'roadmap',
        });
        for (const a of assumptions)
          await recordAssumption(forge.project, 'orchestrator', 'intake', a);
        await finish(deps, await forge.run(), forge.spentUsd);
      },
    );

  program
    .command('resume')
    .description('Continue from .forge/state.json to the next gate.')
    .option('-y, --yes', 'no questions: approve gates the mode allows and log assumptions')
    .option('--until <point>', 'stop at "roadmap" (before sprints) or run to "release"', 'release')
    .action(async (opts: { yes?: boolean; until: string }) => {
      requireModelAccess(deps);
      const pluginDir = deps.pluginDir();
      const forge = await Orchestrator.resume({
        root: root(),
        pluginDir,
        runner: deps.makeRunner(pluginDir),
        interaction: deps.makeInteraction(opts.yes === true),
        now: deps.now,
        stopAtSprints: opts.until === 'roadmap',
      });
      await finish(deps, await forge.run(), forge.spentUsd);
    });

  program
    .command('approve')
    .description('Approve the pending gate (then run "sprintforge resume").')
    .action(async () => {
      const pluginDir = deps.pluginDir();
      const forge = await Orchestrator.resume({
        root: root(),
        pluginDir,
        runner: deps.makeRunner(pluginDir),
        interaction: deps.makeInteraction(true),
        now: deps.now,
      });
      const gate = forge.state.pendingGate;
      await forge.approve();
      deps.out(
        `Approved ${gate ?? ''}. Next: ${forge.state.state}. Run "sprintforge resume" to continue.`,
      );
    });

  program
    .command('status')
    .description('Show state, pending gate, tickets and budget.')
    .action(async () => {
      const state = StateFileSchema.parse(
        JSON.parse(await readFile(join(root(), forgePaths.state), 'utf8')),
      );
      const usage = summarizeUsage(await readUsage(root()));
      const phase = state.sprintPhase ? ` › ${state.sprintPhase}` : '';
      deps.out(`State: ${state.state}${phase}   Mode: ${state.mode}   Status: ${state.status}`);
      deps.out(`Pending gate: ${state.pendingGate ?? '—'}`);
      const budget =
        (state.snapshot.context as { budgetUsd?: number | null } | undefined)?.budgetUsd ?? null;
      const of = budget ? ` of $${String(budget)} (${budgetState(usage.totalUsd, budget)})` : '';
      deps.out(`Spent: $${usage.totalUsd.toFixed(2)}${of}`);
    });

  program
    .command('mode <mode>')
    .description('Change the delivery mode.')
    .action(async (mode: string) => {
      const forge = await Orchestrator.resume({
        root: root(),
        pluginDir: deps.pluginDir(),
        runner: deps.makeRunner(deps.pluginDir()),
        interaction: deps.makeInteraction(true),
        now: deps.now,
      });
      await forge.setMode(parseMode(mode));
      deps.out(`Mode is now ${mode}.`);
    });

  program
    .command('budget <usd>')
    .description('Set the run budget in US dollars (resumes a budget pause if money is left).')
    .action(async (usd: string) => {
      const forge = await Orchestrator.resume({
        root: root(),
        pluginDir: deps.pluginDir(),
        runner: deps.makeRunner(deps.pluginDir()),
        interaction: deps.makeInteraction(true),
        now: deps.now,
      });
      await forge.setBudget(parseUsd(usd));
      deps.out(`Budget is now $${usd}. Spent so far: $${forge.spentUsd.toFixed(2)}.`);
    });

  program
    .command('parse <files...>')
    .description('Convert requirement documents into .forge/docs/source/*.md.')
    .option('--markitdown', 'use Microsoft MarkItDown when installed')
    .option('--no-ocr', 'skip OCR for images')
    .action(async (files: string[], opts: { markitdown?: boolean; ocr: boolean }) => {
      const manifest = await prepareSources(
        root(),
        files.map((f) => resolve(f)),
        {
          preferMarkItDown: opts.markitdown === true,
          ocr: opts.ocr,
        },
      );
      for (const m of manifest) {
        deps.out(`${m.output}  (${m.kind}, ${m.tool})`);
        for (const w of m.warnings) deps.out(`  ! ${w}`);
      }
    });

  addChangeCommands(program, deps, root);
  addServeCommand(program, deps, root);
  return program;
}
