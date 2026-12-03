import { useState } from 'react';

import { useTickets } from '../api/hooks.js';
import type { Ticket, TicketStatus } from '../api/types.js';
import { Badge, Empty, PageHeader, Query } from '../components/ui.js';

export const COLUMNS: { label: string; statuses: TicketStatus[] }[] = [
  { label: 'To do', statuses: ['todo', 'ready'] },
  { label: 'In progress', statuses: ['in_progress', 'changes_requested'] },
  { label: 'Review', statuses: ['in_review', 'dev_tested'] },
  { label: 'QA', statuses: ['in_qa'] },
  { label: 'Done', statuses: ['done'] },
  { label: 'Blocked / stale', statuses: ['blocked', 'stale'] },
];

type GroupBy = 'sprint' | 'assignee' | 'repo';

export function groupKey(t: Ticket, by: GroupBy): string {
  if (by === 'sprint') return t.sprint === null ? 'Unplanned' : `Sprint ${String(t.sprint)}`;
  if (by === 'assignee') return t.assignee;
  return t.repo === t.service ? t.repo : `${t.repo} / ${t.service}`;
}

function TicketCard({ t }: Readonly<{ t: Ticket }>) {
  const stale = t.status === 'stale';
  return (
    <li
      className={`rounded-md border bg-white p-2 text-sm shadow-sm ${stale ? 'border-amber-400 ring-1 ring-amber-300' : 'border-slate-200'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="whitespace-nowrap font-mono text-xs text-slate-600">{t.id}</span>
        <span className="flex gap-1">
          {stale ? <Badge tone="warning">stale</Badge> : null}
          {t.status === 'blocked' ? <Badge tone="critical">blocked</Badge> : null}
          {t.priority === 'P0' ? <Badge tone="critical">P0</Badge> : null}
          <Badge>{t.storyPoints} pt</Badge>
        </span>
      </div>
      <p className="mt-1 font-medium">{t.title}</p>
      <p className="mt-1 text-xs text-slate-500">
        {t.assignee}
        {t.changeRequest ? ` · ${t.changeRequest}` : ''}
      </p>
    </li>
  );
}

function Swimlane({ title, tickets }: Readonly<{ title: string; tickets: Ticket[] }>) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold text-slate-700">
        {title} <span className="font-normal text-slate-500">({tickets.length})</span>
      </h2>
      <div className="grid grid-cols-6 gap-3">
        {COLUMNS.map((col) => {
          const cards = tickets.filter((t) => col.statuses.includes(t.status));
          return (
            <div key={col.label} className="min-w-0 rounded-md bg-slate-100 p-2">
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                {col.label} ({cards.length})
              </h3>
              <ul className="space-y-2">
                {cards.map((t) => (
                  <TicketCard key={t.id} t={t} />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Lanes({ tickets, by }: Readonly<{ tickets: Ticket[]; by: GroupBy }>) {
  if (tickets.length === 0)
    return <Empty>No tickets yet. The scrum-master writes them in the backlog phase.</Empty>;
  const groups = [...new Set(tickets.map((t) => groupKey(t, by)))].toSorted((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  return (
    <>
      {groups.map((g) => (
        <Swimlane key={g} title={g} tickets={tickets.filter((t) => groupKey(t, by) === g)} />
      ))}
    </>
  );
}

/** Screen 4: Kanban by sprint, assignee or repo/service; stale tickets highlighted. */
export function Board() {
  const tickets = useTickets();
  const [by, setBy] = useState<GroupBy>('sprint');
  return (
    <div>
      <PageHeader title="Board">
        <label className="text-sm">
          Group by{' '}
          <select
            className="rounded border border-slate-300 px-2 py-1"
            value={by}
            onChange={(e) => {
              setBy(e.target.value as GroupBy);
            }}
          >
            <option value="sprint">Sprint</option>
            <option value="assignee">Assignee</option>
            <option value="repo">Repo / service</option>
          </select>
        </label>
      </PageHeader>
      <Query query={tickets}>{(list) => <Lanes tickets={list} by={by} />}</Query>
    </div>
  );
}
