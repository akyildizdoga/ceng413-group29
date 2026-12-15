import { describe, expect, it } from 'vitest';
import type { RequirementStatus, RunOutcome, RunState, StepOutcome, TestStatus } from '../contracts/enums.js';
import {
  deriveRequirementStatus,
  deriveRunOutcome,
  deriveSprintProgress,
  deriveTestStatus,
  sameSteps,
  type RunForStatus,
  type StepText,
} from './derive.js';

const P = 'passed' as const;
const F = 'failed' as const;

describe('deriveRunOutcome', () => {
  it.each<[string, RunState, (StepOutcome | null)[], RunOutcome]>([
    ['aborted run stays aborted, even with a failed step', 'aborted', [F, null], 'aborted'],
    ['aborted run with all steps passed', 'aborted', [P, P], 'aborted'],
    ['any failed step fails a finished run [I]', 'completed', [P, F, P], 'failed'],
    ['a failed step fails a run that is still in progress', 'in_progress', [P, F, null], 'failed'],
    ['all steps passed and completed -> passed [I]', 'completed', [P, P, P], 'passed'],
    ['all recorded steps passed but run not completed', 'in_progress', [P, P], 'in_progress'],
    ['nothing recorded yet', 'in_progress', [null, null], 'in_progress'],
    ['some steps not recorded yet', 'in_progress', [P, null], 'in_progress'],
    ['completed with an unrecorded step is not a pass', 'completed', [P, null], 'in_progress'],
    ['completed with no steps is not a pass', 'completed', [], 'in_progress'],
  ])('%s', (_name, state, outcomes, expected) => {
    expect(deriveRunOutcome(state, outcomes)).toBe(expected);
  });
});

const STEPS: StepText[] = [
  { action: 'Open login page', expectedResult: 'Form shown' },
  { action: 'Submit valid credentials', expectedResult: 'Dashboard shown' },
];

describe('sameSteps', () => {
  it.each<[string, StepText[], boolean]>([
    ['identical', STEPS.map((s) => ({ ...s })), true],
    ['step added', [...STEPS, { action: 'Log out', expectedResult: 'Login page' }], false],
    ['step removed', [STEPS[0]!], false],
    ['action edited', [STEPS[0]!, { ...STEPS[1]!, action: 'Submit wrong password' }], false],
    ['expected result edited', [STEPS[0]!, { ...STEPS[1]!, expectedResult: 'Error shown' }], false],
    ['steps reordered', [STEPS[1]!, STEPS[0]!], false],
    ['all steps deleted', [], false],
  ])('%s', (_name, current, expected) => {
    expect(sameSteps(STEPS, current)).toBe(expected);
  });
});

