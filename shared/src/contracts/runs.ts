import { z } from 'zod';
import { NAME_MAX, TEXT_MAX, idSchema, optionalText, requiredText, timestampSchema } from './common.js';
import { runOutcomeSchema, runStateSchema, stepOutcomeSchema } from './enums.js';

// FR-18, FR-19, FR-20, FR-24. Owner: stream D.

/** One execution of a test case. Never deleted or edited after it finishes (history, FR-24). */
export const testRunSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  testCaseId: idSchema,
  /** Optional; when set, the sprint was Active when the run started (design decision Q7). */
  sprintId: idSchema.nullable(),
  state: runStateSchema,
  /** Derived from state + step results (FR-20). */
  outcome: runOutcomeSchema,
  /** Free-text name until login exists (design decision Q2). */
  executedBy: z.string(),
  notes: z.string(),
  startedAt: timestampSchema,
  finishedAt: timestampSchema.nullable(),
  /** Requirements the test was linked to when the run started - kept even if links change later. */
  requirementIds: z.array(idSchema),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type TestRun = z.infer<typeof testRunSchema>;

/** One step of a run. The step text is a snapshot taken when the run started. */
export const stepResultSchema = z.object({
  id: idSchema,
  runId: idSchema,
  /** The original step; null when that step was deleted later (the snapshot keeps the text). */
  stepId: idSchema.nullable(),
  position: z.number().int(),
  actionSnapshot: z.string(),
  expectedSnapshot: z.string(),
  /** null = not recorded yet. */
  outcome: stepOutcomeSchema.nullable(),
  actualResult: z.string(),
  comment: z.string(),
  recordedBy: z.string().nullable(),
  recordedAt: timestampSchema.nullable(),
});
export type StepResult = z.infer<typeof stepResultSchema>;

/** GET /runs/:id: the run with all of its step results, in step order. */
export const testRunDetailSchema = testRunSchema.extend({ steps: z.array(stepResultSchema) });
export type TestRunDetail = z.infer<typeof testRunDetailSchema>;

/** POST /test-cases/:id/runs (FR-18). */
export const startRunSchema = z.strictObject({
  sprintId: idSchema.optional(),
  executedBy: requiredText(NAME_MAX),
  notes: optionalText(TEXT_MAX).default(''),
});
export type StartRunInput = z.infer<typeof startRunSchema>;

/** PUT /runs/:id/steps/:position (FR-19). A failed step needs a description of what actually happened. */
export const recordStepResultSchema = z
  .strictObject({
    outcome: stepOutcomeSchema,
    actualResult: optionalText(TEXT_MAX).default(''),
    comment: optionalText(TEXT_MAX).default(''),
    recordedBy: requiredText(NAME_MAX),
  })
  .refine((v) => v.outcome !== 'failed' || v.actualResult.length > 0, {
    message: 'actualResult is required when a step fails',
    path: ['actualResult'],
  });
export type RecordStepResultInput = z.infer<typeof recordStepResultSchema>;
