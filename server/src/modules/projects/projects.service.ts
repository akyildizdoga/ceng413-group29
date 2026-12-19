import type { CreateProjectInput, UpdateProjectInput } from '@ripple/shared';
import type { Db } from '../../db/client.js';
import { notFound, ruleViolation } from '../../http/errors.js';
import * as repository from './projects.repository.js';

export async function listProjects(db: Db, includeArchived: boolean) {
  return repository.listProjects(db, includeArchived);
}

export async function getProject(db: Db, projectId: string) {
  const project = await repository.findProjectById(db, projectId);
  if (!project) throw notFound('Project');
  return project;
}

export async function createProject(db: Db, input: CreateProjectInput) {
  return repository.insertProject(db, input);
}

export async function updateProject(db: Db, projectId: string, input: UpdateProjectInput) {
  return db.transaction(async (tx) => {
    const project = await repository.lockProjectForUpdate(tx, projectId);
    if (!project) throw notFound('Project');
    if (project.archivedAt) throw ruleViolation('Project is archived and read-only');
    const updated = await repository.updateProject(tx, projectId, input);
    if (!updated) throw notFound('Project');
    return updated;
  });
}

export async function setProjectArchived(db: Db, projectId: string, archived: boolean) {
  return db.transaction(async (tx) => {
    const project = await repository.lockProjectForUpdate(tx, projectId);
    if (!project) throw notFound('Project');
    if (archived === Boolean(project.archivedAt)) return project;
    const updated = await repository.setProjectArchived(tx, projectId, archived);
    if (!updated) throw notFound('Project');
    return updated;
  });
}
