import type { RequirementWithStatus } from '@ripple/shared';

// Text of the "complete sprint" confirmation (E14, warning shown only in the client). Owner: stream A.

const SUFFIX = ' A completed sprint can no longer be changed.';

/**
 * Built from the sprint's current requirement statuses. `undefined` means they could not be loaded:
 * the text then says so instead of assuming every requirement is verified. Archived requirements
 * stay in the list for history but do not count.
 */
export function completionWarning(requirements: readonly RequirementWithStatus[] | undefined): string {
  if (!requirements) {
    return `The current requirement statuses could not be loaded, so some requirements may not be verified.${SUFFIX}`;
  }
  const open = requirements.filter((r) => r.archivedAt === null);
  if (open.length === 0) return `This sprint has no requirements.${SUFFIX}`;
  const unverified = open.filter((r) => r.status !== 'verified').length;
  if (unverified === 0) {
    const all = open.length === 1 ? 'The requirement is verified.' : `All ${open.length} requirements are verified.`;
    return `${all}${SUFFIX}`;
  }
  const verb = unverified === 1 ? 'is' : 'are';
  return `${unverified} of ${open.length} requirements ${verb} not verified. You can still complete the sprint.${SUFFIX}`;
}
