import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

import { renderArtifact, splitFrontMatter } from '../artifacts/front-matter.js';
import { forgePaths } from '../forge-paths.js';

export const CrStatusSchema = z.enum(['proposed', 'approved', 'rejected', 'done']);
export type CrStatus = z.infer<typeof CrStatusSchema>;

/** Front matter of `.forge/changes/CR-NNN.md` (templates/change-request.template.md). */
export const ChangeRequestMetaSchema = z
  .object({
    artifact: z.literal('CR'),
    id: z.string().regex(/^CR-\d{3}$/),
    status: CrStatusSchema,
    classification: z.enum(['MAJOR', 'MINOR', 'PATCH']),
    requestedBy: z.string(),
    requestedAt: z.string(),
    targetSprint: z.number().int().nullable(),
    title: z.string().min(1),
  })
  .loose();
export type ChangeRequestMeta = z.infer<typeof ChangeRequestMetaSchema>;

/** Allowed CR status changes (§13.2): proposed → approved | rejected; approved → done. */
const CR_TRANSITIONS: Readonly<Record<CrStatus, readonly CrStatus[]>> = {
  proposed: ['approved', 'rejected', 'proposed'],
  approved: ['done'],
  rejected: [],
  done: [],
};

export class ChangeStore {
  private readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  private path(id: string): string {
    if (!/^CR-\d{3}$/.test(id)) throw new Error(`Invalid change request id "${id}"`);
    return join(this.root, forgePaths.changes, `${id}.md`);
  }

  async list(): Promise<ChangeRequestMeta[]> {
    let files: string[];
    try {
      files = (await readdir(join(this.root, forgePaths.changes))).filter((f) =>
        /^CR-\d{3}\.md$/.test(f),
      );
    } catch {
      return [];
    }
    const metas = await Promise.all(
      files.map(async (f) => (await this.read(f.replace(/\.md$/, ''))).meta),
    );
    return metas.sort((a, b) => a.id.localeCompare(b.id));
  }

  /** The next free id: CR-001, CR-002, ... */
  async nextId(): Promise<string> {
    const numbers = (await this.list()).map((c) => Number(c.id.slice(3)));
    return `CR-${String(Math.max(0, ...numbers) + 1).padStart(3, '0')}`;
  }

  async read(id: string): Promise<{ meta: ChangeRequestMeta; body: string }> {
    const { frontMatter, body } = splitFrontMatter(await readFile(this.path(id), 'utf8'));
    return { meta: ChangeRequestMetaSchema.parse(frontMatter), body };
  }

  /** Creates a proposed CR with the request text; the change-manager fills in the impact analysis. */
  async create(input: {
    title: string;
    request: string;
    requestedBy: string;
    now: Date;
  }): Promise<ChangeRequestMeta> {
    const meta: ChangeRequestMeta = {
      artifact: 'CR',
      id: await this.nextId(),
      status: 'proposed',
      classification: 'MINOR',
      requestedBy: input.requestedBy,
      requestedAt: input.now.toISOString().slice(0, 10),
      targetSprint: null,
      title: input.title,
    };
    await mkdir(join(this.root, forgePaths.changes), { recursive: true });
    await writeFile(
      this.path(meta.id),
      renderArtifact(meta, `# ${meta.id}: ${meta.title}\n\n## Request\n${input.request}\n`),
    );
    return meta;
  }

  /** Changes status (and optionally other fields) if the transition is allowed. */
  async update(
    id: string,
    changes: {
      status?: CrStatus;
      classification?: ChangeRequestMeta['classification'];
      targetSprint?: number | null;
      title?: string;
      artifactBumps?: unknown;
    },
  ): Promise<ChangeRequestMeta> {
    const { meta, body } = await this.read(id);
    if (changes.status && !CR_TRANSITIONS[meta.status].includes(changes.status)) {
      throw new Error(`${id}: cannot go from ${meta.status} to ${changes.status}`);
    }
    const next = ChangeRequestMetaSchema.parse({ ...meta, ...changes });
    await writeFile(this.path(id), renderArtifact(next, body));
    return next;
  }
}
