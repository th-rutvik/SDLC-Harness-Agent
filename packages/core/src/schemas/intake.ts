import { z } from 'zod';

import { DeliveryModeSchema, IsoDateTimeSchema, SemverSchema } from './common.js';

/** `.forge/intake.json` (PROJECT_BRIEF.md §3; template: templates/intake.example.json). */
export const IntakeSchema = z
  .object({
    schemaVersion: z.literal(1),
    version: SemverSchema,
    createdAt: IsoDateTimeSchema,
    summary: z.string().min(1),
    inputType: z.enum(['document', 'idea']),
    documents: z.array(z.object({ path: z.string().min(1), kind: z.string().min(1) })).default([]),
    idea: z.string().nullable().default(null),
    projectType: z.enum(['new', 'existing']),
    existingRepo: z.string().nullable().default(null),
    mode: DeliveryModeSchema,
    constraints: z.object({
      deadline: z.string().nullable().default(null),
      sprints: z.number().int().positive().nullable().default(null),
      sprintCapacity: z.number().int().positive().default(20),
      stackPreferences: z.array(z.string()).default([]),
      hosting: z.string().nullable().default(null),
      hostingBudgetUsdPerMonth: z.number().nonnegative().nullable().default(null),
      compliance: z.array(z.string()).default([]),
      aiBudgetUsd: z.number().positive().nullable().default(null),
    }),
    integrations: z.object({
      figma: z.string().nullable().default(null),
      tracker: z.enum(['none', 'jira', 'linear', 'github']).default('none'),
      vcs: z.enum(['none', 'github', 'gitlab']).default('github'),
      database: z.string().nullable().default(null),
      slack: z.boolean().default(false),
      docs: z.enum(['none', 'confluence', 'notion']).default('none'),
    }),
    answeredBy: z.enum(['user', 'assumption']).default('user'),
  })
  .refine((v) => v.inputType !== 'document' || v.documents.length > 0, {
    error: 'document intake needs at least one document',
    path: ['documents'],
  })
  .refine((v) => v.projectType !== 'existing' || v.existingRepo !== null, {
    error: 'existing projects need existingRepo',
    path: ['existingRepo'],
  });

export type Intake = z.infer<typeof IntakeSchema>;
