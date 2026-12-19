import request from 'supertest';
import { acceptanceCriterionSchema, requirementSchema, requirementWithStatusSchema } from '@ripple/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import {
  insertEpic,
  insertLink,
  insertMembership,
  insertProject,
  insertRequirement,
  insertRun,
  insertSprint,
  insertTestCase,
} from '../../test/fixtures.js';
import { testDatabaseUrl } from '../../test/helpers.js';

describe.skipIf(!testDatabaseUrl)('requirements routes', () => {
  let testDb: TestDatabase;
  let app: ReturnType<typeof createTestApp>;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    app = createTestApp(testDb.db);
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('creates, lists, edits, archives and unarchives requirements', async () => {
    const project = await insertProject(testDb.db);
    const epic = await insertEpic(testDb.db, project);
    const created = await request(app).post(`/api/v1/projects/${project.id}/requirements`).send({
      epicId: epic.id,
      title: 'Create a project',
      description: 'Project creation',
      priority: 'high',
    });
    expect(created.status).toBe(201);
    const requirement = requirementSchema.parse(created.body);
    expect(requirement.key).toBe(`${project.key}-REQ-001`);

    const detail = await request(app).get(`/api/v1/requirements/${requirement.id}`);
    expect(detail.status).toBe(200);
    expect(requirementWithStatusSchema.parse(detail.body)).toMatchObject({
      id: requirement.id,
      status: 'no_tests',
    });

    const edited = await request(app).patch(`/api/v1/requirements/${requirement.id}`).send({
      title: 'Updated requirement',
      priority: 'critical',
    });
    expect(edited.status).toBe(200);
    expect(requirementSchema.parse(edited.body)).toMatchObject({
      title: 'Updated requirement',
      priority: 'critical',
    });

    const archived = await request(app).post(`/api/v1/requirements/${requirement.id}/archive`);
    expect(archived.status).toBe(200);
    expect(requirementSchema.parse(archived.body).archivedAt).not.toBeNull();

    const hidden = await request(app).get(`/api/v1/projects/${project.id}/requirements`);
    expect(
      requirementWithStatusSchema
        .array()
        .parse(hidden.body)
        .some((item) => item.id === requirement.id),
    ).toBe(false);

    const included = await request(app).get(`/api/v1/projects/${project.id}/requirements?includeArchived=true`);
    expect(
      requirementWithStatusSchema
        .array()
        .parse(included.body)
        .some((item) => item.id === requirement.id),
    ).toBe(true);

    const unarchived = await request(app).post(`/api/v1/requirements/${requirement.id}/unarchive`);
    expect(unarchived.status).toBe(200);
    expect(requirementSchema.parse(unarchived.body).archivedAt).toBeNull();
  });

  it('combines filters and escapes percent/underscore text search', async () => {
    const project = await insertProject(testDb.db);
    const epic = await insertEpic(testDb.db, project);
    const row = await insertRequirement(testDb.db, epic, {
      title: '100%_done',
      priority: 'high',
    });

    const testCase = await insertTestCase(testDb.db, project, { steps: 1 });
    await insertLink(testDb.db, row, testCase.testCase);
    await insertRun(testDb.db, testCase.testCase, testCase.steps, { outcomes: ['passed'] });
    const sprint = await insertSprint(testDb.db, project, { state: 'active' });
    await insertMembership(testDb.db, sprint, row);

    const filtered = await request(app).get(
      `/api/v1/projects/${project.id}/requirements` +
        `?epicId=${epic.id}&status=verified&priority=high&sprintId=${sprint.id}&q=100%25_`,
    );
    expect(filtered.status).toBe(200);
    const rows = requirementWithStatusSchema.array().parse(filtered.body);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: row.id, status: 'verified', priority: 'high' });

    const wrongStatus = await request(app).get(`/api/v1/projects/${project.id}/requirements?status=failed&q=100%25_`);
    expect(wrongStatus.status).toBe(200);
    expect(requirementWithStatusSchema.array().parse(wrongStatus.body)).toEqual([]);
  });

  it('creates, edits, reorders and deletes acceptance criteria', async () => {
    const project = await insertProject(testDb.db);
    const epic = await insertEpic(testDb.db, project);
    const requirement = await insertRequirement(testDb.db, epic);

    const first = await request(app)
      .post(`/api/v1/requirements/${requirement.id}/criteria`)
      .send({ text: 'First criterion' });
    expect(first.status).toBe(201);
    const firstCriterion = acceptanceCriterionSchema.parse(first.body);

    const second = await request(app)
      .post(`/api/v1/requirements/${requirement.id}/criteria`)
      .send({ text: 'Second criterion' });
    expect(second.status).toBe(201);
    const secondCriterion = acceptanceCriterionSchema.parse(second.body);

    const edited = await request(app).patch(`/api/v1/criteria/${firstCriterion.id}`).send({ text: 'Edited criterion' });
    expect(edited.status).toBe(200);
    expect(acceptanceCriterionSchema.parse(edited.body).text).toBe('Edited criterion');

    await request(app)
      .put(`/api/v1/requirements/${requirement.id}/criteria/order`)
      .send({ ids: [firstCriterion.id] })
      .expect(422);

    const reordered = await request(app)
      .put(`/api/v1/requirements/${requirement.id}/criteria/order`)
      .send({ ids: [secondCriterion.id, firstCriterion.id] });
    expect(reordered.status).toBe(204);

    const list = await request(app).get(`/api/v1/requirements/${requirement.id}/criteria`);
    expect(list.status).toBe(200);
    const criteria = acceptanceCriterionSchema.array().parse(list.body);
    expect(criteria.map((criterion) => criterion.id)).toEqual([secondCriterion.id, firstCriterion.id]);
    expect(criteria.map((criterion) => criterion.position)).toEqual([1, 2]);

    const deleted = await request(app).delete(`/api/v1/criteria/${secondCriterion.id}`);
    expect(deleted.status).toBe(204);
    const afterDelete = acceptanceCriterionSchema
      .array()
      .parse((await request(app).get(`/api/v1/requirements/${requirement.id}/criteria`)).body);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0]).toMatchObject({ id: firstCriterion.id, position: 1 });
  });

  it('rejects cross-project epics and archived-project writes', async () => {
    const project = await insertProject(testDb.db);
    const projectTwo = await insertProject(testDb.db);
    const epic = await insertEpic(testDb.db, project);
    const epicTwo = await insertEpic(testDb.db, projectTwo);

    const crossProject = await request(app)
      .post(`/api/v1/projects/${project.id}/requirements`)
      .send({ epicId: epicTwo.id, title: 'Cross project' });
    expect(crossProject.status).toBe(422);

    const requirement = await request(app)
      .post(`/api/v1/projects/${project.id}/requirements`)
      .send({ epicId: epic.id, title: 'Valid requirement' });
    expect(requirement.status).toBe(201);
    const row = requirementSchema.parse(requirement.body);

    await request(app).patch(`/api/v1/requirements/${row.id}`).send({ epicId: epicTwo.id }).expect(422);
    await request(app).post(`/api/v1/projects/${project.id}/archive`).expect(200);
    await request(app).post(`/api/v1/requirements/${row.id}/criteria`).send({ text: 'Blocked' }).expect(422);
    const blocked = await request(app).patch(`/api/v1/requirements/${row.id}`).send({ title: 'Blocked' });
    expect(blocked.status).toBe(422);
  });
});
