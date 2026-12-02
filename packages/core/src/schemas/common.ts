import { z } from 'zod';

/** Semantic version without prefix, e.g. "1.2.0". */
export const SemverSchema = z
  .string()
  .regex(/^\d+\.\d+\.\d+$/, 'must be a semantic version like 1.2.0');

export const IsoDateTimeSchema = z.iso.datetime({ offset: true });

/** YYYY-MM-DD, as written in artifact front matter. */
export const IsoDateSchema = z.union([
  z.iso.date(),
  z.date().transform((d) => d.toISOString().slice(0, 10)),
]);

export const RequirementIdSchema = z.string().regex(/^(FR|NFR|CON)-\d{3}$/);
export const ChangeRequestIdSchema = z.string().regex(/^CR-\d{3}$/);
export const TicketIdSchema = z.string().regex(/^(EPIC|BE|FE|DB|OPS|QA|SP|BUG|CH)-\d{2,}$/);

export const DeliveryModeSchema = z.enum(['supervised', 'checkpoint', 'autopilot']);
export type DeliveryMode = z.infer<typeof DeliveryModeSchema>;

export const BumpKindSchema = z.enum(['major', 'minor', 'patch']);
export type BumpKind = z.infer<typeof BumpKindSchema>;
