// Drizzle table definitions, one file per area (see docs/MODULES.md for owners).
// After changing a table: `npm run db:generate -- --name <short_name>` creates the SQL migration
// in server/drizzle. One schema change per pull request; never edit a generated migration.
export * from './common.js';
export * from './projects.js';
export * from './planning.js';
export * from './test-design.js';
export * from './sprints.js';
export * from './runs.js';
