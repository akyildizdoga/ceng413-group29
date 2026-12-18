import { setTimeout as sleep } from 'node:timers/promises';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insertEpic, insertProject, insertRequirement, insertTestCase } from '../test/fixtures.js';
import { createTestDatabase, type TestDatabase } from '../test/db.js';
import { testDatabaseUrl } from '../test/helpers.js';
import type { Db } from './client.js';
import { appendPosition, assertProjectWritable, deleteChildAndRenumber, nextKey, reorderChildren } from './helpers.js';
import { acceptanceCriteria, epics, testSteps } from './schema/index.js';

// F-02 write helpers on a real, migrated throw-away database (TEST_DATABASE_URL only).

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

describe.skipIf(!testDatabaseUrl)('db helpers', () => {
  let testDb: TestDatabase;
  let db: Db;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    db = testDb.db;
  });
  afterAll(async () => {
    await testDb?.close();
  });

  /** Positions of a test case's steps as [id, position] pairs, in position order. */
  const stepOrder = async (testCaseId: string) =>
    (
      await db
        .select({ id: testSteps.id, position: testSteps.position })
        .from(testSteps)
        .where(eq(testSteps.testCaseId, testCaseId))
        .orderBy(asc(testSteps.position))
    ).map((s) => [s.id, s.position] as const);

  describe('assertProjectWritable (E17)', () => {
    it.each([
      { case: 'active project', archived: false, missing: false, error: undefined },
      { case: 'archived project', archived: true, missing: false, error: { status: 422, code: 'RULE_VIOLATION' } },
      { case: 'missing project', archived: false, missing: true, error: { status: 404, code: 'NOT_FOUND' } },
    ])('$case', async ({ archived, missing, error }) => {
      const project = await insertProject(db, { archived });
      const run = db.transaction((tx) => assertProjectWritable(tx, missing ? MISSING_ID : project.id));
      if (error) await expect(run).rejects.toMatchObject(error);
      else await expect(run).resolves.toBeUndefined();
    });
  });

  describe('nextKey (E18, Q12)', () => {
    it('counts per project and per kind, padded to three digits', async () => {
      const project = await insertProject(db);
      const keys = await db.transaction(async (tx) => [
        await nextKey(tx, project.id, 'requirement'),
        await nextKey(tx, project.id, 'requirement'),
        await nextKey(tx, project.id, 'epic'),
        await nextKey(tx, project.id, 'test_case'),
      ]);
      expect(keys).toEqual([
        `${project.key}-REQ-001`,
        `${project.key}-REQ-002`,
        `${project.key}-EP-001`,
        `${project.key}-TC-001`,
      ]);
    });

    it('rolls the counter back with the transaction, so no key is skipped', async () => {
      const project = await insertProject(db);
      await expect(
        db.transaction(async (tx) => {
          await nextKey(tx, project.id, 'requirement');
          throw new Error('create failed');
        }),
      ).rejects.toThrow('create failed');
      const key = await db.transaction((tx) => nextKey(tx, project.id, 'requirement'));
      expect(key).toBe(`${project.key}-REQ-001`);
    });

    it('gives two parallel creates different keys', async () => {
      const project = await insertProject(db);
      const keys = await Promise.all([
        db.transaction((tx) => nextKey(tx, project.id, 'test_case')),
        db.transaction((tx) => nextKey(tx, project.id, 'test_case')),
      ]);
      expect(keys.sort()).toEqual([`${project.key}-TC-001`, `${project.key}-TC-002`]);
    });

    it('404 for a missing project', async () => {
      await expect(db.transaction((tx) => nextKey(tx, MISSING_ID, 'epic'))).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('locking protocol (docs/INVARIANTS.md)', () => {
    // Regression for the rejected FOR SHARE design: two transactions both holding a shared project lock
    // and then both updating the project's key counter wait for each other forever (deadlock, 40P01).
    // With FOR NO KEY UPDATE the second simply waits for the first to commit.
    it('two overlapping creates in one project both succeed (no deadlock)', async () => {
      const project = await insertProject(db);
      let firstLocked!: () => void;
      const firstHasLock = new Promise<void>((resolve) => (firstLocked = resolve));

      const first = db.transaction(async (tx) => {
        await assertProjectWritable(tx, project.id);
        firstLocked();
        await sleep(150); // keep the lock while the second transaction starts
        return nextKey(tx, project.id, 'requirement');
      });
      await firstHasLock;
      const second = db.transaction(async (tx) => {
        await assertProjectWritable(tx, project.id);
        return nextKey(tx, project.id, 'requirement');
      });

      expect(await Promise.all([first, second])).toEqual([`${project.key}-REQ-001`, `${project.key}-REQ-002`]);
    });

    it('two parallel appends to the same parent get positions 1 and 2', async () => {
      const project = await insertProject(db);
      const { testCase } = await insertTestCase(db, project, { steps: 0 });
      let firstLocked!: () => void;
      const firstHasLock = new Promise<void>((resolve) => (firstLocked = resolve));

      const append = (holdMs: number, onPosition: () => void) =>
        db.transaction(async (tx) => {
          const position = await appendPosition(tx, 'testSteps', testCase.id);
          onPosition();
          await sleep(holdMs); // without the parent lock, the other append would read the same max here
          await tx.insert(testSteps).values({ testCaseId: testCase.id, position, action: 'a', expectedResult: 'e' });
          return position;
        });

      const first = append(150, firstLocked);
      await firstHasLock;
      const second = append(0, () => {});

      expect(await Promise.all([first, second])).toEqual([1, 2]);
    });
  });

  describe('appendPosition', () => {
    it('starts at 1 and continues after the last position', async () => {
      const project = await insertProject(db);
      const { testCase } = await insertTestCase(db, project, { steps: 0 });
      expect(await db.transaction((tx) => appendPosition(tx, 'testSteps', testCase.id))).toBe(1);

      const { testCase: withSteps } = await insertTestCase(db, project, { steps: 3 });
      expect(await db.transaction((tx) => appendPosition(tx, 'testSteps', withSteps.id))).toBe(4);
    });

    it('works for every ordered list', async () => {
      const project = await insertProject(db);
      const epic = await insertEpic(db, project);
      const requirement = await insertRequirement(db, epic);
      await db.transaction(async (tx) => {
        expect(await appendPosition(tx, 'epics', project.id)).toBe(2);
        expect(await appendPosition(tx, 'acceptanceCriteria', requirement.id)).toBe(1);
      });
    });

    it.each([
      { list: 'epics', parent: 'Project' },
      { list: 'acceptanceCriteria', parent: 'Requirement' },
      { list: 'testSteps', parent: 'Test case' },
    ] as const)('$list: 404 when the parent is missing', async ({ list, parent }) => {
      await expect(db.transaction((tx) => appendPosition(tx, list, MISSING_ID))).rejects.toMatchObject({
        status: 404,
        message: `${parent} not found`,
      });
    });
  });

  describe('reorderChildren', () => {
    it('saves the new order as positions 1..n', async () => {
      const project = await insertProject(db);
      const { testCase, steps } = await insertTestCase(db, project, { steps: 3 });
      const [a, b, c] = steps.map((s) => s.id);
      await db.transaction((tx) => reorderChildren(tx, 'testSteps', testCase.id, [c!, a!, b!]));
      expect(await stepOrder(testCase.id)).toEqual([
        [c, 1],
        [a, 2],
        [b, 3],
      ]);
    });

    it('renumbers a list that contains position 0 to 1..n', async () => {
      const project = await insertProject(db);
      const { testCase } = await insertTestCase(db, project, { steps: 0 });
      const inserted = await db
        .insert(testSteps)
        .values([0, 1, 2].map((position) => ({ testCaseId: testCase.id, position, action: 'a', expectedResult: 'e' })))
        .returning();
      const ids = inserted.sort((x, y) => x.position - y.position).map((s) => s.id);
      await db.transaction((tx) => reorderChildren(tx, 'testSteps', testCase.id, ids));
      expect((await stepOrder(testCase.id)).map(([, position]) => position)).toEqual([1, 2, 3]);
    });

    it('reorders epics within their project', async () => {
      const project = await insertProject(db);
      const first = await insertEpic(db, project);
      const second = await insertEpic(db, project);
      await db.transaction((tx) => reorderChildren(tx, 'epics', project.id, [second.id, first.id]));
      const rows = await db
        .select({ id: epics.id })
        .from(epics)
        .where(eq(epics.projectId, project.id))
        .orderBy(asc(epics.position));
      expect(rows.map((r) => r.id)).toEqual([second.id, first.id]);
    });

    it.each([
      { case: 'an id is missing', build: (ids: string[]) => ids.slice(1) },
      { case: 'an id belongs to another parent', build: (ids: string[], other: string) => [...ids.slice(1), other] },
      { case: 'an extra id is added', build: (ids: string[], other: string) => [...ids, other] },
      { case: 'an id repeats', build: (ids: string[]) => [ids[0]!, ...ids.slice(0, -1)] },
      { case: 'the list is empty', build: () => [] },
    ])('422 RULE_VIOLATION when $case, and nothing changes', async ({ build }) => {
      const project = await insertProject(db);
      const { testCase, steps } = await insertTestCase(db, project, { steps: 3 });
      const { steps: otherSteps } = await insertTestCase(db, project, { steps: 1 });
      const before = await stepOrder(testCase.id);

      const ids = build(
        steps.map((s) => s.id),
        otherSteps[0]!.id,
      );
      await expect(db.transaction((tx) => reorderChildren(tx, 'testSteps', testCase.id, ids))).rejects.toMatchObject({
        status: 422,
        code: 'RULE_VIOLATION',
      });
      expect(await stepOrder(testCase.id)).toEqual(before);
    });
  });

  describe('deleteChildAndRenumber', () => {
    it('deletes the child and closes the gap', async () => {
      const project = await insertProject(db);
      const { testCase, steps } = await insertTestCase(db, project, { steps: 3 });
      const [a, b, c] = steps.map((s) => s.id);
      expect(await db.transaction((tx) => deleteChildAndRenumber(tx, 'testSteps', testCase.id, b!))).toBe(true);
      expect(await stepOrder(testCase.id)).toEqual([
        [a, 1],
        [c, 2],
      ]);
    });

    it('returns false and changes nothing when the child is not in this list', async () => {
      const project = await insertProject(db);
      const epic = await insertEpic(db, project);
      const requirement = await insertRequirement(db, epic);
      const { testCase, steps } = await insertTestCase(db, project, { steps: 2 });
      const before = await stepOrder(testCase.id);

      const removed = await db.transaction((tx) =>
        deleteChildAndRenumber(tx, 'acceptanceCriteria', requirement.id, steps[0]!.id),
      );
      expect(removed).toBe(false);
      expect(await stepOrder(testCase.id)).toEqual(before);
      expect(
        await db.select().from(acceptanceCriteria).where(eq(acceptanceCriteria.requirementId, requirement.id)),
      ).toEqual([]);
    });
  });
});
