import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { portfolioWorks, groups } from '../dist/catalogue.js';
import { recordings } from '../dist/motion-sources.js';
import { photos, albums } from '../dist/photos.js';
import { profile, recommendations, categories } from '../dist/content.js';
const root=fileURLToPath(new URL('../',import.meta.url));
let checked=0;
async function exists(relative){await fs.access(path.join(root,'dist',relative));checked++;}
const works=Object.values(portfolioWorks).flat();
assert.equal(works.length,33);
assert.equal(new Set(works.map(work => work.id)).size,works.length);
assert.equal(photos.length,18);
assert.equal(albums.photos.length,3);
assert.equal(albums.travel.length,11);
assert.deepEqual(albums.campus.map(photo=>photo.id),['field','disc-catch','disc-play','campus-football']);
assert.equal(portfolioWorks.comic.length,6);
assert.ok(!works.some(work=>['comic-agent-eyes','comic-harness'].includes(work.id)));
assert.equal(categories.length,7);
assert.ok(!categories.some(category=>category.id==='photography'));
const counts = Object.fromEntries(Object.entries(groups).map(([category, labels]) => [
  category, Object.fromEntries(Object.entries(labels).map(([id, label]) =>
    [label, portfolioWorks[category].filter(work => work.group === id).length])),
]));
assert.deepEqual(counts, { web:{趣味交互:7,信息服务:1}, article:{旅途:4,影评:2,生活:2} });
assert.deepEqual(['web','workflow','video','plugin'].map(id=>portfolioWorks[id].length),[8,2,5,2]);
for (const category of categories) await exists('media/categories/' + category.id + '.png');
for (const width of [480,840,1440]) await exists('media/about-mountain-' + width + '.webp');
const interactive = portfolioWorks.web.filter(work => work.group === 'interactive');
assert.deepEqual(Object.keys(recordings).sort(), [...interactive, ...portfolioWorks.video].map(work => work.id).sort());
for (const work of [...interactive, ...portfolioWorks.video]) {
  const recording = recordings[work.id];
  assert.ok(recording.width > 0 && recording.height > 0);
  assert.notEqual(recording.clip, work.src);
  await exists(recording.clip);
  for (const [, poster] of recording.variants) await exists(poster);
  if (work.group === 'interactive') { assert.notEqual(recording.demo, recording.clip); await exists(recording.demo); }
}
for (const work of works) {
  if (work.cover || work.images) await exists('media/works/' + work.id + '.webp');
  for (const file of [work.cover, work.preview, work.src, work.videoCover, ...(work.images || [])].filter(Boolean)) await exists(file);
  if (work.url && !work.url.startsWith('https://')) throw new Error('Invalid project link');
}
for(const photo of photos) { await fs.access(fileURLToPath(photo.src)); await fs.access(fileURLToPath(photo.thumbnail)); checked += 2; }
for(const photo of albums.campus) { await fs.access(fileURLToPath(photo.enlarged)); checked++; }
await exists(profile.newsletterQR);
await exists(profile.resume);
await exists('media/resume-page1.webp');
for (const file of ['resume-preview.html','resume-preview.js','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.worker.min.mjs','vendor/pdfjs/LICENSE']) await exists(file);
await exists('media/vietnam-certificate.jpg');
await exists('media/chat-clove.png');
const html=await fs.readFile(path.join(root,'dist/index.html'),'utf8');
for(const match of html.matchAll(/(?:src|href)="(\/(?!\/)[^"#?]+)"/g))await exists(match[1]);
const manifest=JSON.parse(await fs.readFile(path.join(root,'research/materials-manifest.json'),'utf8'));
let unchanged = 0, identicalCopies = 0;
const adapted = ['static/floating-assistant.js', 'static/garlic-icon.js', 'static/chat-view.js'];
const hash = data => createHash('sha256').update(data).digest('hex');
assert.equal(hash(await fs.readFile(path.join(root,'dist',profile.resume))),'4595fc1dbb37ae838c754bd03dfaafb6a7ad8eeef015a9af69d12e1622618b4c');
for (const file of manifest.files) {
  const original = await fs.readFile(path.join(root, '../portfolio-qa-local', file.file));
  const copied = await fs.readFile(path.join(root, 'dist', file.file));
  if (hash(original) !== file.sha256) throw new Error('Source changed: ' + file.file);
  unchanged++;
  if (hash(copied) === file.sha256) identicalCopies++;
  else if (!adapted.includes(file.file)) throw new Error('Imported file changed: ' + file.file);
}
const result = { works: works.length, categories: categories.length, groups: counts, photos: photos.length, assetReferencesChecked: checked, sourceFilesUnchanged: unchanged, identicalCopies, adapted, contentGaps: { resumePDF: !profile.resume, recommendations: !recommendations.length } };
await fs.writeFile(path.join(root,'research/static-check.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
