import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { forgePaths } from '../forge-paths.js';
import type { GitPort } from '../git/git.js';
import { BaselineSchema, type Baseline } from '../schemas/artifact.js';
import type { ArtifactStore } from './artifact-store.js';

const BASELINE_NAME = /^[A-Za-z0-9][\w.-]*$/;

/**
 * Freezes the current version of every artifact as a named baseline (§13.1),
 * marks drafts approved, and commits. Baselines are immutable once written.
 */
export async function freezeBaseline(
  store: ArtifactStore,
  git: GitPort,
  root: string,
  input: { name: string; gate: string | null; now?: Date },
): Promise<Baseline> {
  if (!BASELINE_NAME.test(input.name)) throw new Error(`Invalid baseline name "${input.name}"`);
  const path = join(forgePaths.baselines, `${input.name}.json`);
  if (await readBaselineFile(root, path)) throw new Error(`Baseline ${input.name} already exists`);

  const artifacts = await store.list();
  for (const a of artifacts) {
    if (a.status === 'draft') await store.approve(a.path, false);
  }

  const baseline: Baseline = BaselineSchema.parse({
    name: input.name,
    gate: input.gate,
    createdAt: (input.now ?? new Date()).toISOString(),
    artifacts: Object.fromEntries(artifacts.map((a) => [a.path, a.version])),
    commit: await git.head(),
  });
  await mkdir(join(root, forgePaths.baselines), { recursive: true });
  await writeFile(join(root, path), `${JSON.stringify(baseline, null, 2)}\n`);
  const summary = artifacts.map((a) => `${a.artifact} ${a.version}`).join(', ') || 'no artifacts';
  await git.commit([forgePaths.docs, path], `forge(baseline): ${input.name} = ${summary}`);
  return baseline;
}

export async function readBaseline(root: string, name: string): Promise<Baseline> {
  const baseline = await readBaselineFile(root, join(forgePaths.baselines, `${name}.json`));
  if (!baseline) throw new Error(`Baseline ${name} not found`);
  return baseline;
}

export async function listBaselines(root: string): Promise<Baseline[]> {
  let files: string[];
  try {
    files = (await readdir(join(root, forgePaths.baselines))).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
  const baselines = await Promise.all(
    files.map((f) => readBaselineFile(root, join(forgePaths.baselines, f))),
  );
  return baselines
    .filter((b): b is Baseline => b !== undefined)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function readBaselineFile(root: string, path: string): Promise<Baseline | undefined> {
  try {
    return BaselineSchema.parse(JSON.parse(await readFile(join(root, path), 'utf8')));
  } catch {
    return undefined;
  }
}
