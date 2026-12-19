import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { projectSchema } from '@ripple/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import { testDatabaseUrl } from '../../test/helpers.js';

describe.skipIf(!testDatabaseUrl)('projects routes', () => {
  let testDb: TestDatabase;
  let app: ReturnType<typeof createTestApp>;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    app = createTestApp(testDb.db);
  });

  afterAll(async () => {
    await testDb.close();
  });

  const uniqueKey = () => `P${randomBytes(3).toString('hex').toUpperCase()}`;

  it('creates, lists, edits, archives and unarchives a project', async () => {
    const key = uniqueKey();
    const created = await request(app).post('/api/v1/projects').send({
      key: key.toLowerCase(),
      name: 'Ripple',
      description: 'Project tracker',
    });
    expect(created.status).toBe(201);
    const project = projectSchema.parse(created.body);
    expect(project.key).toBe(key);
    expect(project.name).toBe('Ripple');

    const list = await request(app).get('/api/v1/projects');
    expect(list.status).toBe(200);
    expect(
      projectSchema
        .array()
        .parse(list.body)
        .some((item) => item.id === project.id),
    ).toBe(true);

    const edited = await request(app).patch(`/api/v1/projects/${project.id}`).send({
      name: 'Ripple Platform',
      description: 'Updated description',
    });
    expect(edited.status).toBe(200);
    expect(projectSchema.parse(edited.body).name).toBe('Ripple Platform');

    const archived = await request(app).post(`/api/v1/projects/${project.id}/archive`);
    expect(archived.status).toBe(200);
    expect(projectSchema.parse(archived.body).archivedAt).not.toBeNull();

    const hidden = await request(app).get('/api/v1/projects');
    expect(
      projectSchema
        .array()
        .parse(hidden.body)
        .some((item) => item.id === project.id),
    ).toBe(false);

    const included = await request(app).get('/api/v1/projects?includeArchived=true');
    expect(
      projectSchema
        .array()
        .parse(included.body)
        .some((item) => item.id === project.id),
    ).toBe(true);

    const write = await request(app).patch(`/api/v1/projects/${project.id}`).send({ name: 'Blocked' });
    expect(write.status).toBe(422);

    const unarchived = await request(app).post(`/api/v1/projects/${project.id}/unarchive`);
    expect(unarchived.status).toBe(200);
    expect(projectSchema.parse(unarchived.body).archivedAt).toBeNull();
  });

  it('rejects duplicate keys, invalid updates and missing projects', async () => {
    const key = uniqueKey();
    const first = await request(app).post('/api/v1/projects').send({ key, name: 'First' });
    expect(first.status).toBe(201);

    const duplicate = await request(app).post('/api/v1/projects').send({ key, name: 'Second' });
    expect(duplicate.status).toBe(409);

    const invalidUpdate = await request(app)
      .patch(`/api/v1/projects/${projectSchema.parse(first.body).id}`)
      .send({
        key: 'NEW',
      });
    expect(invalidUpdate.status).toBe(400);

    const missing = await request(app).get('/api/v1/projects/00000000-0000-4000-8000-000000000000');
    expect(missing.status).toBe(404);
  });
});
