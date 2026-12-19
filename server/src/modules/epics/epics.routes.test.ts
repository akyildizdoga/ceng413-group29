import request from 'supertest';
import { epicSchema } from '@ripple/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import { insertEpic, insertMembership, insertProject, insertRequirement, insertSprint } from '../../test/fixtures.js';
import { testDatabaseUrl } from '../../test/helpers.js';

describe.skipIf(!testDatabaseUrl)('epics routes', () => {
  let testDb: TestDatabase;
  let app: ReturnType<typeof createTestApp>;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    app = createTestApp(testDb.db);
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('creates, lists, edits, reorders, archives and unarchives epics', async () => {
    const project = await insertProject(testDb.db);
    const first = await request(app)
      .post(`/api/v1/projects/${project.id}/epics`)
      .send({ title: 'First epic', description: 'One', priority: 'high' });
    expect(first.status).toBe(201);
    const firstEpic = epicSchema.parse(first.body);
    expect(firstEpic.position).toBe(1);
    expect(firstEpic.key).toBe(`${project.key}-EP-001`);

    const second = await request(app)
      .post(`/api/v1/projects/${project.id}/epics`)
      .send({ title: 'Second epic', priority: 'low' });
    expect(second.status).toBe(201);
    const secondEpic = epicSchema.parse(second.body);
    expect(secondEpic.position).toBe(2);

    const edited = await request(app).patch(`/api/v1/epics/${firstEpic.id}`).send({
      title: 'Updated epic',
      priority: 'critical',
    });
    expect(edited.status).toBe(200);
    expect(epicSchema.parse(edited.body)).toMatchObject({
      title: 'Updated epic',
      priority: 'critical',
    });

    const reordered = await request(app)
      .put(`/api/v1/projects/${project.id}/epics/order`)
      .send({ ids: [secondEpic.id, firstEpic.id] });
    expect(reordered.status).toBe(204);

    const list = await request(app).get(`/api/v1/projects/${project.id}/epics`);
    expect(list.status).toBe(200);
    const epics = epicSchema.array().parse(list.body);
    expect(epics.map((epic) => epic.id)).toEqual([secondEpic.id, firstEpic.id]);
    expect(epics.map((epic) => epic.position)).toEqual([1, 2]);

    const archived = await request(app).post(`/api/v1/epics/${firstEpic.id}/archive`);
    expect(archived.status).toBe(200);
    expect(epicSchema.parse(archived.body).archivedAt).not.toBeNull();

    const hidden = await request(app).get(`/api/v1/projects/${project.id}/epics`);
    expect(
      epicSchema
        .array()
        .parse(hidden.body)
        .some((epic) => epic.id === firstEpic.id),
    ).toBe(false);

    const included = await request(app).get(`/api/v1/projects/${project.id}/epics?includeArchived=true`);
    expect(
      epicSchema
        .array()
        .parse(included.body)
        .some((epic) => epic.id === firstEpic.id),
    ).toBe(true);

    const unarchived = await request(app).post(`/api/v1/epics/${firstEpic.id}/unarchive`);
    expect(unarchived.status).toBe(200);
    expect(epicSchema.parse(unarchived.body).archivedAt).toBeNull();
  });

  it('refuses an epic archive when a requirement is in an Active sprint', async () => {
    const project = await insertProject(testDb.db);
    const epic = await insertEpic(testDb.db, project);
    const requirement = await insertRequirement(testDb.db, epic);
    const sprint = await insertSprint(testDb.db, project, { state: 'active' });
    await insertMembership(testDb.db, sprint, requirement);

    const archived = await request(app).post(`/api/v1/epics/${epic.id}/archive`);
    expect(archived.status).toBe(422);
  });

  it('refuses writes for an archived project and rejects invalid reorder lists', async () => {
    const project = await insertProject(testDb.db);
    const first = await insertEpic(testDb.db, project);
    const second = await insertEpic(testDb.db, project);

    const invalidOrder = await request(app)
      .put(`/api/v1/projects/${project.id}/epics/order`)
      .send({ ids: [first.id] });
    expect(invalidOrder.status).toBe(422);

    await request(app).post(`/api/v1/projects/${project.id}/archive`);
    const create = await request(app).post(`/api/v1/projects/${project.id}/epics`).send({ title: 'Blocked epic' });
    expect(create.status).toBe(422);

    const update = await request(app).patch(`/api/v1/epics/${second.id}`).send({ title: 'Blocked update' });
    expect(update.status).toBe(422);
  });
});
