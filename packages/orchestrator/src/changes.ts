import { join } from 'node:path';

import {
  ChangeStore,
  forgePaths,
  type AgentResult,
  type ChangeRequestMeta,
  type Ticket,
} from '@sprintforge/core';

import { delegate, type DelegateDeps } from './delegate.js';
import { docs } from './steps/paths.js';
import { writeTraceability } from './trace.js';

export type ChangeDecision = 'approve_now' | 'approve_later' | 'reject' | 'pause';

export type Classification = ChangeRequestMeta['classification'];

/** Which agent bumps which artifact when a CR is applied (§13.2 step 4). */
const OWNER: Readonly<Record<string, { agent: string; path: string }>> = {
  PRD: { agent: 'product-manager', path: docs.prd },
  TECH_STACK: { agent: 'solution-architect', path: docs.techStack },
  HLD: { agent: 'solution-architect', path: docs.hld },
  API_CONTRACT: { agent: 'solution-architect', path: docs.apiContract },
  ERD: { agent: 'database-designer', path: docs.erd },
  DB_SCHEMA: { agent: 'database-designer', path: docs.dbSchema },
  UI_SPEC: { agent: 'ui-ux-designer', path: join(docs.ui, 'SCREENS.md') },
};

/** Artifact names → the keys tickets use in `builtAgainst`. */
const BUILT_AGAINST_KEY: Readonly<Record<string, string>> = {
  PRD: 'prd',
  API_CONTRACT: 'apiContract',
  DB_SCHEMA: 'dbSchema',
};

export interface ChangeOutcome {
  cr: string;
  status: 'approved' | 'rejected' | 'proposed';
  classification: Classification;
  staleTickets: string[];
}

const crPath = (id: string) => join(forgePaths.changes, `${id}.md`);

function classificationOf(result: AgentResult): Classification {
  const value = result.data.classification;
  return value === 'MAJOR' || value === 'PATCH' ? value : 'MINOR';
}

/** Step 1–2: create the CR and let the change-manager write the impact analysis. */
export async function analyzeChange(
  deps: DelegateDeps,
  request: string,
  requestedBy: string,
): Promise<{ meta: ChangeRequestMeta; result: AgentResult }> {
  const store = new ChangeStore(deps.project.root);
  const title = request.split('\n')[0]?.slice(0, 80) ?? 'Change request';
  const created = await store.create({ title, request, requestedBy, now: deps.project.now() });
  const result = await delegate(deps, {
    agent: 'change-manager',
    mode: 'analyze',
    task: `Write the impact analysis for ${created.id}.`,
    inputs: [crPath(created.id), `${forgePaths.docs}/`, `${forgePaths.tickets}/`, docs.roadmap],
    outputs: [crPath(created.id)],
    template: join(deps.project.pluginDir, 'templates', 'change-request.template.md'),
  });
  const bumps = Array.isArray(result.data.artifactBumps) ? result.data.artifactBumps : [];
  // The bumps are stored in the CR so a person can decide later (`sprintforge decide`).
  const meta = await store.update(created.id, {
    status: 'proposed',
    classification: classificationOf(result),
    artifactBumps: bumps,
  });
  return { meta, result };
}

interface ArtifactBump {
  artifact: string;
  to?: string;
}

async function reviseArtifacts(
  deps: DelegateDeps,
  cr: string,
  bumps: readonly ArtifactBump[],
): Promise<void> {
  for (const bump of bumps) {
    const owner = OWNER[bump.artifact];
    if (!owner) continue;
    await delegate(deps, {
      agent: owner.agent,
      mode: 'revise',
      task: `Apply ${cr} to ${bump.artifact}${bump.to ? ' (target version ' + bump.to + ')' : ''}; add a changelog entry naming ${cr}.`,
      inputs: [crPath(cr), owner.path],
      outputs: [owner.path],
    });
  }
}

/** Current artifact versions, keyed like ticket `builtAgainst`. */
async function currentVersions(deps: DelegateDeps): Promise<Record<string, string>> {
  const versions: Record<string, string> = {};
  for (const a of await deps.project.store.list()) {
    const key = BUILT_AGAINST_KEY[a.artifact];
    if (key) versions[key] = a.version;
  }
  return versions;
}

