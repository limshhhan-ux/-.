import { photos as travelPhotos } from './static/intro/photos.js';

const portraits = [
  { id: 'portrait-window', file: '07-portrait-window.jpg', alt: '黑白肖像 · 窗边', width: 1216, height: 810 },
  { id: 'portrait-raised-arm', file: '08-portrait-raised-arm.jpg', alt: '黑白肖像 · 举起手臂', width: 1216, height: 812 },
  { id: 'portrait-motion', file: '09-portrait-motion.jpg', alt: '黑白肖像 · 动态', width: 1216, height: 810 },
].map(photo => ({ ...photo, src: new URL('./media/' + photo.file, import.meta.url).href }));

const withThumbnail = photo => ({ ...photo, alt: photo.alt ?? photo.caption, thumbnail: new URL('./media/photos/' + photo.id + '.webp', import.meta.url).href });
function campusPhoto(file, alt, width, height) {
  const id = file.slice(3, -4);
  return withThumbnail({id, alt, width, height,
    src: new URL('./media/photography/' + file, import.meta.url).href,
    enlarged: new URL('./media/previews/' + id + '-view.webp', import.meta.url).href,
  });
}
export const albums = {
  photos: portraits.map(withThumbnail),
  travel: travelPhotos.map(withThumbnail),
  campus: [
    campusPhoto('08-field.jpg', '场上队员伸手示意', 1620, 1080),
    campusPhoto('09-disc-catch.jpg', '红背心队员跃起接飞盘', 1620, 1080),
    campusPhoto('10-disc-play.jpg', '前景队员望向正在争盘的人群', 1080, 810),
    campusPhoto('03-campus-football.jpg', '阳光照在球场上，一名红衣球员抬脚踢球', 1440, 1080),
  ],
};
export const photos = Object.values(albums).flat();

export function arrangeGallery(grid) {
  let previousWidth = 0;
  function layout() {
    const width = grid.clientWidth;
    if (!width || width === previousWidth) return;
    previousWidth = width;
    const style = getComputedStyle(grid);
    const columns = Number(style.getPropertyValue('--photo-columns')) || 1;
    const gap = parseFloat(style.getPropertyValue('--gallery-gap')) || 12;
    const tileWidth = (width - gap * (columns - 1)) / columns;
    grid.style.setProperty('--tile-width', tileWidth + 'px');
    grid.dataset.packed = 'true';
    const heights = Array(columns).fill(0);
    const tiles = Array.from(grid.children);
    // Measure the caption as well as the image; long place names may wrap.
    const sizes = tiles.map(tile => tile.offsetHeight);
    tiles.forEach((tile, index) => {
      const column = heights.indexOf(Math.min(...heights));
      tile.style.left = (tileWidth + gap) * column + 'px';
      tile.style.top = heights[column] + 'px';
      heights[column] += sizes[index] + gap;
    });
    grid.style.height = Math.max(0, Math.max(...heights) - gap) + 'px';
  }
  const observer = new ResizeObserver(layout);
  observer.observe(grid);
  document.fonts?.ready.then(() => { previousWidth = 0; layout(); });
  layout();
}
