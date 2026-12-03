import { access } from 'node:fs/promises';
import { join } from 'node:path';

import { forgePaths } from '@sprintforge/core';
import { prepareSources } from '@sprintforge/parsers';

import { delegate, EscalationError, type DelegateDeps } from '../delegate.js';
import { releasePrep } from '../release.js';
import { writeTraceability } from '../trace.js';
import { docs, template } from './paths.js';
import { setupToolchain } from './tool-setup.js';

export interface StepResult {
  summary: string;
  /** Extra machine events to send before NEXT (e.g. the number of sprints). */
  totalSprints?: number;
}

export type Step = (deps: DelegateDeps) => Promise<StepResult>;

async function requireFiles(
  deps: DelegateDeps,
  agent: string,
  paths: readonly string[],
): Promise<void> {
  const missing: string[] = [];
  for (const path of paths) {
    try {
      await access(join(deps.project.root, path));
    } catch {
      missing.push(path);
    }
  }
  if (missing.length > 0) throw new EscalationError(agent, [`did not write ${missing.join(', ')}`]);
}

const intakeContext = (deps: DelegateDeps) => ({
  mode: deps.project.intake.mode,
  summary: deps.project.intake.summary,
  constraints: deps.project.intake.constraints,
  integrations: deps.project.intake.integrations,
  headless: true,
});

const codebaseAnalysis: Step = async (deps) => {
  const repo = deps.project.intake.existingRepo ?? '.';
  await delegate(deps, {
    agent: 'codebase-analyst',
    task: 'Reverse-engineer the existing codebase before any planning.',
    inputs: [repo, forgePaths.intake],
    outputs: [
      `${docs.asIs}/ (OVERVIEW, MODULES, ERD, API_INVENTORY, CONVENTIONS, TECH_DEBT, REUSE)`,
    ],
  });
  await requireFiles(deps, 'codebase-analyst', [join(docs.asIs, 'CONVENTIONS.md')]);
  return { summary: 'as-is analysis written' };
};

async function analyzeDocuments(deps: DelegateDeps): Promise<string[]> {
  const files = deps.project.intake.documents.map((d) => join(deps.project.root, d.path));
  const manifest = await prepareSources(deps.project.root, files);
  await delegate(deps, {
    agent: 'document-analyst',
    task: 'Extract requirements and write the gap report from the converted documents.',
    inputs: [...manifest.map((m) => m.output), join('.forge/docs/source', 'manifest.json')],
    outputs: [docs.extract, docs.gapReport],
    context: intakeContext(deps),
  });
  await requireFiles(deps, 'document-analyst', [docs.extract, docs.gapReport]);
  return [docs.extract, docs.gapReport];
}

const discovery: Step = async (deps) => {
  const isDocument = deps.project.intake.inputType === 'document';
  const inputs = isDocument ? await analyzeDocuments(deps) : [forgePaths.intake];
  await delegate(deps, {
    agent: 'product-manager',
    mode: isDocument ? 'prd' : 'discovery',
    task: isDocument
      ? 'Write PRD 1.0.0 from the requirements extract, the gap report and the answers.'
      : 'Run product discovery for this idea, then write PRD 1.0.0.',
    inputs: [...inputs, forgePaths.intake],
    outputs: [docs.prd],
    template: template(deps.project.pluginDir, 'PRD.template.md'),
    context: { ...intakeContext(deps), idea: deps.project.intake.idea },
  });
  await requireFiles(deps, 'product-manager', [docs.prd]);
  await deps.project.store.read(docs.prd); // throws if the front matter is not a valid versioned artifact
  return { summary: 'PRD written' };
};

