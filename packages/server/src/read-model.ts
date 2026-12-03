import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';

import {
  ArtifactStore,
  ChangeStore,
  coverageGaps,
  FORGE_DIR,
  ForgeConfigSchema,
  forgePaths,
  listBaselines,
  readEvents,
  readUsage,
  SimpleGitPort,
  summarizeUsage,
  TicketStore,
  type ForgeConfig,
} from '@sprintforge/core';
import {
  computeTraceability,
  loadSprintRun,
  readConfig,
  writeJsonFile,
} from '@sprintforge/orchestrator';

export class NotFoundError extends Error {}

/**
 * Resolves a path the client gave inside the project, refusing anything outside it
 * (`..`, absolute paths, symlink-free prefix check) and anything outside the allowed roots.
 */
export function safePath(
  root: string,
  path: string,
  allowed: readonly string[] = [FORGE_DIR, 'docs'],
): string {
  const full = resolve(root, path);
  const rel = relative(root, full);
  if (rel === '' || rel.startsWith('..') || resolve(rel) === rel) throw new NotFoundError(path);
  if (!allowed.some((a) => rel === a || rel.startsWith(a + sep))) throw new NotFoundError(path);
  return full;
}

const MIME: Readonly<Record<string, string>> = {
  '.md': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.diff': 'text/plain; charset=utf-8',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

export function mimeType(path: string): string {
  return MIME[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

export async function readProjectFile(root: string, path: string): Promise<Buffer> {
  const full = safePath(root, path);
  const info = await stat(full).catch(() => null);
  if (!info?.isFile()) throw new NotFoundError(path);
  return readFile(full);
}

const artifacts = (root: string) => new ArtifactStore({ root, git: new SimpleGitPort(root) });

export async function listArtifacts(root: string) {
  return artifacts(root).list();
}

export async function readArtifact(root: string, path: string) {
  safePath(root, path);
  return artifacts(root)
    .read(path)
    .catch(() => {
      throw new NotFoundError(path);
    });
}

/** The text of an artifact at an earlier version (from git), for the side-by-side diff. */
export async function readArtifactVersion(
  root: string,
  path: string,
  version: string,
): Promise<string> {
  safePath(root, path);
  return artifacts(root)
    .readVersion(path, version)
    .catch(() => {
      throw new NotFoundError(`${path}@${version}`);
    });
}

export async function listTickets(root: string) {
  return new TicketStore(root).list();
}

export async function readTicket(root: string, id: string) {
  return new TicketStore(root).get(id).catch(() => {
    throw new NotFoundError(id);
  });
}

async function filesUnder(dir: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map(async (e) =>
      e.isDirectory()
        ? filesUnder(join(dir, e.name), `${prefix}${e.name}/`)
        : [`${prefix}${e.name}`],
    ),
  );
  return nested.flat().toSorted((a, b) => a.localeCompare(b));
}

export async function listSprints(root: string) {
  const names = await readdir(join(root, forgePaths.sprints)).catch(() => []);
  const numbers = names
    .map((n) => /^sprint-(\d+)$/.exec(n)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number)
    .toSorted((a, b) => a - b);
  return Promise.all(numbers.map((n) => readSprint(root, n)));
}

export async function readSprint(root: string, sprint: number) {
  const dir = join(forgePaths.sprints, `sprint-${String(sprint)}`);
  const files = await filesUnder(join(root, dir));
  return {
    sprint,
    dir,
    files: files.filter((f) => f !== 'run.json').map((f) => `${dir}/${f}`),
    run: await loadSprintRun(root, sprint),
  };
}

export async function listChanges(root: string) {
  return new ChangeStore(root).list();
}

export async function readChange(root: string, id: string) {
  return new ChangeStore(root).read(id).catch(() => {
    throw new NotFoundError(id);
  });
}

/** Built fresh from the project (the same code that writes TRACEABILITY.json). */
export async function readTraceability(root: string) {
  const trace = await computeTraceability(root);
  return { trace, gaps: coverageGaps(trace) };
}

export async function readUsageReport(root: string) {
  const records = await readUsage(root);
  return { summary: summarizeUsage(records), records };
}

export async function readEventLog(root: string, since = 0) {
  return (await readEvents(root)).slice(since);
}

export async function readBaselines(root: string) {
  return listBaselines(root);
}

export async function readSettings(root: string): Promise<ForgeConfig> {
  return readConfig(root);
}

/** Saves settings (dashboard Settings screen) and commits them. */
export async function writeSettings(root: string, patch: unknown): Promise<ForgeConfig> {
  const current = await readConfig(root);
  const next = ForgeConfigSchema.parse({ ...current, ...(patch as Record<string, unknown>) });
  await writeJsonFile(join(root, forgePaths.config), next);
  await new SimpleGitPort(root).commit([forgePaths.config], 'forge(SETTINGS): config updated');
  return next;
}