/** Steps 4–5: apply an approved CR — bump artifacts, mark stale tickets, add tickets, re-plan. */
export async function applyChange(
  deps: DelegateDeps,
  cr: string,
  analysisData: Record<string, unknown>,
  targetSprint: number | null,
): Promise<string[]> {
  const store = new ChangeStore(deps.project.root);
  await store.update(cr, { status: 'approved', targetSprint });
  const bumps = Array.isArray(analysisData.artifactBumps)
    ? (analysisData.artifactBumps as ArtifactBump[])
    : [];
  await reviseArtifacts(deps, cr, bumps);
  const stale = await deps.project.tickets.markStale(
    await currentVersions(deps),
    'change-manager',
    cr,
  );
  await delegate(deps, {
    agent: 'change-manager',
    mode: 'apply',
    task: `Apply approved ${cr}: create the new tickets (changeRequest: "${cr}") and re-check stale ones.`,
    inputs: [crPath(cr), `${forgePaths.tickets}/`],
    outputs: [`${forgePaths.tickets}/CH-*.json`, crPath(cr)],
    context: { staleTickets: stale, targetSprint },
  });
  await delegate(deps, {
    agent: 'scrum-master',
    mode: 'replan',
    task: `Re-plan the roadmap after ${cr} (bump ROADMAP.md with cr: ${cr}, so the dashboard can show before/after).`,
    inputs: [docs.roadmap, `${forgePaths.tickets}/`, crPath(cr)],
    outputs: [docs.roadmap],
  });
  await writeTraceability(deps.project.root, deps.project.now());
  return stale;
}

/** Autopilot may approve MINOR/PATCH changes on its own, never MAJOR ones (§13.2 step 3). */
export function autopilotDecision(classification: Classification): ChangeDecision {
  return classification === 'MAJOR' ? 'pause' : 'approve_now';
}

export interface ChangeRunner {
  readonly state: { status: string; sprint: number | null };
  readonly project: { intake: { mode: string } };
  delegateDeps(): DelegateDeps;
  send(
    event: { type: 'START_CR' } | { type: 'CR_DONE' },
    summary: string,
    by: string,
  ): Promise<void>;
}

/**
 * `/forge:change` (§13.2): open a CR, analyze its impact, decide, then apply or
 * reject it and return to where the run was. Without an explicit decision,
 * autopilot decides (never MAJOR) and other modes leave the CR proposed.
 */
export async function runChangeRequest(
  forge: ChangeRunner,
  request: string,
  options: { decision?: ChangeDecision; requestedBy?: string } = {},
): Promise<ChangeOutcome> {
  if (forge.state.status !== 'CHANGE_REQUEST')
    await forge.send({ type: 'START_CR' }, 'change requested', options.requestedBy ?? 'user');
  const deps = forge.delegateDeps();
  const { meta, result } = await analyzeChange(deps, request, options.requestedBy ?? 'user');
  const autopilot = forge.project.intake.mode === 'autopilot';
  const decision =
    options.decision ?? (autopilot ? autopilotDecision(meta.classification) : 'pause');
  return decideChange(forge, meta, result.data, decision);
}

/** Applies a person's decision on a proposed CR (`sprintforge decide CR-NNN now|later|reject`). */
export async function decideProposedChange(
  forge: ChangeRunner,
  cr: string,
  decision: ChangeDecision,
): Promise<ChangeOutcome> {
  const { meta } = await new ChangeStore(forge.delegateDeps().project.root).read(cr);
  if (meta.status !== 'proposed') throw new Error(`${cr} is ${meta.status}, not proposed`);
  return decideChange(forge, meta, { artifactBumps: meta.artifactBumps ?? [] }, decision);
}

async function decideChange(
  forge: ChangeRunner,
  meta: ChangeRequestMeta,
  analysisData: Record<string, unknown>,
  decision: ChangeDecision,
): Promise<ChangeOutcome> {
  const deps = forge.delegateDeps();
  if (decision === 'pause')
    return {
      cr: meta.id,
      status: 'proposed',
      classification: meta.classification,
      staleTickets: [],
    };
  if (decision === 'reject') {
    await new ChangeStore(deps.project.root).update(meta.id, { status: 'rejected' });
    await forge.send({ type: 'CR_DONE' }, `${meta.id} rejected`, 'user');
    return {
      cr: meta.id,
      status: 'rejected',
      classification: meta.classification,
      staleTickets: [],
    };
  }
  const sprint = forge.state.sprint;
  const target = decision === 'approve_later' ? (sprint ?? 0) + 1 : sprint;
  const stale = await applyChange(deps, meta.id, analysisData, target);
  await forge.send({ type: 'CR_DONE' }, `${meta.id} approved (${meta.classification})`, 'user');
  return {
    cr: meta.id,
    status: 'approved',
    classification: meta.classification,
    staleTickets: stale,
  };
}

/**
 * Closes approved CRs whose tickets are all done (§13.2: approved → done).
 * A CR with no tickets yet stays approved. Returns the closed CR ids.
 */
export async function closeDeliveredChanges(
  root: string,
  tickets: readonly Ticket[],
): Promise<string[]> {
  const store = new ChangeStore(root);
  const closed: string[] = [];
  for (const cr of await store.list()) {
    if (cr.status !== 'approved') continue;
    const linked = tickets.filter((t) => t.changeRequest === cr.id);
    if (linked.length === 0 || linked.some((t) => t.status !== 'done')) continue;
    await store.update(cr.id, { status: 'done' });
    closed.push(cr.id);
  }
  return closed;
}
