import type {
  CopyTestCaseInput,
  CreateTestCaseInput,
  CreateTestStepInput,
  UpdateTestCaseInput,
  UpdateTestStepInput,
} from '@ripple/shared';
import { TITLE_MAX } from '@ripple/shared';
import type { Db } from '../../db/client.js';
import {
  appendPosition,
  assertProjectWritable,
  deleteChildAndRenumber,
  nextKey,
  reorderChildren,
} from '../../db/helpers.js';
import { notFound, ruleViolation } from '../../http/errors.js';
import { getTestStatuses } from '../runs/status.service.js';
import { getRequirementStatuses } from '../runs/status.service.js';
import {
  deleteRequirementLink,
  findProject,
  findRequirement,
  findRequirements,
  findStep,
  findTestCase,
  insertRequirementLinks,
  insertRequirementLink,
  insertStep,
  insertTestCase,
  linkedRequirements,
  linkedTestCases,
  listSteps,
  listTestCases,
  lockTestCase,
  updateStep,
  updateTestCase,
} from './test-cases.repository.js';

export async function listTestCasesWithStatus(db: Db, projectId: string, includeArchived: boolean) {
  if (!(await findProject(db, projectId))) throw notFound('Project');
  const testCases = await listTestCases(db, projectId, includeArchived);
  const statuses = await getTestStatuses(
    db,
    testCases.map((testCase) => testCase.id),
  );
  return testCases.map((testCase) => ({ ...testCase, status: statuses.get(testCase.id)! }));
}

export async function createTestCase(db: Db, projectId: string, input: CreateTestCaseInput) {
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, projectId);
    const requirements = await findRequirements(tx, input.requirementIds);
    if (requirements.length !== input.requirementIds.length) throw notFound('Requirement');
    if (requirements.some((requirement) => requirement.projectId !== projectId)) {
      throw notFound('Requirement');
    }
    if (requirements.some((requirement) => requirement.archivedAt)) {
      throw ruleViolation('An archived requirement cannot be linked');
    }
    const key = await nextKey(tx, projectId, 'test_case');
    const testCase = await insertTestCase(tx, {
      projectId,
      key,
      title: input.title,
      preconditions: input.preconditions,
      priority: input.priority,
    });
    await insertRequirementLinks(tx, projectId, testCase.id, input.requirementIds);
    return testCase;
  });
}

async function testCaseWithProject(db: Db, testCaseId: string) {
  const testCase = await findTestCase(db, testCaseId);
  if (!testCase) throw notFound('Test case');
  return testCase;
}

export async function getTestCase(db: Db, testCaseId: string) {
  return testCaseWithProject(db, testCaseId);
}

export async function updateTestCaseById(db: Db, testCaseId: string, input: UpdateTestCaseInput) {
  const existing = await testCaseWithProject(db, testCaseId);
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, existing.projectId);
    await lockTestCase(tx, testCaseId);
    const testCase = await updateTestCase(tx, testCaseId, input);
    if (!testCase) throw notFound('Test case');
    return testCase;
  });
}

export async function setTestCaseArchived(db: Db, testCaseId: string, archived: boolean) {
  const existing = await testCaseWithProject(db, testCaseId);
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, existing.projectId);
    await lockTestCase(tx, testCaseId);
    const testCase = await updateTestCase(tx, testCaseId, { archivedAt: archived ? new Date() : null });
    if (!testCase) throw notFound('Test case');
    return testCase;
  });
}

export async function listTestSteps(db: Db, testCaseId: string) {
  await testCaseWithProject(db, testCaseId);
  return listSteps(db, testCaseId);
}

export async function createTestStep(db: Db, testCaseId: string, input: CreateTestStepInput) {
  const testCase = await testCaseWithProject(db, testCaseId);
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, testCase.projectId);
    const position = await appendPosition(tx, 'testSteps', testCaseId);
    return insertStep(tx, {
      testCaseId,
      position,
      action: input.action,
      expectedResult: input.expectedResult,
    });
  });
}

export async function updateTestStep(db: Db, stepId: string, input: UpdateTestStepInput) {
  const step = await findStep(db, stepId);
  if (!step) throw notFound('Test step');
  const testCase = await testCaseWithProject(db, step.testCaseId);
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, testCase.projectId);
    await lockTestCase(tx, testCase.id);
    const updated = await updateStep(tx, stepId, input);
    if (!updated) throw notFound('Test step');
    return updated;
  });
}

