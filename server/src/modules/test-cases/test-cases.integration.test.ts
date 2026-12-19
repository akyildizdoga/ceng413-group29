import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../db/client.js';
import { createTestApp } from '../../test/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import { testDatabaseUrl } from '../../test/helpers.js';
import { insertEpic, insertLink, insertProject, insertRequirement, insertTestCase } from '../../test/fixtures.js';

describe.skipIf(!testDatabaseUrl)('test case management (C1)', () => {
  let testDatabase: TestDatabase;
  let db: Db;
  let app: ReturnType<typeof createTestApp>;

  beforeAll(async () => {
    testDatabase = await createTestDatabase();
    db = testDatabase.db;
    app = createTestApp(db);
  });

  afterAll(async () => {
    await testDatabase.close();
  });

  it('creates, edits, lists and archives a test case', async () => {
    const project = await insertProject(db);
    const epic = await insertEpic(db, project);
    const requirement = await insertRequirement(db, epic);

    const created = await request(app)
      .post(`/api/v1/projects/${project.id}/test-cases`)
      .send({ title: 'Checkout', priority: 'high', requirementIds: [requirement.id] })
      .expect(201);

    expect(created.body.key).toMatch(new RegExp(`^${project.key}-TC-\\d{3}$`));
    expect(created.body.title).toBe('Checkout');

    await request(app)
      .patch(`/api/v1/test-cases/${created.body.id}`)
      .send({ title: 'Checkout updated' })
      .expect(200)
      .expect(({ body }) => expect(body.title).toBe('Checkout updated'));

    await request(app)
      .get(`/api/v1/projects/${project.id}/test-cases`)
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(1));

    await request(app).post(`/api/v1/test-cases/${created.body.id}/archive`).expect(200);
    await request(app)
      .get(`/api/v1/projects/${project.id}/test-cases`)
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(0));
    await request(app)
      .get(`/api/v1/projects/${project.id}/test-cases?includeArchived=true`)
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(1));
  });

  it('creates ordered steps, reorders, edits and renumbers after delete', async () => {
    const project = await insertProject(db);
    const epic = await insertEpic(db, project);
    const requirement = await insertRequirement(db, epic);
    const created = await request(app)
      .post(`/api/v1/projects/${project.id}/test-cases`)
      .send({ title: 'Steps', requirementIds: [requirement.id] })
      .expect(201);

    const first = await request(app)
      .post(`/api/v1/test-cases/${created.body.id}/steps`)
      .send({ action: 'First', expectedResult: 'One' })
      .expect(201);
    const second = await request(app)
      .post(`/api/v1/test-cases/${created.body.id}/steps`)
      .send({ action: 'Second', expectedResult: 'Two' })
      .expect(201);

    await request(app)
      .put(`/api/v1/test-cases/${created.body.id}/steps/order`)
      .send({ ids: [second.body.id, first.body.id] })
      .expect(204);

    await request(app).patch(`/api/v1/steps/${first.body.id}`).send({ action: 'First edited' }).expect(200);

    await request(app).delete(`/api/v1/steps/${second.body.id}`).expect(204);
    await request(app)
      .get(`/api/v1/test-cases/${created.body.id}/steps`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toHaveLength(1);
        expect(body[0].position).toBe(1);
        expect(body[0].action).toBe('First edited');
      });
  });

  it('rejects archived projects and archived requirements for create links', async () => {
    const archivedProject = await insertProject(db, { archived: true });
    await request(app).post(`/api/v1/projects/${archivedProject.id}/test-cases`).send({ title: 'Nope' }).expect(422);

    const project = await insertProject(db);
    const epic = await insertEpic(db, project);
    const archivedRequirement = await insertRequirement(db, epic, { archived: true });
    await request(app)
      .post(`/api/v1/projects/${project.id}/test-cases`)
      .send({ title: 'Nope', requirementIds: [archivedRequirement.id] })
      .expect(422);
  });

  it('rejects invalid reorder ids', async () => {
    const project = await insertProject(db);
    const created = await request(app)
      .post(`/api/v1/projects/${project.id}/test-cases`)
      .send({ title: 'Reorder' })
      .expect(201);
    const step = await request(app)
      .post(`/api/v1/test-cases/${created.body.id}/steps`)
      .send({ action: 'Only', expectedResult: 'Only' })
      .expect(201);

    await request(app)
      .put(`/api/v1/test-cases/${created.body.id}/steps/order`)
      .send({ ids: ['00000000-0000-4000-8000-000000000000'] })
      .expect(422);
    await request(app)
      .get(`/api/v1/test-cases/${created.body.id}/steps`)
      .expect(200)
      .expect(({ body }) => expect(body[0].id).toBe(step.body.id));
  });

  it('copies test steps and optionally copies only active requirement links', async () => {
    const project = await insertProject(db);
    const epic = await insertEpic(db, project);
    const activeRequirement = await insertRequirement(db, epic);
    const archivedRequirement = await insertRequirement(db, epic, { archived: true });
    const { testCase: source } = await insertTestCase(db, project, { steps: 2 });
    await insertLink(db, activeRequirement, source);
    await insertLink(db, archivedRequirement, source);

    const withoutLinks = await request(app)
      .post(`/api/v1/test-cases/${source.id}/copy`)
      .send({ includeLinks: false })
      .expect(201);
    expect(withoutLinks.body.requirementIds).toEqual([]);
    await request(app)
      .get(`/api/v1/test-cases/${withoutLinks.body.id}/steps`)
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(2));

    const withLinks = await request(app)
      .post(`/api/v1/test-cases/${source.id}/copy`)
      .send({ includeLinks: true })
      .expect(201);
    expect(withLinks.body.requirementIds).toEqual([activeRequirement.id]);
  });

  it('rejects copying an archived test case', async () => {
    const project = await insertProject(db);
    const { testCase: archived } = await insertTestCase(db, project, { archived: true });

    await request(app).post(`/api/v1/test-cases/${archived.id}/copy`).send({ includeLinks: false }).expect(422);
  });

  it('links and unlinks test cases and requirements', async () => {
    const project = await insertProject(db);
    const epic = await insertEpic(db, project);
    const requirement = await insertRequirement(db, epic);
    const { testCase } = await insertTestCase(db, project);

    await request(app).put(`/api/v1/requirements/${requirement.id}/tests/${testCase.id}`).expect(204);
    await request(app).put(`/api/v1/requirements/${requirement.id}/tests/${testCase.id}`).expect(204);
    await request(app)
      .get(`/api/v1/requirements/${requirement.id}/tests`)
      .expect(200)
      .expect(({ body }) => expect(body.map((row: { id: string }) => row.id)).toContain(testCase.id));
    await request(app)
      .get(`/api/v1/test-cases/${testCase.id}/requirements`)
      .expect(200)
      .expect(({ body }) => expect(body.map((row: { id: string }) => row.id)).toContain(requirement.id));
    await request(app).delete(`/api/v1/requirements/${requirement.id}/tests/${testCase.id}`).expect(204);
  });

  it('rejects cross-project links and links to archived records', async () => {
    const project = await insertProject(db);
    const epic = await insertEpic(db, project);
    const { testCase } = await insertTestCase(db, project);
    const otherProject = await insertProject(db);
    const otherEpic = await insertEpic(db, otherProject);
    const otherRequirement = await insertRequirement(db, otherEpic);

    await request(app).put(`/api/v1/requirements/${otherRequirement.id}/tests/${testCase.id}`).expect(404);

    const archivedRequirement = await insertRequirement(db, epic, { archived: true });
    await request(app).put(`/api/v1/requirements/${archivedRequirement.id}/tests/${testCase.id}`).expect(422);
  });
});
