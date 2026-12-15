import { defineConfig } from 'drizzle-kit';

// `npm run db:generate -- --name <short_name>` turns changes in src/db/schema/ into SQL migrations
// in ./drizzle. Run `npm run build:shared` first (the schema imports enum values from @ripple/shared).
// Generating needs no database. Migrations are applied by the app at startup (src/db/migrate.ts).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  strict: true,
  verbose: true,
});