describe('deriveTestStatus', () => {
  const run = (startedAt: string, outcome: RunOutcome, steps: StepText[] = STEPS): RunForStatus => ({
    startedAt,
    outcome,
    steps,
  });

  it.each<[string, RunForStatus[], TestStatus]>([
    ['no runs -> not run', [], 'not_run'],
    ['only aborted runs -> not run [P E5]', [run('2026-12-01T10:00:00Z', 'aborted')], 'not_run'],
    ['single passed run', [run('2026-12-01T10:00:00Z', 'passed')], 'passed'],
    ['single failed run', [run('2026-12-01T10:00:00Z', 'failed')], 'failed'],
    ['run in progress', [run('2026-12-01T10:00:00Z', 'in_progress')], 'in_progress'],
    [
      'latest run decides: failed then passed -> passed [P E3]',
      [run('2026-12-01T10:00:00Z', 'failed'), run('2026-12-02T10:00:00Z', 'passed')],
      'passed',
    ],
    [
      'latest run decides: passed then failed -> failed',
      [run('2026-12-01T10:00:00Z', 'passed'), run('2026-12-02T10:00:00Z', 'failed')],
      'failed',
    ],
    [
      'input order does not matter',
      [run('2026-12-02T10:00:00Z', 'failed'), run('2026-12-01T10:00:00Z', 'passed')],
      'failed',
    ],
    [
      'a newer aborted run is ignored; the previous run applies [P E5]',
      [run('2026-12-01T10:00:00Z', 'passed'), run('2026-12-02T10:00:00Z', 'aborted')],
      'passed',
    ],
    [
      're-test under way after a pass -> in progress [P E4]',
      [run('2026-12-01T10:00:00Z', 'passed'), run('2026-12-02T10:00:00Z', 'in_progress')],
      'in_progress',
    ],
  ])('%s (steps unchanged)', (_name, runs, expected) => {
    expect(deriveTestStatus(runs, STEPS)).toBe(expected);
  });

  // E6: the latest run counts only if it ran exactly the test's current steps.
  const added = [...STEPS, { action: 'Log out', expectedResult: 'Login page' }];
  const edited = [STEPS[0]!, { ...STEPS[1]!, expectedResult: 'Welcome banner shown' }];
  it.each<[string, RunForStatus[], StepText[], TestStatus]>([
    ['passed, then a step is added -> not run', [run('2026-12-01T10:00:00Z', 'passed')], added, 'not_run'],
    ['passed, then a step is edited -> not run', [run('2026-12-01T10:00:00Z', 'passed')], edited, 'not_run'],
    ['passed, then a step is removed -> not run', [run('2026-12-01T10:00:00Z', 'passed')], [STEPS[0]!], 'not_run'],
    [
      'passed, then steps reordered -> not run',
      [run('2026-12-01T10:00:00Z', 'passed')],
      [STEPS[1]!, STEPS[0]!],
      'not_run',
    ],
    ['failed, then a step is edited -> not run', [run('2026-12-01T10:00:00Z', 'failed')], edited, 'not_run'],
    ['in progress on old steps -> not run', [run('2026-12-01T10:00:00Z', 'in_progress')], added, 'not_run'],
    [
      're-run on the new steps decides again',
      [run('2026-12-01T10:00:00Z', 'passed'), run('2026-12-02T10:00:00Z', 'passed', added)],
      added,
      'passed',
    ],
    [
      'only the latest run is compared, not older ones',
      [run('2026-12-01T10:00:00Z', 'failed', edited), run('2026-12-02T10:00:00Z', 'passed')],
      STEPS,
      'passed',
    ],
    [
      'a newer aborted run on the new steps does not count',
      [run('2026-12-01T10:00:00Z', 'passed'), run('2026-12-02T10:00:00Z', 'aborted', added)],
      added,
      'not_run',
    ],
    [
      'undoing the edit restores the result',
      [run('2026-12-01T10:00:00Z', 'passed')],
      STEPS.map((s) => ({ ...s })),
      'passed',
    ],
  ])('%s', (_name, runs, current, expected) => {
    expect(deriveTestStatus(runs, current)).toBe(expected);
  });

  it('accepts Date objects as well as ISO strings', () => {
    expect(
      deriveTestStatus(
        [
          { startedAt: new Date('2026-12-01T10:00:00Z'), outcome: 'failed', steps: STEPS },
          { startedAt: '2026-12-01T11:00:00Z', outcome: 'passed', steps: STEPS },
        ],
        STEPS,
      ),
    ).toBe('passed');
  });
});

describe('deriveRequirementStatus', () => {
  it.each<[string, TestStatus[], RequirementStatus]>([
    ['no linked tests -> No Tests, never Verified [P E1]', [], 'no_tests'],
    ['all linked tests pass -> Verified [I]', ['passed', 'passed'], 'verified'],
    ['single passing test -> Verified', ['passed'], 'verified'],
    ['any linked test fails -> Failed [I]', ['passed', 'failed'], 'failed'],
    ['failed wins over not run', ['not_run', 'failed'], 'failed'],
    ['failed wins over in progress', ['in_progress', 'failed'], 'failed'],
    ['some not run, none failed -> Waiting for Tests [I]', ['passed', 'not_run'], 'waiting'],
    ['nothing run yet -> Waiting for Tests', ['not_run', 'not_run'], 'waiting'],
    ['a run in progress counts as waiting [P Q10]', ['passed', 'in_progress'], 'waiting'],
  ])('%s', (_name, statuses, expected) => {
    expect(deriveRequirementStatus(statuses)).toBe(expected);
  });
});

