import { z } from 'zod';

import { IsoDateTimeSchema } from './common.js';

/** One line of `.forge/logs/events.jsonl`. */
export const ForgeEventSchema = z.object({
  at: IsoDateTimeSchema,
  from: z.string().min(1),
  to: z.string().min(1),
  by: z.string().min(1),
  summary: z.string(),
  gate: z.string().nullable().optional(),
  decision: z
    .enum(['approved', 'changes_requested', 'replan', 'auto_approved'])
    .nullable()
    .optional(),
});
export type ForgeEvent = z.infer<typeof ForgeEventSchema>;

/** One line of `.forge/logs/usage.jsonl`. */
export const UsageRecordSchema = z.object({
  at: IsoDateTimeSchema,
  agent: z.string().min(1),
  model: z.string().nullable(),
  ticket: z.string().nullable(),
  sprint: z.number().int().nullable(),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  costUsd: z.number().nonnegative(),
  estimated: z.boolean().default(false),
});
export type UsageRecord = z.infer<typeof UsageRecordSchema>;

/** `.forge/TRACEABILITY.json`. */
export const TraceabilitySchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: IsoDateTimeSchema,
  requirements: z.array(
    z.object({
      id: z.string(),
      priority: z.enum(['must', 'should', 'could', 'wont']),
      tickets: z.array(z.string()),
      prs: z.array(z.string()),
      tests: z.array(z.object({ id: z.string(), result: z.enum(['pass', 'fail', 'not_run']) })),
      demoSprint: z.number().int().nullable(),
    }),
  ),
});
export type Traceability = z.infer<typeof TraceabilitySchema>;
