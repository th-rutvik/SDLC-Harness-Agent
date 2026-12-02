import type { Traceability } from '../schemas/logs.js';
import type { Ticket } from '../schemas/ticket.js';

export type Priority = 'must' | 'should' | 'could' | 'wont';
export type TestOutcome = 'pass' | 'fail' | 'not_run';

export interface RequirementRef {
  id: string;
  priority: Priority;
}

export interface TestResultRef {
  id: string;
  result: TestOutcome;
  /** Requirements this test verifies (from the test plan). */
  requirements: readonly string[];
}

export interface DemoRef {
  sprint: number;
  tickets: readonly string[];
}

export interface TraceInput {
  requirements: readonly RequirementRef[];
  tickets: readonly Ticket[];
  tests: readonly TestResultRef[];
  demos?: readonly DemoRef[];
  now?: Date;
}

/** Builds TRACEABILITY.json: requirement → tickets → PRs → tests → demo (§12). */
export function buildTraceability(input: TraceInput): Traceability {
  return {
    schemaVersion: 1,
    updatedAt: (input.now ?? new Date()).toISOString(),
    requirements: input.requirements.map((req) => {
      const tickets = input.tickets.filter((t) => t.linkedRequirements.includes(req.id));
      const ticketIds = tickets.map((t) => t.id);
      return {
        id: req.id,
        priority: req.priority,
        tickets: ticketIds,
        prs: tickets.map((t) => t.prUrl).filter((url): url is string => url !== null),
        tests: input.tests
          .filter((test) => test.requirements.includes(req.id))
          .map((test) => ({ id: test.id, result: test.result })),
        demoSprint: firstDemo(ticketIds, input.demos ?? []),
      };
    }),
  };
}

function firstDemo(ticketIds: readonly string[], demos: readonly DemoRef[]): number | null {
  const sprints = demos
    .filter((d) => d.tickets.some((t) => ticketIds.includes(t)))
    .map((d) => d.sprint);
  return sprints.length > 0 ? Math.min(...sprints) : null;
}

export interface CoverageGaps {
  /** Requirements (except Won't) that no ticket covers. Flagged by the scrum-master. */
  noTicket: string[];
  /** Requirements (except Won't) with no test at all. Flagged by QA. */
  noTest: string[];
  /** Requirements with at least one failing test. */
  failing: string[];
}

export function coverageGaps(trace: Traceability): CoverageGaps {
  const active = trace.requirements.filter((r) => r.priority !== 'wont');
  return {
    noTicket: active.filter((r) => r.tickets.length === 0).map((r) => r.id),
    noTest: active.filter((r) => r.tests.length === 0).map((r) => r.id),
    failing: active.filter((r) => r.tests.some((t) => t.result === 'fail')).map((r) => r.id),
  };
}

/**
 * The release gate blocks when any MVP (Must) requirement lacks a passing test,
 * or has a failing one (§12).
 */
export function releaseBlockers(trace: Traceability): string[] {
  return trace.requirements
    .filter((r) => r.priority === 'must')
    .filter(
      (r) => !r.tests.some((t) => t.result === 'pass') || r.tests.some((t) => t.result === 'fail'),
    )
    .map((r) => r.id);
}
