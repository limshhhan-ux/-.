import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { profile, categories, experienceGroups, recommendations } from '../dist/content.js';
import { portfolioWorks } from '../dist/catalogue.js';
import { portfolioWorks as importedWorks } from '../dist/static/works-data.js';
import { recordings } from '../dist/motion-sources.js';
import { workPreviews, certificate } from '../dist/preview-sources.js';
import { garlicArt } from '../dist/garlic-sources.js';
import { photos } from '../dist/photos.js';

const site = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(site, 'dist');
const releases = path.join(site, 'research', 'cloudflare-pages');
await fs.mkdir(releases, {recursive:true});
const release = await fs.mkdtemp(path.join(releases, 'release-'));
const output = path.join(release, 'public');
const files = new Set([
  'index.html', 'favicon.svg', 'style.css', 'desktop.css', 'chat.css',
  'app.js', 'catalogue.js', 'contact.js', 'content.js', 'icons.js', 'link-feedback.js',
  'preview-images.js', 'preview-sources.js', 'motion-sources.js', 'work-motion.js',
  'garlic-art.js', 'garlic-sources.js', 'recommendation-thread.js',
  'photos.js', 'window-motion.js', 'window-state.js', 'resume-preview.html', 'resume-preview.js',
  'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs', 'vendor/pdfjs/LICENSE',
  'static/works-data.js', 'static/intro/photos.js', 'static/intro/assets/suan-garlic.png',
  'static/chat-store.js', 'static/chat-stream.js', 'static/chat-view.js',
  'static/chat-markdown.js', 'static/chat-markdown.css', 'static/floating-assistant.js',
  'static/floating.css', 'static/garlic-icon.js', 'static/assets/bubble-glass-source.png',
  'static/vendor/marked.esm.js', 'static/vendor/purify.es.mjs', 'static/vendor/marked-LICENSE.txt',
  'static/vendor/dompurify-LICENSE.txt', 'static/vendor/dompurify-LICENSE-MPL.txt',
  'media/fonts/bodoni-moda.woff2', 'media/fonts/signature-ming.woff2',
  'media/fonts/Bodoni-license.txt', 'media/fonts/Ming-license.txt', 'media/fonts/NOTICE.txt',
  'media/shuhan-portrait.jpg', 'media/escalator.png', 'media/resume-page1.webp', 'media/chat-clove.png',
  'media/about-mountain-480.webp', 'media/about-mountain-840.webp', 'media/about-mountain-1440.webp',
]);
const addURL = url => files.add(url.replace(/^\//, ''));
addURL(profile.newsletterQR);
addURL(profile.resume);
for (const group of experienceGroups) for (const entry of group.entries) if (entry.certificate) addURL(entry.certificate);
for (const person of recommendations) if (person.avatar) addURL(person.avatar);
for (const art of Object.values(garlicArt)) addURL(art.src);
for (const [, url] of certificate.variants) addURL(url);
for (const {id} of categories) {
  if (id === 'photography') continue;
  files.add('media/categories/' + id + '.png');
  for (const work of portfolioWorks[id]) {
    if (work.cover || work.images?.length) files.add('media/works/' + work.id + '.webp');
    for (const url of [work.cover, work.videoCover, work.src, ...(work.images || [])].filter(Boolean)) addURL(url);
    for (const [, url] of workPreviews[work.id]?.variants || []) addURL(url);
    const recording = recordings[work.id];
    if (recording) {
      for (const url of [recording.clip, recording.poster, recording.demo].filter(Boolean)) addURL(url);
      for (const [, url] of recording.variants) addURL(url);
    }
  }
}
for (const photo of photos) {
  for (const url of [photo.src, photo.thumbnail, photo.enlarged].filter(Boolean)) files.add(path.relative(dist, fileURLToPath(url)).split(path.sep).join('/'));
}

// The earlier site's preview clips are unused. Current recordings come from motion-sources.js.
const publicWorks = JSON.stringify(importedWorks, (key, value) => key === 'preview' ? undefined : value, 2);
const videoSizes = {};
for (const name of files) {
  if (name.endsWith('.mp4')) videoSizes['/' + name] = (await fs.stat(path.join(dist,name))).size;
}
const worker = await fs.readFile(path.join(site, 'cloudflare', 'worker.js'), 'utf8');
const generated = new Map([
  ['static/works-data.js', 'export const portfolioWorks = ' + publicWorks + ';\n'],
  ['_worker.js', worker + '\nexport default createPagesHandler(' + JSON.stringify(videoSizes) + ');\n'],
  ['_routes.json', JSON.stringify({version:1, include:['/api/status','/api/chat', ...Object.keys(videoSizes)], exclude:[]})],
  ['_headers', '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n'],
  ['404.html', '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>404</title><p>文件不存在。</p><a href="/">返回作品集</a></html>'],
]);

const manifest = [];
const secret = /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|cf[aut]t_[A-Za-z0-9_-]{24,}|AKIA[A-Z0-9]{16})\b/;
for (const name of [...new Set([...files, ...generated.keys()])].sort()) {
  if (path.isAbsolute(name) || name.split(/[\\/]/).some(part => !part || part.startsWith('.'))) throw Error('Invalid release path: ' + name);
  let data;
  if (generated.has(name)) data = Buffer.from(generated.get(name));
  else {
    const source = await fs.realpath(path.join(dist, name));
    if (!source.startsWith(dist + path.sep)) throw Error('Asset outside dist: ' + name);
    data = await fs.readFile(source);
  }
  if (data.length > 25 * 1024 * 1024) throw Error('Asset exceeds the Pages limit: ' + name);
  if (secret.test(data.toString('latin1'))) throw Error('Credential signature in release file: ' + name);
  const target = path.join(output, name);
  await fs.mkdir(path.dirname(target), {recursive:true});
  await fs.writeFile(target, data, {flag:'wx'});
  manifest.push({name, size:data.length, sha256:createHash('sha256').update(data).digest('hex')});
}
// Only public/ goes to Wrangler. The audit and local configuration stay outside it.
await fs.writeFile(path.join(release, 'manifest.json'), JSON.stringify(manifest, null, 2));
await fs.writeFile(path.join(release, 'wrangler.jsonc'), JSON.stringify({
  name:'suan-desktop', pages_build_output_dir:'./public', compatibility_date:'2026-12-01',
}, null, 2));
console.log(JSON.stringify({
  release, files:manifest.length, bytes:manifest.reduce((n, file) => n + file.size, 0),
  videos:manifest.filter(file => file.name.endsWith('.mp4')).map(file => file.name),
}, null, 2));