const stackProposal: Step = async (deps) => {
  const result = await delegate(deps, {
    agent: 'solution-architect',
    mode: 'stack',
    task: 'Recommend the tech stack, repository setup and application architecture, with ADRs.',
    inputs: [docs.prd, forgePaths.intake, join(deps.project.pluginDir, 'stack-packs')],
    outputs: [docs.techStack, `${docs.adrDir}/ADR-NNNN-*.md`],
    template: template(deps.project.pluginDir, 'ADR.template.md'),
    context: intakeContext(deps),
  });
  await requireFiles(deps, 'solution-architect', [docs.techStack]);
  await setupToolchain(deps, result.data, { writeOnly: true });
  return { summary: 'tech stack proposed' };
};

const toolSetup: Step = async (deps) => {
  const toolchain = await setupToolchain(deps, null, { writeOnly: false });
  const missing = toolchain.clis
    .filter((c) => c.status !== 'ready' && !c.optional)
    .map((c) => c.name);
  const missingNote = missing.length > 0 ? '; missing ' + missing.join(', ') : '';
  return { summary: `toolchain: ${toolchain.packs.join(', ') || 'no packs'}${missingNote}` };
};

const architecture: Step = async (deps) => {
  const common = {
    inputs: [docs.prd, docs.techStack, forgePaths.toolchain],
    context: intakeContext(deps),
  };
  await delegate(deps, {
    agent: 'database-designer',
    task: 'Design the ERD, DB schema, migrations and synthetic seed plan.',
    outputs: [docs.erd, docs.dbSchema],
    ...common,
  });
  await delegate(deps, {
    agent: 'ui-ux-designer',
    task: 'Write the screen inventory, design tokens and wireframes or Figma mapping.',
    outputs: [`${docs.ui}/SCREENS.md`, `${docs.ui}/TOKENS.json`],
    ...common,
  });
  await delegate(deps, {
    agent: 'solution-architect',
    mode: 'architecture',
    task: 'Write the HLD, LLDs, API contract, threat model, NFRs, risks and coding standards.',
    outputs: [docs.hld, docs.apiContract],
    template: template(deps.project.pluginDir, 'HLD.template.md'),
    ...common,
    inputs: [...common.inputs, docs.erd, docs.dbSchema, `${docs.ui}/SCREENS.md`],
  });
  await requireFiles(deps, 'solution-architect', [docs.hld, docs.apiContract, docs.dbSchema]);
  return { summary: 'architecture written' };
};

const backlog: Step = async (deps) => {
  const inputs = [
    docs.prd,
    docs.hld,
    docs.apiContract,
    docs.dbSchema,
    forgePaths.toolchain,
    forgePaths.config,
  ];
  await delegate(deps, {
    agent: 'scrum-master',
    mode: 'backlog',
    task: 'Break the PRD and design into tickets, starting with Sprint 0 (Foundation).',
    inputs,
    outputs: [`${forgePaths.tickets}/<ID>.json`],
    template: template(deps.project.pluginDir, 'ticket.template.json'),
  });
  const roadmap = await delegate(deps, {
    agent: 'scrum-master',
    mode: 'roadmap',
    task: 'Order the tickets into sprints and write the roadmap.',
    inputs: [...inputs, `${forgePaths.tickets}/`],
    outputs: [docs.roadmap],
  });
  await requireFiles(deps, 'scrum-master', [docs.roadmap]);
  await writeTraceability(deps.project.root, deps.project.now());
  const tickets = await deps.project.tickets.list();
  if (tickets.length === 0) throw new EscalationError('scrum-master', ['no tickets were written']);
  const sprints = Number(roadmap.data.sprints ?? 0);
  return {
    summary: `${tickets.length} tickets, ${sprints} sprints`,
    totalSprints: Math.max(1, sprints),
  };
};

/** Work for each pre-sprint state (sprint states arrive in build-plan Phase 6). */
export const STEPS: Readonly<Record<string, Step>> = {
  CODEBASE_ANALYSIS: codebaseAnalysis,
  DISCOVERY: discovery,
  STACK_PROPOSAL: stackProposal,
  TOOL_SETUP: toolSetup,
  ARCHITECTURE: architecture,
  BACKLOG: backlog,
  RELEASE_PREP: releasePrep,
};
