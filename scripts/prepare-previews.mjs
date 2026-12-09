import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { portfolioWorks } from '../dist/catalogue.js';
import { photos, albums } from '../dist/photos.js';

const require = createRequire(import.meta.url);
const sharp = require(require.resolve('sharp', {paths: [process.env.SUAN_NODE_MODULES, process.cwd()].filter(Boolean)}));
const dist = fileURLToPath(new URL('../dist/',import.meta.url));
const directory = path.join(dist,'media','previews');
await fs.mkdir(directory,{recursive:true});
const publicPath = name => '/media/previews/' + name;
async function tiny(source, width) {
  const bytes = await sharp(source).rotate().resize({width,withoutEnlargement:true}).webp({quality:44,alphaQuality:70}).toBuffer();
  return 'data:image/webp;base64,' + bytes.toString('base64');
}
const workPreviews = {};
for (const works of Object.values(portfolioWorks)) {
  for (const work of works) {
    const original = work.cover || work.images?.[0];
    if (!original) continue;
    const source = path.join(dist,original);
    const thumb = '/media/works/'+work.id+'.webp';
    const {width: mid} = await sharp(path.join(dist,thumb)).metadata();
    const {width, height} = await sharp(source).metadata();
    const max = Math.min(width,1080,Math.round(1440*width/height));
    const variants = [[mid,thumb]];
    const widths = [mid>450 ? 320 : 0,max>mid*1.1 ? max : 0].filter(Boolean);
    for (const candidate of widths) {
      const name = work.id+'-'+candidate+'.webp';
      await sharp(source).rotate().resize({width:candidate,withoutEnlargement:true}).webp({quality:76,effort:5}).toFile(path.join(directory,name));
      variants.push([candidate,publicPath(name)]);
    }
    workPreviews[work.id] = {width,height,variants:variants.sort((a,b)=>a[0]-b[0])};
  }
}
const photoBases = {};
for (const photo of albums.campus) {
  const image = sharp(fileURLToPath(photo.src)).rotate();
  await image.clone().resize({width:680,withoutEnlargement:true}).webp({quality:78}).toFile(fileURLToPath(photo.thumbnail));
  await image.clone().resize({width:1200,withoutEnlargement:true}).webp({quality:83}).toFile(fileURLToPath(photo.enlarged));
}
for (const photo of photos) photoBases[photo.id] = await tiny(fileURLToPath(photo.thumbnail),38);
const doc = path.join(dist,'media/vietnam-certificate.jpg');
const certificate = {base:await tiny(doc,80),variants:[]};
for (const width of [720,1200,1560]) {
  const name = 'vietnam-certificate-'+width+'.webp';
  await sharp(doc).resize(width).webp({quality:85,effort:5}).toFile(path.join(directory,name));
  certificate.variants.push([width,publicPath(name)]);
}
const garlicArt = {};
for (const [key,original,width] of [
  ['avatar','static/intro/assets/suan-garlic.png',160],
  ['clove','media/chat-clove.png',208],
]) {
  const source = path.join(dist, original);
  const name = 'garlic-'+key+'.webp';
  await sharp(source).resize(width).webp({quality:84,alphaQuality:90,effort:5}).toFile(path.join(directory,name));
  garlicArt[key] = {tiny:await tiny(source,38),src:publicPath(name)};
}
const portraits = fileURLToPath(new URL('../../个人网站网页-第七轮素材/推荐人头像原件/',import.meta.url));
await sharp(path.join(portraits,'03-yuan-xin.jpg')).rotate().resize(128,128,{fit:'cover'})
  .webp({quality:84}).toFile(path.join(directory,'yuan-xin.webp'));
for (const [file,values] of [['preview-sources.js',{workPreviews,photoBases,certificate}],['garlic-sources.js',{garlicArt}]]) {
  const exports = Object.entries(values).map(([name,data])=>'export const '+name+' = '+JSON.stringify(data,null,2)+';');
  await fs.writeFile(path.join(dist,file),'// Generated from the local originals by scripts/prepare-previews.mjs.\n'+exports.join('\n')+'\n');
}
