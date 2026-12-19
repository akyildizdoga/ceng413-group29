import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type {
  AcceptanceCriterionInput,
  CreateRequirementInput,
  RequirementFilter,
  UpdateRequirementInput,
} from '@ripple/shared';
import type { DbOrTx, Tx } from '../../db/client.js';
import { acceptanceCriteria, epics, projects, requirements, sprintRequirements } from '../../db/schema/index.js';

export type RequirementRow = typeof requirements.$inferSelect;
export type CriterionRow = typeof acceptanceCriteria.$inferSelect;

function escapeLike(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

export async function findProjectById(db: DbOrTx, projectId: string) {
  const [project] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).limit(1);
  return project;
}

export async function findEpicById(db: DbOrTx, epicId: string) {
  const [epic] = await db
    .select({ id: epics.id, projectId: epics.projectId, archivedAt: epics.archivedAt })
    .from(epics)
    .where(eq(epics.id, epicId))
    .limit(1);
  return epic;
}

export async function findRequirementById(db: DbOrTx, requirementId: string): Promise<RequirementRow | undefined> {
  const [requirement] = await db.select().from(requirements).where(eq(requirements.id, requirementId)).limit(1);
  return requirement;
}

export async function listRequirements(
  db: DbOrTx,
  projectId: string,
  filter: RequirementFilter,
): Promise<RequirementRow[]> {
  const conditions = [eq(requirements.projectId, projectId)];
  if (!filter.includeArchived) conditions.push(isNull(requirements.archivedAt));
  if (filter.epicId) conditions.push(eq(requirements.epicId, filter.epicId));
  if (filter.priority) conditions.push(eq(requirements.priority, filter.priority));
  if (filter.sprintId) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM ${sprintRequirements}
        WHERE ${sprintRequirements.requirementId} = ${requirements.id}
          AND ${sprintRequirements.sprintId} = ${filter.sprintId}
      )`,
    );
  }
  if (filter.q) {
    const pattern = `%${escapeLike(filter.q)}%`;
    conditions.push(
      sql`(
        lower(${requirements.key}) LIKE lower(${pattern}) ESCAPE '\\'
        OR lower(${requirements.title}) LIKE lower(${pattern}) ESCAPE '\\'
        OR lower(${requirements.description}) LIKE lower(${pattern}) ESCAPE '\\'
      )`,
    );
  }

  return db
    .select()
    .from(requirements)
    .where(and(...conditions))
    .orderBy(asc(requirements.key));
}

export async function insertRequirement(
  tx: Tx,
  input: CreateRequirementInput & { projectId: string; key: string },
): Promise<RequirementRow> {
  const [requirement] = await tx.insert(requirements).values(input).returning();
  return requirement!;
}

export async function updateRequirement(
  tx: Tx,
  requirementId: string,
  input: UpdateRequirementInput,
): Promise<RequirementRow | undefined> {
  const [requirement] = await tx.update(requirements).set(input).where(eq(requirements.id, requirementId)).returning();
  return requirement;
}

export async function setRequirementArchived(
  tx: Tx,
  requirementId: string,
  archived: boolean,
): Promise<RequirementRow | undefined> {
  const [requirement] = await tx
    .update(requirements)
    .set({ archivedAt: archived ? new Date() : null })
    .where(eq(requirements.id, requirementId))
    .returning();
  return requirement;
}

export async function listCriteria(db: DbOrTx, requirementId: string): Promise<CriterionRow[]> {
  return db
    .select()
    .from(acceptanceCriteria)
    .where(eq(acceptanceCriteria.requirementId, requirementId))
    .orderBy(asc(acceptanceCriteria.position));
}

export async function findCriterionById(db: DbOrTx, criterionId: string): Promise<CriterionRow | undefined> {
  const [criterion] = await db.select().from(acceptanceCriteria).where(eq(acceptanceCriteria.id, criterionId)).limit(1);
  return criterion;
}

export async function insertCriterion(
  tx: Tx,
  requirementId: string,
  position: number,
  input: AcceptanceCriterionInput,
): Promise<CriterionRow> {
  const [criterion] = await tx
    .insert(acceptanceCriteria)
    .values({ requirementId, position, text: input.text })
    .returning();
  return criterion!;
}

export async function updateCriterion(
  tx: Tx,
  criterionId: string,
  input: AcceptanceCriterionInput,
): Promise<CriterionRow | undefined> {
  const [criterion] = await tx
    .update(acceptanceCriteria)
    .set(input)
    .where(eq(acceptanceCriteria.id, criterionId))
    .returning();
  return criterion;
}
