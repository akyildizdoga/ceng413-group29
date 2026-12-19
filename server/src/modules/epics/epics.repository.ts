import { and, asc, eq, isNull } from 'drizzle-orm';
import type { CreateEpicInput, UpdateEpicInput } from '@ripple/shared';
import type { DbOrTx, Tx } from '../../db/client.js';
import { epics, projects, requirements, sprintRequirements, sprints } from '../../db/schema/index.js';

export type EpicRow = typeof epics.$inferSelect;

export async function findProjectById(db: DbOrTx, projectId: string) {
  const [project] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).limit(1);
  return project;
}

export async function findEpicProjectId(db: DbOrTx, epicId: string) {
  const [epic] = await db.select({ projectId: epics.projectId }).from(epics).where(eq(epics.id, epicId)).limit(1);
  return epic;
}

export async function findEpicById(db: DbOrTx, epicId: string): Promise<EpicRow | undefined> {
  const [epic] = await db.select().from(epics).where(eq(epics.id, epicId)).limit(1);
  return epic;
}

export async function listEpics(db: DbOrTx, projectId: string, includeArchived: boolean): Promise<EpicRow[]> {
  return db
    .select()
    .from(epics)
    .where(and(eq(epics.projectId, projectId), includeArchived ? undefined : isNull(epics.archivedAt)))
    .orderBy(asc(epics.position));
}

export async function insertEpic(
  tx: Tx,
  input: CreateEpicInput & { projectId: string; key: string; position: number },
): Promise<EpicRow> {
  const [epic] = await tx.insert(epics).values(input).returning();
  return epic!;
}

export async function updateEpic(tx: Tx, epicId: string, input: UpdateEpicInput): Promise<EpicRow | undefined> {
  const [epic] = await tx.update(epics).set(input).where(eq(epics.id, epicId)).returning();
  return epic;
}

export async function setEpicArchived(tx: Tx, epicId: string, archived: boolean): Promise<EpicRow | undefined> {
  const [epic] = await tx
    .update(epics)
    .set({ archivedAt: archived ? new Date() : null })
    .where(eq(epics.id, epicId))
    .returning();
  return epic;
}

export async function hasActiveSprintRequirement(tx: Tx, epicId: string): Promise<boolean> {
  const [row] = await tx
    .select({ requirementId: sprintRequirements.requirementId })
    .from(sprintRequirements)
    .innerJoin(requirements, eq(sprintRequirements.requirementId, requirements.id))
    .innerJoin(sprints, eq(sprintRequirements.sprintId, sprints.id))
    .where(and(eq(requirements.epicId, epicId), eq(sprints.state, 'active')))
    .limit(1);
  return Boolean(row);
}
