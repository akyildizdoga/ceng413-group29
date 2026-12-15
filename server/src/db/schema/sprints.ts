import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { notBlank, sprintStateEnum, timestamps, timestamptz } from './common.js';
import { requirements } from './planning.js';
import { projects } from './projects.js';

// Sprints (FR-14, FR-17) and sprint membership (FR-15, FR-16). Owner: stream A.

export const sprints = pgTable(
  'sprints',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    goal: text('goal').notNull().default(''),
    /** Calendar dates, returned as YYYY-MM-DD strings. */
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }).notNull(),
    state: sprintStateEnum('state').notNull().default('planned'),
    startedAt: timestamptz('started_at'),
    completedAt: timestamptz('completed_at'),
    /** Computed by Postgres from `state`; copied into sprint_requirements to enforce E12 (see below). */
    isCompleted: boolean('is_completed')
      .notNull()
      .generatedAlwaysAs(sql`state = 'completed'`),
    ...timestamps,
  },
  (t) => [
    unique('sprints_id_project_unique').on(t.id, t.projectId),
    unique('sprints_id_completed_unique').on(t.id, t.isCompleted),
    // At most one Active sprint per project (E13). A partial unique index makes the database enforce it.
    uniqueIndex('sprints_one_active_per_project')
      .on(t.projectId)
      .where(sql`${t.state} = 'active'`),
    index('sprints_project_state_idx').on(t.projectId, t.state),
    check('sprints_name_not_blank', notBlank(t.name)),
    check('sprints_dates_in_order', sql`${t.endDate} >= ${t.startDate}`),
    // The state and its timestamps always agree (Planned -> Active -> Completed).
    check(
      'sprints_state_timestamps',
      sql`(${t.state} = 'planned' AND ${t.startedAt} IS NULL AND ${t.completedAt} IS NULL)
        OR (${t.state} = 'active' AND ${t.startedAt} IS NOT NULL AND ${t.completedAt} IS NULL)
        OR (${t.state} = 'completed' AND ${t.startedAt} IS NOT NULL AND ${t.completedAt} IS NOT NULL)`,
    ),
  ],
);

/**
 * Requirements in a sprint. Removing a requirement (FR-16) deletes the row while the sprint is not completed.
 *
 * E12 — a requirement is in at most one sprint that is not Completed — is enforced by the database:
 * `sprint_completed` must equal the sprint's `is_completed` (foreign key), Postgres updates it automatically
 * when the sprint is completed (ON UPDATE CASCADE), and a partial unique index allows only one row per
 * requirement where it is false. Side effect: a row cannot be added to a Completed sprint (read-only, E13).
 */
export const sprintRequirements = pgTable(
  'sprint_requirements',
  {
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    sprintId: uuid('sprint_id').notNull(),
    requirementId: uuid('requirement_id').notNull(),
    /** Copy of sprints.is_completed, kept in step by the foreign key below. Insert with the default (false). */
    sprintCompleted: boolean('sprint_completed').notNull().default(false),
    addedAt: timestamptz('added_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'sprint_requirements_pk', columns: [t.sprintId, t.requirementId] }),
    foreignKey({
      name: 'sprint_requirements_sprint_same_project_fk',
      columns: [t.sprintId, t.projectId],
      foreignColumns: [sprints.id, sprints.projectId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'sprint_requirements_sprint_completed_fk',
      columns: [t.sprintId, t.sprintCompleted],
      foreignColumns: [sprints.id, sprints.isCompleted],
    })
      .onDelete('cascade')
      .onUpdate('cascade'),
    uniqueIndex('sprint_requirements_one_open_sprint')
      .on(t.requirementId)
      .where(sql`${t.sprintCompleted} = false`),
    foreignKey({
      name: 'sprint_requirements_requirement_same_project_fk',
      columns: [t.requirementId, t.projectId],
      foreignColumns: [requirements.id, requirements.projectId],
    }).onDelete('cascade'),
    index('sprint_requirements_requirement_idx').on(t.requirementId),
  ],
);
