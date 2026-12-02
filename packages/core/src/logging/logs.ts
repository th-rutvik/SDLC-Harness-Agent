import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { forgePaths } from '../forge-paths.js';
import {
  ForgeEventSchema,
  UsageRecordSchema,
  type ForgeEvent,
  type UsageRecord,
} from '../schemas/logs.js';

async function appendJsonLine(root: string, path: string, value: unknown): Promise<void> {
  const full = join(root, path);
  await mkdir(dirname(full), { recursive: true });
  await appendFile(full, `${JSON.stringify(value)}\n`);
}

async function readJsonLines(root: string, path: string): Promise<unknown[]> {
  let text: string;
  try {
    text = await readFile(join(root, path), 'utf8');
  } catch {
    return [];
  }
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as unknown);
}

/** Appends a validated state-transition event to `.forge/logs/events.jsonl`. */
export async function appendEvent(root: string, event: ForgeEvent): Promise<void> {
  await appendJsonLine(root, forgePaths.events, ForgeEventSchema.parse(event));
}

export async function readEvents(root: string): Promise<ForgeEvent[]> {
  return (await readJsonLines(root, forgePaths.events)).map((e) => ForgeEventSchema.parse(e));
}

/** Appends a validated usage record to `.forge/logs/usage.jsonl` (§18). */
export async function appendUsage(root: string, record: UsageRecord): Promise<void> {
  await appendJsonLine(root, forgePaths.usage, UsageRecordSchema.parse(record));
}

export async function readUsage(root: string): Promise<UsageRecord[]> {
  return (await readJsonLines(root, forgePaths.usage)).map((u) => UsageRecordSchema.parse(u));
}

export interface UsageSummary {
  totalUsd: number;
  byAgent: Record<string, number>;
  bySprint: Record<string, number>;
  byTicket: Record<string, number>;
  estimated: boolean;
}

const add = (map: Record<string, number>, key: string, value: number) => {
  map[key] = round((map[key] ?? 0) + value);
};

const round = (n: number) => Math.round(n * 1e6) / 1e6;

export function summarizeUsage(records: readonly UsageRecord[]): UsageSummary {
  const summary: UsageSummary = {
    totalUsd: 0,
    byAgent: {},
    bySprint: {},
    byTicket: {},
    estimated: false,
  };
  for (const r of records) {
    summary.totalUsd = round(summary.totalUsd + r.costUsd);
    add(summary.byAgent, r.agent, r.costUsd);
    if (r.sprint !== null) add(summary.bySprint, String(r.sprint), r.costUsd);
    if (r.ticket !== null) add(summary.byTicket, r.ticket, r.costUsd);
    summary.estimated ||= r.estimated;
  }
  return summary;
}

export type BudgetState = 'ok' | 'warn' | 'exceeded' | 'unlimited';

/** Budget rule (§18): warn at `warnAtPct`, pause at 100% in every mode. */
export function budgetState(
  spentUsd: number,
  budgetUsd: number | null,
  warnAtPct = 80,
): BudgetState {
  if (budgetUsd === null) return 'unlimited';
  if (spentUsd >= budgetUsd) return 'exceeded';
  return spentUsd >= (budgetUsd * warnAtPct) / 100 ? 'warn' : 'ok';
}
