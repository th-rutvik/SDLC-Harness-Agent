import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

import { forgePaths, isoDate } from '../forge-paths.js';
import type { GitPort } from '../git/git.js';
import type { ArtifactFrontMatter, ArtifactStatus } from '../schemas/artifact.js';
import type { BumpKind } from '../schemas/common.js';
import { parseArtifact, renderArtifact, splitFrontMatter } from './front-matter.js';
import { applyBump, INITIAL_VERSION } from './versioning.js';

export interface ArtifactSummary {
  path: string;
  artifact: string;
  version: string;
  status: ArtifactStatus;
}

export interface StoreOptions {
  root: string;
  git: GitPort;
  now?: () => Date;
}

/**
 * Versioned Markdown artifacts under `.forge/docs/` (PROJECT_BRIEF.md §13).
 * Every write updates front matter and is committed to git.
 */
export class ArtifactStore {
  private readonly root: string;
  private readonly git: GitPort;
  private readonly now: () => Date;

  constructor(options: StoreOptions) {
    this.root = options.root;
    this.git = options.git;
    this.now = options.now ?? (() => new Date());
  }

  async create(
    path: string,
    input: { artifact: string; body: string; summary: string },
  ): Promise<ArtifactSummary> {
    const date = isoDate(this.now());
    const meta: ArtifactFrontMatter = {
      artifact: input.artifact,
      version: INITIAL_VERSION,
      status: 'draft',
      updated: date,
      changelog: [{ version: INITIAL_VERSION, date, summary: input.summary, cr: null }],
    };
    if (await this.exists(path)) throw new Error(`${path} already exists; use update()`);
    await this.write(path, meta, input.body);
    await this.git.commit(
      [path],
      `forge(artifact): ${meta.artifact} ${meta.version} — ${input.summary}`,
    );
    return summarize(path, meta);
  }

  async read(path: string): Promise<{ meta: ArtifactFrontMatter; body: string }> {
    return parseArtifact(await readFile(join(this.root, path), 'utf8'));
  }

  async update(
    path: string,
    input: { body: string; kind: BumpKind; summary: string; cr?: string | null },
  ): Promise<ArtifactSummary> {
    const { meta } = await this.read(path);
    const next = applyBump(meta, {
      kind: input.kind,
      summary: input.summary,
      cr: input.cr ?? null,
      date: isoDate(this.now()),
    });
    await this.write(path, next, input.body);
    const cr = next.changelog.at(-1)?.cr;
    const crSuffix = cr ? ` (${cr})` : '';
    await this.git.commit(
      [path],
      `forge(artifact): ${next.artifact} ${next.version} — ${input.summary}${crSuffix}`,
    );
    return summarize(path, next);
  }

  /** Marks an artifact approved at its current version (done when a gate passes). */
  async approve(path: string, commit = true): Promise<ArtifactSummary> {
    const { meta, body } = await this.read(path);
    const next: ArtifactFrontMatter = { ...meta, status: 'approved' };
    await this.write(path, next, body);
    if (commit)
      await this.git.commit([path], `forge(artifact): approve ${meta.artifact} ${meta.version}`);
    return summarize(path, next);
  }

  /** Every Markdown artifact with valid front matter under `.forge/docs/`. */
  async list(): Promise<ArtifactSummary[]> {
    const files = await listMarkdown(join(this.root, forgePaths.docs));
    const summaries: ArtifactSummary[] = [];
    for (const file of files) {
      const path = relative(this.root, file);
      try {
        summaries.push(summarize(path, (await this.read(path)).meta));
      } catch {
        // Not a versioned artifact (e.g. converted source docs); skip it.
      }
    }
    return summaries.sort((a, b) => a.path.localeCompare(b.path));
  }

  /** The file content as it was at a given version, from git history. */
  async readVersion(path: string, version: string): Promise<string> {
    for (const commit of await this.git.log(path)) {
      const content = await this.git.show(commit.hash, path);
      if (splitFrontMatter(content).frontMatter.version === version) return content;
    }
    throw new Error(`${path} has no committed version ${version}`);
  }

  private async exists(path: string): Promise<boolean> {
    try {
      await readFile(join(this.root, path));
      return true;
    } catch {
      return false;
    }
  }

  private async write(path: string, meta: ArtifactFrontMatter, body: string): Promise<void> {
    const full = join(this.root, path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, renderArtifact(meta, body));
  }
}

function summarize(path: string, meta: ArtifactFrontMatter): ArtifactSummary {
  return { path, artifact: meta.artifact, version: meta.version, status: meta.status };
}

async function listMarkdown(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true, recursive: true });
  } catch {
    return [];
  }
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => join(e.parentPath, e.name));
}
