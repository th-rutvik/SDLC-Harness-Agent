import { z } from 'zod';

import { SemverSchema } from './common.js';

/** The envelope every specialist returns (skills/agent-result-contract). */
export const AgentResultSchema = z.object({
  agent: z.string().min(1),
  status: z.enum(['done', 'blocked', 'failed']),
  summary: z.string().min(1),
  artifacts: z.array(
    z.object({
      path: z.string().min(1),
      artifact: z.string().nullable().optional(),
      version: SemverSchema.nullable(),
      change: z.enum(['created', 'updated', 'deleted']),
    }),
  ),
  questions: z.array(
    z.object({
      id: z.string().min(1),
      question: z.string().min(1),
      options: z.array(z.string()).default([]),
      blocking: z.boolean(),
    }),
  ),
  assumptions: z.array(z.string()),
  data: z.record(z.string(), z.unknown()),
});
export type AgentResult = z.infer<typeof AgentResultSchema>;

const DevTestSchema = z.record(z.string(), z.enum(['pass', 'fail', 'skipped']));

/** Role-specific `data` schemas, for agents whose output drives the state machine. */
export const AgentDataSchemas: Readonly<Record<string, z.ZodType>> = {
  'code-reviewer': z.object({
    verdict: z.enum(['approved', 'changes_requested']),
    findings: z.array(
      z.object({
        severity: z.enum(['blocker', 'major', 'minor', 'nit']),
        file: z.string(),
        line: z.number().int().nullable(),
        rule: z.string(),
        issue: z.string(),
        fix: z.string(),
      }),
    ),
    checks: z.record(z.string(), z.union([z.string(), z.number()])),
  }),
  'backend-developer': z
    .object({ ticket: z.string(), branch: z.string(), devTest: DevTestSchema })
    .loose(),
  'frontend-developer': z
    .object({ ticket: z.string(), branch: z.string(), devTest: DevTestSchema })
    .loose(),
  'qa-engineer': z.union([
    z
      .object({ testsRun: z.number().int(), failed: z.number().int(), openP0P1: z.number().int() })
      .loose(),
    // demo-recording mode: the recorded media files.
    z.object({ media: z.array(z.string()) }).loose(),
  ]),
  'security-reviewer': z
    .object({ verdict: z.enum(['pass', 'fail']), findings: z.array(z.unknown()) })
    .loose(),
  'scrum-master': z.object({ cycle: z.boolean().optional() }).loose(),
};

/** Blocked results must say what they need. */
export const AgentResultWithRulesSchema = AgentResultSchema.refine(
  (r) => r.status !== 'blocked' || r.questions.some((q) => q.blocking),
  { error: 'a blocked result needs at least one blocking question', path: ['questions'] },
);
