import { and, asc, eq, getTableColumns, isNull, ne } from 'drizzle-orm';
import {
  deriveSprintProgress,
  type CreateSprintInput,
  type RequirementWithStatus,
  type Sprint,
  type SprintBoard,
  type UpdateSprintInput,
} from '@ripple/shared';
import type { Db, DbOrTx, Tx } from '../../db/client.js';
import { assertProjectWritable } from '../../db/helpers.js';
import { projects, requirements, sprintRequirements, sprints } from '../../db/schema/index.js';
import { apiError, notFound, postgresError, ruleViolation } from '../../http/errors.js';
import { getRequirementStatuses } from '../runs/status.service.js';

// Sprints (FR-14, FR-17) and sprint membership (FR-15, FR-16). Owner: stream A.
//
// Rules ([P] = project decision, docs/DATA_MODEL.md):
// - Planned -> Active -> Completed, no way back (E13, D6); one Active sprint per project (E13).
// - A Completed sprint is read-only (E13). Planned and Active sprints can be edited, dates included.
// - Only Planned sprints can be deleted (Q4).
// - A requirement is in at most one sprint that is not Completed (E12); archived requirements cannot
//   be added. Requirements can be removed from Planned and Active sprints.
// - Completing with unfinished requirements is allowed (E14); the client warns first.
// - Archived projects are read-only (E17).
//
// Every write runs in one transaction and follows the locking protocol (docs/INVARIANTS.md 22-25):
// project first (assertProjectWritable), then the sprint. Because writes in a project take turns, the
// state checks below cannot race; the database constraints stay as the last line of defence.

type SprintRow = typeof sprints.$inferSelect;

/** Database row -> API shape (sprintSchema): timestamps travel as ISO strings. */
function toSprint(row: SprintRow): Sprint {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    goal: row.goal,
    startDate: row.startDate,
    endDate: row.endDate,
    state: row.state,
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function findSprint(db: DbOrTx, sprintId: string): Promise<SprintRow> {
  const [row] = await db.select().from(sprints).where(eq(sprints.id, sprintId));
  if (!row) throw notFound('Sprint');
  return row;
}

/**
 * Start of every sprint write: locks the project (404 / 422 archived), then the sprint row, and
 * returns the sprint as it is now. The first read only finds the project id for the project lock.
 */
async function lockSprint(tx: Tx, sprintId: string): Promise<SprintRow> {
  const { projectId } = await findSprint(tx, sprintId);
  await assertProjectWritable(tx, projectId);
  const [row] = await tx.select().from(sprints).where(eq(sprints.id, sprintId)).for('no key update');
  if (!row) throw notFound('Sprint'); // deleted while we waited for the lock
  return row;
}

function assertNotCompleted(sprint: SprintRow): void {
  if (sprint.state === 'completed') throw ruleViolation('Sprint is completed and read-only');
}

// ---- Sprints ----

/** All sprints of a project, by start date. Works for archived projects too (read-only). */
export async function listSprints(db: Db, projectId: string): Promise<Sprint[]> {
  const [project] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  const rows = await db
    .select()
    .from(sprints)
    .where(eq(sprints.projectId, projectId))
    .orderBy(asc(sprints.startDate), asc(sprints.createdAt));
  return rows.map(toSprint);
}

export async function getSprint(db: Db, sprintId: string): Promise<Sprint> {
  return toSprint(await findSprint(db, sprintId));
}

/** New sprints are always Planned (FR-14). */
export async function createSprint(db: Db, projectId: string, input: CreateSprintInput): Promise<Sprint> {
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, projectId);
    const [row] = await tx
      .insert(sprints)
      .values({ projectId, name: input.name, goal: input.goal, startDate: input.startDate, endDate: input.endDate })
      .returning();
    return toSprint(row!);
  });
}

/** Name, goal and dates, while Planned or Active. State changes use start / complete. */
export async function updateSprint(db: Db, sprintId: string, input: UpdateSprintInput): Promise<Sprint> {
  return db.transaction(async (tx) => {
    const sprint = await lockSprint(tx, sprintId);
    assertNotCompleted(sprint);
    // The contract checks the order only when both dates are sent; compare with the stored one too.
    const startDate = input.startDate ?? sprint.startDate;
    const endDate = input.endDate ?? sprint.endDate;
    if (endDate < startDate) throw ruleViolation('End date must not be before start date');

    const [row] = await tx
      .update(sprints)
      .set({ name: input.name, goal: input.goal, startDate: input.startDate, endDate: input.endDate })
      .where(eq(sprints.id, sprintId))
      .returning();
    return toSprint(row!);
  });
}

/** Only Planned sprints (Q4). Their memberships go with them (cascade). */
export async function deleteSprint(db: Db, sprintId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const sprint = await lockSprint(tx, sprintId);
    if (sprint.state !== 'planned') throw ruleViolation('Only planned sprints can be deleted');
    try {
      await tx.delete(sprints).where(eq(sprints.id, sprintId));
    } catch (err) {
      // Runs keep their sprint tag (history), so the database refuses to delete a sprint they point at.
      if (postgresError(err)?.code === '23503') {
        throw apiError('CONFLICT', 'Sprint has test runs and cannot be deleted');
      }
      throw err;
    }
  });
}

