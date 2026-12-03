import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { apiUrl } from '../api/client.js';
import { useFileText, useSprints, useTickets } from '../api/hooks.js';
import type { Sprint, Ticket } from '../api/types.js';
import { burndown, velocity } from '../components/chart-data.js';
import { BarChart, LineChart } from '../components/charts.js';
import { Markdown } from '../components/Markdown.js';
import { Badge, Card, Cell, Empty, PageHeader, Query, Table } from '../components/ui.js';

/** Screen 5a: all sprints, with velocity. */
export function SprintList() {
  const sprints = useSprints();
  const tickets = useTickets();
  return (
    <div className="space-y-4">
      <PageHeader title="Sprints" />
      {tickets.data && tickets.data.length > 0 ? (
        <Card>
          <BarChart
            title="Velocity (completed story points)"
            unit="points"
            points={velocity(tickets.data)}
          />
        </Card>
      ) : null}
      <Query query={sprints}>
        {(list) =>
          list.length === 0 ? (
            <Empty>No sprint has started yet.</Empty>
          ) : (
            <Card>
              <Table head={['Sprint', 'Tickets', 'Merged', 'Files']}>
                {list.map((s) => (
                  <tr key={s.sprint}>
                    <Cell>
                      <Link
                        to="/sprints/$sprint"
                        params={{ sprint: String(s.sprint) }}
                        className="font-medium underline"
                      >
                        Sprint {s.sprint}
                      </Link>
                    </Cell>
                    <Cell>{s.run.tickets.length}</Cell>
                    <Cell>{s.run.merged.length}</Cell>
                    <Cell>{s.files.length}</Cell>
                  </tr>
                ))}
              </Table>
            </Card>
          )
        }
      </Query>
    </div>
  );
}

const DOCS = [
  ['plan.md', 'Plan'],
  ['quality-gates.md', 'Quality gates'],
  ['qa-report.md', 'QA report'],
  ['demo.md', 'Demo'],
  ['retro.md', 'Retro'],
] as const;

function SprintDoc({ path }: Readonly<{ path: string }>) {
  const text = useFileText(path);
  if (text.data === undefined) return null;
  if (text.data === null) return <Empty>Not written yet.</Empty>;
  return <Markdown source={text.data} />;
}

function DevTestBadge({
  result,
}: Readonly<{ result: Sprint['run']['devTest'][string] | undefined }>) {
  if (!result) return <>—</>;
  return (
    <Badge tone={result.passed ? 'good' : 'critical'}>{result.passed ? 'passed' : 'failed'}</Badge>
  );
}

function ReviewBadge({
  review,
}: Readonly<{ review: Sprint['run']['reviews'][string] | undefined }>) {
  if (!review) return <>—</>;
  const majors = review.majors > 0 ? ` · ${String(review.majors)} major` : '';
  return (
    <Badge tone={review.verdict === 'approved' ? 'good' : 'warning'}>
      {review.verdict.replace('_', ' ')}
      {majors}
    </Badge>
  );
}

function PullRequests({ sprint, tickets }: Readonly<{ sprint: Sprint; tickets: Ticket[] }>) {
  const reviewFiles = sprint.files.filter((f) => /review/i.test(f));
  return (
    <Table head={['Ticket', 'Dev-test', 'Review', 'Merged', 'PR / review report']}>
      {sprint.run.tickets.map((id) => {
        const t = tickets.find((x) => x.id === id);
        const report = reviewFiles.find((f) => f.includes(id));
        return (
          <tr key={id}>
            <Cell>
              <span className="font-mono text-xs">{id}</span> {t?.title}
            </Cell>
            <Cell>
              <DevTestBadge result={sprint.run.devTest[id]} />
            </Cell>
            <Cell>
              <ReviewBadge review={sprint.run.reviews[id]} />
            </Cell>
            <Cell>{sprint.run.merged.includes(id) ? '✓ merged' : '—'}</Cell>
            <Cell>
              {t?.prUrl ? (
                <a href={t.prUrl} className="underline" target="_blank" rel="noreferrer">
                  PR
                </a>
              ) : null}{' '}
              {report ? (
                <a
                  href={apiUrl('/files', { path: report })}
                  className="underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  review
                </a>
              ) : null}
            </Cell>
          </tr>
        );
      })}
    </Table>
  );
}

function DemoMedia({ sprint }: Readonly<{ sprint: Sprint }>) {
  const media = sprint.files.filter((f) => /\/demo\/.+\.(webm|mp4|png|jpg)$/i.test(f));
  if (media.length === 0) return null;
  return (
    <Card title="Demo recording">
      <div className="grid gap-3 md:grid-cols-2">
        {media.map((f) =>
          /\.(webm|mp4)$/i.test(f) ? (
            <video
              key={f}
              controls
              src={apiUrl('/files', { path: f })}
              className="w-full rounded border border-slate-200"
            >
              <track kind="captions" />
            </video>
          ) : (
            <img
              key={f}
              src={apiUrl('/files', { path: f })}
              alt={`Demo screenshot ${f.split('/').at(-1) ?? ''}`}
              className="rounded border border-slate-200"
            />
          ),
        )}
      </div>
    </Card>
  );
}

function Burndown({ tickets }: Readonly<{ tickets: Ticket[] }>) {
  const points = burndown(tickets);
  if (points.length < 2)
    return (
      <p className="text-sm text-slate-600">
        Burndown: {points.at(-1)?.value ?? 0} story points remaining. The chart appears once the
        sprint spans two days or more.
      </p>
    );
  return <LineChart title="Burndown (remaining story points)" unit="points" points={points} />;
}

/** Screen 5b: plan, burndown, PRs with reviews, quality gates, QA, demo video and retro. */
export function SprintPage({ sprint }: Readonly<{ sprint: number }>) {
  const sprints = useSprints();
  const tickets = useTickets();
  const [doc, setDoc] = useState<(typeof DOCS)[number][0]>('plan.md');
  return (
    <Query query={sprints}>
      {(list) => {
        const s = list.find((x) => x.sprint === sprint);
        if (!s) return <Empty>Sprint {sprint} has not started.</Empty>;
        const sprintTickets = (tickets.data ?? []).filter((t) => s.run.tickets.includes(t.id));
        return (
          <div className="max-w-5xl space-y-4">
            <PageHeader title={`Sprint ${String(sprint)}`} />
            <Card>
              <Burndown tickets={sprintTickets} />
            </Card>
            <Card title="Pull requests">
              <PullRequests sprint={s} tickets={tickets.data ?? []} />
            </Card>
            <DemoMedia sprint={s} />
            <Card>
              <div role="tablist" className="mb-3 flex flex-wrap gap-1 border-b border-slate-200">
                {DOCS.map(([file, label]) => (
                  <button
                    key={file}
                    type="button"
                    role="tab"
                    aria-selected={doc === file}
                    onClick={() => {
                      setDoc(file);
                    }}
                    className={`px-3 py-2 text-sm ${doc === file ? 'border-b-2 border-slate-900 font-medium' : 'text-slate-600'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <SprintDoc path={`${s.dir}/${doc}`} />
            </Card>
          </div>
        );
      }}
    </Query>
  );
}
