import { Link, Navigate } from '@tanstack/react-router';

import { useEvents, useSprints, useStatus, useTickets } from '../api/hooks.js';
import type { RunStatus, Sprint, Ticket } from '../api/types.js';
import { Badge, Card, Cell, Empty, PageHeader, Query, Table, when } from '../components/ui.js';

/** The main flow in order; gates sit on the review states (§8). */
export const PHASES: readonly { state: string; label: string; gate?: string }[] = [
  { state: 'INTAKE', label: 'Intake' },
  { state: 'DISCOVERY', label: 'Discovery' },
  { state: 'PRD_REVIEW', label: 'PRD review', gate: 'G1' },
  { state: 'STACK_PROPOSAL', label: 'Stack proposal' },
  { state: 'STACK_REVIEW', label: 'Stack review', gate: 'G2' },
  { state: 'TOOL_SETUP', label: 'Tool setup' },
  { state: 'ARCHITECTURE', label: 'Architecture' },
  { state: 'ARCH_REVIEW', label: 'Architecture review', gate: 'G3' },
  { state: 'BACKLOG', label: 'Backlog' },
  { state: 'ROADMAP_REVIEW', label: 'Roadmap review', gate: 'G4' },
  { state: 'SPRINT', label: 'Sprints', gate: 'G5' },
  { state: 'RELEASE_PREP', label: 'Release prep' },
  { state: 'RELEASE', label: 'Release', gate: 'G6' },
  { state: 'MAINTENANCE', label: 'Maintenance' },
];

export const SPRINT_PHASES = [
  'PLANNING',
  'CONTRACT_LOCK',
  'BUILD',
  'INTEGRATION',
  'DEV_TEST',
  'PR_REVIEW',
  'QA',
  'DEMO',
  'RETRO',
  'SPRINT_REVIEW',
];

/** Index of the current main-flow phase (sprint-done and hotfix states map to their neighbours). */
export function phaseIndex(state: string): number {
  const aliases: Record<string, string> = {
    SPRINT_START: 'SPRINT',
    SPRINT_DONE: 'SPRINT',
    HOTFIX_RELEASE: 'MAINTENANCE',
    CODEBASE_ANALYSIS: 'DISCOVERY',
  };
  return PHASES.findIndex((p) => p.state === (aliases[state] ?? state));
}

/** Where phase `i` stands relative to the current one. */
export function stepState(i: number, current: number): 'done' | 'current' | 'todo' {
  if (i < current) return 'done';
  return i === current ? 'current' : 'todo';
}

const MARK = { done: '✓ ', current: '● ', todo: '' } as const;
const SPRINT_STEP_CLASS = {
  done: 'text-green-800',
  current: 'font-semibold text-slate-900',
  todo: 'text-slate-500',
} as const;

function Timeline({ status }: Readonly<{ status: RunStatus }>) {
  const current = phaseIndex(status.state?.state ?? 'INTAKE');
  return (
    <ol className="flex flex-wrap gap-2" aria-label="Phases">
      {PHASES.map((p, i) => {
        const step = stepState(i, current);
        const waiting = status.state?.pendingGate ? 'warning' : 'info';
        const tone = { done: 'good', current: waiting, todo: 'neutral' } as const;
        const mark = MARK[step];
        return (
          <li key={p.state} aria-current={i === current ? 'step' : undefined}>
            <Badge tone={tone[step]}>
              {mark}
              {p.label}
              {p.gate ? ` · ${p.gate}` : ''}
            </Badge>
          </li>
        );
      })}
    </ol>
  );
}

function SprintPhases({ phase }: Readonly<{ phase: string }>) {
  const current = SPRINT_PHASES.indexOf(phase);
  return (
    <ol className="mt-3 flex flex-wrap gap-1 text-xs" aria-label="Sprint steps">
      {SPRINT_PHASES.map((p, i) => (
        <li key={p} className={SPRINT_STEP_CLASS[stepState(i, current)]}>
          {i < current ? '✓ ' : ''}
          {p.replace('_', ' ').toLowerCase()}
          {i < SPRINT_PHASES.length - 1 ? ' →' : ''}
        </li>
      ))}
    </ol>
  );
}

/** Tickets being built right now, each in its own worktree. */
function Activity({ tickets, sprints }: Readonly<{ tickets: Ticket[]; sprints: Sprint[] }>) {
  const active = tickets.filter((t) =>
    ['in_progress', 'in_review', 'changes_requested', 'dev_tested', 'in_qa'].includes(t.status),
  );
  if (active.length === 0) return <Empty>No ticket is being worked on right now.</Empty>;
  const worktrees = Object.assign(
    {},
    ...sprints.map((s) => s.run.worktrees),
  ) as Sprint['run']['worktrees'];
  return (
    <Table head={['Ticket', 'Agent', 'Status', 'Worktree branch']}>
      {active.map((t) => (
        <tr key={t.id}>
          <Cell>
            <span className="font-mono text-xs">{t.id}</span> {t.title}
          </Cell>
          <Cell>{t.assignee}</Cell>
          <Cell>
            <Badge tone="info">{t.status.replace('_', ' ')}</Badge>
          </Cell>
          <Cell className="font-mono text-xs">{worktrees[t.id]?.branch ?? t.branch ?? '—'}</Cell>
        </tr>
      ))}
    </Table>
  );
}

export function Pipeline() {
  const status = useStatus();
  const tickets = useTickets();
  const sprints = useSprints();
  const events = useEvents();
  return (
    <Query query={status}>
      {(s) =>
        !s.project ? (
          <Navigate to="/new" />
        ) : (
          <div className="space-y-4">
            <PageHeader title="Pipeline">
              {s.state?.pendingGate ? (
                <Link to="/approvals" className="text-sm font-medium text-amber-900 underline">
                  {s.state.pendingGate} is waiting for you
                </Link>
              ) : null}
            </PageHeader>
            <Card title="Phases">
              <Timeline status={s} />
              {s.state?.sprintPhase ? <SprintPhases phase={s.state.sprintPhase} /> : null}
            </Card>
            <Card title="Agent activity">
              <Query query={tickets}>
                {(t) => <Activity tickets={t} sprints={sprints.data ?? []} />}
              </Query>
            </Card>
            <Card title="Latest events">
              <Query query={events}>
                {(e) => (
                  <ul className="space-y-1 text-sm">
                    {e
                      .slice(-10)
                      .toReversed()
                      .map((ev, i) => (
                        <li key={`${ev.at}-${String(i)}`}>
                          <span className="text-slate-500">{when(ev.at)}</span> · {ev.summary}{' '}
                          <span className="text-slate-500">({ev.by})</span>
                        </li>
                      ))}
                  </ul>
                )}
              </Query>
            </Card>
          </div>
        )
      }
    </Query>
  );
}
