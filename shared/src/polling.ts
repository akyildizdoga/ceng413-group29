/**
 * Automatic status refresh (FR-21 - FR-23: statuses update immediately).
 * Screens that show statuses re-fetch on this interval while visible, and immediately after
 * the user's own changes. Server-Sent Events are optional and not planned yet (docs/MODULES.md).
 */
export const STATUS_POLL_INTERVAL_MS = 5_000;
