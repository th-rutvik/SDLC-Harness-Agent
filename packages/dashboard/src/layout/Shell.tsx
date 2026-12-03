import { Link, Outlet } from '@tanstack/react-router';

import { useApprovals, useRunAction, useStatus } from '../api/hooks.js';
import { useLiveUpdates } from '../api/live.js';
import type { RunStatus } from '../api/types.js';
import { Badge, Button, ErrorNote, usd, type Tone } from '../components/ui.js';

const NAV = [
  { to: '/', label: 'Pipeline' },
  { to: '/approvals', label: 'Approvals' },
  { to: '/artifacts', label: 'Artifacts' },
  { to: '/board', label: 'Board' },
  { to: '/sprints', label: 'Sprints' },
  { to: '/changes', label: 'Changes' },
  { to: '/trace', label: 'Traceability' },
  { to: '/logs', label: 'Logs & cost' },
  { to: '/settings', label: 'Settings' },
] as const;

export function statusTone(status: RunStatus): { tone: Tone; label: string } {
  const s = status.state;
  if (!s) return { tone: 'neutral', label: 'No project' };
  if (s.status === 'BLOCKED') return { tone: 'critical', label: 'Blocked' };
  if (s.status === 'BUDGET_PAUSED') return { tone: 'warning', label: 'Budget paused' };
  if (s.pendingGate) return { tone: 'warning', label: `Waiting at ${s.pendingGate}` };
  if (status.running) return { tone: 'info', label: 'Running' };
  if (s.state === 'MAINTENANCE') return { tone: 'good', label: 'Released' };
  return { tone: 'neutral', label: 'Idle' };
}

/** "SPRINT · sprint 2 BUILD" */
export function whereLabel(s: NonNullable<RunStatus['state']>): string {
  if (s.sprint === null) return s.state;
  const phase = s.sprintPhase ? ` ${s.sprintPhase}` : '';
  return `${s.state} · sprint ${String(s.sprint)}${phase}`;
}

function RunButtons({ status }: Readonly<{ status: RunStatus }>) {
  const action = useRunAction();
  const s = status.state;
  const canResume =
    status.project && !status.running && !s?.pendingGate && s?.state !== 'MAINTENANCE';
  return (
    <span className="ml-auto flex gap-2">
      {status.running ? (
        <Button
          variant="secondary"
          onClick={() => {
            action.mutate('pause');
          }}
          disabled={action.isPending}
        >
          Pause after this step
        </Button>
      ) : null}
      {canResume ? (
        <Button
          onClick={() => {
            action.mutate('resume');
          }}
          disabled={action.isPending}
        >
          Resume
        </Button>
      ) : null}
      <ErrorNote error={action.error} />
    </span>
  );
}

function RunBar({ status }: Readonly<{ status: RunStatus }>) {
  const { tone, label } = statusTone(status);
  const s = status.state;
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-6 py-2 text-sm">
      <Badge tone={tone}>{label}</Badge>
      {s ? <span className="text-slate-600">{whereLabel(s)}</span> : null}
      {status.mode ? <span className="text-slate-600">mode {status.mode}</span> : null}
      <span className="text-slate-600">spent {usd(status.spentUsd)}</span>
      <RunButtons status={status} />
      {status.lastError ? (
        <div className="w-full">
          <ErrorNote error={status.lastError} />
        </div>
      ) : null}
    </div>
  );
}

export function Shell() {
  const connected = useLiveUpdates();
  const status = useStatus();
  const approvals = useApprovals();
  const pending = approvals.data?.length ?? 0;
  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <nav aria-label="Main" className="w-52 shrink-0 border-r border-slate-200 bg-white p-4">
        <p className="mb-4 text-lg font-semibold tracking-tight">SprintForge</p>
        <ul className="space-y-1 text-sm">
          {NAV.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                activeOptions={{ exact: item.to === '/' }}
                className="flex items-center justify-between rounded px-2 py-1.5 text-slate-700 hover:bg-slate-100"
                activeProps={{ className: 'bg-slate-100 font-medium text-slate-900' }}
              >
                {item.label}
                {item.to === '/approvals' && pending > 0 ? (
                  <Badge tone="warning">{pending}</Badge>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs text-slate-500">
          {connected ? 'Live updates on' : 'Live updates reconnecting…'}
        </p>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        {status.data ? <RunBar status={status.data} /> : null}
        <main className="min-w-0 flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
