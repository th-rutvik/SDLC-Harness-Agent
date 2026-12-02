import { z } from 'zod';

import { ChangeRequestIdSchema, IsoDateSchema, SemverSchema } from './common.js';

/** Artifacts that carry semantic versions (PROJECT_BRIEF.md §13.1). */
export const ArtifactKindSchema = z.enum([
  'PRD',
  'REQUIREMENTS_EXTRACT',
  'GAP_REPORT',
  'TECH_STACK',
  'HLD',
  'LLD',
  'ERD',
  'DB_SCHEMA',
  'API_CONTRACT',
  'UI_SPEC',
  'CODING_STANDARDS',
  'NFR',
  'THREAT_MODEL',
  'RISKS',
  'ROADMAP',
  'AS_IS',
]);
export type ArtifactKind = z.infer<typeof ArtifactKindSchema>;

export const ArtifactStatusSchema = z.enum(['draft', 'approved', 'superseded']);
export type ArtifactStatus = z.infer<typeof ArtifactStatusSchema>;

export const ChangelogEntrySchema = z.object({
  version: SemverSchema,
  date: IsoDateSchema,
  summary: z.string().min(1),
  cr: ChangeRequestIdSchema.nullable().default(null),
});
export type ChangelogEntry = z.infer<typeof ChangelogEntrySchema>;

/** YAML front matter at the top of every versioned Markdown artifact. */
export const ArtifactFrontMatterSchema = z
  .object({
    artifact: z.string().min(1),
    version: SemverSchema,
    status: ArtifactStatusSchema,
    updated: IsoDateSchema,
    changelog: z.array(ChangelogEntrySchema).min(1),
  })
  .loose()
  .refine((fm) => fm.changelog.at(-1)?.version === fm.version, {
    error: 'the last changelog entry must match version',
    path: ['changelog'],
  });
export type ArtifactFrontMatter = z.infer<typeof ArtifactFrontMatterSchema>;

/** `.forge/baselines/<name>.json`: artifact versions frozen at a gate. */
export const BaselineSchema = z.object({
  name: z.string().min(1),
  gate: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  artifacts: z.record(z.string(), SemverSchema),
  commit: z.string().nullable(),
});
export type Baseline = z.infer<typeof BaselineSchema>;
