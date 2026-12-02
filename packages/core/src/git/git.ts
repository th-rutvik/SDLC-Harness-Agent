import { simpleGit, type SimpleGit } from 'simple-git';

export interface CommitInfo {
  hash: string;
  date: string;
  message: string;
}

/** The git operations the core library needs. Every state change is a commit (§2.3). */
export interface GitPort {
  ensureRepo(): Promise<void>;
  commit(paths: readonly string[], message: string): Promise<string | null>;
  log(path: string): Promise<CommitInfo[]>;
  show(commit: string, path: string): Promise<string>;
  head(): Promise<string | null>;
  currentBranch(): Promise<string>;
  tag(name: string, message: string): Promise<void>;
}

/** GitPort backed by simple-git. Never rewrites history: no reset, no force push. */
export class SimpleGitPort implements GitPort {
  private readonly git: SimpleGit;
  private readonly root: string;

  constructor(root: string) {
    this.root = root;
    this.git = simpleGit({ baseDir: root });
  }

  async ensureRepo(): Promise<void> {
    if (await this.git.checkIsRepo()) return;
    await this.git.init();
    await this.git.addConfig('user.name', 'SprintForge', false, 'local');
    await this.git.addConfig('user.email', 'sprintforge@localhost.invalid', false, 'local');
  }

  /** Stages the paths and commits. Returns null when there was nothing to commit. */
  async commit(paths: readonly string[], message: string): Promise<string | null> {
    await this.git.add([...paths]);
    const staged = await this.git.diff(['--cached', '--name-only']);
    if (staged.trim() === '') return null;
    const result = await this.git.commit(message);
    return result.commit || (await this.head());
  }

  async log(path: string): Promise<CommitInfo[]> {
    try {
      const result = await this.git.log({ file: path });
      return result.all.map((c) => ({ hash: c.hash, date: c.date, message: c.message }));
    } catch {
      return [];
    }
  }

  async show(commit: string, path: string): Promise<string> {
    return this.git.show([`${commit}:${path}`]);
  }

  async head(): Promise<string | null> {
    try {
      return (await this.git.revparse(['HEAD'])).trim();
    } catch {
      return null;
    }
  }

  /** The checked-out branch (e.g. "main" or "master"). */
  async currentBranch(): Promise<string> {
    return (await this.git.revparse(['--abbrev-ref', 'HEAD'])).trim();
  }

  async tag(name: string, message: string): Promise<void> {
    await this.git.addAnnotatedTag(name, message);
  }

  get directory(): string {
    return this.root;
  }
}
