import { appendFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { simpleGit, type SimpleGit } from 'simple-git';

export const WORKTREE_DIR = join('.forge', 'worktrees');

export interface Worktree {
  ticket: string;
  branch: string;
  /** Relative to the project root. */
  path: string;
}

/** "Create POST /orders endpoint!" → "create-post-orders-endpoint" (max 40 chars). */
export function branchSlug(title: string): string {
  let slug = '';
  for (const ch of title.toLowerCase()) {
    const ok = (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9');
    if (ok) slug += ch;
    else if (slug !== '' && !slug.endsWith('-')) slug += '-';
    if (slug.length >= 40) break;
  }
  return slug.endsWith('-') ? slug.slice(0, -1) : slug;
}

/**
 * One git worktree per ticket (§15 step 3), so backend and frontend agents build
 * in parallel without touching each other's files. Never rewrites history.
 */
export class WorktreeManager {
  private readonly root: string;
  private readonly git: SimpleGit;
  private readonly base: string;

  constructor(root: string, base = 'main') {
    this.root = root;
    this.base = base;
    this.git = simpleGit({ baseDir: root });
  }

  /** Keeps worktrees out of the main checkout's status. */
  async ignoreWorktrees(): Promise<void> {
    const path = join(this.root, '.gitignore');
    const current = await readFile(path, 'utf8').catch(() => '');
    if (!current.split('\n').includes(`${WORKTREE_DIR}/`)) {
      await appendFile(
        path,
        `${current === '' || current.endsWith('\n') ? '' : '\n'}${WORKTREE_DIR}/\n`,
      );
    }
  }

  /** Creates (or reuses) the ticket's worktree, on branch feat/<ID>-<slug> unless named. */
  async create(
    ticket: string,
    title: string,
    branch = `feat/${ticket}-${branchSlug(title)}`,
  ): Promise<Worktree> {
    const path = join(WORKTREE_DIR, ticket);
    const existing = await this.list();
    const found = existing.find((w) => w.ticket === ticket);
    if (found) return found;
    const branches = await this.git.branchLocal();
    const args = branches.all.includes(branch) ? [path, branch] : ['-b', branch, path, this.base];
    await this.git.raw(['worktree', 'add', ...args]);
    return { ticket, branch, path };
  }

  async list(): Promise<Worktree[]> {
    const out = await this.git.raw(['worktree', 'list', '--porcelain']);
    const trees: Worktree[] = [];
    for (const block of out.split('\n\n')) {
      const path = /^worktree (.+)$/m.exec(block)?.[1];
      const branch = /^branch refs\/heads\/(.+)$/m.exec(block)?.[1];
      const marker = path?.lastIndexOf(`${WORKTREE_DIR}/`) ?? -1;
      if (path && branch && marker !== -1) {
        const rel = path.slice(marker);
        trees.push({ ticket: rel.slice(WORKTREE_DIR.length + 1), branch, path: rel });
      }
    }
    return trees;
  }

  /** The diff a reviewer sees: base...branch, nothing else (fresh context, §2.6). */
  async diff(branch: string): Promise<string> {
    return this.git.raw(['diff', `${this.base}...${branch}`]);
  }

  /** Squash-merges an approved branch into the base branch (§15 step 7). */
  async squashMerge(branch: string, message: string): Promise<string> {
    await this.git.checkout(this.base);
    let failure: string | null = null;
    try {
      await this.git.raw(['merge', '--squash', branch]);
    } catch (error) {
      failure = (error as Error).message;
    }
    const conflicted = (await this.git.status()).conflicted;
    if (failure !== null || conflicted.length > 0) {
      // A squash merge leaves no MERGE_HEAD; reset --merge undoes it and keeps unrelated local changes.
      await this.git.raw(['reset', '--merge']);
      throw new Error(
        `merge conflict merging ${branch}: ${conflicted.join(', ') || (failure ?? 'unknown')}`,
      );
    }
    const result = await this.git.commit(message);
    return result.commit;
  }

  /** Removes the worktree folder; the branch stays for history. */
  async remove(ticket: string): Promise<void> {
    await this.git.raw(['worktree', 'remove', '--force', join(WORKTREE_DIR, ticket)]);
  }
}
