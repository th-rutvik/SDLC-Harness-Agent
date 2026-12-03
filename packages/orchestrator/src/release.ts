import { access, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { FORGE_DIR, SemverSchema } from '@sprintforge/core';
import { simpleGit } from 'simple-git';
import { z } from 'zod';

import { delegate, EscalationError } from './delegate.js';
import type { Project } from './project.js';
import { writeJsonFile } from './project.js';
import type { Step } from './steps/steps.js';

export const RELEASE_DIR = join(FORGE_DIR, 'release');
const PENDING = join(RELEASE_DIR, 'pending.json');

/** What G6 will release once a person approves it. */
export const PendingReleaseSchema = z.object({
  kind: z.enum(['release', 'hotfix']),
  version: SemverSchema,
  /** For a hotfix: the fix branch to tag and merge back, and its bug ticket. */
  branch: z.string().nullable(),
  ticket: z.string().nullable(),
});
export type PendingRelease = z.infer<typeof PendingReleaseSchema>;

export async function readPendingRelease(root: string): Promise<PendingRelease | null> {
  const raw = await readFile(join(root, PENDING), 'utf8').catch(() => null);
  return raw === null ? null : PendingReleaseSchema.parse(JSON.parse(raw));
}

export async function writePendingRelease(root: string, pending: PendingRelease): Promise<void> {
  await writeJsonFile(join(root, PENDING), PendingReleaseSchema.parse(pending));
}

/** The newest `v<semver>` tag, or null before the first release. */
export async function latestReleaseTag(root: string): Promise<string | null> {
  const tags = (await simpleGit({ baseDir: root }).tags()).all.filter(
    (t) => SemverSchema.safeParse(t.slice(1)).success && t.startsWith('v'),
  );
  const parts = (t: string) => t.slice(1).split(/[.-]/, 3).map(Number);
  const sorted = tags.toSorted((a, b) => {
    const [x, y] = [parts(a), parts(b)];
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] ?? 0) - (y[i] ?? 0);
    return 0;
  });
  return sorted.at(-1) ?? null;
}

export function readVersion(data: Record<string, unknown>, agent: string): string {
  const version = SemverSchema.safeParse(data.version);
  if (!version.success)
    throw new EscalationError(agent, ['no valid semver "version" in the result']);
  return version.data;
}

/** RELEASE_PREP (§15.10): version, changelog, release notes and checklist before G6. */
export const releasePrep: Step = async (deps) => {
  const previousTag = await latestReleaseTag(deps.project.root);
  const result = await delegate(deps, {
    agent: 'release-manager',
    mode: 'prepare',
    task: `Prepare the release (previous tag: ${previousTag ?? 'none'}). Run the release checklist.`,
    inputs: [`${FORGE_DIR}/baselines/`, `${FORGE_DIR}/changes/`, 'TRACEABILITY.json'],
    outputs: [`${RELEASE_DIR}/RELEASE_NOTES-<version>.md`, 'CHANGELOG.md'],
    template: join(deps.project.pluginDir, 'templates', 'release-notes.template.md'),
  });
  const version = readVersion(result.data, 'release-manager');
  await writePendingRelease(deps.project.root, {
    kind: 'release',
    version,
    branch: null,
    ticket: null,
  });
  const changelog = await access(join(deps.project.root, 'CHANGELOG.md')).then(
    () => ['CHANGELOG.md'],
    () => [],
  );
  await deps.project.git.commit([FORGE_DIR, ...changelog], `forge(RELEASE): prepare v${version}`);
  return { summary: `release v${version} prepared` };
};

/**
 * After a person approves G6: tags `v<version>` (annotated). A hotfix is tagged on its
 * branch and merged back into the main branch, and its bug ticket closes. Never pushes.
 */
export async function finishRelease(project: Project): Promise<string | null> {
  const pending = await readPendingRelease(project.root);
  if (!pending) return null;
  const git = simpleGit({ baseDir: project.root });
  const tag = `v${pending.version}`;
  if (pending.kind === 'hotfix' && pending.branch) {
    await git.raw([
      'tag',
      '-a',
      tag,
      pending.branch,
      '-m',
      `Hotfix ${tag} (${pending.ticket ?? ''})`,
    ]);
    await git.raw(['merge', '--no-ff', pending.branch, '-m', `Merge ${pending.branch} (${tag})`]);
    if (pending.ticket)
      await git
        .raw(['worktree', 'remove', '--force', join(FORGE_DIR, 'worktrees', pending.ticket)])
        .catch(() => '');
    if (pending.ticket)
      await project.tickets.transition(
        pending.ticket,
        'done',
        'release-manager',
        `released in ${tag}`,
      );
  } else {
    await git.addAnnotatedTag(tag, `Release ${tag}`);
  }
  await rm(join(project.root, PENDING));
  await project.git.commit([FORGE_DIR], `forge(RELEASE): ${tag} released`);
  return tag;
}
