import { apiErrorSchema, testRunSchema, type ApiErrorCode, type StepOutcome } from '@ripple/shared';
import { and, eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { requirementTests } from '../../db/schema/index.js';
import { createTestApp } from '../../test/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import {
  insertEpic,
  insertLink,
  insertProject,
  insertRequirement,
  insertRun,
  insertSprint,
  insertTestCase,
} from '../../test/fixtures.js';
import { testDatabaseUrl } from '../../test/helpers.js';

// D3: execution history per requirement and per sprint (FR-24), over HTTP on a real, migrated,
// throw-away database. Every response is parsed with the shared contract.

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const runList = testRunSchema.array();
const at = (minute: number) => new Date(Date.UTC(2026, 11, 19, 10, minute));

describe.skipIf(!testDatabaseUrl)('runs API: history per requirement and sprint (real database)', () => {
  let testDb: TestDatabase;
  let app: Express;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    app = createTestApp(testDb.db);
  });

  afterAll(async () => {
    await testDb?.close();
  });

  async function newProject(archived = false) {
    const project = await insertProject(testDb.db, { archived });
    const { testCase, steps } = await insertTestCase(testDb.db, project);
    const requirement = await insertRequirement(testDb.db, await insertEpic(testDb.db, project));
    return { project, testCase, steps, requirement };
  }

  /**
   * One history to read: `id` is the requirement or sprint, `addRun` adds a run that belongs to it
   * (a run of a linked test, or a run tagged with the sprint).
   */
  const histories = [
    {
      kind: 'requirement',
      path: (id: string) => `/api/v1/requirements/${id}/runs`,
      notFound: /Requirement not found/,
      setup: async (archived = false) => {
        const { testCase, steps, requirement } = await newProject(archived);
        await insertLink(testDb.db, requirement, testCase);
        const addRun = (startedAt: Date, outcomes?: (StepOutcome | null)[]) =>
          insertRun(testDb.db, testCase, steps, { startedAt, outcomes });
        return { id: requirement.id, addRun };
      },
    },
    {
      kind: 'sprint',
      path: (id: string) => `/api/v1/sprints/${id}/runs`,
      notFound: /Sprint not found/,
      setup: async (archived = false) => {
        const { project, testCase, steps } = await newProject(archived);
        const sprint = await insertSprint(testDb.db, project, { state: 'active' });
        const addRun = (startedAt: Date, outcomes?: (StepOutcome | null)[]) =>
          insertRun(testDb.db, testCase, steps, { startedAt, outcomes, sprint });
        return { id: sprint.id, addRun };
      },
    },
  ];

  async function getRuns(path: string) {
    const res = await request(app).get(path);
    expect(res.status).toBe(200);
    return runList.parse(res.body);
  }

  // ---- Rules shared by both histories ------------------------------------------------------------

  describe.each(histories)('GET $kind runs', ({ path, notFound, setup }) => {
    it('lists the runs newest first, each with its derived outcome', async () => {
      const { id, addRun } = await setup();
      const oldest = await addRun(at(1), ['passed', 'passed']);
      const newest = await addRun(at(3), [null, null]);
      const middle = await addRun(at(2), ['passed', 'failed']);

      const runs = await getRuns(path(id));

      expect(runs.map((r) => [r.id, r.outcome])).toEqual([
        [newest.id, 'in_progress'],
        [middle.id, 'failed'],
        [oldest.id, 'passed'],
      ]);
    });

    it('returns an empty list when there are no runs', async () => {
      const { id } = await setup();
      expect(await getRuns(path(id))).toEqual([]);
    });

    it('is readable in an archived project (history stays visible)', async () => {
      const { id, addRun } = await setup(true);
      const run = await addRun(at(1));
      expect((await getRuns(path(id))).map((r) => r.id)).toEqual([run.id]);
    });

    it.each<{ name: string; id: string; status: number; code: ApiErrorCode }>([
      { name: 'unknown id', id: UNKNOWN_ID, status: 404, code: 'NOT_FOUND' },
      { name: 'id is not a UUID', id: 'not-a-uuid', status: 400, code: 'VALIDATION_ERROR' },
    ])('$status $code: $name', async ({ id, status, code }) => {
      const res = await request(app).get(path(id));
      expect(res.status).toBe(status);
      const { error } = apiErrorSchema.parse(res.body);
      expect(error.code).toBe(code);
      if (status === 404) expect(error.message).toMatch(notFound);
    });
  });

  // ---- Requirement history: links as they were when each run started (Q6) ----------------------

  describe('GET /requirements/:requirementId/runs', () => {
    it('keeps a run after its test is unlinked, and does not take older runs of a test linked later', async () => {
      const { project, testCase, steps, requirement } = await newProject();
      const later = await insertTestCase(testDb.db, project);
      const olderRunOfLater = await insertRun(testDb.db, later.testCase, later.steps, { startedAt: at(1) });

      await insertLink(testDb.db, requirement, testCase);
      const run = await insertRun(testDb.db, testCase, steps, { startedAt: at(2) });
      await testDb.db
        .delete(requirementTests)
        .where(and(eq(requirementTests.requirementId, requirement.id), eq(requirementTests.testCaseId, testCase.id)));
      await insertLink(testDb.db, requirement, later.testCase);

      const runs = await getRuns(`/api/v1/requirements/${requirement.id}/runs`);

      expect(runs.map((r) => r.id)).toEqual([run.id]);
      expect(runs.map((r) => r.id)).not.toContain(olderRunOfLater.id);
      expect(runs[0]!.requirementIds).toEqual([requirement.id]);
    });

    it("does not include another requirement's runs", async () => {
      const { project, testCase, steps, requirement } = await newProject();
      const other = await insertRequirement(testDb.db, await insertEpic(testDb.db, project));
      await insertLink(testDb.db, other, testCase);
      await insertRun(testDb.db, testCase, steps, { startedAt: at(1) });

      expect(await getRuns(`/api/v1/requirements/${requirement.id}/runs`)).toEqual([]);
    });
  });

  // ---- Sprint history ------------------------------------------------------------------------

  describe('GET /sprints/:sprintId/runs', () => {
    it('lists only runs tagged with this sprint: untagged and other sprints are left out', async () => {
      const { project, testCase, steps } = await newProject();
      const sprint = await insertSprint(testDb.db, project, { state: 'active' });
      const other = await insertSprint(testDb.db, project, { state: 'completed' });
      const tagged = await insertRun(testDb.db, testCase, steps, { startedAt: at(1), sprint });
      await insertRun(testDb.db, testCase, steps, { startedAt: at(2) });
      await insertRun(testDb.db, testCase, steps, { startedAt: at(3), sprint: other });

      const runs = await getRuns(`/api/v1/sprints/${sprint.id}/runs`);

      expect(runs.map((r) => [r.id, r.sprintId])).toEqual([[tagged.id, sprint.id]]);
    });

    it("keeps a completed sprint's runs", async () => {
      const { project, testCase, steps } = await newProject();
      const sprint = await insertSprint(testDb.db, project, { state: 'completed' });
      const run = await insertRun(testDb.db, testCase, steps, { startedAt: at(1), sprint });

      expect((await getRuns(`/api/v1/sprints/${sprint.id}/runs`)).map((r) => r.id)).toEqual([run.id]);
    });
  });
});
