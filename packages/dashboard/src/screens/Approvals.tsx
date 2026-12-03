import { useState } from 'react';

import { useApprovals, useDecideGate, useStatus } from '../api/hooks.js';
import type { PendingGate } from '../api/types.js';
import { Button, Card, Empty, ErrorNote, PageHeader, Query } from '../components/ui.js';

function GateCard({ pending, busy }: Readonly<{ pending: PendingGate; busy: boolean }>) {
  const decide = useDecideGate();
  const [feedback, setFeedback] = useState('');
  const [asking, setAsking] = useState(false);
  const disabled = busy || decide.isPending;
  return (
    <Card title={`${pending.gate} is waiting for your decision`}>
      <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">
        {pending.summary}
      </pre>
      {asking ? (
        <div className="mt-3">
          <label htmlFor={`fb-${pending.gate}`} className="block text-sm font-medium">
            What should change? (this becomes a change request)
          </label>
          <textarea
            id={`fb-${pending.gate}`}
            rows={3}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            value={feedback}
            onChange={(e) => {
              setFeedback(e.target.value);
            }}
          />
        </div>
      ) : null}
      <div className="mt-3 flex gap-2">
        {asking ? (
          <>
            <Button
              disabled={disabled || feedback.trim() === ''}
              onClick={() => {
                decide.mutate({
                  gate: pending.gate,
                  body: { decision: 'request_changes', feedback: feedback.trim() },
                });
              }}
            >
              Send change request
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setAsking(false);
              }}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button
              disabled={disabled}
              onClick={() => {
                decide.mutate({ gate: pending.gate, body: { decision: 'approve' } });
              }}
            >
              Approve {pending.gate}
            </Button>
            <Button
              variant="secondary"
              disabled={disabled}
              onClick={() => {
                setAsking(true);
              }}
            >
              Request changes
            </Button>
          </>
        )}
      </div>
      <ErrorNote error={decide.error} />
    </Card>
  );
}

/** Screen 8: every pending gate, with approve and request-changes actions. */
export function Approvals() {
  const approvals = useApprovals();
  const status = useStatus();
  const busy = status.data?.running ?? false;
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Approval inbox" />
      <Query query={approvals}>
        {(list) =>
          list.length === 0 ? (
            <Empty>
              {busy
                ? 'The team is working. Gates appear here when they need you.'
                : 'Nothing is waiting for approval.'}
            </Empty>
          ) : (
            list.map((p) => <GateCard key={p.gate} pending={p} busy={busy} />)
          )
        }
      </Query>
    </div>
  );
}