describe('deriveSprintProgress', () => {
  it('empty sprint', () => {
    expect(deriveSprintProgress([])).toEqual({
      total: 0,
      counts: { no_tests: 0, waiting: 0, failed: 0, verified: 0 },
      verifiedPercent: 0,
      health: 'empty',
    });
  });

  it.each<[string, RequirementStatus[], string, number]>([
    ['all verified', ['verified', 'verified'], 'all_verified', 100],
    ['any failed -> at risk', ['verified', 'failed', 'waiting'], 'at_risk', 33],
    ['mixed without failures -> in progress', ['verified', 'waiting', 'no_tests'], 'in_progress', 33],
    ['nothing verified yet', ['waiting', 'no_tests'], 'in_progress', 0],
    ['percent rounds down', ['verified', 'verified', 'waiting'], 'in_progress', 66],
  ])('%s', (_name, statuses, health, percent) => {
    const result = deriveSprintProgress(statuses);
    expect(result.health).toBe(health);
    expect(result.verifiedPercent).toBe(percent);
    expect(result.total).toBe(statuses.length);
  });

  it('counts each status', () => {
    expect(deriveSprintProgress(['verified', 'failed', 'failed', 'no_tests']).counts).toEqual({
      no_tests: 1,
      waiting: 0,
      failed: 2,
      verified: 1,
    });
  });
});

describe('end-to-end derivation chain (step results -> run -> test -> requirement -> sprint)', () => {
  it('one failing step turns the sprint at risk; a passing re-run makes it all verified', () => {
    const first = deriveRunOutcome('completed', [P, F]);
    const reRun = deriveRunOutcome('completed', [P, P]);
    const otherTest = deriveRunOutcome('completed', [P]);

    const at = (startedAt: string, outcome: RunOutcome) => ({ startedAt, outcome, steps: STEPS });
    const failingStatus = deriveRequirementStatus([
      deriveTestStatus([at('2026-12-01T10:00:00Z', first)], STEPS),
      deriveTestStatus([at('2026-12-01T10:00:00Z', otherTest)], STEPS),
    ]);
    expect(failingStatus).toBe('failed');
    expect(deriveSprintProgress([failingStatus]).health).toBe('at_risk');

    const fixedStatus = deriveRequirementStatus([
      deriveTestStatus([at('2026-12-01T10:00:00Z', first), at('2026-12-02T10:00:00Z', reRun)], STEPS),
      deriveTestStatus([at('2026-12-01T10:00:00Z', otherTest)], STEPS),
    ]);
    expect(fixedStatus).toBe('verified');
    expect(deriveSprintProgress([fixedStatus]).health).toBe('all_verified');
  });

  it('adding a step to a passed test: Verified -> Waiting, sprint all verified -> in progress', () => {
    const runs = [{ startedAt: '2026-12-01T10:00:00Z', outcome: 'passed' as const, steps: STEPS }];
    const other = deriveTestStatus(runs, STEPS);

    const before = deriveRequirementStatus([deriveTestStatus(runs, STEPS), other]);
    expect(before).toBe('verified');
    expect(deriveSprintProgress([before])).toMatchObject({ health: 'all_verified', verifiedPercent: 100 });

    const withNewStep = [...STEPS, { action: 'Log out', expectedResult: 'Login page' }];
    const after = deriveRequirementStatus([deriveTestStatus(runs, withNewStep), other]);
    expect(after).toBe('waiting');
    expect(deriveSprintProgress([after])).toMatchObject({ health: 'in_progress', verifiedPercent: 0 });
  });
});
