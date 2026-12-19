import type { CreateEpicInput, UpdateEpicInput } from '@ripple/shared';
import type { Db } from '../../db/client.js';
import { appendPosition, assertProjectWritable, nextKey, reorderChildren } from '../../db/helpers.js';
import { notFound, ruleViolation } from '../../http/errors.js';
import * as repository from './epics.repository.js';

export async function listEpics(db: Db, projectId: string, includeArchived: boolean) {
  const project = await repository.findProjectById(db, projectId);
  if (!project) throw notFound('Project');
  return repository.listEpics(db, projectId, includeArchived);
}

export async function getEpic(db: Db, epicId: string) {
  const epic = await repository.findEpicById(db, epicId);
  if (!epic) throw notFound('Epic');
  return epic;
}

export async function createEpic(db: Db, projectId: string, input: CreateEpicInput) {
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, projectId);
    const position = await appendPosition(tx, 'epics', projectId);
    const key = await nextKey(tx, projectId, 'epic');
    return repository.insertEpic(tx, { projectId, key, position, ...input });
  });
}

export async function updateEpic(db: Db, epicId: string, input: UpdateEpicInput) {
  const epic = await repository.findEpicProjectId(db, epicId);
  if (!epic) throw notFound('Epic');
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, epic.projectId);
    const updated = await repository.updateEpic(tx, epicId, input);
    if (!updated) throw notFound('Epic');
    return updated;
  });
}

export async function setEpicArchived(db: Db, epicId: string, archived: boolean) {
  const epic = await repository.findEpicProjectId(db, epicId);
  if (!epic) throw notFound('Epic');
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, epic.projectId);
    const current = await repository.findEpicById(tx, epicId);
    if (!current) throw notFound('Epic');
    if (archived === Boolean(current.archivedAt)) return current;
    if (archived && (await repository.hasActiveSprintRequirement(tx, epicId))) {
      throw ruleViolation('Epic has requirements in an Active sprint');
    }
    const updated = await repository.setEpicArchived(tx, epicId, archived);
    if (!updated) throw notFound('Epic');
    return updated;
  });
}

export async function reorderEpics(db: Db, projectId: string, orderedIds: readonly string[]) {
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, projectId);
    await reorderChildren(tx, 'epics', projectId, orderedIds);
  });
}
