import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const url = 'http://127.0.0.1:8787/';
const research = path.join(projectRoot, 'research');

async function isReady() {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(1500) });
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return false;
    throw new Error('无法检查本地服务，请稍后重试。', { cause: error });
  }
  if (!response.ok || !(await response.text()).includes('<title>Suan 的桌面 · 个人作品集</title>')) {
    throw new Error('8787 端口正在响应其他内容，未启动新的服务。');
  }
  return true;
}

async function startServer() {
  fs.mkdirSync(research, { recursive: true });
  const output = fs.openSync(path.join(research, 'server.log'), 'a');
  const errors = fs.openSync(path.join(research, 'server-error.log'), 'a');
  try {
    const child = spawn(process.execPath, ['server.mjs'], {
      cwd: projectRoot,
      env: { ...process.env, PORT: '8787' },
      detached: true,
      windowsHide: true,
      stdio: ['ignore', output, errors],
    });
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', reject);
    });
    fs.writeFileSync(path.join(research, 'server.pid'), String(child.pid));
    child.unref();
  } finally {
    fs.closeSync(output);
    fs.closeSync(errors);
  }
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (await isReady()) return;
    await delay(250);
  }
  throw new Error('启动未完成，请查看 research/server-error.log。');
}

try {
  const wasRunning = await isReady();
  if (!wasRunning) await startServer();
  const module = await fetch(new URL('static/vendor/purify.es.mjs', url), { signal: AbortSignal.timeout(3000) });
  await module.arrayBuffer();
  if (!module.ok || !module.headers.get('content-type')?.includes('javascript')) {
    throw new Error('页面脚本加载异常，请查看本地服务配置。');
  }
  console.log(`${wasRunning ? '网页已在运行' : '网页已启动'}：${url}`);
  if (!process.argv.includes('--no-open')) {
    // The machine's default browser can select IE mode for loopback addresses.
    // Prefer the installed Edge, which can run this site's ES Modules.
    const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]
      .filter(Boolean)
      .map(directory => path.join(directory, 'Microsoft/Edge/Application/msedge.exe'))
      .find(file => fs.existsSync(file));
    const browser = spawn(edge || 'rundll32.exe', edge ? [url] : ['url.dll,FileProtocolHandler', url], {
      detached: true, windowsHide: true, stdio: 'ignore',
    });
    await new Promise((resolve, reject) => {
      browser.once('spawn', resolve);
      browser.once('error', reject);
    });
    browser.unref();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
