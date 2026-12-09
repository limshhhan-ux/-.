// The grid owns the only automatic players. Detail videos use native controls.
export function mountWorkMotion(pane, listIsOpen, phone, reducedMotion) {
  const playing = new Map();
  const failed = new WeakSet();
  const lastTurn = new WeakMap();
  const reducedData = matchMedia('(prefers-reduced-data: reduce)');
  const connection = navigator.connection;
  let holders = [], hovered = null, turn = 0, frame = 0, scrollTimer = 0;
  let pageAway = false, autoplayBlocked = false;

  function allowed() {
    return listIsOpen() && !document.hidden && !pageAway && !autoplayBlocked
      && !reducedMotion.matches && !reducedData.matches && !connection?.saveData;
  }
  function release(holder) {
    const video = playing.get(holder);
    if (!video) return;
    playing.delete(holder);
    video.onerror = video.onseeked = video.ontimeupdate = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  }
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(scrollTimer);
    frame = scrollTimer = 0;
    for (const holder of playing.keys()) release(holder);
  }
  function start(holder) {
    const video = document.createElement('video');
    video.muted = video.defaultMuted = video.playsInline = video.loop = true;
    video.preload = 'auto';
    video.disablePictureInPicture = true;
    video.tabIndex = -1;
    video.setAttribute('aria-hidden', 'true');
    playing.set(holder, video);
    const current = () => playing.get(holder) === video;
    function fail(error) {
      if (!current()) return;
      if (error?.name === 'NotAllowedError') autoplayBlocked = true;
      failed.add(holder);
      release(holder);
      sync();
    }
    function reveal() {
      if (current() && allowed() && video.readyState >= 2) video.dataset.frameReady = 'true';
    }
    video.onerror = fail;
    // Native looping seeks to the beginning. Equally visible cards get a turn
    // after a complete loop without interrupting a hovered or focused card.
    video.onseeked = () => {
      if (current() && video.currentTime < 0.5) {
        lastTurn.set(holder, ++turn);
        sync();
      }
    };
    holder.append(video);
    video.src = holder.dataset.motionClip;
    video.play().then(() => {
      if (!current()) return;
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(reveal);
      else {
        video.ontimeupdate = () => {
          if (video.currentTime > 0) {
            video.ontimeupdate = null;
            requestAnimationFrame(reveal);
          }
        };
      }
    }).catch(fail);
  }
  function reconcile() {
    frame = 0;
    if (!allowed()) { stop(); return; }
    const paneBox = pane.getBoundingClientRect();
    const left = Math.max(0, paneBox.left), right = Math.min(innerWidth, paneBox.right);
    const top = Math.max(0, paneBox.top), bottom = Math.min(innerHeight, paneBox.bottom);
    const focused = document.activeElement?.closest('.work-card:focus-visible');
    const visible = [];
    for (const holder of holders) {
      if (failed.has(holder) || holder.querySelector('img').dataset.imageState !== 'ready') continue;
      const box = holder.getBoundingClientRect();
      const width = Math.min(right, box.right) - Math.max(left, box.left);
      const height = Math.min(bottom, box.bottom) - Math.max(top, box.top);
      if (width <= 0 || height <= 0) continue;
      const ratio = width * height / (Math.min(right-left, box.width) * Math.min(bottom-top, box.height));
      const interactive = holder.closest('.work-group[data-group="interactive"]');
      if (ratio < (interactive ? 0.05 : 0.35)) continue;
      visible.push({ holder, priority: Number(hovered === holder || focused === holder.parentElement),
        band: Math.round(ratio * 10), turn: lastTurn.get(holder) || 0,
        distance: Math.abs(box.top + box.bottom - top - bottom) });
    }
    visible.sort((a, b) => b.priority - a.priority || b.band - a.band || a.turn - b.turn || a.distance - b.distance);
    const interactive = pane.querySelector('.work-group[data-group="interactive"]');
    const candidates = interactive ? visible : visible.slice(0, phone.matches ? 1 : 2);
    const wanted = new Set(candidates.map(item => item.holder));
    for (const holder of playing.keys()) if (!wanted.has(holder)) release(holder);
    if (!scrollTimer) for (const holder of wanted) if (!playing.has(holder)) start(holder);
  }
  function sync() {
    if (!allowed()) { stop(); return; }
    if (!frame) frame = requestAnimationFrame(reconcile);
  }
  function setGrid() {
    stop();
    hovered = null;
    holders = [...pane.querySelectorAll('[data-motion-clip]')];
    sync();
  }

  function pointer(event) {
    if (event.pointerType === 'touch') return;
    const element = event.type === 'pointerout' ? event.relatedTarget : event.target;
    const next = element?.closest?.('.work-card')?.querySelector('[data-motion-clip]') || null;
    if (next !== hovered) { hovered = next; sync(); }
  }
  pane.addEventListener('pointerover', pointer);
  pane.addEventListener('pointerout', pointer);
  for (const type of ['focusin', 'focusout', 'previewposterready']) pane.addEventListener(type, sync);
  pane.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { scrollTimer = 0; sync(); }, 120);
    sync();
  }, { passive: true });
  new ResizeObserver(sync).observe(pane);
  for (const setting of [phone, reducedMotion, reducedData, connection]) setting?.addEventListener?.('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { pageAway = true; stop(); });
  window.addEventListener('pageshow', () => { pageAway = false; sync(); });
  return { setGrid, sync };
}
