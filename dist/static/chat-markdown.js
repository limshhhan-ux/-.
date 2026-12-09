import { Marked } from './vendor/marked.esm.js';
import DOMPurify from './vendor/purify.es.mjs';

const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

// 只创建一个解析器。HTML 原文显示为文字，Markdown 图片仅显示说明，不发出图片请求。
const parser = new Marked({
  async: false,
  gfm: true,
  breaks: true,
  renderer: {
    html({ text }) { return escapeHTML(text); },
    image({ text }) { return escapeHTML(text); },
  },
});
const allowedTags = [
  'p', 'br', 'strong', 'em', 'del', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
  'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
];

// 两个聊天视图会依次显示同一片段，仅缓存最后一份净化结果，避免流式前缀无限累积。
// 每个视图得到独立克隆，光标等界面节点不会混入缓存或另一处聊天。
let cachedSource = null;
let cachedFragment = null;

function createFragment(source) {
  try {
    if (!DOMPurify.isSupported) throw new Error('HTML sanitizer unavailable');
    const html = parser.parse(source);
    const fragment = DOMPurify.sanitize(html, {
      RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS: allowedTags,
      ALLOWED_ATTR: ['href', 'title', 'start'],
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
      SANITIZE_NAMED_PROPS: true,
    });
    for (const anchor of fragment.querySelectorAll('a[href]')) {
      try {
        const address = new URL(anchor.getAttribute('href'), window.location.href);
        if (!['https:', 'http:', 'mailto:'].includes(address.protocol)) throw new Error('不支持的链接协议');
        anchor.setAttribute('href', address.href);
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener noreferrer');
      } catch { anchor.removeAttribute('href'); }
    }
    return fragment;
  } catch {
    // 解析失败也能继续聊天；降级为纯文本，绝不把未净化内容直接写入 innerHTML。
    const fragment = document.createDocumentFragment();
    const paragraph = document.createElement('p');
    paragraph.textContent = source;
    fragment.append(paragraph);
    return fragment;
  }
}

function getFragment(source) {
  if (source !== cachedSource) {
    cachedFragment = createFragment(source);
    cachedSource = source;
  }
  return cachedFragment;
}

/** 仅负责助手回复的显示；调用方不能将生成的 HTML 写回消息历史。 */
export function renderAssistantMarkdown(container, source) {
  container.replaceChildren(getFragment(source).cloneNode(true));
}

/** 读屏播报使用同一份已净化内容，避免朗读 Markdown 的加粗符号。 */
export function assistantPlainText(source) {
  return getFragment(source).textContent.trim();
}
