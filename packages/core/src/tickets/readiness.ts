import type { Ticket } from '../schemas/ticket.js';
import { outdatedArtifacts } from './ticket-store.js';

export interface ReadinessContext {
  /** Requirement IDs in the current PRD. */
  requirements: ReadonlySet<string>;
  /** Latest approved artifact versions, keyed like `builtAgainst`. */
  latestVersions: Readonly<Record<string, string>>;
  /** Every ticket, to check dependency status. */
  tickets: ReadonlyMap<string, Ticket>;
  /** Tickets planned earlier in the same sprint count as satisfied dependencies. */
  plannedBefore?: ReadonlySet<string>;
  /** Optional: true when the design the ticket needs exists (contract op, table, screen). */
  designAvailable?: (ticket: Ticket) => boolean;
}

export interface Readiness {
  ready: boolean;
  reasons: string[];
}

type Check = (t: Ticket, ctx: ReadinessContext) => string | null;

/** The Definition of Ready (PROJECT_BRIEF.md §11; skills/definition-of-ready). */
const CHECKS: readonly Check[] = [
  (t) => (t.acceptanceCriteria.length === 0 ? 'no acceptance criteria' : null),
  (t, ctx) => {
    if (t.linkedRequirements.length === 0) return 'no linked requirement';
    const unknown = t.linkedRequirements.filter((r) => !ctx.requirements.has(r));
    return unknown.length > 0 ? `linked requirements not in the PRD: ${unknown.join(', ')}` : null;
  },
  (t, ctx) =>
    ctx.designAvailable && !ctx.designAvailable(t)
      ? 'the design it needs does not exist yet'
      : null,
  (t, ctx) => {
    const outdated = outdatedArtifacts(t, ctx.latestVersions);
    return outdated.length > 0 ? `built against older versions: ${outdated.join(', ')}` : null;
  },
  (t, ctx) => {
    const open = t.dependsOn.filter(
      (d) => ctx.tickets.get(d)?.status !== 'done' && !(ctx.plannedBefore?.has(d) ?? false),
    );
    return open.length > 0 ? `unresolved dependencies: ${open.join(', ')}` : null;
  },
  (t) => (t.storyPoints > 5 ? `too big (${t.storyPoints} points); split it` : null),
  (t) => (t.repo.trim() === '' || t.service.trim() === '' ? 'repo or service not set' : null),
];

export function checkDefinitionOfReady(ticket: Ticket, ctx: ReadinessContext): Readiness {
  const reasons = CHECKS.map((check) => check(ticket, ctx)).filter((r): r is string => r !== null);
  return { ready: reasons.length === 0, reasons };
}
