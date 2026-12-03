import { useEvents, useUsage } from '../api/hooks.js';
import { BarChart } from '../components/charts.js';
import { HBarList } from '../components/HBarList.js';
import { Card, Cell, Empty, PageHeader, Query, Table, usd, when } from '../components/ui.js';

const cents = (value: number) => Math.round(value * 100) / 100;

const byCost = (record: Record<string, number>) =>
  Object.entries(record)
    .toSorted((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value: cents(value) }));

/** Sprints in order (sprint 0, 1, 2...), not by cost. */
export const bySprint = (record: Record<string, number>) =>
  Object.entries(record)
    .toSorted((a, b) => Number(a[0]) - Number(b[0]))
    .map(([sprint, value]) => ({ label: `Sprint ${sprint}`, value: cents(value) }));

/** Screen 10: the event log and AI usage per agent and sprint. */
export function Logs() {
  const usage = useUsage();
  const events = useEvents();
  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title="Logs and cost" />
      <Query query={usage}>
        {({ summary }) => (
          <>
            <p className="text-sm text-slate-600">
              Total AI spend:{' '}
              <span className="font-semibold text-slate-900">{usd(summary.totalUsd)}</span>
              {summary.estimated ? ' (some costs are estimates)' : ''}
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                {Object.keys(summary.byAgent).length === 0 ? (
                  <Empty>No usage yet.</Empty>
                ) : (
                  <HBarList title="Cost by agent" points={byCost(summary.byAgent)} format={usd} />
                )}
              </Card>
              <Card>
                {Object.keys(summary.bySprint).length === 0 ? (
                  <Empty>No sprint spend yet.</Empty>
                ) : (
                  <BarChart
                    title="Cost by sprint (USD)"
                    unit="USD"
                    points={bySprint(summary.bySprint)}
                  />
                )}
              </Card>
            </div>
          </>
        )}
      </Query>
      <Card title="Events">
        <Query query={events}>
          {(list) =>
            list.length === 0 ? (
              <Empty>No events yet.</Empty>
            ) : (
              <Table head={['When', 'From → to', 'What', 'By', 'Gate']}>
                {list.toReversed().map((e, i) => (
                  <tr key={`${e.at}-${String(i)}`}>
                    <Cell className="whitespace-nowrap text-xs text-slate-600">{when(e.at)}</Cell>
                    <Cell className="text-xs">
                      {e.from} → {e.to}
                    </Cell>
                    <Cell>{e.summary}</Cell>
                    <Cell>{e.by}</Cell>
                    <Cell>{e.gate ? `${e.gate} ${e.decision ?? ''}` : ''}</Cell>
                  </tr>
                ))}
              </Table>
            )
          }
        </Query>
      </Card>
    </div>
  );
}
