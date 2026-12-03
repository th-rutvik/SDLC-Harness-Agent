import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import {
  useArtifact,
  useArtifactVersion,
  useChange,
  useChanges,
  useDecideChange,
  useNewChange,
  useStatus,
} from '../api/hooks.js';
import type { Change, ChangeMeta } from '../api/types.js';
import { DiffView } from '../components/DiffView.js';
import { Markdown } from '../components/Markdown.js';
import {
  Badge,
  Button,
  Card,
  Cell,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  Query,
  Table,
  type Tone,
} from '../components/ui.js';

const ROADMAP = '.forge/sprints/ROADMAP.md';

const STATUS: Record<ChangeMeta['status'], Tone> = {
  proposed: 'warning',
  approved: 'info',
  rejected: 'neutral',
  done: 'good',
};
const CLASS: Record<ChangeMeta['classification'], Tone> = {
  MAJOR: 'critical',
  MINOR: 'info',
  PATCH: 'neutral',
};

function NewChange() {
  const create = useNewChange();
  const busy = useStatus().data?.running ?? false;
  const [text, setText] = useState('');
  return (
    <Card title="Request a change">
      <label htmlFor="cr-text" className="sr-only">
        Describe the change
      </label>
      <textarea
        id="cr-text"
        rows={3}
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        placeholder="Add a role-based admin area…"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
      <div className="mt-2 flex items-center gap-3">
        <Button
          disabled={busy || create.isPending || text.trim() === ''}
          onClick={() => {
            create.mutate(text.trim(), {
              onSuccess: () => {
                setText('');
              },
            });
          }}
        >
          Analyze impact
        </Button>
        {busy ? (
          <span className="text-sm text-slate-500">
            Available when the current step finishes (or pause the run).
          </span>
        ) : null}
      </div>
      <ErrorNote error={create.error} />
    </Card>
  );
}

/** Screen 6a: change requests and a form to raise one. */
export function ChangeList() {
  const changes = useChanges();
  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title="Change requests" />
      <NewChange />
      <Query query={changes}>
        {(list) =>
          list.length === 0 ? (
            <Empty>No change requests yet.</Empty>
          ) : (
            <Card>
              <Table head={['CR', 'Title', 'Class', 'Status', 'Target sprint', 'By']}>
                {list.toReversed().map((c) => (
                  <tr key={c.id}>
                    <Cell>
                      <Link
                        to="/changes/$id"
                        params={{ id: c.id }}
                        className="font-mono text-xs underline"
                      >
                        {c.id}
                      </Link>
                    </Cell>
                    <Cell>{c.title}</Cell>
                    <Cell>
                      <Badge tone={CLASS[c.classification]}>{c.classification}</Badge>
                    </Cell>
                    <Cell>
                      <Badge tone={STATUS[c.status]}>{c.status}</Badge>
                    </Cell>
                    <Cell>{c.targetSprint ?? '—'}</Cell>
                    <Cell>{c.requestedBy}</Cell>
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

/** The ROADMAP.md versions just before and at the re-plan for `cr` ('' when not re-planned). */
export function replanVersions(
  changelog: readonly { version: string; cr?: string | null }[],
  cr: string,
) {
  const index = changelog.findIndex((c) => c.cr === cr);
  if (index <= 0) return { before: '', after: '' };
  return { before: changelog[index - 1]?.version ?? '', after: changelog[index]?.version ?? '' };
}

/** The roadmap before and after this CR's re-plan (the ROADMAP.md version that names it). */
function RoadmapDiff({ id }: Readonly<{ id: string }>) {
  const roadmap = useArtifact(ROADMAP);
  const { before, after } = replanVersions(roadmap.data?.meta.changelog ?? [], id);
  const left = useArtifactVersion(ROADMAP, before);
  const right = useArtifactVersion(ROADMAP, after);
  if (roadmap.isPending) return <Loading />;
  if (!after || !before) return <Empty>The roadmap has not been re-planned for {id}.</Empty>;
  if (!left.data || !right.data) return <Loading />;
  return (
    <DiffView
      before={left.data.text}
      after={right.data.text}
      leftLabel={`Before (v${before})`}
      rightLabel={`After (v${after})`}
    />
  );
}

function Decision({ change }: Readonly<{ change: Change }>) {
  const decide = useDecideChange();
  const busy = useStatus().data?.running ?? false;
  if (change.meta.status !== 'proposed') return null;
  const disabled = busy || decide.isPending;
  const id = change.meta.id;
  return (
    <Card title="Decision">
      <p className="mb-3 text-sm text-slate-600">
        {change.meta.classification === 'MAJOR' ? 'A MAJOR change always needs a person. ' : ''}
        Approve now to bump the artifacts and re-plan the next sprint, or schedule it for later.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={disabled}
          onClick={() => {
            decide.mutate({ id, decision: 'approve_now' });
          }}
        >
          Approve now
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            decide.mutate({ id, decision: 'approve_later' });
          }}
        >
          Approve for later
        </Button>
        <Button
          variant="danger"
          disabled={disabled}
          onClick={() => {
            decide.mutate({ id, decision: 'reject' });
          }}
        >
          Reject
        </Button>
      </div>
      <ErrorNote error={decide.error} />
    </Card>
  );
}

/** Screen 6b: impact analysis, approve/reject, before/after roadmap. */
export function ChangeDetail({ id }: Readonly<{ id: string }>) {
  const change = useChange(id);
  return (
    <Query query={change}>
      {(c) => (
        <div className="max-w-5xl space-y-4">
          <PageHeader title={`${c.meta.id}: ${c.meta.title}`}>
            <Badge tone={CLASS[c.meta.classification]}>{c.meta.classification}</Badge>
            <Badge tone={STATUS[c.meta.status]}>{c.meta.status}</Badge>
          </PageHeader>
          <Decision change={c} />
          <Card title="Impact analysis">
            <Markdown source={c.body} />
            {c.meta.artifactBumps && c.meta.artifactBumps.length > 0 ? (
              <p className="mt-3 text-sm text-slate-600">
                Artifact bumps:{' '}
                {c.meta.artifactBumps
                  .map((b) => (b.to ? `${b.artifact} → ${b.to}` : b.artifact))
                  .join(', ')}
              </p>
            ) : null}
          </Card>
          <Card title="Roadmap before and after">
            <RoadmapDiff id={c.meta.id} />
          </Card>
        </div>
      )}
    </Query>
  );
}