export async function deleteTestStep(db: Db, stepId: string) {
  const step = await findStep(db, stepId);
  if (!step) throw notFound('Test step');
  const testCase = await testCaseWithProject(db, step.testCaseId);
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, testCase.projectId);
    await lockTestCase(tx, testCase.id);
    const deleted = await deleteChildAndRenumber(tx, 'testSteps', testCase.id, stepId);
    if (!deleted) throw notFound('Test step');
  });
}

export async function reorderTestSteps(db: Db, testCaseId: string, ids: readonly string[]) {
  const testCase = await testCaseWithProject(db, testCaseId);
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, testCase.projectId);
    await lockTestCase(tx, testCaseId);
    await reorderChildren(tx, 'testSteps', testCaseId, ids);
  });
}

export async function requirementTestCases(db: Db, requirementId: string) {
  const requirement = await findRequirement(db, requirementId);
  if (!requirement) throw notFound('Requirement');
  const testCases = (await linkedTestCases(db, requirementId)).filter((testCase) => !testCase.archivedAt);
  const statuses = await getTestStatuses(
    db,
    testCases.map((testCase) => testCase.id),
  );
  return testCases.map((testCase) => ({ ...testCase, status: statuses.get(testCase.id)! }));
}

export async function testCaseRequirements(db: Db, testCaseId: string) {
  await testCaseWithProject(db, testCaseId);
  const currentRequirements = await linkedRequirements(db, testCaseId);
  const statuses = await getRequirementStatuses(
    db,
    currentRequirements.map((requirement) => requirement.id),
  );
  return currentRequirements.map((requirement) => ({ ...requirement, status: statuses.get(requirement.id)! }));
}

export async function linkRequirementTestCase(db: Db, requirementId: string, testCaseId: string) {
  const requirement = await findRequirement(db, requirementId);
  if (!requirement) throw notFound('Requirement');
  const testCase = await testCaseWithProject(db, testCaseId);
  if (requirement.projectId !== testCase.projectId) throw notFound('Requirement');
  if (requirement.archivedAt || testCase.archivedAt) {
    throw ruleViolation('Archived requirements and test cases cannot be linked');
  }
  await db.transaction(async (tx) => {
    await assertProjectWritable(tx, testCase.projectId);
    await lockTestCase(tx, testCaseId);
    await insertRequirementLink(tx, testCase.projectId, requirementId, testCaseId);
  });
}

export async function unlinkRequirementTestCase(db: Db, requirementId: string, testCaseId: string) {
  const requirement = await findRequirement(db, requirementId);
  if (!requirement) throw notFound('Requirement');
  const testCase = await testCaseWithProject(db, testCaseId);
  if (requirement.projectId !== testCase.projectId) throw notFound('Requirement');
  await db.transaction(async (tx) => {
    await assertProjectWritable(tx, testCase.projectId);
    await lockTestCase(tx, testCaseId);
    await deleteRequirementLink(tx, requirementId, testCaseId);
  });
}

export async function copyTestCase(db: Db, testCaseId: string, input: CopyTestCaseInput) {
  const source = await testCaseWithProject(db, testCaseId);
  if (source.archivedAt) throw ruleViolation('Archived test cases cannot be copied');
  return db.transaction(async (tx) => {
    await assertProjectWritable(tx, source.projectId);
    await lockTestCase(tx, testCaseId);
    const suffix = ' (copy)';
    const title = `${source.title.slice(0, TITLE_MAX - suffix.length).trimEnd()}${suffix}`;
    const key = await nextKey(tx, source.projectId, 'test_case');
    const copied = await insertTestCase(tx, {
      projectId: source.projectId,
      key,
      title,
      preconditions: source.preconditions,
      priority: source.priority,
      copiedFromId: source.id,
      archivedAt: null,
    });
    const sourceSteps = await listSteps(tx, source.id);
    for (const step of sourceSteps) {
      await insertStep(tx, {
        testCaseId: copied.id,
        position: step.position,
        action: step.action,
        expectedResult: step.expectedResult,
      });
    }
    let actualRequirementIds: string[] = [];
    if (input.includeLinks) {
      const currentRequirements = await linkedRequirements(tx, source.id);
      actualRequirementIds = currentRequirements
        .filter((requirement) => !requirement.archivedAt)
        .map((requirement) => requirement.id);
      await insertRequirementLinks(tx, source.projectId, copied.id, actualRequirementIds);
    }
    return { ...copied, requirementIds: actualRequirementIds };
  });
}
