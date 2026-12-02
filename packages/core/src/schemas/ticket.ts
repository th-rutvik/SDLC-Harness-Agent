import { z } from 'zod';

import {
  ChangeRequestIdSchema,
  IsoDateTimeSchema,
  RequirementIdSchema,
  SemverSchema,
  TicketIdSchema,
} from './common.js';

export const TicketStatusSchema = z.enum([
  'todo',
  'ready',
  'in_progress',
  'in_review',
  'changes_requested',
  'dev_tested',
  'in_qa',
  'done',
  'blocked',
  'stale',
]);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

export const AssigneeSchema = z.enum([
  'backend-developer',
  'frontend-developer',
  'devops-engineer',
  'qa-engineer',
  'database-designer',
]);

export const TicketHistoryEntrySchema = z.object({
  at: IsoDateTimeSchema,
  by: z.string().min(1),
  event: z.string().min(1),
  note: z.string().default(''),
});
export type TicketHistoryEntry = z.infer<typeof TicketHistoryEntrySchema>;

/** Versions of the artifacts a ticket was planned or built against. */
export const BuiltAgainstSchema = z.record(z.string(), SemverSchema);

/** One ticket file in `.forge/tickets/` (PROJECT_BRIEF.md §11). */
export const TicketSchema = z.object({
  id: TicketIdSchema,
  type: z.enum(['story', 'task', 'bug', 'spike', 'chore', 'change']),
  epic: z
    .string()
    .regex(/^EPIC-\d{2,}$/)
    .nullable(),
  title: z.string().min(1),
  description: z.string(),
  acceptanceCriteria: z.array(z.string().min(1)),
  linkedRequirements: z.array(RequirementIdSchema),
  builtAgainst: BuiltAgainstSchema,
  repo: z.string().min(1),
  service: z.string().min(1),
  assignee: AssigneeSchema,
  storyPoints: z.number().int().min(1).max(8),
  actualEffort: z.number().nonnegative().nullable(),
  priority: z.enum(['P0', 'P1', 'P2']),
  sprint: z.number().int().nonnegative().nullable(),
  dependsOn: z.array(TicketIdSchema),
  status: TicketStatusSchema,
  branch: z.string().nullable(),
  worktree: z.string().nullable(),
  prUrl: z.string().nullable(),
  changeRequest: ChangeRequestIdSchema.nullable(),
  history: z.array(TicketHistoryEntrySchema),
});
export type Ticket = z.infer<typeof TicketSchema>;
