import { z } from 'zod';

export const APP_NAME = 'Ripple';
export const API_BASE_PATH = '/api/v1';

/** Response of GET /api/v1/meta - basic, non-sensitive application information. */
export const appInfoSchema = z.object({
  name: z.literal(APP_NAME),
  version: z.string().min(1),
  database: z.enum(['up', 'down']),
});

export type AppInfo = z.infer<typeof appInfoSchema>;
