import fs from 'node:fs/promises';
const origin='http://127.0.0.1:8787';
const report={};
for(const pathname of ['/','/app.js','/style.css','/api/status','/static/portfolio-assets/office.mp4']){
  const response=await fetch(origin+pathname,{method:pathname.endsWith('.mp4')?'HEAD':'GET',signal:AbortSignal.timeout(20_000)});
  report[pathname]={status:response.status,type:response.headers.get('content-type'),length:response.headers.get('content-length')};
  if(pathname.endsWith('status'))report[pathname].body=await response.json();else await response.body?.cancel();
  if(response.status!==200)throw new Error(`HTTP ${response.status}: ${pathname}`);
}
const range=await fetch(origin+'/static/portfolio-assets/office.mp4',{headers:{Range:'bytes=100-199'}});
report.mediaRange={status:range.status,bytes:(await range.arrayBuffer()).byteLength};
if(report.mediaRange.status!==206||report.mediaRange.bytes!==100)throw new Error('Video range request failed');
for(const pathname of ['/../server.mjs','/.env','/research/live-status.json']){
  const response=await fetch(origin+pathname);if(response.status===200)throw new Error(`Private file exposed: ${pathname}`);await response.body?.cancel();
}
const wrongMethod=await fetch(origin+'/api/chat');report.methodGuard=wrongMethod.status;await wrongMethod.body?.cancel();
if(wrongMethod.status!==405)throw new Error('Chat method guard failed');
if(process.argv.includes('--chat')){
  const response=await fetch(origin+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId:crypto.randomUUID(),messages:[{role:'user',content:'请用一句话介绍大蒜的作品集。'}]}),signal:AbortSignal.timeout(60_000)});
  const stream=await response.text();
  report.realChat={status:response.status,eventCount:(stream.match(/data:/g)||[]).length,hasDone:stream.includes('[DONE]'),hasText:stream.includes('"text"')};
  if(response.status!==200||!report.realChat.hasDone||!report.realChat.hasText)throw new Error(`Real chatbot check failed: ${response.status} ${stream.slice(0,250)}`);
}
await fs.writeFile(new URL('../research/http-check.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
