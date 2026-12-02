import { z } from 'zod';

/** `.forge/config.json` (templates/config.default.json). Every field has a default. */
export const ForgeConfigSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  sprintCapacity: z.number().int().positive().default(20),
  buildOrder: z.enum(['parallel', 'backend-first']).default('parallel'),
  maxReviewLoops: z.number().int().positive().default(3),
  maxSchemaRetries: z.number().int().nonnegative().default(2),
  thresholds: z
    .object({
      cognitiveComplexity: z.number().default(15),
      cyclomaticComplexity: z.number().default(10),
      duplicationPct: z.number().default(3),
      architectureViolations: z.number().default(0),
      coverageChangedFilesPct: z.number().default(80),
      mutationScorePct: z.number().default(60),
      a11ySeriousOrCritical: z.number().default(0),
      lighthousePerformance: z.number().default(85),
      securityHighOrCritical: z.number().default(0),
      secrets: z.number().default(0),
      openP0P1Bugs: z.number().default(0),
    })
    .prefault({}),
  models: z.record(z.string(), z.string()).default({}),
  budgets: z
    .object({
      runUsd: z.number().positive().nullable().default(50),
      sprintUsd: z.number().positive().nullable().default(15),
      warnAtPct: z.number().min(1).max(100).default(80),
    })
    .prefault({}),
  integrations: z.record(z.string(), z.unknown()).default({}),
});
export type ForgeConfig = z.infer<typeof ForgeConfigSchema>;
