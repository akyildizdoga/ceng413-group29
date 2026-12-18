import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../db/client.js';
import { sprintRequirements, stepResults, testRunRequirements } from '../db/schema/index.js';
import { createTestDatabase, type TestDatabase } from './db.js';
import {
  completeSprint,
  insertCriterion,
  insertEpic,
  insertLink,
  insertMembership,
  insertProject,
  insertRequirement,
  insertRun,
  insertSprint,
  insertTestCase,
} from './fixtures.js';
import { testDatabaseUrl } from './helpers.js';

// The builders every stream relies on: they must produce rows the database accepts.

describe.skipIf(!testDatabaseUrl)('test fixtures', () => {
  let testDb: TestDatabase;
  let db: Db;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    db = testDb.db;
  });
  afterAll(async () => {
    await testDb?.close();
  });

  it('build a full traceability chain: epic -> requirement -> test case -> steps -> run -> results', async () => {
    const project = await insertProject(db);
    const epic = await insertEpic(db, project);
    const requirement = await insertRequirement(db, epic);
    const criteria = [await insertCriterion(db, requirement), await insertCriterion(db, requirement)];
    const { testCase, steps } = await insertTestCase(db, project, { steps: 3 });
    await insertLink(db, requirement, testCase);
    const sprint = await insertSprint(db, project, { state: 'active' });
    const run = await insertRun(db, testCase, steps, { outcomes: ['passed', 'failed', null], sprint });

    expect(criteria.map((c) => c.position)).toEqual([1, 2]);
    expect(steps.map((s) => s.position)).toEqual([1, 2, 3]);
    expect(run).toMatchObject({ state: 'in_progress', sprintId: sprint.id, finishedAt: null });

    const results = await db.select().from(stepResults).where(eq(stepResults.runId, run.id));
    expect(results.map((r) => r.outcome).sort()).toEqual(['failed', 'passed', null].sort());
    // The run copied the test's current link, as the real run service does.
    const copied = await db.select().from(testRunRequirements).where(eq(testRunRequirements.runId, run.id));
    expect(copied.map((r) => r.requirementId)).toEqual([requirement.id]);
  });

  it('build epics at the end of the project list and sprints in every state', async () => {
    const project = await insertProject(db);
    const epics = [await insertEpic(db, project), await insertEpic(db, project)];
    expect(epics.map((e) => e.position)).toEqual([1, 2]);

    const planned = await insertSprint(db, project);
    const completed = await insertSprint(db, project, { state: 'completed' });
    expect(planned).toMatchObject({ state: 'planned', startedAt: null, completedAt: null });
    expect(completed.startedAt).not.toBeNull();
    expect(completed.completedAt).not.toBeNull();
  });

  it('completeSprint flips the sprint memberships to completed (E12 mechanism)', async () => {
    const project = await insertProject(db);
    const requirement = await insertRequirement(db, await insertEpic(db, project));
    const sprint = await insertSprint(db, project, { state: 'active' });
    await insertMembership(db, sprint, requirement);
    await completeSprint(db, sprint);

    const [membership] = await db
      .select({ sprintCompleted: sprintRequirements.sprintCompleted })
      .from(sprintRequirements)
      .where(eq(sprintRequirements.sprintId, sprint.id));
    expect(membership?.sprintCompleted).toBe(true);
    // The requirement is free again for a new open sprint.
    await insertMembership(db, await insertSprint(db, project), requirement);
  });
});
