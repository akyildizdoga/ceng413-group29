import { sql, type SQL } from 'drizzle-orm';
import { pgEnum, timestamp, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { PRIORITIES, RUN_STATES, SPRINT_STATES, STEP_OUTCOMES } from '@ripple/shared';

// Shared building blocks for every table file. Owner: stream A.

// Postgres enums are built from the shared arrays, so API and database always agree.
export const priorityEnum = pgEnum('priority', PRIORITIES);
export const sprintStateEnum = pgEnum('sprint_state', SPRINT_STATES);
export const runStateEnum = pgEnum('run_state', RUN_STATES);
export const stepOutcomeEnum = pgEnum('step_outcome', STEP_OUTCOMES);

/** All times are stored as timestamptz (UTC); the UI shows them in local time. */
export const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/**
 * created_at / updated_at on every table. updated_at is refreshed automatically by Drizzle update
 * queries ($onUpdate); raw SQL updates must set it themselves.
 */
export const timestamps = {
  createdAt: timestamptz('created_at').notNull().defaultNow(),
  updatedAt: timestamptz('updated_at')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Archived rows keep all their data and history; NULL means active. */
export const archivedAt = () => timestamptz('archived_at');

/** SQL check that a text column is not empty or only spaces. */
export const notBlank = (column: AnyPgColumn): SQL => sql`btrim(${column}) <> ''`;
