import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { createLocalChat } from './local-chat/service.mjs';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const port = Number(process.env.PORT || 8787);
const routes = new Map([['/api/status', 'GET'], ['/api/chat', 'POST']]);
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.mp4':'video/mp4', '.pdf':'application/pdf', '.woff2':'font/woff2', '.ico':'image/x-icon' };
const fail = (res, status, detail) => { if (!res.headersSent) { res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' }); res.end(JSON.stringify({ detail })); } else res.destroy(); };

export function createServer() {
  const chat = createLocalChat();
  const server = http.createServer(async (req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { return fail(res, 400, '无效地址。'); }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (routes.has(pathname)) {
      if (req.method !== routes.get(pathname)) { res.setHeader('Allow', routes.get(pathname)); return fail(res, 405, '此接口不支持当前请求方式。'); }
      if (req.headers.origin && ![`http://localhost:${port}`, `http://127.0.0.1:${port}`].includes(req.headers.origin)) return fail(res, 403, '请求来源不匹配。');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 55_000);
      res.on('close', () => controller.abort());
      try {
        let body;
        if (req.method === 'POST') {
          if (!(req.headers['content-type'] || '').includes('application/json')) return fail(res, 415, '请发送 JSON。');
          let bytes = 0;
          const chunks = [];
          for await (const chunk of req) {
            bytes += chunk.length;
            if (bytes > 512_000) return fail(res, 413, '对话过长，请开始新对话。');
            chunks.push(chunk);
          }
          body = Buffer.concat(chunks);
          try { JSON.parse(body); } catch { return fail(res, 400, '无效 JSON。'); }
        }
        const upstream = await chat.connect();
        const response = await fetch(`${upstream}${pathname}`, { method:req.method, body, headers:{ 'Content-Type':'application/json', Accept:req.method === 'POST' ? 'text/event-stream' : 'application/json' }, signal:controller.signal, redirect:'error' });
        res.writeHead(response.status, { 'Content-Type':response.headers.get('content-type') || 'application/json', 'Cache-Control':'no-store, no-transform' });
        res.flushHeaders();
        if (response.body) await pipeline(Readable.fromWeb(response.body), res);
        else res.end();
      } catch {
        if (!res.destroyed) fail(res, controller.signal.aborted ? 504 : 502, '暂时连不上小蒜瓣，请稍后重试。');
      } finally { clearTimeout(timer); }
      return;
    }
    if (!['GET','HEAD'].includes(req.method)) return fail(res, 405, '不支持此请求方式。');
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (relative.split(/[\\/]/).some(part => part.startsWith('.'))) return fail(res, 404, '文件不存在。');
    const file = path.resolve(root, relative);
    if (!file.startsWith(root)) return fail(res, 403, '不可访问此目录。');
    let stat;
    try { stat = await fs.promises.stat(file); if (!stat.isFile()) throw new Error(); }
    catch { return fail(res, 404, '文件不存在。'); }
    const headers = { 'Content-Type':mime[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges':'bytes', 'Cache-Control':'no-cache' };
    let start = 0, end = stat.size - 1, status = 200;
    if (req.headers.range) {
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (!range || (!range[1] && !range[2])) { res.setHeader('Content-Range', `bytes */${stat.size}`); return fail(res, 416, '无效媒体范围。'); }
      if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); }
      else start = Math.max(0, stat.size - Number(range[2]));
      if (start > end || start >= stat.size) { res.setHeader('Content-Range', `bytes */${stat.size}`); return fail(res, 416, '无效媒体范围。'); }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers['Content-Length'] = String(Math.max(0, end - start + 1));
    res.writeHead(status, headers);
    if (req.method === 'HEAD' || !stat.size) return res.end();
    try { await pipeline(fs.createReadStream(file, { start, end }), res); } catch { res.destroy(); }
  });
  server.on('close',chat.close);
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createServer();
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`Suan Desktop · http://127.0.0.1:${port}`));
}
