import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { archivedAt, notBlank, priorityEnum, timestamps, timestamptz } from './common.js';
import { requirements } from './planning.js';
import { projects } from './projects.js';

// Test cases (FR-09, FR-10, FR-13), ordered steps (FR-11, FR-12) and
// requirement <-> test case links (FR-08). Owner: stream C.

export const testCases = pgTable(
  'test_cases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    key: text('key').notNull(),
    title: text('title').notNull(),
    preconditions: text('preconditions').notNull().default(''),
    priority: priorityEnum('priority').notNull().default('medium'),
    /** Set by "copy test case" (FR-13). */
    copiedFromId: uuid('copied_from_id').references((): AnyPgColumn => testCases.id, { onDelete: 'set null' }),
    archivedAt: archivedAt(),
    ...timestamps,
  },
  (t) => [
    unique('test_cases_project_key_unique').on(t.projectId, t.key),
    unique('test_cases_id_project_unique').on(t.id, t.projectId),
    check('test_cases_title_not_blank', notBlank(t.title)),
  ],
);

export const testSteps = pgTable(
  'test_steps',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    testCaseId: uuid('test_case_id')
      .notNull()
      .references(() => testCases.id, { onDelete: 'cascade' }),
    /** Order 1..n, unique per test case (FR-12). Change it only with the helpers in db/helpers.ts. */
    position: integer('position').notNull(),
    action: text('action').notNull(),
    expectedResult: text('expected_result').notNull(),
    ...timestamps,
  },
  (t) => [
    unique('test_steps_test_case_position_unique').on(t.testCaseId, t.position),
    check('test_steps_action_not_blank', notBlank(t.action)),
    check('test_steps_expected_not_blank', notBlank(t.expectedResult)),
  ],
);

/**
 * CURRENT requirement <-> test case links (many-to-many, E9). Unlinking deletes the row.
 * What a test covered at the time of each run is kept separately in test_run_requirements.
 */
export const requirementTests = pgTable(
  'requirement_tests',
  {
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    requirementId: uuid('requirement_id').notNull(),
    testCaseId: uuid('test_case_id').notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'requirement_tests_pk', columns: [t.requirementId, t.testCaseId] }),
    foreignKey({
      name: 'requirement_tests_requirement_same_project_fk',
      columns: [t.requirementId, t.projectId],
      foreignColumns: [requirements.id, requirements.projectId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'requirement_tests_test_case_same_project_fk',
      columns: [t.testCaseId, t.projectId],
      foreignColumns: [testCases.id, testCases.projectId],
    }).onDelete('cascade'),
    index('requirement_tests_test_case_idx').on(t.testCaseId),
  ],
);
