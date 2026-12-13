import { existsSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import express, { type Express } from 'express';

/**
 * Serves the built React app from the same process (one VibeHub service).
 * Hashed files under /assets are cached long-term; index.html is always revalidated.
 * Unknown non-API GET paths return index.html so client-side routes work on reload.
 * Returns false (and serves nothing) when no client build is present, e.g. in API-only dev.
 */
export function mountClient(app: Express, clientDistDir: string): boolean {
  const indexHtmlPath = join(clientDistDir, 'index.html');
  if (!existsSync(indexHtmlPath)) return false;
  // Read once at startup: the SPA fallback then does no file-system work per request
  // (CodeQL js/missing-rate-limiting). index.html only changes with a new image.
  const indexHtml = readFileSync(indexHtmlPath);

  app.use(
    express.static(clientDistDir, {
      index: false,
      setHeaders(res, filePath) {
        const immutable = filePath.includes(`${sep}assets${sep}`);
        res.setHeader('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );

  app.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(indexHtml);
  });
  return true;
}
