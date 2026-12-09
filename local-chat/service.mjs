import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { authorFacts } from './profile.mjs';

// The model runtime runs in a separate local process. Only the two same-origin API
// routes use it. The browser never receives its configuration or model credential.
export function createLocalChat() {
  const windows = process.platform === 'win32';
  const python = process.env.SUAN_CHAT_PYTHON || fileURLToPath(new URL(
    windows ? '../../portfolio-qa-local/.venv/Scripts/python.exe' : '../../portfolio-qa-local/.venv/bin/python',
    import.meta.url));
  let current;
  let ready;
  function connect() {
    if (ready) return ready;
    const child = spawn(python,['-B','-u',fileURLToPath(new URL('./service.py',import.meta.url))],{
      windowsHide:true, stdio:['pipe','pipe','inherit'], env:{...process.env,PYTHONIOENCODING:'utf-8'},
    });
    current = child;
    ready = new Promise((resolve,reject)=>{
      const lines = createInterface({input:child.stdout});
      const timer = setTimeout(()=>{child.kill();reject(new Error('本地问答启动超时'));},15000);
      function disconnected() {
        clearTimeout(timer);
        lines.close();
        if (current===child) { current=undefined; ready=undefined; }
        reject(new Error('本地问答服务未启动'));
      }
      lines.once('line',line=>{
        const port=Number(line);
        if (!Number.isInteger(port) || port<1 || port>65535) { child.kill(); disconnected(); return; }
        clearTimeout(timer);
        resolve('http://127.0.0.1:'+port);
      });
      child.once('error',disconnected);
      child.once('exit',disconnected);
      child.stdin.on('error',disconnected);
      child.stdin.write(JSON.stringify(authorFacts)+'\n');
    });
    return ready;
  }
  return {connect,close(){current?.stdin.end();}};
}
