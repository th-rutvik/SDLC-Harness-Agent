import { ChangeStore, forgePaths, isoDate, readBaseline } from '@sprintforge/core';
import { simpleGit } from 'simple-git';

export interface RollbackResult {
  branch: string;
  commit: string;
  cr: string;
  restoredFrom: string;
}

/** Resolves a sprint tag (sprint-2-end) or a baseline name (G3-2026-12-03) to a commit. */
async function resolveTarget(root: string, target: string): Promise<string> {
  const git = simpleGit({ baseDir: root });
  const tags = (await git.tags()).all;
  if (tags.includes(target)) return (await git.revparse([`${target}^{commit}`])).trim();
  const baseline = await readBaseline(root, target).catch(() => null);
  if (baseline?.commit) return baseline.commit;
  throw new Error(`No sprint tag or baseline named "${target}"`);
}

/**
 * `/forge:rollback` (§13.3): restores code and artifacts from a tag or baseline on a
 * NEW branch `rollback/<target>-<date>`, records why in a change request, and never
 * rewrites history. The current branch is left exactly as it was.
 */
export async function rollback(
  root: string,
  target: string,
  reason: string,
  now: Date = new Date(),
): Promise<RollbackResult> {
  if (reason.trim() === '') throw new Error('A rollback needs a reason');
  const git = simpleGit({ baseDir: root });
  if (!(await git.status()).isClean())
    throw new Error('Commit or stash your changes before a rollback');
  const commit = await resolveTarget(root, target);
  const original = (await git.revparse(['--abbrev-ref', 'HEAD'])).trim();
  const branch = `rollback/${target}-${isoDate(now)}`;

  const cr = await new ChangeStore(root).create({
    title: `Rollback to ${target}`,
    request: `Rollback to ${target} (${commit.slice(0, 12)}).\n\nReason: ${reason}`,
    requestedBy: 'user',
    now,
  });
  await git.add(forgePaths.changes);
  await git.commit(`forge(CHANGE_REQUEST): ${cr.id} rollback to ${target}`);

  await git.checkoutBranch(branch, original);
  try {
    // Bring every tracked file back to the target, keeping this CR record.
    await git.raw([
      'restore',
      `--source=${commit}`,
      '--staged',
      '--worktree',
      '--',
      '.',
      `:!${forgePaths.changes}`,
    ]);
    await git.commit(`forge(ROLLBACK): restore ${target} (${cr.id})`, undefined, {
      '--allow-empty': null,
    });
    const head = (await git.revparse(['HEAD'])).trim();
    return { branch, commit: head, cr: cr.id, restoredFrom: commit };
  } finally {
    await git.checkout(original);
  }
}
