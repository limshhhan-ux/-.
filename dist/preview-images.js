import { workPreviews } from './preview-sources.js';
import { recordings } from './motion-sources.js';

export function sources(variants, suffix = '') {
  return variants.map(([width,url])=>url+suffix+' '+width+'w').join(', ');
}

// One observer per independently scrolling pane. Hidden windows never pick an
// image candidate from a zero-width card or start an entire gallery download.
const panes = new WeakMap();
const selector = 'img[data-gallery-src], img[data-work-preview]';
function requestImage(img, priority, retry = false) {
  const card = img.dataset.workPreview;
  if ((card || img.dataset.srcset) && img.clientWidth) img.sizes = img.clientWidth+'px';
  if (img.dataset.imageState && !retry) return;
  const suffix = retry ? '?retry='+Date.now() : '';
  const frame = img.parentElement;
  img.fetchPriority = priority;
  img.dataset.imageState = 'loading';
  delete frame.dataset.imageError;
  const ready = () => {
    if (!img.naturalWidth) return;
    img.dataset.imageState = 'ready';
    delete frame.dataset.imageError;
    if (frame.dataset.motionClip) img.dispatchEvent(new Event('previewposterready', {bubbles:true}));
  };
  img.onload = () => img.decode ? img.decode().then(ready,ready) : ready();
  img.onerror = () => {
    img.dataset.imageState = 'error';
    frame.dataset.imageError = 'true';
  };
  if (card) {
    const {variants} = recordings[card] || workPreviews[card];
    img.srcset = sources(variants,suffix);
    img.src = variants[0][1]+suffix;
  } else {
    if (img.dataset.srcset) img.srcset = img.dataset.srcset;
    img.src = img.dataset.gallerySrc+suffix;
  }
}

export function refreshPreviews(pane, target = null) {
  if (!pane || !pane.clientWidth || pane.closest('[hidden]')) return;
  let observer = panes.get(pane);
  if (!observer) {
    observer = typeof window.IntersectionObserver === 'function' ? new window.IntersectionObserver(entries=>{
      for (const entry of entries) {
        if (!entry.isIntersecting || !entry.target.isConnected || !pane.clientWidth) continue;
        requestImage(entry.target,'auto');
        observer.unobserve(entry.target);
      }
    },{root:pane,rootMargin:'220px 0px'}) : null;
    panes.set(pane,observer);
  }
  observer?.disconnect();
  const view = pane.getBoundingClientRect();
  const first = target?.querySelector(selector)?.getBoundingClientRect();
  for (const img of pane.querySelectorAll(selector)) {
    const box = img.getBoundingClientRect();
    const visible = box.width && box.bottom > view.top && box.top < view.bottom;
    const leading = first && target.contains(img) && Math.abs(box.top-first.top)<3;
    if (visible || leading || !observer) requestImage(img,(visible || leading) ? 'high':'auto');
    else if (!img.dataset.imageState) observer.observe(img);
  }
}

export function observePane(pane) {
  new ResizeObserver(()=>refreshPreviews(pane)).observe(pane);
  pane.addEventListener('click',event=>{
    const img = event.target.closest('button')?.querySelector('img[data-image-state="error"]');
    if (!img) return;
    if (img.parentElement.dataset.motionClip) { requestImage(img,'high',true); return; }
    event.preventDefault();
    event.stopPropagation();
    requestImage(img,'high',true);
  });
}
