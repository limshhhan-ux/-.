import test from 'node:test';
import assert from 'node:assert/strict';
import { createPagesHandler } from '../cloudflare/worker.js';

test('Pages serves native video seeking from an origin that only serves full files', async t => {
  const original = globalThis.FixedLengthStream;
  globalThis.FixedLengthStream = class extends TransformStream {
    constructor(length) {
      let received = 0;
      super({
        transform(bytes, controller) { received += bytes.byteLength; controller.enqueue(bytes); },
        flush() { assert.equal(received, length); },
      });
    }
  };
  t.after(() => {
    if (original) globalThis.FixedLengthStream = original;
    else delete globalThis.FixedLengthStream;
  });
  const body = '0123456789';
  const url = 'https://portfolio.example/film.mp4';
  const pages = createPagesHandler({'/film.mp4':body.length});
  const assets = {
    async fetch(request) {
      assert.equal(request.headers.get('Range'), null);
      if (request.headers.get('if-none-match') === '"v1"') return new Response(null, {status:304});
      let at = 0;
      const source = new ReadableStream({pull(controller) {
        if (at === body.length) { controller.close(); return; }
        controller.enqueue(new TextEncoder().encode(body.slice(at, at + 2)));
        at += 2;
      }});
      return new Response(request.method === 'HEAD' ? null : source, {headers:{'Content-Type':'video/mp4', ETag:'"v1"'}});
    },
  };
  const pending = [];
  const request = (headers, method='GET') => pages.fetch(new Request(url,{method,headers}),{ASSETS:assets},{waitUntil:p=>pending.push(p)});
  for (const [range, start, end] of [['bytes=0-1',0,1],['bytes=3-7',3,7],['bytes=-3',7,9],['bytes=0-',0,9],['bytes=6-99',6,9]]) {
    const res = await request({Range:range});
    assert.equal(res.status,206);
    assert.equal(res.headers.get('Content-Range'),`bytes ${start}-${end}/10`);
    assert.equal(await res.text(), body.slice(start,end+1));
  }
  for (const value of ['bytes=20-', 'bytes=-0', 'bytes=8-2']) {
    const res = await request({Range:value});
    assert.equal(res.status,416);assert.equal(res.headers.get('Content-Range'),'bytes */10');
  }
  const stale = await request({Range:'bytes=2-3','If-Range':'"old"'});
  assert.equal(stale.status,200);assert.equal(await stale.text(),body);
  assert.equal((await request({'If-None-Match':'"v1"'})).status,304);
  assert.equal((await request({},'HEAD')).headers.get('Accept-Ranges'),'bytes');
  assert.equal((await request({},'POST')).status,405);
  await Promise.all(pending);
});
