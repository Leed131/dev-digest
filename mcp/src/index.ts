#!/usr/bin/env node
/**
 * devdigest-mcp entry point — stdio transport.
 *
 * stdout carries the MCP protocol, so NOTHING else may be printed there:
 * diagnostics go to stderr only.
 *
 * Env:
 *   DEVDIGEST_API_URL            DevDigest API base (default http://localhost:3001)
 *   DEVDIGEST_MCP_ALLOW_REMOTE   "1" to allow a non-localhost API host
 *   DEVDIGEST_MCP_POLL_MS        poll period while a review runs (default 3000)
 */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { DevDigestApi } from './api-client.js';
import { createServer, SERVER_NAME, SERVER_VERSION } from './server.js';

async function main(): Promise<void> {
  const api = new DevDigestApi({
    baseUrl: process.env.DEVDIGEST_API_URL ?? 'http://localhost:3001',
    allowRemote: process.env.DEVDIGEST_MCP_ALLOW_REMOTE === '1',
  });
  const pollMs = Number(process.env.DEVDIGEST_MCP_POLL_MS);
  const server = createServer({ api, ...(pollMs > 0 ? { pollIntervalMs: pollMs } : {}) });
  await server.connect(new StdioServerTransport());
  process.stderr.write(`${SERVER_NAME} ${SERVER_VERSION} ready (API ${api.baseUrl})\n`);
}

main().catch((err) => {
  process.stderr.write(`${SERVER_NAME} failed to start: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
