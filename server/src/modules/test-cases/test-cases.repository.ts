import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx, Tx } from '../../db/client.js';
import { projects, requirementTests, requirements, testCases, testSteps } from '../../db/schema/index.js';

export async function findProject(db: DbOrTx, projectId: string) {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return project;
}

export async function findTestCase(db: DbOrTx, testCaseId: string) {
  const [testCase] = await db.select().from(testCases).where(eq(testCases.id, testCaseId)).limit(1);
  return testCase;
}

export async function lockTestCase(tx: Tx, testCaseId: string) {
  const [testCase] = await tx.select().from(testCases).where(eq(testCases.id, testCaseId)).for('no key update');
  return testCase;
}

export async function listTestCases(db: DbOrTx, projectId: string, includeArchived: boolean) {
  return db
    .select()
    .from(testCases)
    .where(
      includeArchived
        ? eq(testCases.projectId, projectId)
        : and(eq(testCases.projectId, projectId), isNull(testCases.archivedAt)),
    )
    .orderBy(asc(testCases.createdAt));
}

export async function insertTestCase(tx: Tx, values: typeof testCases.$inferInsert) {
  const [testCase] = await tx.insert(testCases).values(values).returning();
  return testCase!;
}

export async function updateTestCase(tx: Tx, testCaseId: string, values: Partial<typeof testCases.$inferInsert>) {
  const [testCase] = await tx
    .update(testCases)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(testCases.id, testCaseId))
    .returning();
  return testCase;
}

export async function findRequirements(db: DbOrTx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(requirements)
    .where(inArray(requirements.id, [...ids]));
}

export async function insertRequirementLinks(tx: Tx, projectId: string, testCaseId: string, ids: readonly string[]) {
  if (ids.length === 0) return;
  await tx.insert(requirementTests).values(ids.map((requirementId) => ({ projectId, requirementId, testCaseId })));
}

export async function listSteps(db: DbOrTx, testCaseId: string) {
  return db.select().from(testSteps).where(eq(testSteps.testCaseId, testCaseId)).orderBy(asc(testSteps.position));
}

export async function findStep(db: DbOrTx, stepId: string) {
  const [step] = await db.select().from(testSteps).where(eq(testSteps.id, stepId)).limit(1);
  return step;
}

export async function insertStep(tx: Tx, values: typeof testSteps.$inferInsert) {
  const [step] = await tx.insert(testSteps).values(values).returning();
  return step!;
}

export async function updateStep(tx: Tx, stepId: string, values: Partial<typeof testSteps.$inferInsert>) {
  const [step] = await tx
    .update(testSteps)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(testSteps.id, stepId))
    .returning();
  return step;
}

export async function findRequirement(db: DbOrTx, requirementId: string) {
  const [requirement] = await db.select().from(requirements).where(eq(requirements.id, requirementId)).limit(1);
  return requirement;
}

export async function linkedTestCases(db: DbOrTx, requirementId: string) {
  const links = await db
    .select({ testCaseId: requirementTests.testCaseId })
    .from(requirementTests)
    .where(eq(requirementTests.requirementId, requirementId));
  if (links.length === 0) return [];
  return db
    .select()
    .from(testCases)
    .where(
      inArray(
        testCases.id,
        links.map((link) => link.testCaseId),
      ),
    );
}

export async function linkedRequirements(db: DbOrTx, testCaseId: string) {
  const links = await db
    .select({ requirementId: requirementTests.requirementId })
    .from(requirementTests)
    .where(eq(requirementTests.testCaseId, testCaseId));
  if (links.length === 0) return [];
  return db
    .select()
    .from(requirements)
    .where(
      inArray(
        requirements.id,
        links.map((link) => link.requirementId),
      ),
    );
}

export async function insertRequirementLink(tx: Tx, projectId: string, requirementId: string, testCaseId: string) {
  await tx.insert(requirementTests).values({ projectId, requirementId, testCaseId }).onConflictDoNothing();
}

export async function deleteRequirementLink(tx: Tx, requirementId: string, testCaseId: string) {
  await tx
    .delete(requirementTests)
    .where(and(eq(requirementTests.requirementId, requirementId), eq(requirementTests.testCaseId, testCaseId)));
}
