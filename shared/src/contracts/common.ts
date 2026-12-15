import { z } from 'zod';

// Building blocks used by every contract file. Owner: stream A (shared schema and integration).

export const NAME_MAX = 120;
export const TITLE_MAX = 200;
export const TEXT_MAX = 10_000;

/** Project key such as RIP: an upper-case letter, then 1-9 upper-case letters or digits. Fixed after creation. */
export const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/;

export const idSchema = z.uuid();

/** Timestamps travel as ISO-8601 strings in UTC, e.g. 2026-12-15T09:30:00.000Z. */
export const timestampSchema = z.iso.datetime();

/** Calendar dates (sprint start and end) travel as YYYY-MM-DD. */
export const dateSchema = z.iso.date();

/** Required text: surrounding spaces are trimmed and the result may not be empty. */
export const requiredText = (max: number) => z.string().trim().min(1).max(max);

/** Optional free text: trimmed, may be empty. */
export const optionalText = (max: number) => z.string().trim().max(max);

/** Body of every "save this order" endpoint: all child ids of the parent, in their new order. */
export const reorderSchema = z.strictObject({
  ids: z
    .array(idSchema)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, 'ids must not repeat'),
});
export type ReorderInput = z.infer<typeof reorderSchema>;

/** Every update body must change at least one field. */
export const atLeastOneField = (value: object) => Object.values(value).some((v) => v !== undefined);
