import { z } from 'zod';
import {
  NAME_MAX,
  PROJECT_KEY_PATTERN,
  TEXT_MAX,
  atLeastOneField,
  idSchema,
  optionalText,
  requiredText,
  timestampSchema,
} from './common.js';

// FR-01, FR-02. Owner: stream B.

export const projectSchema = z.object({
  id: idSchema,
  key: z.string().regex(PROJECT_KEY_PATTERN),
  name: z.string(),
  description: z.string(),
  archivedAt: timestampSchema.nullable(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type Project = z.infer<typeof projectSchema>;

/** POST /projects. The key is upper-cased and can never be changed afterwards (design decision Q8). */
export const createProjectSchema = z.strictObject({
  key: z
    .string()
    .trim()
    .transform((key) => key.toUpperCase())
    .pipe(z.string().regex(PROJECT_KEY_PATTERN, 'key must be 2-10 letters or digits, starting with a letter')),
  name: requiredText(NAME_MAX),
  description: optionalText(TEXT_MAX).default(''),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

/** PATCH /projects/:id. `key` is deliberately absent, so sending it is rejected. */
export const updateProjectSchema = z
  .strictObject({
    name: requiredText(NAME_MAX).optional(),
    description: optionalText(TEXT_MAX).optional(),
  })
  .refine(atLeastOneField, 'nothing to update');
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
