import { garlicArt } from './garlic-sources.js';

// The inline layer is always paintable, including during an aborted request.
// The detailed layer is revealed only after its own image load completes.
export function loadGarlicArt(root = document) {
  for (const el of root.querySelectorAll('[data-garlic-detail]')) {
    if (el.dataset.artState === 'loading' || el.dataset.artState === 'ready') continue;
    const retry = el.dataset.artState === 'error';
    const url = garlicArt[el.dataset.garlicDetail].src + (retry ? '?retry='+Date.now() : '');
    el.dataset.artState = 'loading';
    el.addEventListener('load',()=>{el.dataset.artState='ready';},{once:true});
    el.addEventListener('error',()=>{el.dataset.artState='error';},{once:true});
    el.setAttribute(el.localName === 'image' ? 'href' : 'src',url);
  }
}
export { garlicArt };
