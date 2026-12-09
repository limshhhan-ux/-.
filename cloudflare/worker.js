// The existing portfolio API owns the model credentials and conversation logic.
const upstream = 'https://suan-portfolio-ai.vercel.app';
const routes = new Map([['/api/status', 'GET'], ['/api/chat', 'POST']]);
const maxChatBytes = 512_000;
const error = (status, detail, headers = {}) => Response.json({detail}, {
  status, headers: {'Cache-Control':'no-store', ...headers},
});

async function readChat(request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return error(415, '请发送 JSON。');
  }
  if (Number(request.headers.get('content-length')) > maxChatBytes) {
    return error(413, '对话过长，请开始新对话。');
  }
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > maxChatBytes) return error(413, '对话过长，请开始新对话。');
    body += decoder.decode(chunk, {stream:true});
  }
  body += decoder.decode();
  try { JSON.parse(body); } catch { return error(400, '无效 JSON。'); }
  return body;
}

async function portfolioApi(request, url, method) {
  if (request.method !== method) return error(405, '此接口不支持当前请求方式。', {Allow:method});
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return error(403, '请求来源不匹配。');

  const timeout = AbortSignal.timeout(55_000);
  try {
    const headers = {Accept: method === 'POST' ? 'text/event-stream' : 'application/json'};
    let body;
    if (method === 'POST') {
      body = await readChat(request);
      if (body instanceof Response) return body;
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetch(upstream + url.pathname, {
      method, body, headers, redirect:'manual',
      signal:AbortSignal.any([request.signal, timeout]),
    });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      return error(502, '暂时连不上小蒜瓣，请稍后重试。');
    }
    return new Response(response.body, {
      status:response.status,
      headers:{'Content-Type':response.headers.get('content-type') || 'application/json', 'Cache-Control':'no-store, no-transform'},
    });
  } catch {
    if (request.signal.aborted) return error(499, '请求已停止。');
    return error(timeout.aborted ? 504 : 502, '暂时连不上小蒜瓣，请稍后重试。');
  }
}

// Pages' static origin always returns complete files. Serve the single byte ranges used
// by native video controls, including the initial open-ended request and Safari's probe.
function byteRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match) return null; // Ignore other units and multi-range requests.
  const [, first, last] = match;
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(size - 1, Number(last)) : size - 1;
  return {start, end};
}

async function copyRange(body, writable, start, end) {
  const reader = body.getReader();
  const writer = writable.getWriter();
  let offset = 0;
  try {
    while (offset <= end) {
      const chunk = await reader.read();
      if (chunk.done) throw Error('Incomplete video asset');
      const bytes = chunk.value;
      const from = Math.max(0, start - offset);
      const to = Math.min(bytes.byteLength, end + 1 - offset);
      if (from < to) await writer.write(bytes.subarray(from, to));
      offset += bytes.byteLength;
    }
    await writer.close();
  } catch (err) {
    await writer.abort(err).catch(() => {});
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
    writer.releaseLock();
  }
}

async function serveVideo(request, env, context, size) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return error(405, '此接口不支持当前请求方式。', {Allow:'GET, HEAD'});
  const assetHeaders = new Headers(request.headers);
  assetHeaders.delete('Range');
  assetHeaders.delete('If-Range');
  assetHeaders.set('Accept-Encoding', 'identity');
  const asset = await env.ASSETS.fetch(new Request(request.url, {method:request.method, headers:assetHeaders}));
  if (asset.status !== 200) return asset;
  const headers = new Headers(asset.headers);
  headers.set('Accept-Ranges','bytes');
  const value = request.headers.get('Range');
  const validator = request.headers.get('If-Range');
  const matches = !validator || (validator === headers.get('ETag') && !validator.startsWith('W/')) || validator === headers.get('Last-Modified');
  const range = value && matches && request.method === 'GET' ? byteRange(value, size) : null;
  if (!range) return new Response(asset.body, {headers});
  const {start,end} = range;
  if (start > end || start >= size) {
    await asset.body?.cancel();
    return new Response(null, {status:416, headers:{'Accept-Ranges':'bytes', 'Content-Range':'bytes */'+size}});
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  const length = end - start + 1;
  headers.set('Content-Length', String(length));
  const stream = new FixedLengthStream(length);
  context.waitUntil(start === 0 && length === size
    ? asset.body.pipeTo(stream.writable).catch(() => {})
    : copyRange(asset.body, stream.writable, start, end));
  return new Response(stream.readable, {status:206, headers});
}

export function createPagesHandler(videoSizes) {
  return {
    fetch(request, env, context) {
      const url = new URL(request.url);
      const method = routes.get(url.pathname);
      if (method) return portfolioApi(request, url, method);
      if (Object.hasOwn(videoSizes,url.pathname)) return serveVideo(request, env, context, videoSizes[url.pathname]);
      return env.ASSETS.fetch(request);
    },
  };
}
