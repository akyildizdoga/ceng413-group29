import type { RequirementStatus, TestStatus } from '@ripple/shared';
import type { DbOrTx } from '../../db/client.js';

// Owner: stream D. STUB from the F-02 scaffold: the signatures are final, the bodies are not.
// Other streams (e.g. the sprint board) call these now and get real statuses once D replaces the
// bodies (milestone D1). Statuses are derived on read with shared/src/status/derive.ts, never stored.

/** Status of each given test case (FR-20). Every requested id is a key of the result. */
export async function getTestStatuses(_db: DbOrTx, testCaseIds: readonly string[]): Promise<Map<string, TestStatus>> {
  return new Map(testCaseIds.map((id) => [id, 'not_run']));
}

/** Status of each given requirement (FR-21). Every requested id is a key of the result. */
export async function getRequirementStatuses(
  _db: DbOrTx,
  requirementIds: readonly string[],
): Promise<Map<string, RequirementStatus>> {
  return new Map(requirementIds.map((id) => [id, 'no_tests']));
}
