import { asc, eq, isNull } from 'drizzle-orm';
import type { CreateProjectInput, UpdateProjectInput } from '@ripple/shared';
import type { DbOrTx, Tx } from '../../db/client.js';
import { projects } from '../../db/schema/index.js';

export type ProjectRow = typeof projects.$inferSelect;

export async function listProjects(db: DbOrTx, includeArchived: boolean): Promise<ProjectRow[]> {
  return db
    .select()
    .from(projects)
    .where(includeArchived ? undefined : isNull(projects.archivedAt))
    .orderBy(asc(projects.key));
}

export async function findProjectById(db: DbOrTx, projectId: string): Promise<ProjectRow | undefined> {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return project;
}

export async function lockProjectForUpdate(tx: Tx, projectId: string): Promise<ProjectRow | undefined> {
  const [project] = await tx.select().from(projects).where(eq(projects.id, projectId)).for('update').limit(1);
  return project;
}

export async function insertProject(db: DbOrTx, input: CreateProjectInput): Promise<ProjectRow> {
  const [project] = await db.insert(projects).values(input).returning();
  return project!;
}

export async function updateProject(
  tx: Tx,
  projectId: string,
  input: UpdateProjectInput,
): Promise<ProjectRow | undefined> {
  const [project] = await tx.update(projects).set(input).where(eq(projects.id, projectId)).returning();
  return project;
}

export async function setProjectArchived(
  tx: Tx,
  projectId: string,
  archived: boolean,
): Promise<ProjectRow | undefined> {
  const [project] = await tx
    .update(projects)
    .set({ archivedAt: archived ? new Date() : null })
    .where(eq(projects.id, projectId))
    .returning();
  return project;
}
