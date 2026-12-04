/**
 * DEMO FIXTURE — intentionally vulnerable code for the L04 lab.
 * Used to check that the DevDigest "Security Reviewer" agent (run through
 * devdigest-mcp) finds real issues. Not imported anywhere. DO NOT MERGE.
 */
import { exec } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';

export async function securityDemoRoutes(app: FastifyInstance, db: { query: (sql: string) => Promise<unknown> }) {
  // SQL injection: user input concatenated into SQL.
  app.get('/demo/users', async (req) => {
    const { name } = req.query as { name: string };
    return db.query(`SELECT * FROM users WHERE name = '${name}'`);
  });

  // SSRF: server fetches any URL the caller passes, including internal hosts.
  app.get('/demo/preview', async (req) => {
    const { url } = req.query as { url: string };
    const res = await fetch(url);
    return res.text();
  });

  // Command injection: user input passed to a shell.
  app.post('/demo/ping', async (req) => {
    const { host } = req.body as { host: string };
    return new Promise((resolve) => exec(`ping -c 1 ${host}`, (_e, out) => resolve(out)));
  });

  // Path traversal: "../" in the file name escapes the uploads folder.
  app.get('/demo/files', async (req) => {
    const { file } = req.query as { file: string };
    return readFile(join('/srv/uploads', file), 'utf8');
  });
}
