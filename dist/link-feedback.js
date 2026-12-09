const selector = [
  '.inline-link', '.note-project', '.text-button', '.back-button', '.article-link',
  '.campus-source', '.campus-gallery-link', '[data-certificate]', '.resume-original',
  '.chat-markdown a[href]', '.detail-scroll video a[href]',
].join(',');

export function rememberTextLinks() {
  const storageKey = 'suan-followed-links';
  let followed = new Set();
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(storageKey));
    if (Array.isArray(saved)) followed = new Set(saved);
  } catch { /* The current page still remembers links when session storage is unavailable. */ }

  function destination(link) {
    if (link.href) return link.href;
    if (link.dataset.open) return 'app:' + link.dataset.open;
    if (link.dataset.work) return 'work:' + link.dataset.work;
    if (link.hasAttribute('data-back-campus')) return 'section:campus';
    if (link.hasAttribute('data-back-works')) return 'app:works';
  }
  function styleLink(link) {
    link.classList.add('text-link');
    link.classList.toggle('was-followed', followed.has(destination(link)));
  }
  function register(root) {
    if (root.matches?.(selector)) styleLink(root);
    root.querySelectorAll(selector).forEach(styleLink);
  }
  register(document);
  // Work details and streamed Markdown insert new links into the same document.
  new window.MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) if (node.nodeType === 1) register(node);
    }
  }).observe(document.body, {childList:true, subtree:true});

  function follow(event) {
    if (event.type === 'auxclick' && event.button !== 1) return;
    const link = event.target.closest?.(selector);
    if (!link) return;
    const key = destination(link);
    if (!key || followed.has(key)) return;
    followed.add(key);
    document.querySelectorAll(selector).forEach(styleLink);
    try { window.sessionStorage.setItem(storageKey, JSON.stringify([...followed])); } catch {}
  }
  document.addEventListener('click', follow, true);
  document.addEventListener('auxclick', follow, true);
}
