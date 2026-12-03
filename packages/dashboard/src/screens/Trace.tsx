import { useTickets, useTrace } from '../api/hooks.js';
import type { TraceRow } from '../api/types.js';
import { Badge, Card, Cell, Empty, PageHeader, Query, Table } from '../components/ui.js';

export type Coverage = 'failing' | 'no ticket' | 'no test' | 'not run' | 'covered' | 'won’t';

/** One status per requirement; the worst problem wins. */
export function coverage(row: TraceRow): Coverage {
  if (row.priority === 'wont') return 'won’t';
  if (row.tests.some((t) => t.result === 'fail')) return 'failing';
  if (row.tickets.length === 0) return 'no ticket';
  if (row.tests.length === 0) return 'no test';
  if (row.tests.some((t) => t.result === 'not_run')) return 'not run';
  return 'covered';
}

const TONE = {
  failing: 'critical',
  'no ticket': 'critical',
  'no test': 'warning',
  'not run': 'warning',
  covered: 'good',
  'won’t': 'neutral',
} as const;

const ROW_CLASS = { critical: 'bg-red-50', warning: 'bg-amber-50', good: '', neutral: '' } as const;

/** Screen 7: requirements × tickets × tests × status, with gaps highlighted. */
export function Trace() {
  const trace = useTrace();
  const tickets = useTickets();
  const statusOf = (id: string) => tickets.data?.find((t) => t.id === id)?.status;
  return (
    <div className="space-y-4">
      <PageHeader title="Traceability" />
      <Query query={trace}>
        {({ trace: t, gaps }) =>
          t.requirements.length === 0 ? (
            <Empty>No requirements yet. They come from the PRD.</Empty>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                {t.requirements.length} requirements · {gaps.noTicket.length} without a ticket ·{' '}
                {gaps.noTest.length} without a test · {gaps.failing.length} failing
              </p>
              <Card>
                <Table head={['Requirement', 'Priority', 'Tickets', 'Tests', 'Demo', 'Coverage']}>
                  {t.requirements.map((r) => {
                    const c = coverage(r);
                    return (
                      <tr key={r.id} className={ROW_CLASS[TONE[c]]}>
                        <Cell className="font-mono text-xs">{r.id}</Cell>
                        <Cell>{r.priority}</Cell>
                        <Cell>
                          {r.tickets.length === 0
                            ? '—'
                            : r.tickets.map((id) => (
                                <span key={id} className="mr-1 inline-block font-mono text-xs">
                                  {id}
                                  {statusOf(id) ? ` (${statusOf(id) ?? ''})` : ''}
                                </span>
                              ))}
                        </Cell>
                        <Cell>
                          {r.tests.length === 0
                            ? '—'
                            : r.tests
                                .map((x) => `${x.id} ${x.result.replace('_', ' ')}`)
                                .join(', ')}
                        </Cell>
                        <Cell>
                          {r.demoSprint === null ? '—' : `sprint ${String(r.demoSprint)}`}
                        </Cell>
                        <Cell>
                          <Badge tone={TONE[c]}>{c}</Badge>
                        </Cell>
                      </tr>
                    );
                  })}
                </Table>
              </Card>
            </>
          )
        }
      </Query>
    </div>
  );
}
