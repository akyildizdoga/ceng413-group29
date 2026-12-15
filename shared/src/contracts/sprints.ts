import { z } from 'zod';
import {
  NAME_MAX,
  TEXT_MAX,
  atLeastOneField,
  dateSchema,
  idSchema,
  optionalText,
  requiredText,
  timestampSchema,
} from './common.js';
import { requirementStatusSchema, sprintHealthSchema, sprintStateSchema } from './enums.js';
import { requirementWithStatusSchema } from './requirements.js';

// FR-14 - FR-17, FR-22, FR-23. Owner: stream A.

export const sprintSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  name: z.string(),
  goal: z.string(),
  startDate: dateSchema,
  endDate: dateSchema,
  state: sprintStateSchema,
  startedAt: timestampSchema.nullable(),
  completedAt: timestampSchema.nullable(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type Sprint = z.infer<typeof sprintSchema>;

/** YYYY-MM-DD strings compare correctly as text. */
const datesInOrder = (v: { startDate?: string; endDate?: string }) =>
  v.startDate === undefined || v.endDate === undefined || v.startDate <= v.endDate;

export const createSprintSchema = z
  .strictObject({
    name: requiredText(NAME_MAX),
    goal: optionalText(TEXT_MAX).default(''),
    startDate: dateSchema,
    endDate: dateSchema,
  })
  .refine(datesInOrder, { message: 'endDate must not be before startDate', path: ['endDate'] });
export type CreateSprintInput = z.infer<typeof createSprintSchema>;

/** State changes go through POST /sprints/:id/start and /complete, never through PATCH. */
export const updateSprintSchema = z
  .strictObject({
    name: requiredText(NAME_MAX).optional(),
    goal: optionalText(TEXT_MAX).optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  })
  .refine(atLeastOneField, 'nothing to update')
  .refine(datesInOrder, { message: 'endDate must not be before startDate', path: ['endDate'] });
export type UpdateSprintInput = z.infer<typeof updateSprintSchema>;

/** Derived sprint progress (FR-22). Built by deriveSprintProgress in shared/src/status. */
export const sprintProgressSchema = z.object({
  total: z.number().int().nonnegative(),
  counts: z.record(requirementStatusSchema, z.number().int().nonnegative()),
  verifiedPercent: z.number().int().min(0).max(100),
  health: sprintHealthSchema,
});
export type SprintProgress = z.infer<typeof sprintProgressSchema>;

/**
 * GET /sprints/:id/board (FR-22, FR-23). The client groups `requirements` into columns by `status`
 * and re-fetches this on a timer (polling) and right after its own changes.
 */
export const sprintBoardSchema = z.object({
  sprint: sprintSchema,
  progress: sprintProgressSchema,
  requirements: z.array(requirementWithStatusSchema),
});
export type SprintBoard = z.infer<typeof sprintBoardSchema>;
