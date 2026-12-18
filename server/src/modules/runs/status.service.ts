import type { RequirementStatus, TestStatus } from '@ripple/shared';
import type { DbOrTx } from '../../db/client.js';
import {
  buildRequirementStatuses,
  buildTestStatuses,
  loadRequirementTestLinks,
  loadTestStatusRows,
} from './status.repository.js';

// Derived statuses for every stream (FR-20, FR-21). Owner: stream D.
// Other modules (requirements, test cases, the sprint board) call these two functions and never
// query runs for a status themselves (docs/MODULES.md). Statuses are derived on read with
// shared/src/status/derive.ts and never stored, so they are never out of date.
// Read-only: no locks, and they work on an archived project too (history stays visible).

/**
 * Status of each given test case (FR-20). Every requested id is a key of the result; an unknown id
 * or a test with no runs is Not Run. 3 queries however many ids (none for an empty list).
 */
export async function getTestStatuses(db: DbOrTx, testCaseIds: readonly string[]): Promise<Map<string, TestStatus>> {
  const ids = unique(testCaseIds);
  return buildTestStatuses(ids, await loadTestStatusRows(db, ids));
}

/**
 * Status of each given requirement (FR-21), from its current links to non-archived test cases (E10).
 * Every requested id is a key of the result; an unknown id or a requirement with no such link is
 * No Tests. 1 query for the links + 3 for the linked tests (only 1 when nothing is linked).
 */
export async function getRequirementStatuses(
  db: DbOrTx,
  requirementIds: readonly string[],
): Promise<Map<string, RequirementStatus>> {
  const ids = unique(requirementIds);
  const links = await loadRequirementTestLinks(db, ids);
  // A test linked to several requirements is loaded once (getTestStatuses removes duplicates).
  const testStatuses = await getTestStatuses(
    db,
    links.map((link) => link.testCaseId),
  );
  return buildRequirementStatuses(ids, links, testStatuses);
}

/** The ids without duplicates, in their first order. */
function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}
