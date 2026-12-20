import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  apiErrorSchema,
  requirementWithStatusSchema,
  sprintBoardSchema,
  sprintSchema,
  testRunDetailSchema,
  type SprintState,
} from '@ripple/shared';
import type { Db } from '../../db/client.js';
import { sprintRequirements, sprints, stepResults, testRunRequirements, testRuns } from '../../db/schema/index.js';
import { createTestApp } from '../../test/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import {
  completeSprint,
  insertEpic,
  insertLink,
  insertMembership,
  insertProject,
  insertRequirement,
  insertRun,
  insertSprint,
  insertTestCase,
  type ProjectRow,
  type RequirementRow,
} from '../../test/fixtures.js';
import { testDatabaseUrl } from '../../test/helpers.js';
import { getRequirementStatuses } from '../runs/status.service.js';

// FR-14 - FR-17 over HTTP on a throw-away database. Rules: sprints.service.ts, docs/DATA_MODEL.md.

const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const sprintListSchema = z.array(sprintSchema);
const requirementListSchema = z.array(requirementWithStatusSchema);

describe.skipIf(!testDatabaseUrl)('sprints API', () => {
  let testDb: TestDatabase;
  let db: Db;
  let api: () => ReturnType<typeof request>;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    db = testDb.db;
    const app = createTestApp(db);
    api = () => request(app);
  });
  afterAll(async () => {
    await testDb?.close();
  });

  /** A project with one epic; requirements are added per test. */
  const newProject = async (values: { archived?: boolean } = {}) => {
    const project = await insertProject(db, values);
    const epic = await insertEpic(db, project);
    const requirement = (archived = false) => insertRequirement(db, epic, { archived });
    return { project, epic, requirement };
  };

  /** A sprint in the given state whose members were added while it was still open. */
  const sprintWith = async (project: ProjectRow, state: SprintState, members: RequirementRow[] = []) => {
    const sprint = await insertSprint(db, project, { state: state === 'completed' ? 'active' : state });
    for (const requirement of members) await insertMembership(db, sprint, requirement);
    return state === 'completed' ? completeSprint(db, sprint) : sprint;
  };

  const errorCode = (body: unknown) => apiErrorSchema.parse(body).error.code;

  const memberIds = async (sprintId: string) =>
    (
      await db
        .select({ id: sprintRequirements.requirementId })
        .from(sprintRequirements)
        .where(eq(sprintRequirements.sprintId, sprintId))
    ).map((r) => r.id);

  describe('create, list, get (FR-14)', () => {
    it('creates a Planned sprint', async () => {
      const { project } = await newProject();
      const res = await api()
        .post(`/api/v1/projects/${project.id}/sprints`)
        .send({ name: '  Sprint 1 ', startDate: '2026-12-14', endDate: '2026-12-27' });
      expect(res.status).toBe(201);
      expect(sprintSchema.parse(res.body)).toMatchObject({
        projectId: project.id,
        name: 'Sprint 1',
        goal: '',
        state: 'planned',
        startedAt: null,
        completedAt: null,
      });
    });

    it.each([
      { case: 'end before start', body: { name: 'S', startDate: '2026-12-14', endDate: '2026-12-13' } },
      { case: 'blank name', body: { name: '  ', startDate: '2026-12-14', endDate: '2026-12-15' } },
      { case: 'invalid date', body: { name: 'S', startDate: '2026-13-01', endDate: '2026-12-15' } },
      { case: 'unknown field', body: { name: 'S', startDate: '2026-12-14', endDate: '2026-12-15', state: 'active' } },
    ])('400 VALIDATION_ERROR: $case', async ({ body }) => {
      const { project } = await newProject();
      const res = await api().post(`/api/v1/projects/${project.id}/sprints`).send(body);
      expect(res.status).toBe(400);
      expect(errorCode(res.body)).toBe('VALIDATION_ERROR');
    });

    it('lists only the project’s sprints, by start date', async () => {
      const { project } = await newProject();
      const later = await insertSprint(db, project, { name: 'Later', startDate: '2027-01-04', endDate: '2027-01-17' });
      const earlier = await insertSprint(db, project, {
        name: 'Earlier',
        startDate: '2026-12-14',
        endDate: '2026-12-27',
      });
      await insertSprint(db, (await newProject()).project); // another project's sprint

      const res = await api().get(`/api/v1/projects/${project.id}/sprints`);
      expect(res.status).toBe(200);
      expect(sprintListSchema.parse(res.body).map((s) => s.id)).toEqual([earlier.id, later.id]);
    });

    it('reads sprints of an archived project', async () => {
      const { project } = await newProject({ archived: true });
      const sprint = await insertSprint(db, project);
      expect((await api().get(`/api/v1/projects/${project.id}/sprints`)).status).toBe(200);
      expect(sprintSchema.parse((await api().get(`/api/v1/sprints/${sprint.id}`)).body).id).toBe(sprint.id);
    });

    it.each([
      { case: 'unknown project', path: `/api/v1/projects/${MISSING_ID}/sprints`, status: 404, code: 'NOT_FOUND' },
      { case: 'unknown sprint', path: `/api/v1/sprints/${MISSING_ID}`, status: 404, code: 'NOT_FOUND' },
      { case: 'malformed id', path: '/api/v1/sprints/not-a-uuid', status: 400, code: 'VALIDATION_ERROR' },
      {
        case: 'requirements of unknown sprint',
        path: `/api/v1/sprints/${MISSING_ID}/requirements`,
        status: 404,
        code: 'NOT_FOUND',
      },
      { case: 'board of unknown sprint', path: `/api/v1/sprints/${MISSING_ID}/board`, status: 404, code: 'NOT_FOUND' },
      {
        case: 'board with malformed id',
        path: '/api/v1/sprints/not-a-uuid/board',
        status: 400,
        code: 'VALIDATION_ERROR',
      },
    ])('$status $code: $case', async ({ path, status, code }) => {
      const res = await api().get(path);
      expect(res.status).toBe(status);
      expect(errorCode(res.body)).toBe(code);
    });
  });

  describe('live sprint board (FR-22, FR-23)', () => {
    it('returns all four current statuses, excludes archived requirements, and derives progress', async () => {
      const { project, requirement } = await newProject();
      const [noTests, waiting, failed, verified, archived] = await Promise.all([
        requirement(),
        requirement(),
        requirement(),
        requirement(),
        requirement(true),
      ]);
      const sprint = await insertSprint(db, project, { state: 'active' });
      for (const member of [noTests, waiting, failed, verified, archived]) await insertMembership(db, sprint, member);

      const waitingTest = await insertTestCase(db, project);
      await insertLink(db, waiting, waitingTest.testCase);
      const failedTest = await insertTestCase(db, project);
      await insertLink(db, failed, failedTest.testCase);
      await insertRun(db, failedTest.testCase, failedTest.steps, { outcomes: ['failed', 'passed'], sprint });
      const verifiedTest = await insertTestCase(db, project);
      await insertLink(db, verified, verifiedTest.testCase);
      await insertRun(db, verifiedTest.testCase, verifiedTest.steps, { outcomes: ['passed', 'passed'], sprint });

      const board = sprintBoardSchema.parse((await api().get(`/api/v1/sprints/${sprint.id}/board`).expect(200)).body);

      expect(board.sprint.id).toBe(sprint.id);
      expect(new Set(board.requirements.map((row) => row.id))).toEqual(
        new Set([noTests, waiting, failed, verified].map((row) => row.id)),
      );
      expect(Object.fromEntries(board.requirements.map((row) => [row.id, row.status]))).toEqual({
        [noTests.id]: 'no_tests',
        [waiting.id]: 'waiting',
        [failed.id]: 'failed',
        [verified.id]: 'verified',
      });
      expect(board.progress).toEqual({
        total: 4,
        counts: { no_tests: 1, waiting: 1, failed: 1, verified: 1 },
        verifiedPercent: 25,
        health: 'at_risk',
      });
    });

    it('returns zero progress and empty health for a sprint without requirements', async () => {
      const { project } = await newProject();
      const sprint = await insertSprint(db, project);

      const board = sprintBoardSchema.parse((await api().get(`/api/v1/sprints/${sprint.id}/board`).expect(200)).body);

      expect(board.requirements).toEqual([]);
      expect(board.progress).toEqual({
        total: 0,
        counts: { no_tests: 0, waiting: 0, failed: 0, verified: 0 },
        verifiedPercent: 0,
        health: 'empty',
      });
    });

    it('reflects a newly passing execution in the next board read', async () => {
      const { project, requirement } = await newProject();
      const member = await requirement();
      const sprint = await insertSprint(db, project, { state: 'active' });
      await insertMembership(db, sprint, member);
      const test = await insertTestCase(db, project);
      await insertLink(db, member, test.testCase);

      const before = sprintBoardSchema.parse((await api().get(`/api/v1/sprints/${sprint.id}/board`)).body);
      expect(before.requirements[0]?.status).toBe('waiting');

      const started = testRunDetailSchema.parse(
        (
          await api()
            .post(`/api/v1/test-cases/${test.testCase.id}/runs`)
            .send({ executedBy: 'QA Tester', sprintId: sprint.id })
            .expect(201)
        ).body,
      );
      for (const step of started.steps) {
        await api()
          .put(`/api/v1/runs/${started.id}/steps/${step.position}`)
          .send({ outcome: 'passed', recordedBy: 'QA Tester' })
          .expect(200);
      }
      await api().post(`/api/v1/runs/${started.id}/complete`).expect(200);

      const after = sprintBoardSchema.parse((await api().get(`/api/v1/sprints/${sprint.id}/board`)).body);
      expect(after.requirements[0]?.status).toBe('verified');
      expect(after.progress).toMatchObject({ verifiedPercent: 100, health: 'all_verified' });
    });
  });

  // Every action from every state (E13, Q4). `ok` is the success status; otherwise 422 RULE_VIOLATION.
  describe('state machine (FR-17, E13, Q4)', () => {
    type Ctx = { sprintId: string; memberId: string; otherId: string };
    const actions = {
      edit: (c: Ctx) => api().patch(`/api/v1/sprints/${c.sprintId}`).send({ name: 'Renamed' }),
      delete: (c: Ctx) => api().delete(`/api/v1/sprints/${c.sprintId}`),
      start: (c: Ctx) => api().post(`/api/v1/sprints/${c.sprintId}/start`),
      complete: (c: Ctx) => api().post(`/api/v1/sprints/${c.sprintId}/complete`),
      add: (c: Ctx) => api().put(`/api/v1/sprints/${c.sprintId}/requirements/${c.otherId}`),
      remove: (c: Ctx) => api().delete(`/api/v1/sprints/${c.sprintId}/requirements/${c.memberId}`),
    };
    const table: { state: SprintState; action: keyof typeof actions; ok?: number; after?: SprintState }[] = [
      { state: 'planned', action: 'edit', ok: 200, after: 'planned' },
      { state: 'planned', action: 'delete', ok: 204 },
      { state: 'planned', action: 'start', ok: 200, after: 'active' },
      { state: 'planned', action: 'complete' },
      { state: 'planned', action: 'add', ok: 204 },
      { state: 'planned', action: 'remove', ok: 204 },
      { state: 'active', action: 'edit', ok: 200, after: 'active' },
      { state: 'active', action: 'delete' },
      { state: 'active', action: 'start' },
      { state: 'active', action: 'complete', ok: 200, after: 'completed' },
      { state: 'active', action: 'add', ok: 204 },
      { state: 'active', action: 'remove', ok: 204 },
      { state: 'completed', action: 'edit' },
      { state: 'completed', action: 'delete' },
      { state: 'completed', action: 'start' },
      { state: 'completed', action: 'complete' },
      { state: 'completed', action: 'add' },
      { state: 'completed', action: 'remove' },
    ];

    it.each(table)('$state + $action -> $ok', async ({ state, action, ok, after }) => {
      const { project, requirement } = await newProject();
      const member = await requirement();
      const other = await requirement();
      const sprint = await sprintWith(project, state, [member]);
      const before = await db.select().from(sprints).where(eq(sprints.id, sprint.id));

      const res = await actions[action]({ sprintId: sprint.id, memberId: member.id, otherId: other.id });

      if (ok) {
        expect(res.status).toBe(ok);
        if (after) expect(sprintSchema.parse(res.body).state).toBe(after);
      } else {
        expect(res.status).toBe(422);
        expect(errorCode(res.body)).toBe('RULE_VIOLATION');
        // A refused action changes nothing.
        expect(await db.select().from(sprints).where(eq(sprints.id, sprint.id))).toEqual(before);
        expect(await memberIds(sprint.id)).toEqual([member.id]);
      }
    });

    it('start sets startedAt and complete sets completedAt', async () => {
      const { project } = await newProject();
      const sprint = await insertSprint(db, project);
      const started = sprintSchema.parse((await api().post(`/api/v1/sprints/${sprint.id}/start`)).body);
      expect(started.startedAt).not.toBeNull();
      expect(started.completedAt).toBeNull();
      const completed = sprintSchema.parse((await api().post(`/api/v1/sprints/${sprint.id}/complete`)).body);
      expect(completed.startedAt).toBe(started.startedAt);
      expect(completed.completedAt).not.toBeNull();
    });
  });

  describe('one Active sprint per project (E13)', () => {
    it('409 CONFLICT naming the active sprint; allowed again once it is completed', async () => {
      const { project } = await newProject();
      const first = await insertSprint(db, project, { name: 'Sprint 1', state: 'active' });
      const second = await insertSprint(db, project, { name: 'Sprint 2' });

      const refused = await api().post(`/api/v1/sprints/${second.id}/start`);
      expect(refused.status).toBe(409);
      expect(apiErrorSchema.parse(refused.body).error).toMatchObject({
        code: 'CONFLICT',
        message: 'Sprint "Sprint 1" is already active in this project',
      });

      await api().post(`/api/v1/sprints/${first.id}/complete`).expect(200);
      await api().post(`/api/v1/sprints/${second.id}/start`).expect(200);
    });

    it('does not count other projects', async () => {
      await insertSprint(db, (await newProject()).project, { state: 'active' });
      const sprint = await insertSprint(db, (await newProject()).project);
      await api().post(`/api/v1/sprints/${sprint.id}/start`).expect(200);
    });

    it('two parallel starts in one project: one 200, one 409', async () => {
      const { project } = await newProject();
      const [a, b] = [await insertSprint(db, project), await insertSprint(db, project)];
      const statuses = (
        await Promise.all([api().post(`/api/v1/sprints/${a.id}/start`), api().post(`/api/v1/sprints/${b.id}/start`)])
      ).map((r) => r.status);
      expect(statuses.sort()).toEqual([200, 409]);
    });
  });

  describe('editing (FR-14)', () => {
    it('edits an Active sprint’s name, goal and dates', async () => {
      const { project } = await newProject();
      const sprint = await insertSprint(db, project, { state: 'active' });
      const res = await api()
        .patch(`/api/v1/sprints/${sprint.id}`)
        .send({ goal: 'Ship it', startDate: '2026-12-15', endDate: '2026-12-31' });
      expect(res.status).toBe(200);
      expect(sprintSchema.parse(res.body)).toMatchObject({
        name: sprint.name,
        goal: 'Ship it',
        startDate: '2026-12-15',
        endDate: '2026-12-31',
        state: 'active',
      });
    });

    it.each([
      { case: 'new end before stored start', body: { endDate: '2026-12-01' }, status: 422, code: 'RULE_VIOLATION' },
      { case: 'new start after stored end', body: { startDate: '2027-02-01' }, status: 422, code: 'RULE_VIOLATION' },
      {
        case: 'both dates, out of order',
        body: { startDate: '2026-12-20', endDate: '2026-12-19' },
        status: 400,
        code: 'VALIDATION_ERROR',
      },
      { case: 'empty body', body: {}, status: 400, code: 'VALIDATION_ERROR' },
      { case: 'state field', body: { state: 'completed' }, status: 400, code: 'VALIDATION_ERROR' },
    ])('$status $code: $case', async ({ body, status, code }) => {
      const { project } = await newProject();
      const sprint = await insertSprint(db, project, { startDate: '2026-12-14', endDate: '2026-12-27' });
      const res = await api().patch(`/api/v1/sprints/${sprint.id}`).send(body);
      expect(res.status).toBe(status);
      expect(errorCode(res.body)).toBe(code);
    });
  });

  describe('archived project is read-only (E17)', () => {
    it.each([
      { action: 'create', run: (p: string) => api().post(`/api/v1/projects/${p}/sprints`) },
      { action: 'edit', run: (_p: string, s: string) => api().patch(`/api/v1/sprints/${s}`).send({ name: 'X' }) },
      { action: 'delete', run: (_p: string, s: string) => api().delete(`/api/v1/sprints/${s}`) },
      { action: 'start', run: (_p: string, s: string) => api().post(`/api/v1/sprints/${s}/start`) },
      { action: 'add', run: (_p: string, s: string, r: string) => api().put(`/api/v1/sprints/${s}/requirements/${r}`) },
      {
        action: 'remove',
        run: (_p: string, s: string, _r: string, m: string) => api().delete(`/api/v1/sprints/${s}/requirements/${m}`),
      },
    ])('$action -> 422 RULE_VIOLATION', async ({ action, run }) => {
      const { project, requirement } = await newProject({ archived: true });
      const member = await requirement();
      const other = await requirement();
      const sprint = await sprintWith(project, 'planned', [member]);
      const req = run(project.id, sprint.id, other.id, member.id);
      const res = await (action === 'create'
        ? req.send({ name: 'S', startDate: '2026-12-14', endDate: '2026-12-15' })
        : req);
      expect(res.status).toBe(422);
      expect(apiErrorSchema.parse(res.body).error).toMatchObject({
        code: 'RULE_VIOLATION',
        message: 'Project is archived and read-only',
      });
    });

    it('complete -> 422 RULE_VIOLATION', async () => {
      const { project } = await newProject({ archived: true });
      const sprint = await insertSprint(db, project, { state: 'active' });
      const res = await api().post(`/api/v1/sprints/${sprint.id}/complete`);
      expect(res.status).toBe(422);
      expect(errorCode(res.body)).toBe('RULE_VIOLATION');
    });
  });

  describe('membership (FR-15, FR-16, E12)', () => {
    it('adds, lists with current statuses, and removes a requirement', async () => {
      const { project, requirement } = await newProject();
      const [a, b] = [await requirement(), await requirement()];
      const sprint = await insertSprint(db, project);

      await api().put(`/api/v1/sprints/${sprint.id}/requirements/${a.id}`).expect(204);
      await api().put(`/api/v1/sprints/${sprint.id}/requirements/${b.id}`).expect(204);

      const listed = requirementListSchema.parse(
        (await api().get(`/api/v1/sprints/${sprint.id}/requirements`).expect(200)).body,
      );
      expect(listed.map((r) => r.id).sort()).toEqual([a.id, b.id].sort());
      // Statuses come from stream D's status service, never computed here.
      const statuses = await getRequirementStatuses(db, [a.id, b.id]);
      for (const r of listed) expect(r.status).toBe(statuses.get(r.id));

      await api().delete(`/api/v1/sprints/${sprint.id}/requirements/${a.id}`).expect(204);
      expect(await memberIds(sprint.id)).toEqual([b.id]);
    });

    it('adding the same requirement again is a no-op (204, one membership)', async () => {
      const { project, requirement } = await newProject();
      const r = await requirement();
      const sprint = await insertSprint(db, project, { state: 'active' });
      await api().put(`/api/v1/sprints/${sprint.id}/requirements/${r.id}`).expect(204);
      await api().put(`/api/v1/sprints/${sprint.id}/requirements/${r.id}`).expect(204);
      expect(await memberIds(sprint.id)).toEqual([r.id]);
    });

    it('409 CONFLICT when the requirement is in another open sprint; free again after that sprint completes', async () => {
      const { project, requirement } = await newProject();
      const r = await requirement();
      const first = await sprintWith(project, 'active', [r]);
      const second = await insertSprint(db, project, { name: 'Next' });

      const refused = await api().put(`/api/v1/sprints/${second.id}/requirements/${r.id}`);
      expect(refused.status).toBe(409);
      expect(apiErrorSchema.parse(refused.body).error).toMatchObject({
        code: 'CONFLICT',
        message: `Requirement is already in sprint "${first.name}"`,
      });

      await api().post(`/api/v1/sprints/${first.id}/complete`).expect(200);
      await api().put(`/api/v1/sprints/${second.id}/requirements/${r.id}`).expect(204);
      // The completed sprint keeps its membership (read-only), the new sprint has it too.
      expect(await memberIds(first.id)).toEqual([r.id]);
      expect(await memberIds(second.id)).toEqual([r.id]);
    });

    it('two parallel adds of one requirement to two sprints: one 204, one 409', async () => {
      const { project, requirement } = await newProject();
      const r = await requirement();
      const [a, b] = [await insertSprint(db, project), await insertSprint(db, project)];
      const statuses = (
        await Promise.all([
          api().put(`/api/v1/sprints/${a.id}/requirements/${r.id}`),
          api().put(`/api/v1/sprints/${b.id}/requirements/${r.id}`),
        ])
      ).map((res) => res.status);
      expect(statuses.sort()).toEqual([204, 409]);
    });

    it.each([
      { case: 'archived requirement', status: 422, code: 'RULE_VIOLATION' },
      { case: 'requirement of another project', status: 404, code: 'NOT_FOUND' },
      { case: 'unknown requirement', status: 404, code: 'NOT_FOUND' },
      { case: 'unknown sprint', status: 404, code: 'NOT_FOUND' },
    ])('add: $status $code for $case', async ({ case: name, status, code }) => {
      const { project, requirement } = await newProject();
      const sprint = await insertSprint(db, project);
      let sprintId = sprint.id;
      let requirementId: string;
      if (name === 'archived requirement') requirementId = (await requirement(true)).id;
      else if (name === 'requirement of another project') requirementId = (await (await newProject()).requirement()).id;
      else if (name === 'unknown requirement') requirementId = MISSING_ID;
      else {
        requirementId = (await requirement()).id;
        sprintId = MISSING_ID;
      }
      const res = await api().put(`/api/v1/sprints/${sprintId}/requirements/${requirementId}`);
      expect(res.status).toBe(status);
      expect(errorCode(res.body)).toBe(code);
      expect(await memberIds(sprint.id)).toEqual([]);
    });

    it('remove: 404 NOT_FOUND when the requirement is not in the sprint', async () => {
      const { project, requirement } = await newProject();
      const sprint = await insertSprint(db, project);
      const res = await api().delete(`/api/v1/sprints/${sprint.id}/requirements/${(await requirement()).id}`);
      expect(res.status).toBe(404);
      expect(errorCode(res.body)).toBe('NOT_FOUND');
    });

    it('lists archived members with archivedAt set (the board leaves them out, E10)', async () => {
      const { project, requirement } = await newProject();
      const archived = await requirement(true);
      const sprint = await insertSprint(db, project);
      await insertMembership(db, sprint, archived); // archived after it was added
      const [listed] = requirementListSchema.parse((await api().get(`/api/v1/sprints/${sprint.id}/requirements`)).body);
      expect(listed?.archivedAt).not.toBeNull();
    });
  });

  describe('completing with unfinished requirements (E14)', () => {
    it('is allowed; the requirements and their statuses stay readable for the warning', async () => {
      const { project, requirement } = await newProject();
      const r = await requirement();
      const sprint = await sprintWith(project, 'active', [r]);
      const before = requirementListSchema.parse((await api().get(`/api/v1/sprints/${sprint.id}/requirements`)).body);
      expect(before.map((x) => x.status)).not.toContain('verified'); // unfinished

      await api().post(`/api/v1/sprints/${sprint.id}/complete`).expect(200);
      const after = requirementListSchema.parse((await api().get(`/api/v1/sprints/${sprint.id}/requirements`)).body);
      expect(after.map((x) => x.id)).toEqual([r.id]);
    });
  });

  describe('history is preserved', () => {
    /** A requirement in an active sprint with a test run tagged with that sprint. */
    const withRun = async () => {
      const { project, requirement } = await newProject();
      const r = await requirement();
      const { testCase, steps } = await insertTestCase(db, project, { steps: 2 });
      await insertLink(db, r, testCase);
      const sprint = await sprintWith(project, 'active', [r]);
      const run = await insertRun(db, testCase, steps, { outcomes: ['passed', 'failed'], sprint });
      const history = async () => ({
        run: await db.select().from(testRuns).where(eq(testRuns.id, run.id)),
        steps: await db.select().from(stepResults).where(eq(stepResults.runId, run.id)),
        links: await db.select().from(testRunRequirements).where(eq(testRunRequirements.runId, run.id)),
      });
      return { r, sprint, run, history };
    };

    it('removing a requirement deletes only its membership; runs, step results and run links stay', async () => {
      const { r, sprint, run, history } = await withRun();
      const before = await history();
      await api().delete(`/api/v1/sprints/${sprint.id}/requirements/${r.id}`).expect(204);

      expect(await memberIds(sprint.id)).toEqual([]);
      const after = await history();
      expect(after).toEqual(before);
      expect(after.run[0]?.sprintId).toBe(sprint.id);
      expect(after.steps).toHaveLength(2);
      expect(after.links.map((l) => l.requirementId)).toEqual([r.id]);
      expect(run.sprintId).toBe(sprint.id);
    });

    it('completing keeps the memberships (marked completed) and the runs’ sprint tag', async () => {
      const { r, sprint, history } = await withRun();
      const before = await history();
      await api().post(`/api/v1/sprints/${sprint.id}/complete`).expect(200);

      const [membership] = await db
        .select()
        .from(sprintRequirements)
        .where(and(eq(sprintRequirements.sprintId, sprint.id), eq(sprintRequirements.requirementId, r.id)));
      expect(membership?.sprintCompleted).toBe(true);
      expect(await history()).toEqual(before);
    });

    it('a sprint referenced by a run cannot be deleted (409 CONFLICT)', async () => {
      const { project } = await newProject();
      const { testCase, steps } = await insertTestCase(db, project, { steps: 1 });
      const sprint = await insertSprint(db, project); // Planned, tagged directly by the fixture
      await insertRun(db, testCase, steps, { sprint });

      const res = await api().delete(`/api/v1/sprints/${sprint.id}`);
      expect(res.status).toBe(409);
      expect(apiErrorSchema.parse(res.body).error.message).toBe('Sprint has test runs and cannot be deleted');
      expect(await db.select().from(sprints).where(eq(sprints.id, sprint.id))).toHaveLength(1);
    });

    it('deleting a Planned sprint removes its memberships, not the requirements', async () => {
      const { project, requirement } = await newProject();
      const r = await requirement();
      const sprint = await sprintWith(project, 'planned', [r]);
      await api().delete(`/api/v1/sprints/${sprint.id}`).expect(204);
      expect(await memberIds(sprint.id)).toEqual([]);
      // The requirement is free for another sprint.
      const next = await insertSprint(db, project);
      await api().put(`/api/v1/sprints/${next.id}/requirements/${r.id}`).expect(204);
    });
  });
});
