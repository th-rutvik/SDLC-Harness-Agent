import { useState } from 'react';

import { useSaveSettings, useSetBudget, useSetMode, useSettings, useStatus } from '../api/hooks.js';
import type { Mode, Settings as SettingsData } from '../api/types.js';
import {
  Badge,
  Button,
  Card,
  Cell,
  ErrorNote,
  PageHeader,
  Query,
  Table,
} from '../components/ui.js';

const input = 'mt-1 w-full rounded-md border border-slate-300 px-2 py-1 text-sm';
const MODEL_CHOICES = ['', 'opus', 'sonnet', 'haiku'];

interface ToolchainView {
  packs?: string[];
  clis?: {
    name: string;
    status: 'ready' | 'missing';
    optional: boolean;
    version: string | null;
    fix: string | null;
  }[];
  mcpServers?: { name: string; status: string }[];
  checkedAt?: string | null;
}

/** Sets or clears ('' = default model) one agent's model override. */
export function withModel(models: Record<string, string>, agent: string, model: string) {
  const others = Object.fromEntries(Object.entries(models).filter(([a]) => a !== agent));
  return model === '' ? others : { ...others, [agent]: model };
}

function toolTone(c: { status: string; optional: boolean }): 'good' | 'warning' | 'critical' {
  if (c.status === 'ready') return 'good';
  return c.optional ? 'warning' : 'critical';
}

function RunControls({ mode, budget }: Readonly<{ mode: Mode | null; budget: number | null }>) {
  const setMode = useSetMode();
  const setBudget = useSetBudget();
  const busy = useStatus().data?.running ?? false;
  const [amount, setAmount] = useState(budget === null ? '' : String(budget));
  return (
    <Card title="Run">
      <div className="grid grid-cols-2 gap-4">
        <label className="text-sm font-medium">
          Delivery mode
          <select
            className={input}
            value={mode ?? 'supervised'}
            disabled={busy || setMode.isPending}
            onChange={(e) => {
              setMode.mutate(e.target.value as Mode);
            }}
          >
            <option value="supervised">Supervised</option>
            <option value="checkpoint">Checkpoint</option>
            <option value="autopilot">Autopilot</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Run budget (USD, empty for none)
          <span className="flex gap-2">
            <input
              className={input}
              type="number"
              min="1"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
              }}
            />
            <Button
              className="mt-1"
              variant="secondary"
              disabled={busy || setBudget.isPending}
              onClick={() => {
                setBudget.mutate(amount === '' ? null : Number(amount));
              }}
            >
              Set
            </Button>
          </span>
        </label>
      </div>
      {busy ? (
        <p className="mt-2 text-xs text-slate-500">
          Mode and budget change between steps; pause the run first.
        </p>
      ) : null}
      <ErrorNote error={setMode.error ?? setBudget.error} />
    </Card>
  );
}

