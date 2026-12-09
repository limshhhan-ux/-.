import { createThinkingAnimation } from './garlic-icon.js';
import { renderAssistantMarkdown } from './chat-markdown.js';

const cursorBlocks = new Set(['P', 'LI', 'UL', 'OL', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'CODE', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH']);
function placeCursor(content, cursor) {
  // 忽略粗体/链接等行内节点，光标跟在最后一个段落、列表项或代码块的正文后面。
  let host = content;
  while (host.lastElementChild && cursorBlocks.has(host.lastElementChild.tagName)) host = host.lastElementChild;
  if (cursor.parentNode !== host) host.append(cursor);
}

/**
 * 一个聊天视图只负责显示与输入。同一个 store 可以挂载到主页面和悬浮面板，
 * 视图不维护自己的 messages、会话 ID、请求或打字队列。
 */
export function mountChatView(root, store, questions) {
  const template = document.querySelector('#chat-view-template');
  root.append(template.content.cloneNode(true));
  const name = root.dataset.chatView;
  const input = root.querySelector('[data-chat-input]');
  const inputLabel = root.querySelector('[data-chat-input-label]');
  const form = root.querySelector('[data-chat-form]');
  const submit = root.querySelector('[data-chat-submit]');
  const scroller = root.querySelector('[data-chat-scroller]');
  const messages = root.querySelector('[data-chat-messages]');
  const note = root.querySelector('[data-chat-status]');
  const suggestions = root.querySelector('[data-chat-suggestions]');
  if (questions) {
    suggestions.replaceChildren(...questions.map(([label,question]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.chatPrompt = question;
      return button;
    }));
  }
  const rows = new Map();
  let following = true;
  let sessionId = null;
  let lastError = null;
  let composing = false;
  let compositionSession = null;

  input.id = `chat-input-${name}`;
  inputLabel.htmlFor = input.id;
  scroller.setAttribute('aria-label', `${name === 'main' ? '主页面' : '快捷聊天'}对话记录`);

  const greeting = document.createElement('article');
  greeting.className = 'message is-assistant chat-greeting';
  const greetingBody = document.createElement('div');
  greetingBody.className = 'message-text';
  const greetingTitle = document.createElement('p');
  greetingTitle.className = 'greeting-title';
  greetingTitle.textContent = '你好，我是小蒜瓣。';
  const greetingText = document.createElement('p');
  greetingText.textContent = '想了解大蒜的实习、技能或作品？可以直接问我。';
  greetingBody.append(greetingTitle, greetingText);
  greeting.append(greetingBody);
  messages.append(greeting);

  function resizeInput() {
    if (!root.getClientRects().length) return;
    input.style.height = 'auto';
    const height = input.scrollHeight + input.offsetHeight - input.clientHeight;
    input.style.height = `${Math.min(height, 118)}px`;
    input.style.overflowY = height > 118 ? 'auto' : 'hidden';
  }

  function createRow(item) {
    const element = document.createElement('article');
    element.className = `message is-${item.role}`;
    element.dataset.messageId = item.id;
    const label = document.createElement('div');
    label.className = 'message-label';
    label.textContent = item.role === 'user' ? '你' : '小蒜瓣';
    const body = document.createElement('div');
    body.className = 'message-text';
    const text = document.createTextNode('');
    const markdown = document.createElement('div');
    markdown.className = 'chat-markdown';
    const cursor = document.createElement('span');
    cursor.className = 'stream-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    const regenerate = document.createElement('button');
    regenerate.className = 'regenerate-button';
    regenerate.type = 'button';
    regenerate.hidden = true;
    const icon = document.createElement('span');
    icon.textContent = '↻';
    icon.setAttribute('aria-hidden', 'true');
    const caption = document.createElement('span');
    caption.textContent = '重新生成';
    regenerate.append(icon, caption);
    regenerate.addEventListener('click', () => {
      const current = store.getState();
      if (!current.busy && current.regenerateId === item.id) void store.regenerate();
    });
    element.append(label, body);
    if (item.role === 'assistant') element.append(regenerate);
    messages.append(element);
    return { element, body, text, markdown, cursor, regenerate, status: null, renderedSource: null };
  }

  function render(state) {
    const visible = root.getClientRects().length > 0;
    if (visible) following = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 40;
    if (sessionId !== state.sessionId) {
      sessionId = state.sessionId;
      following = true;
      composing = false;
      // 新对话必须清空两处输入，即使旧输入法组合尚未结束。
      if (input.value !== state.draft) { input.value = state.draft; resizeInput(); }
    }
    const ids = new Set(state.transcript.map((item) => item.id));
    for (const [id, row] of rows) {
      if (!ids.has(id)) { row.element.remove(); rows.delete(id); }
    }
    for (const item of state.transcript) {
      let row = rows.get(item.id);
      if (!row) { row = createRow(item); rows.set(item.id, row); }
      row.element.hidden = item.status === 'error' && !item.content;
      row.element.classList.toggle('is-pending', item.status === 'thinking');
      row.element.classList.toggle('is-streaming', item.status === 'streaming');
      row.element.classList.toggle('is-stopped', item.status === 'stopped');
      row.element.classList.toggle('is-interrupted', item.status === 'error');
      if (item.status === 'thinking' || item.status === 'streaming') row.element.setAttribute('aria-busy', 'true');
      else row.element.removeAttribute('aria-busy');

      // 只更新内容变化的气泡；草稿、状态和其他回复的更新不会重建旧内容或夺走输入焦点。
      if (item.status === 'thinking') {
        if (row.status !== 'thinking') {
          row.cursor.remove();
          row.renderedSource = null;
          row.body.replaceChildren(createThinkingAnimation());
        }
      } else if (item.role === 'assistant') {
        if (row.markdown.parentNode !== row.body) row.body.replaceChildren(row.markdown);
        if (row.renderedSource !== item.content) {
          renderAssistantMarkdown(row.markdown, item.content);
          row.renderedSource = item.content;
        }
        if (item.status === 'streaming') placeCursor(row.markdown, row.cursor);
        else row.cursor.remove();
      } else {
        // 访客消息继续作为纯文本显示，不能把输入中的 HTML 或 Markdown 当成页面代码。
        if (row.text.parentNode !== row.body) row.body.replaceChildren(row.text);
        if (row.text.data !== item.content) row.text.data = item.content;
      }
      row.status = item.status;
      row.regenerate.hidden = state.busy || state.regenerateId !== item.id;
    }

    // 共享草稿，但不重写正在中文输入法组合的输入框，也不无故重置光标。
    if (!composing && input.value !== state.draft) { input.value = state.draft; resizeInput(); }
    submit.type = state.busy ? 'button' : 'submit';
    submit.textContent = state.busy ? '停止' : '发送';
    submit.classList.toggle('is-stop', state.busy);
    submit.disabled = !state.busy && !state.draft.trim();
    suggestions.hidden = composing || state.busy || state.draft.length > 0 || (!questions && state.transcript.length > 0);
    for (const button of suggestions.querySelectorAll('button')) button.disabled = state.busy;

    const errorKey = `${state.error || ''}|${state.retryAvailable}`;
    if (lastError !== errorKey) {
      lastError = errorKey;
      note.replaceChildren();
      if (state.error) {
        const detail = document.createElement('span');
        detail.textContent = state.error;
        note.append(detail);
        if (state.retryAvailable) {
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'retry-button';
          retry.textContent = '重试';
          retry.addEventListener('click', () => { void store.retry(); });
          note.append(retry);
        }
      }
    }
    for (const button of note.querySelectorAll('button')) button.disabled = state.busy;
    if (visible && following) scroller.scrollTop = scroller.scrollHeight;
  }

  const unsubscribe = store.subscribe(render);
  input.addEventListener('compositionstart', () => {
    composing = true;
    compositionSession = store.getState().sessionId;
    suggestions.hidden = true;
  });
  input.addEventListener('compositionend', () => {
    composing = false;
    if (compositionSession === store.getState().sessionId) store.setDraft(input.value);
    else { input.value = store.getState().draft; resizeInput(); }
    compositionSession = null;
    render(store.getState());
  });
  input.addEventListener('input', () => { if (!composing) store.setDraft(input.value); resizeInput(); });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || composing || event.keyCode === 229) return;
    event.preventDefault();
    if (!store.getState().busy && input.value.trim()) form.requestSubmit();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!store.getState().busy && !composing) void store.send(input.value.trim());
  });
  submit.addEventListener('click', (event) => {
    if (store.getState().busy) { event.preventDefault(); store.stop(); }
  });
  suggestions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-chat-prompt]');
    const state = store.getState();
    if (button && !suggestions.hidden && !composing && !state.busy && !state.draft && !input.value) {
      void store.send(button.dataset.chatPrompt);
    }
  });
  scroller.addEventListener('scroll', () => {
    following = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 40;
  }, { passive: true });
  const onOpen = () => {
    resizeInput();
    if (following) scroller.scrollTop = scroller.scrollHeight;
  };
  const floating = root.closest('#floating-assistant');
  floating?.addEventListener('floating:open', onOpen);
  window.addEventListener('resize', resizeInput);
  return {
    focus() { input.focus({ preventScroll: true }); },
    destroy() { unsubscribe(); window.removeEventListener('resize', resizeInput); floating?.removeEventListener('floating:open', onOpen); },
  };
}
