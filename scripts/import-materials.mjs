import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const project = fileURLToPath(new URL('../', import.meta.url));
const source = path.resolve(project, '../portfolio-qa-local');
const target = path.join(project, 'dist/static');
const sha = data => createHash('sha256').update(data).digest('hex');
const files = ['works-data.js', 'chat-store.js', 'chat-stream.js', 'chat-view.js', 'chat-markdown.js', 'chat-markdown.css', 'floating-assistant.js', 'floating.css', 'garlic-icon.js', 'intro/photos.js'];
const folders = ['portfolio-assets', 'intro/assets', 'vendor'];
const artwork = ['bubble-glass-source.png', 'clove-smile-source.png'];
await fs.mkdir(target, { recursive: true });
const inventory = [];
async function copyFile(relative) {
  const data = await fs.readFile(path.join(source, 'static', relative));
  const dest = path.join(target, relative);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  // Keep the local assistant artwork, placement and Message suggestion behavior.
  if (['floating-assistant.js', 'garlic-icon.js', 'chat-view.js'].includes(relative)) await fs.access(dest);
  else await fs.writeFile(dest, data);
  inventory.push({ file: `static/${relative.replaceAll('\\', '/')}`, bytes: data.length, sha256: sha(data) });
}
async function copyTree(relative) {
  for (const entry of await fs.readdir(path.join(source, 'static', relative), { withFileTypes: true })) {
    const child = path.join(relative, entry.name);
    if (entry.isDirectory()) await copyTree(child);
    else if (entry.isFile()) await copyFile(child);
  }
}
for (const file of files) await copyFile(file);
for (const folder of folders) await copyTree(folder);
for (const file of artwork) await copyFile(`assets/${file}`);
await fs.mkdir(path.join(project, 'research'), { recursive: true });
await fs.writeFile(path.join(project, 'research/materials-manifest.json'), JSON.stringify({ source: 'portfolio-qa-local/static', files: inventory }, null, 2));
console.log(`Copied ${inventory.length} public files. No credentials, environment, or deployment configuration copied.`);
