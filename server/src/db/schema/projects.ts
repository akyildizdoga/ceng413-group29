import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { archivedAt, notBlank, timestamps } from './common.js';

// FR-01, FR-02. Owner: stream B.

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Short upper-case key such as RIP; prefix of every item key. Fixed after creation (Q8). */
    key: text('key').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    // Per-project counters for item keys (RIP-EP-001, RIP-REQ-001, RIP-TC-001).
    // Incremented with UPDATE ... RETURNING inside the transaction that creates the item,
    // so two users can never get the same key and keys are never reused (E18).
    epicSeq: integer('epic_seq').notNull().default(0),
    requirementSeq: integer('requirement_seq').notNull().default(0),
    testCaseSeq: integer('test_case_seq').notNull().default(0),
    archivedAt: archivedAt(),
    ...timestamps,
  },
  (t) => [
    unique('projects_key_unique').on(t.key),
    check('projects_key_format', sql`${t.key} ~ '^[A-Z][A-Z0-9]{1,9}$'`),
    check('projects_name_not_blank', notBlank(t.name)),
    check(
      'projects_counters_not_negative',
      sql`${t.epicSeq} >= 0 AND ${t.requirementSeq} >= 0 AND ${t.testCaseSeq} >= 0`,
    ),
  ],
);
