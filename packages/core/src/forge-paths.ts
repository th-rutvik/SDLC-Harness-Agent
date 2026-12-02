import { join } from 'node:path';

/** Paths inside a target project's `.forge/` folder (skills/forge-workflow). */
export const FORGE_DIR = '.forge';

export const forgePaths = {
  root: FORGE_DIR,
  intake: join(FORGE_DIR, 'intake.json'),
  state: join(FORGE_DIR, 'state.json'),
  config: join(FORGE_DIR, 'config.json'),
  toolchain: join(FORGE_DIR, 'toolchain.json'),
  docs: join(FORGE_DIR, 'docs'),
  tickets: join(FORGE_DIR, 'tickets'),
  sprints: join(FORGE_DIR, 'sprints'),
  changes: join(FORGE_DIR, 'changes'),
  baselines: join(FORGE_DIR, 'baselines'),
  events: join(FORGE_DIR, 'logs', 'events.jsonl'),
  usage: join(FORGE_DIR, 'logs', 'usage.jsonl'),
  traceability: join(FORGE_DIR, 'TRACEABILITY.json'),
  assumptions: join(FORGE_DIR, 'ASSUMPTIONS.md'),
  learnings: join(FORGE_DIR, 'LEARNINGS.md'),
  reuseRegistry: join(FORGE_DIR, 'REUSE_REGISTRY.md'),
} as const;

/** Today's date as YYYY-MM-DD (UTC). */
export function isoDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}