function ConfigForm({ data }: Readonly<{ data: SettingsData }>) {
  const save = useSaveSettings();
  const [config, setConfig] = useState(data.config);
  const num = (v: string) => (v === '' ? 0 : Number(v));
  return (
    <Card title="Team and quality">
      <div className="grid grid-cols-3 gap-4">
        <label className="text-sm font-medium">
          Sprint capacity (points)
          <input
            className={input}
            type="number"
            min="1"
            value={config.sprintCapacity}
            onChange={(e) => {
              setConfig({ ...config, sprintCapacity: num(e.target.value) });
            }}
          />
        </label>
        <label className="text-sm font-medium">
          Build order
          <select
            className={input}
            value={config.buildOrder}
            onChange={(e) => {
              setConfig({
                ...config,
                buildOrder: e.target.value as SettingsData['config']['buildOrder'],
              });
            }}
          >
            <option value="parallel">Parallel</option>
            <option value="backend-first">Backend first</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Max review loops
          <input
            className={input}
            type="number"
            min="1"
            value={config.maxReviewLoops}
            onChange={(e) => {
              setConfig({ ...config, maxReviewLoops: num(e.target.value) });
            }}
          />
        </label>
      </div>
      <h3 className="mb-2 mt-4 text-sm font-semibold">Quality thresholds</h3>
      <div className="grid grid-cols-3 gap-3">
        {Object.entries(config.thresholds).map(([k, v]) => (
          <label key={k} className="text-xs font-medium">
            {k}
            <input
              className={input}
              type="number"
              value={v}
              onChange={(e) => {
                setConfig({
                  ...config,
                  thresholds: { ...config.thresholds, [k]: num(e.target.value) },
                });
              }}
            />
          </label>
        ))}
      </div>
      <h3 className="mb-2 mt-4 text-sm font-semibold">Model per agent</h3>
      <div className="grid grid-cols-3 gap-3">
        {data.agents.map((agent) => (
          <label key={agent} className="text-xs font-medium">
            {agent}
            <select
              className={input}
              value={config.models[agent] ?? ''}
              onChange={(e) => {
                setConfig({ ...config, models: withModel(config.models, agent, e.target.value) });
              }}
            >
              {MODEL_CHOICES.map((m) => (
                <option key={m} value={m}>
                  {m === '' ? 'default' : m}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <h3 className="mb-2 mt-4 text-sm font-semibold">Budgets</h3>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-xs font-medium">
          Per sprint (USD)
          <input
            className={input}
            type="number"
            min="1"
            value={config.budgets.sprintUsd ?? ''}
            onChange={(e) => {
              setConfig({
                ...config,
                budgets: {
                  ...config.budgets,
                  sprintUsd: e.target.value === '' ? null : num(e.target.value),
                },
              });
            }}
          />
        </label>
        <label className="text-xs font-medium">
          Warn at (% of budget)
          <input
            className={input}
            type="number"
            min="1"
            max="100"
            value={config.budgets.warnAtPct}
            onChange={(e) => {
              setConfig({
                ...config,
                budgets: { ...config.budgets, warnAtPct: num(e.target.value) },
              });
            }}
          />
        </label>
      </div>
      <Button
        className="mt-4"
        disabled={save.isPending}
        onClick={() => {
          save.mutate({
            sprintCapacity: config.sprintCapacity,
            buildOrder: config.buildOrder,
            maxReviewLoops: config.maxReviewLoops,
            thresholds: config.thresholds,
            models: config.models,
            budgets: config.budgets,
          });
        }}
      >
        Save settings
      </Button>
      {save.isSuccess ? <span className="ml-3 text-sm text-green-800">Saved.</span> : null}
      <ErrorNote error={save.error} />
    </Card>
  );
}

function Tools({ data }: Readonly<{ data: SettingsData }>) {
  const tc = data.toolchain as ToolchainView | null;
  return (
    <Card title="Tools, MCP servers and stack packs">
      {tc?.clis ? (
        <Table head={['Tool', 'Status', 'Version', 'Fix']}>
          {tc.clis.map((c) => (
            <tr key={c.name}>
              <Cell>{c.name}</Cell>
              <Cell>
                <Badge tone={toolTone(c)}>
                  {c.status}
                  {c.optional ? ' (optional)' : ''}
                </Badge>
              </Cell>
              <Cell>{c.version ?? '—'}</Cell>
              <Cell className="font-mono text-xs">{c.fix ?? ''}</Cell>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="text-sm text-slate-500">Tool setup has not run yet (after G2).</p>
      )}
      <p className="mt-3 text-sm">
        <span className="font-medium">MCP servers:</span>{' '}
        {tc?.mcpServers?.map((m) => `${m.name} (${m.status})`).join(', ') ?? '—'}
      </p>
      <p className="mt-1 text-sm">
        <span className="font-medium">Stack packs in use:</span>{' '}
        {tc?.packs?.length ? tc.packs.join(', ') : '—'} · available: {data.stackPacks.join(', ')}
      </p>
      <p className="mt-1 text-sm">
        <span className="font-medium">Repo setup and integrations:</span>{' '}
        <code className="text-xs">{JSON.stringify(data.config.integrations)}</code>
      </p>
    </Card>
  );
}

/** Screen 9: mode, capacity, thresholds, models per agent, budgets, tool health, packs, repo setup. */
export function Settings() {
  const settings = useSettings();
  const status = useStatus();
  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title="Settings" />
      <Query query={settings}>
        {(data) => (
          <>
            <RunControls mode={status.data?.mode ?? null} budget={data.config.budgets.runUsd} />
            <ConfigForm data={data} />
            <Tools data={data} />
          </>
        )}
      </Query>
    </div>
  );
}
