import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import {
  useArtifact,
  useArtifacts,
  useArtifactVersion,
  useBaselines,
  useFileText,
} from '../api/hooks.js';
import type { Artifact } from '../api/types.js';
import { DiffView } from '../components/DiffView.js';
import { Markdown } from '../components/Markdown.js';
import { OpenApiView } from '../components/OpenApiView.js';
import {
  Badge,
  Button,
  Card,
  Cell,
  Empty,
  Loading,
  PageHeader,
  Query,
  Table,
  type Tone,
} from '../components/ui.js';

const STATUS_TONE: Record<string, Tone> = {
  approved: 'good',
  draft: 'warning',
  superseded: 'neutral',
};

export const CONTRACT_PATH = '.forge/docs/design/API_CONTRACT.yaml';

/** The OpenAPI contract, as endpoints or raw YAML. */
function ContractCard() {
  const contract = useFileText(CONTRACT_PATH);
  const [raw, setRaw] = useState(false);
  if (!contract.data) return null;
  return (
    <Card
      title={
        <span className="flex items-center justify-between">
          API contract ({CONTRACT_PATH})
          <Button
            variant="ghost"
            onClick={() => {
              setRaw((r) => !r);
            }}
          >
            {raw ? 'Show endpoints' : 'Show YAML'}
          </Button>
        </span>
      }
    >
      {raw ? (
        <pre className="max-h-[32rem] overflow-auto text-xs">{contract.data}</pre>
      ) : (
        <OpenApiView source={contract.data} />
      )}
    </Card>
  );
}

/** Screen 3a: every versioned artifact, plus the API contract. */
export function ArtifactList() {
  const artifacts = useArtifacts();
  return (
    <div className="space-y-4">
      <PageHeader title="Artifacts" />
      <ContractCard />
      <Query query={artifacts}>
        {(list) =>
          list.length === 0 ? (
            <Empty>No artifacts yet. They appear as the team writes them.</Empty>
          ) : (
            <Card>
              <Table head={['Artifact', 'File', 'Version', 'Status']}>
                {list.map((a) => (
                  <tr key={a.path}>
                    <Cell>
                      <Link
                        to="/artifacts/view"
                        search={{ path: a.path }}
                        className="font-medium underline"
                      >
                        {a.artifact}
                      </Link>
                    </Cell>
                    <Cell className="font-mono text-xs">{a.path}</Cell>
                    <Cell>{a.version}</Cell>
                    <Cell>
                      <Badge tone={STATUS_TONE[a.status] ?? 'neutral'}>
                        {a.status.replace('_', ' ')}
                      </Badge>
                    </Cell>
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

function History({ artifact, path }: Readonly<{ artifact: Artifact; path: string }>) {
  const baselines = useBaselines();
  const inBaselines = (baselines.data ?? []).filter(
    (b) => b.artifacts[path] !== undefined || b.artifacts[artifact.meta.artifact] !== undefined,
  );
  return (
    <div className="space-y-4">
      <Table head={['Version', 'Date', 'Change', 'CR']}>
        {artifact.meta.changelog.toReversed().map((c) => (
          <tr key={c.version}>
            <Cell>{c.version}</Cell>
            <Cell>{c.date}</Cell>
            <Cell>{c.summary}</Cell>
            <Cell>
              {c.cr ? (
                <Link to="/changes/$id" params={{ id: c.cr }} className="underline">
                  {c.cr}
                </Link>
              ) : (
                '—'
              )}
            </Cell>
          </tr>
        ))}
      </Table>
      {inBaselines.length > 0 ? (
        <p className="text-sm text-slate-600">
          Frozen in baselines:{' '}
          {inBaselines
            .map(
              (b) =>
                `${b.name} (v${b.artifacts[path] ?? b.artifacts[artifact.meta.artifact] ?? '?'})`,
            )
            .join(', ')}
        </p>
      ) : null}
    </div>
  );
}

function Compare({ artifact, path }: Readonly<{ artifact: Artifact; path: string }>) {
  const versions = artifact.meta.changelog.map((c) => c.version);
  const [from, setFrom] = useState(versions.at(-2) ?? versions[0] ?? '');
  const [to, setTo] = useState(versions.at(-1) ?? '');
  const left = useArtifactVersion(path, from);
  const right = useArtifactVersion(path, to);
  if (versions.length < 2) return <Empty>Only one version so far ({versions[0] ?? '—'}).</Empty>;
  const select = (value: string, set: (v: string) => void, label: string) => (
    <label className="text-sm">
      {label}{' '}
      <select
        className="rounded border border-slate-300 px-2 py-1"
        value={value}
        onChange={(e) => {
          set(e.target.value);
        }}
      >
        {versions.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="space-y-3">
      <div className="flex gap-4">
        {select(from, setFrom, 'From')}
        {select(to, setTo, 'To')}
      </div>
      {left.data && right.data ? (
        <DiffView
          before={left.data.text}
          after={right.data.text}
          leftLabel={`v${from}`}
          rightLabel={`v${to}`}
        />
      ) : (
        <Loading />
      )}
    </div>
  );
}

const TABS = ['View', 'History', 'Compare versions'] as const;

/** Screen 3b: Markdown/Mermaid or OpenAPI view, version history and side-by-side diff. */
export function ArtifactView({ path }: Readonly<{ path: string }>) {
  const artifact = useArtifact(path);
  const [tab, setTab] = useState<(typeof TABS)[number]>('View');
  return (
    <Query query={artifact}>
      {(a) => (
        <div className="max-w-5xl">
          <PageHeader title={`${a.meta.artifact} v${a.meta.version}`}>
            <Badge tone={STATUS_TONE[a.meta.status] ?? 'neutral'}>
              {a.meta.status.replace('_', ' ')}
            </Badge>
          </PageHeader>
          <div role="tablist" className="mb-4 flex gap-1 border-b border-slate-200">
            {TABS.map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                type="button"
                onClick={() => {
                  setTab(t);
                }}
                className={`px-3 py-2 text-sm ${tab === t ? 'border-b-2 border-slate-900 font-medium' : 'text-slate-600'}`}
              >
                {t}
              </button>
            ))}
          </div>
          <Card>
            {tab === 'View' ? <Markdown source={a.body} /> : null}
            {tab === 'History' ? <History artifact={a} path={path} /> : null}
            {tab === 'Compare versions' ? <Compare artifact={a} path={path} /> : null}
          </Card>
        </div>
      )}
    </Query>
  );
}
