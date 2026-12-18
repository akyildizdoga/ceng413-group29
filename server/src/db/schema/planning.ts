import { check, foreignKey, index, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { archivedAt, notBlank, priorityEnum, timestamps } from './common.js';
import { projects } from './projects.js';

// Epics (FR-03, FR-04), requirements (FR-05, FR-07) and acceptance criteria (FR-06). Owner: stream B.
//
// Same-project rule: child tables point at (id, project_id) of their parent with a composite
// foreign key, so the database itself rejects e.g. a requirement under another project's epic.
// That is why parents carry an extra unique (id, project_id).

export const epics = pgTable(
  'epics',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    key: text('key').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    priority: priorityEnum('priority').notNull().default('medium'),
    /** Manual order, 1..n, unique per project (FR-04). Change it only with the helpers in db/helpers.ts. */
    position: integer('position').notNull(),
    archivedAt: archivedAt(),
    ...timestamps,
  },
  (t) => [
    unique('epics_project_key_unique').on(t.projectId, t.key),
    unique('epics_project_position_unique').on(t.projectId, t.position),
    unique('epics_id_project_unique').on(t.id, t.projectId),
    check('epics_title_not_blank', notBlank(t.title)),
  ],
);

export const requirements = pgTable(
  'requirements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    epicId: uuid('epic_id').notNull(),
    key: text('key').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    priority: priorityEnum('priority').notNull().default('medium'),
    archivedAt: archivedAt(),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: 'requirements_epic_same_project_fk',
      columns: [t.epicId, t.projectId],
      foreignColumns: [epics.id, epics.projectId],
    }).onDelete('restrict'),
    unique('requirements_project_key_unique').on(t.projectId, t.key),
    unique('requirements_id_project_unique').on(t.id, t.projectId),
    index('requirements_epic_idx').on(t.epicId),
    index('requirements_project_priority_idx').on(t.projectId, t.priority),
    check('requirements_title_not_blank', notBlank(t.title)),
  ],
);

export const acceptanceCriteria = pgTable(
  'acceptance_criteria',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requirementId: uuid('requirement_id')
      .notNull()
      .references(() => requirements.id, { onDelete: 'cascade' }),
    /** Order 1..n, unique per requirement (FR-06). Change it only with the helpers in db/helpers.ts. */
    position: integer('position').notNull(),
    text: text('text').notNull(),
    ...timestamps,
  },
  (t) => [
    unique('acceptance_criteria_requirement_position_unique').on(t.requirementId, t.position),
    check('acceptance_criteria_text_not_blank', notBlank(t.text)),
  ],
);
