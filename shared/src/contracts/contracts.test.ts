import { describe, expect, it } from 'vitest';
import {
  createProjectSchema,
  createSprintSchema,
  createTestCaseSchema,
  recordStepResultSchema,
  reorderSchema,
  requirementFilterSchema,
  startRunSchema,
  updateEpicSchema,
  updateProjectSchema,
  updateSprintSchema,
} from './index.js';

const ID_A = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const ID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

describe('project contracts', () => {
  it.each([
    ['RIP', 'RIP'],
    ['rip', 'RIP'],
    [' ab1 ', 'AB1'],
    ['ABCDEFGHIJ', 'ABCDEFGHIJ'],
  ])('accepts key %j as %j', (key, expected) => {
    expect(createProjectSchema.parse({ key, name: 'Ripple' }).key).toBe(expected);
  });

  it.each(['R', '1AB', 'AB-C', 'ABCDEFGHIJK', ''])('rejects key %j', (key) => {
    expect(createProjectSchema.safeParse({ key, name: 'Ripple' }).success).toBe(false);
  });

  it('defaults the description and trims the name', () => {
    expect(createProjectSchema.parse({ key: 'RIP', name: '  Ripple  ' })).toEqual({
      key: 'RIP',
      name: 'Ripple',
      description: '',
    });
  });

  it('never lets an update change the project key (Q8)', () => {
    expect(updateProjectSchema.safeParse({ key: 'NEW', name: 'x' }).success).toBe(false);
  });

  it('rejects an empty update and blank names', () => {
    expect(updateProjectSchema.safeParse({}).success).toBe(false);
    expect(updateProjectSchema.safeParse({ name: '   ' }).success).toBe(false);
  });
});

describe('epic contracts', () => {
  it('rejects unknown priorities and unknown fields', () => {
    expect(updateEpicSchema.safeParse({ priority: 'urgent' }).success).toBe(false);
    expect(updateEpicSchema.safeParse({ position: 3 }).success).toBe(false);
  });
});

describe('requirement filter (FR-07)', () => {
  it('parses query-string values', () => {
    expect(requirementFilterSchema.parse({ status: 'waiting', includeArchived: 'true' })).toEqual({
      status: 'waiting',
      includeArchived: true,
    });
  });

  it('defaults includeArchived to false and rejects unknown statuses', () => {
    expect(requirementFilterSchema.parse({}).includeArchived).toBe(false);
    expect(requirementFilterSchema.safeParse({ status: 'done' }).success).toBe(false);
  });
});

describe('test case contracts', () => {
  it('defaults links to none and rejects duplicate links', () => {
    expect(createTestCaseSchema.parse({ title: 'Login works' }).requirementIds).toEqual([]);
    expect(createTestCaseSchema.safeParse({ title: 'x', requirementIds: [ID_A, ID_A] }).success).toBe(false);
  });
});

describe('reorder body', () => {
  it('needs distinct ids', () => {
    expect(reorderSchema.safeParse({ ids: [ID_A, ID_B] }).success).toBe(true);
    expect(reorderSchema.safeParse({ ids: [ID_A, ID_A] }).success).toBe(false);
    expect(reorderSchema.safeParse({ ids: [] }).success).toBe(false);
  });
});

describe('sprint contracts', () => {
  it('accepts a sprint whose end date is on or after its start date', () => {
    expect(createSprintSchema.safeParse({ name: 'S1', startDate: '2026-12-15', endDate: '2026-12-15' }).success).toBe(
      true,
    );
  });

  it('rejects an end date before the start date', () => {
    expect(createSprintSchema.safeParse({ name: 'S1', startDate: '2026-12-15', endDate: '2026-12-14' }).success).toBe(
      false,
    );
    expect(updateSprintSchema.safeParse({ startDate: '2026-12-20', endDate: '2026-12-01' }).success).toBe(false);
  });

  it('does not allow the state to be changed through an update', () => {
    expect(updateSprintSchema.safeParse({ state: 'active' }).success).toBe(false);
  });
});

describe('run contracts', () => {
  it('needs the name of whoever runs the test (Q2)', () => {
    expect(startRunSchema.safeParse({}).success).toBe(false);
    expect(startRunSchema.parse({ executedBy: 'QA 1' })).toEqual({ executedBy: 'QA 1', notes: '' });
  });

  it.each([
    [{ outcome: 'passed', recordedBy: 'QA 1' }, true],
    [{ outcome: 'failed', recordedBy: 'QA 1', actualResult: 'Error 500 shown' }, true],
    [{ outcome: 'failed', recordedBy: 'QA 1' }, false],
    [{ outcome: 'failed', recordedBy: 'QA 1', actualResult: '   ' }, false],
    [{ outcome: 'blocked', recordedBy: 'QA 1' }, false],
    [{ outcome: 'passed' }, false],
  ])('step result %j valid=%s (failed step needs an actual result)', (input, valid) => {
    expect(recordStepResultSchema.safeParse(input).success).toBe(valid);
  });
});
