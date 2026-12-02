import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import semver from 'semver';

import { forgePaths } from '../forge-paths.js';
import { TicketSchema, type Ticket, type TicketStatus } from '../schemas/ticket.js';

/** Allowed status changes (PROJECT_BRIEF.md §11, §15). */
export const TICKET_TRANSITIONS: Readonly<Record<TicketStatus, readonly TicketStatus[]>> = {
  todo: ['ready', 'blocked', 'stale'],
  ready: ['in_progress', 'todo', 'blocked', 'stale'],
  in_progress: ['in_review', 'blocked', 'stale'],
  in_review: ['changes_requested', 'dev_tested', 'blocked', 'stale'],
  changes_requested: ['in_progress', 'in_review', 'blocked', 'stale'],
  dev_tested: ['in_qa', 'changes_requested', 'stale'],
  in_qa: ['done', 'in_progress', 'blocked', 'stale'],
  done: ['stale'],
  blocked: ['todo', 'ready', 'in_progress'],
  stale: ['todo', 'ready'],
};

export class TicketStore {
  private readonly root: string;
  private readonly now: () => Date;

  constructor(root: string, now: () => Date = () => new Date()) {
    this.root = root;
    this.now = now;
  }

  private path(id: string): string {
    if (!/^[A-Z]+-\d{2,}$/.test(id)) throw new Error(`Invalid ticket id "${id}"`);
    return join(this.root, forgePaths.tickets, `${id}.json`);
  }

  async save(ticket: Ticket): Promise<Ticket> {
    const valid = TicketSchema.parse(ticket);
    await mkdir(join(this.root, forgePaths.tickets), { recursive: true });
    await writeFile(this.path(valid.id), `${JSON.stringify(valid, null, 2)}\n`);
    return valid;
  }

  async get(id: string): Promise<Ticket> {
    return TicketSchema.parse(JSON.parse(await readFile(this.path(id), 'utf8')));
  }

  async list(): Promise<Ticket[]> {
    let files: string[];
    try {
      files = (await readdir(join(this.root, forgePaths.tickets))).filter((f) =>
        f.endsWith('.json'),
      );
    } catch {
      return [];
    }
    const tickets = await Promise.all(files.map((f) => this.get(f.replace(/\.json$/, ''))));
    return tickets.sort((a, b) => a.id.localeCompare(b.id));
  }

  /** Changes status if allowed, and appends a history entry. */
  async transition(id: string, to: TicketStatus, by: string, note = ''): Promise<Ticket> {
    const ticket = await this.get(id);
    if (!TICKET_TRANSITIONS[ticket.status].includes(to)) {
      throw new Error(`${id}: cannot go from ${ticket.status} to ${to}`);
    }
    return this.save(withHistory({ ...ticket, status: to }, this.now(), by, to, note));
  }

  /**
   * Marks tickets built against older artifact versions as stale (§13.2 step 4).
   * Returns the ids that changed.
   */
  async markStale(
    current: Readonly<Record<string, string>>,
    by: string,
    cr: string | null,
  ): Promise<string[]> {
    const changed: string[] = [];
    for (const ticket of await this.list()) {
      const outdated = outdatedArtifacts(ticket, current);
      if (outdated.length === 0 || ticket.status === 'stale') continue;
      if (!TICKET_TRANSITIONS[ticket.status].includes('stale')) continue;
      const crSuffix = cr ? ` (${cr})` : '';
      const note = `built against older ${outdated.join(', ')}${crSuffix}`;
      await this.save(withHistory({ ...ticket, status: 'stale' }, this.now(), by, 'stale', note));
      changed.push(ticket.id);
    }
    return changed;
  }
}

/** Artifact keys whose version in `builtAgainst` is older than the current one. */
export function outdatedArtifacts(
  ticket: Ticket,
  current: Readonly<Record<string, string>>,
): string[] {
  return Object.entries(ticket.builtAgainst)
    .filter(([key, version]) => {
      const latest = current[key];
      return latest !== undefined && semver.lt(version, latest);
    })
    .map(([key, version]) => `${key} ${version}→${current[key] ?? ''}`);
}

function withHistory(ticket: Ticket, now: Date, by: string, event: string, note: string): Ticket {
  return { ...ticket, history: [...ticket.history, { at: now.toISOString(), by, event, note }] };
}
