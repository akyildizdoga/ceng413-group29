import type {
  AcceptanceCriterionInput,
  AcceptanceCriterion,
  CreateRequirementInput,
  Requirement,
  RequirementFilter,
  RequirementWithStatus,
  UpdateRequirementInput,
} from '@ripple/shared';
import type { Db } from '../../db/client.js';
import {
  appendPosition,
  assertProjectWritable,
  deleteChildAndRenumber,
  nextKey,
  reorderChildren,
} from '../../db/helpers.js';
import { notFound, ruleViolation } from '../../http/errors.js';
import { getRequirementStatuses } from '../runs/status.service.js';
import * as repository from './requirements.repository.js';

function toRequirement(row: repository.RequirementRow): Requirement {
  return {
    id: row.id,
    projectId: row.projectId,
    epicId: row.epicId,
    key: row.key,
    title: row.title,
    description: row.description,
    priority: row.priority,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCriterion(row: repository.CriterionRow): AcceptanceCriterion {
  return {
    id: row.id,
    requirementId: row.requirementId,
    position: row.position,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listRequirements(
  db: Db,
  projectId: string,
  filter: RequirementFilter,
): Promise<RequirementWithStatus[]> {
  if (!(await repository.findProjectById(db, projectId))) throw notFound('Project');
  const rows = await repository.listRequirements(db, projectId, filter);
  const statuses = await getRequirementStatuses(
    db,
    rows.map((row) => row.id),
  );
  const result = rows.map((row) => ({
    ...toRequirement(row),
    status: statuses.get(row.id)!,
  }));
  return filter.status ? result.filter((requirement) => requirement.status === filter.status) : result;
}

export async function getRequirement(db: Db, requirementId: string): Promise<RequirementWithStatus> {
  const requirement = await repository.findRequirementById(db, requirementId);
  if (!requirement) throw notFound('Requirement');
  const status = (await getRequirementStatuses(db, [requirement.id])).get(requirement.id)!;
  return { ...toRequirement(requirement), status };
}

export async function createRequirement(db: Db, projectId: string, input: CreateRequirementInput) {
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, projectId);
    const epic = await repository.findEpicById(tx, input.epicId);
    if (!epic) throw notFound('Epic');
    if (epic.projectId !== projectId) throw ruleViolation('Epic does not belong to this project');
    if (epic.archivedAt) throw ruleViolation('Epic is archived');
    const key = await nextKey(tx, projectId, 'requirement');
    return toRequirement(await repository.insertRequirement(tx, { projectId, key, ...input }));
  });
}

export async function updateRequirement(db: Db, requirementId: string, input: UpdateRequirementInput) {
  const requirement = await repository.findRequirementById(db, requirementId);
  if (!requirement) throw notFound('Requirement');
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, requirement.projectId);
    if (input.epicId) {
      const epic = await repository.findEpicById(tx, input.epicId);
      if (!epic) throw notFound('Epic');
      if (epic.projectId !== requirement.projectId) throw ruleViolation('Epic does not belong to this project');
      if (epic.archivedAt) throw ruleViolation('Epic is archived');
    }
    const updated = await repository.updateRequirement(tx, requirementId, input);
    if (!updated) throw notFound('Requirement');
    return toRequirement(updated);
  });
}

export async function setRequirementArchived(db: Db, requirementId: string, archived: boolean) {
  const requirement = await repository.findRequirementById(db, requirementId);
  if (!requirement) throw notFound('Requirement');
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, requirement.projectId);
    if (!archived) {
      const current = await repository.findRequirementById(tx, requirementId);
      if (!current) throw notFound('Requirement');
      const epic = await repository.findEpicById(tx, current.epicId);
      if (epic?.archivedAt) throw ruleViolation('Epic is archived');
    }
    const updated = await repository.setRequirementArchived(tx, requirementId, archived);
    if (!updated) throw notFound('Requirement');
    return toRequirement(updated);
  });
}

export async function listCriteria(db: Db, requirementId: string) {
  if (!(await repository.findRequirementById(db, requirementId))) throw notFound('Requirement');
  return (await repository.listCriteria(db, requirementId)).map(toCriterion);
}

export async function createCriterion(db: Db, requirementId: string, input: AcceptanceCriterionInput) {
  const requirement = await repository.findRequirementById(db, requirementId);
  if (!requirement) throw notFound('Requirement');
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, requirement.projectId);
    const position = await appendPosition(tx, 'acceptanceCriteria', requirementId);
    return toCriterion(await repository.insertCriterion(tx, requirementId, position, input));
  });
}

export async function updateCriterion(db: Db, criterionId: string, input: AcceptanceCriterionInput) {
  const criterion = await repository.findCriterionById(db, criterionId);
  if (!criterion) throw notFound('Acceptance criterion');
  const requirement = await repository.findRequirementById(db, criterion.requirementId);
  if (!requirement) throw notFound('Requirement');
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, requirement.projectId);
    const updated = await repository.updateCriterion(tx, criterionId, input);
    if (!updated) throw notFound('Acceptance criterion');
    return toCriterion(updated);
  });
}

export async function deleteCriterion(db: Db, criterionId: string): Promise<void> {
  const criterion = await repository.findCriterionById(db, criterionId);
  if (!criterion) throw notFound('Acceptance criterion');
  const requirement = await repository.findRequirementById(db, criterion.requirementId);
  if (!requirement) throw notFound('Requirement');
  await db.transaction(async (tx) => {
    await assertProjectWritable(tx, requirement.projectId);
    const deleted = await deleteChildAndRenumber(tx, 'acceptanceCriteria', criterion.requirementId, criterionId);
    if (!deleted) throw notFound('Acceptance criterion');
  });
}

export async function reorderCriteria(db: Db, requirementId: string, orderedIds: readonly string[]) {
  const requirement = await repository.findRequirementById(db, requirementId);
  if (!requirement) throw notFound('Requirement');
  await db.transaction(async (tx) => {
    await assertProjectWritable(tx, requirement.projectId);
    await reorderChildren(tx, 'acceptanceCriteria', requirementId, orderedIds);
  });
}