/** Planned -> Active. Only one Active sprint per project (E13). */
export async function startSprint(db: Db, sprintId: string): Promise<Sprint> {
  return db.transaction(async (tx) => {
    const sprint = await lockSprint(tx, sprintId);
    if (sprint.state !== 'planned') throw ruleViolation('Only planned sprints can be started');

    const [active] = await tx
      .select({ name: sprints.name })
      .from(sprints)
      .where(and(eq(sprints.projectId, sprint.projectId), eq(sprints.state, 'active'), ne(sprints.id, sprintId)));
    if (active) throw apiError('CONFLICT', `Sprint "${active.name}" is already active in this project`);

    const [row] = await tx
      .update(sprints)
      .set({ state: 'active', startedAt: new Date() })
      .where(eq(sprints.id, sprintId))
      .returning();
    return toSprint(row!);
  });
}

/**
 * Active -> Completed. Allowed even when requirements are not Verified (E14): the client shows them
 * first, from GET /sprints/:id/requirements. No status snapshot is stored (documented limitation).
 * The database marks the memberships completed automatically, which frees the requirements for a new sprint.
 */
export async function completeSprint(db: Db, sprintId: string): Promise<Sprint> {
  return db.transaction(async (tx) => {
    const sprint = await lockSprint(tx, sprintId);
    if (sprint.state !== 'active') throw ruleViolation('Only active sprints can be completed');
    const [row] = await tx
      .update(sprints)
      .set({ state: 'completed', completedAt: new Date() })
      .where(eq(sprints.id, sprintId))
      .returning();
    return toSprint(row!);
  });
}

// ---- Membership ----

type RequirementRow = typeof requirements.$inferSelect;

function toRequirementWithStatus(row: RequirementRow, status: RequirementWithStatus['status']): RequirementWithStatus {
  return {
    id: row.id,
    projectId: row.projectId,
    epicId: row.epicId,
    key: row.key,
    title: row.title,
    description: row.description,
    priority: row.priority,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    status,
  };
}

/**
 * The sprint's requirements, by key, each with its current status from stream D's status service.
 * Archived requirements are included (archivedAt set); the board leaves them out (E10).
 */
export async function listSprintRequirements(
  db: Db,
  sprintId: string,
  options: { includeArchived?: boolean } = {},
): Promise<RequirementWithStatus[]> {
  await findSprint(db, sprintId);
  // Read-only join into stream B's table (allowed for rule checks and views, docs/MODULES.md).
  const rows = await db
    .select(getTableColumns(requirements))
    .from(sprintRequirements)
    .innerJoin(requirements, eq(requirements.id, sprintRequirements.requirementId))
    .where(
      options.includeArchived === false
        ? and(eq(sprintRequirements.sprintId, sprintId), isNull(requirements.archivedAt))
        : eq(sprintRequirements.sprintId, sprintId),
    )
    .orderBy(asc(requirements.key));
  const statuses = await getRequirementStatuses(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((row) => toRequirementWithStatus(row, statuses.get(row.id)!));
}

/** Live board data: active requirements with bulk-derived statuses and shared progress/health rules. */
export async function getSprintBoard(db: Db, sprintId: string): Promise<SprintBoard> {
  const sprint = toSprint(await findSprint(db, sprintId));
  const requirements = await listSprintRequirements(db, sprintId, { includeArchived: false });
  return {
    sprint,
    requirements,
    progress: deriveSprintProgress(requirements.map((requirement) => requirement.status)),
  };
}

/**
 * Adds a requirement to a Planned or Active sprint (FR-15). Adding it again to the same sprint is a
 * no-op (PUT is idempotent). 409 if it is in another sprint that is not Completed (E12).
 */
export async function addRequirement(db: Db, sprintId: string, requirementId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const sprint = await lockSprint(tx, sprintId);
    assertNotCompleted(sprint);

    const [requirement] = await tx
      .select({ archivedAt: requirements.archivedAt })
      .from(requirements)
      .where(and(eq(requirements.id, requirementId), eq(requirements.projectId, sprint.projectId)));
    if (!requirement) throw apiError('NOT_FOUND', 'Requirement not found in this project');
    if (requirement.archivedAt) throw ruleViolation('Archived requirements cannot be added to a sprint');

    // The open membership, if any (at most one, E12).
    const [open] = await tx
      .select({ sprintId: sprints.id, name: sprints.name })
      .from(sprintRequirements)
      .innerJoin(sprints, eq(sprints.id, sprintRequirements.sprintId))
      .where(and(eq(sprintRequirements.requirementId, requirementId), eq(sprintRequirements.sprintCompleted, false)));
    if (open?.sprintId === sprintId) return; // already here
    if (open) throw apiError('CONFLICT', `Requirement is already in sprint "${open.name}"`);

    // sprint_completed keeps its default (false); see the E12 mechanism in docs/DATA_MODEL.md.
    await tx.insert(sprintRequirements).values({ projectId: sprint.projectId, sprintId, requirementId });
  });
}

/**
 * Removes a requirement from a Planned or Active sprint (FR-16). Only the membership row is deleted;
 * test runs keep their sprint tag, step results and requirement links (history).
 */
export async function removeRequirement(db: Db, sprintId: string, requirementId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const sprint = await lockSprint(tx, sprintId);
    assertNotCompleted(sprint);
    const removed = await tx
      .delete(sprintRequirements)
      .where(and(eq(sprintRequirements.sprintId, sprintId), eq(sprintRequirements.requirementId, requirementId)))
      .returning({ requirementId: sprintRequirements.requirementId });
    if (removed.length === 0) throw apiError('NOT_FOUND', 'Requirement is not in this sprint');
  });
}
