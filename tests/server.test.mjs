import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server.mjs';

test('the complete browser module graph is served with executable JavaScript MIME types', async () => {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const visited = new Set();
  async function visit(url) {
    if (visited.has(url)) return;
    visited.add(url);
    const response = await fetch(url);
    assert.equal(response.status, 200, url);
    assert.match(response.headers.get('content-type') || '', /(?:text|application)\/javascript/, url);
    const source = await response.text();
    for (const match of source.matchAll(/(?:import|export)\s+(?:[^;]*?\sfrom\s*)?['"]([^'"]+)['"]/g)) {
      if (match[1].startsWith('.') || match[1].startsWith('/')) await visit(new URL(match[1], url).href);
    }
  }
  try {
    await visit(`${origin}/app.js`);
    assert.ok(visited.has(`${origin}/static/vendor/purify.es.mjs`));
    assert.ok(visited.size >= 14);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
