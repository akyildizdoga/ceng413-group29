import { eq, sql } from 'drizzle-orm';
import { notFound, ruleViolation } from '../http/errors.js';
import type { Tx } from './client.js';
import { acceptanceCriteria, epics, projects, requirements, testCases, testSteps } from './schema/index.js';

// Write helpers shared by every stream. They all take a Tx: they must run inside the caller's
// transaction, so the lock they take is held until that transaction commits.
//
// Locking protocol (docs/INVARIANTS.md): every write transaction locks rows in this order, and only
// ever with FOR NO KEY UPDATE or weaker, so two transactions can never wait for each other in a circle:
//   1. the project row  - assertProjectWritable (FOR NO KEY UPDATE)
//   2. the list's parent - appendPosition / reorderChildren / deleteChildAndRenumber (FOR NO KEY UPDATE)
//   3. test case, then sprint - as the stream's service needs them
// FOR NO KEY UPDATE (not FOR UPDATE) because we never change a parent's id: it blocks other writers of
// the same row but still lets other transactions insert rows that reference it by foreign key.

/**
 * Locks the project for this transaction and checks it can be written to (E17).
 * Call it first in every write transaction of a project. 404 if missing, 422 if archived.
 */
export async function assertProjectWritable(tx: Tx, projectId: string): Promise<void> {
  const [project] = await tx
    .select({ archivedAt: projects.archivedAt })
    .from(projects)
    .where(eq(projects.id, projectId))
    .for('no key update');
  if (!project) throw notFound('Project');
  if (project.archivedAt) throw ruleViolation('Project is archived and read-only');
}

const KEY_COUNTERS = {
  epic: { column: 'epic_seq', prefix: 'EP' },
  requirement: { column: 'requirement_seq', prefix: 'REQ' },
  test_case: { column: 'test_case_seq', prefix: 'TC' },
} as const;
export type KeyKind = keyof typeof KEY_COUNTERS;

/**
 * Next key for a new epic, requirement or test case, e.g. RIP-REQ-007 (E18, Q12).
 * Increments the project's counter in the caller's transaction: the UPDATE's row lock makes concurrent
 * creates wait. If the transaction rolls back, the counter rolls back with it, so no key is skipped;
 * a committed key is never handed out again.
 */
export async function nextKey(tx: Tx, projectId: string, kind: KeyKind): Promise<string> {
  const { column, prefix } = KEY_COUNTERS[kind];
  const counter = sql.identifier(column);
  // Raw SQL because the column depends on `kind`. updated_at is left alone on purpose: a new child
  // is not an edit of the project itself.
  const result = await tx.execute<{ key: string; n: number }>(
    sql`UPDATE ${projects} SET ${counter} = ${counter} + 1
        WHERE ${projects.id} = ${projectId}
        RETURNING ${projects.key} AS key, ${counter} AS n`,
  );
  const row = result.rows[0];
  if (!row) throw notFound('Project');
  return `${row.key}-${prefix}-${String(row.n).padStart(3, '0')}`;
}

// ---- Ordered lists: epics in a project, acceptance criteria in a requirement, steps in a test case. ----
// Positions are 1..n, unique per parent (database unique constraint).

const ORDERED_LISTS = {
  epics: { table: epics, parentColumn: epics.projectId, parentTable: projects, parentName: 'Project' },
  acceptanceCriteria: {
    table: acceptanceCriteria,
    parentColumn: acceptanceCriteria.requirementId,
    parentTable: requirements,
    parentName: 'Requirement',
  },
  testSteps: { table: testSteps, parentColumn: testSteps.testCaseId, parentTable: testCases, parentName: 'Test case' },
} as const;
export type OrderedList = keyof typeof ORDERED_LISTS;

/** Locks the list's parent row so concurrent position changes on the same list wait (404 if missing). */
async function lockParent(tx: Tx, list: OrderedList, parentId: string): Promise<void> {
  const { parentTable, parentName } = ORDERED_LISTS[list];
  const result = await tx.execute(
    sql`SELECT 1 FROM ${parentTable} WHERE ${parentTable.id} = ${parentId} FOR NO KEY UPDATE`,
  );
  if (result.rows.length === 0) throw notFound(parentName);
}

/** Ids of the parent's children, in their current order. */
async function childIds(tx: Tx, list: OrderedList, parentId: string): Promise<string[]> {
  const { table, parentColumn } = ORDERED_LISTS[list];
  const rows = await tx.select({ id: table.id }).from(table).where(eq(parentColumn, parentId)).orderBy(table.position);
  return rows.map((r) => r.id);
}

/**
 * Writes positions 1..n in the given order, in two phases so the unique (parent, position)
 * constraint never sees two rows on the same position midway:
 *   1. every child gets `-position - 1`, which is always <= -1 and different from every final value
 *      (plain `-position` would leave a position 0 at 0);
 *   2. each child gets its final position.
 */
async function writePositions(tx: Tx, list: OrderedList, parentId: string, orderedIds: readonly string[]) {
  const { table, parentColumn } = ORDERED_LISTS[list];
  const position = sql.identifier('position'); // SET needs the bare column name
  await tx.execute(
    sql`UPDATE ${table} SET ${position} = -${table.position} - 1, updated_at = now()
        WHERE ${parentColumn} = ${parentId}`,
  );
  // One small UPDATE per child: lists are short (a few to a few dozen items).
  for (const [index, id] of orderedIds.entries()) {
    await tx.execute(sql`UPDATE ${table} SET ${position} = ${index + 1} WHERE ${table.id} = ${id}`);
  }
}

/** Position for a new last child: max(position) + 1, starting at 1. Locks the parent first. */
export async function appendPosition(tx: Tx, list: OrderedList, parentId: string): Promise<number> {
  await lockParent(tx, list, parentId);
  const { table, parentColumn } = ORDERED_LISTS[list];
  const [row] = await tx
    .select({ next: sql<number>`coalesce(max(${table.position}), 0) + 1`.mapWith(Number) })
    .from(table)
    .where(eq(parentColumn, parentId));
  return row!.next;
}

/**
 * Saves a new order (FR-04, FR-06, FR-12). `orderedIds` must be exactly the parent's current
 * children, each once; otherwise 422 (e.g. a child was added or removed since the client loaded the list).
 */
export async function reorderChildren(
  tx: Tx,
  list: OrderedList,
  parentId: string,
  orderedIds: readonly string[],
): Promise<void> {
  await lockParent(tx, list, parentId);
  const current = new Set(await childIds(tx, list, parentId));
  const sameItems =
    orderedIds.length === current.size &&
    new Set(orderedIds).size === orderedIds.length &&
    orderedIds.every((id) => current.has(id));
  if (!sameItems) throw ruleViolation('The new order must list every current item exactly once');
  await writePositions(tx, list, parentId, orderedIds);
}

/**
 * Deletes one child and closes the gap, so positions stay 1..n. Returns false (and changes nothing)
 * when the child is not in this parent's list.
 */
export async function deleteChildAndRenumber(
  tx: Tx,
  list: OrderedList,
  parentId: string,
  childId: string,
): Promise<boolean> {
  await lockParent(tx, list, parentId);
  const ids = await childIds(tx, list, parentId);
  if (!ids.includes(childId)) return false;
  const { table } = ORDERED_LISTS[list];
  await tx.delete(table).where(eq(table.id, childId));
  await writePositions(
    tx,
    list,
    parentId,
    ids.filter((id) => id !== childId),
  );
  return true;
}
