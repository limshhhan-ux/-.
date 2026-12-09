const seen = new Set();
async function visit(url) {
  if (seen.has(url)) return;
  seen.add(url);
  const response = await fetch(url);
  const source = await response.text();
  console.log(response.status, response.headers.get('content-type'), new URL(url).pathname, source.length);
  if (response.status !== 200 || !response.headers.get('content-type')?.includes('javascript')) throw new Error(url);
  for (const match of source.matchAll(/(?:import|export)\s+(?:[^;]*?\sfrom\s*)?['"]([^'"]+)['"]/g)) {
    if (!match[1].startsWith('.') && !match[1].startsWith('/')) continue;
    await visit(new URL(match[1], url).href);
  }
}
await visit('http://127.0.0.1:8787/app.js');
