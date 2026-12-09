import { streamChat } from "./chat-stream.js";

const MAX_CONTEXT_MESSAGES = 200;
const MAX_VISIBLE_MESSAGES = 200;

function createSessionId() {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// 唯一会话状态。视图只能订阅与发出动作，不再各自维护 messages / sessionId / 请求控制器。
export function createChatStore({ stream = streamChat } = {}) {
  const listeners = new Set();
  let sequence = 0;
  let active = null;
  let retryContext = null;
  let regenerateContext = null;
  const state = {
    sessionId: createSessionId(),
    messages: [],        // 发给模型的上下文，可能以一条 system 备录开头。
    transcript: [],      // 两个界面共享的可见记录；压缩备录不会显示在这里。
    draft: "",
    busy: false,
    error: "",
    retryAvailable: false,
    regenerateId: null,
    configured: true,
  };

  function notify() {
    state.busy = active !== null;
    for (const listener of listeners) listener(state);
  }

  function appendVisible(role, content, status) {
    const row = { id: `chat-${++sequence}`, role, content, status };
    state.transcript.push(row);
    if (state.transcript.length > MAX_VISIBLE_MESSAGES) {
      state.transcript.splice(0, state.transcript.length - MAX_VISIBLE_MESSAGES);
    }
    return row;
  }

  function isCurrent(request) {
    return active === request && state.sessionId === request.sessionId && !request.controller.signal.aborted;
  }

  function stopSchedule(request) {
    clearTimeout(request.timer);
    request.timer = null;
    globalThis.document?.removeEventListener("visibilitychange", request.onVisibility);
    // 停止或新对话时解除等待打字结束的 Promise，旧任务再由身份校验退出。
    request.resolveDrain?.();
    request.resolveDrain = null;
    request.queue.length = 0;
  }

  function paint(request, flush = false) {
    request.timer = null;
    if (!isCurrent(request)) return;
    const count = flush || globalThis.document?.hidden || request.reducedMotion.matches
      ? request.queue.length : Math.max(1, Math.ceil(request.queue.length / 16));
    request.row.content += request.queue.splice(0, count).join("");
    notify();
    if (request.queue.length) request.timer = setTimeout(() => paint(request), 20);
    else {
      request.resolveDrain?.();
      request.resolveDrain = null;
    }
  }

  function finalize(request, reply, status) {
    if (!isCurrent(request)) return false;
    stopSchedule(request);
    request.row.content = reply;
    request.row.status = status;
    if (!request.compressed) state.messages.push({ role: "user", content: request.question });
    state.messages.push({ role: "assistant", content: reply });
    regenerateContext = {
      question: request.question, userId: request.userId, assistantId: request.row.id, reply,
    };
    state.regenerateId = request.row.id;
    state.error = "";
    state.retryAvailable = false;
    retryContext = null;
    active = null;
    notify();
    return true;
  }

  function validQuestion(question) {
    if (!question || question.length > 1000) {
      state.error = "每次提问限 1 至 1000 字。";
      notify();
      return false;
    }
    if (state.messages.filter((entry) => entry.role !== "system").length + 1 > MAX_CONTEXT_MESSAGES) {
      state.error = "当前上下文已达到 200 条消息，请点击「新对话」后继续。";
      notify();
      return false;
    }
    return true;
  }

  async function run(question, reuse = null) {
    if (active || !validQuestion(question)) return false;
    state.error = "";
    state.retryAvailable = false;
    state.regenerateId = null;
    retryContext = null;
    regenerateContext = null;
    const user = reuse ? state.transcript.find((row) => row.id === reuse.userId)
      : appendVisible("user", question, "complete");
    let row = reuse && state.transcript.find((entry) => entry.id === reuse.assistantId);
    if (!row) row = appendVisible("assistant", "", "thinking");
    else { row.content = ""; row.status = "thinking"; }
    const controller = new AbortController();
    const request = {
      sessionId: state.sessionId, question, userId: user?.id || reuse?.userId, row, controller,
      receivedText: "", compressed: false, reader: null, timer: null, queue: [], resolveDrain: null,
      reducedMotion: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)") || { matches: false },
      onVisibility: null,
    };
    request.onVisibility = () => {
      if (globalThis.document?.hidden && isCurrent(request) && request.queue.length) {
        clearTimeout(request.timer);
        paint(request, true);
      }
    };
    globalThis.document?.addEventListener("visibilitychange", request.onVisibility);
    active = request;
    notify();

    try {
      const messages = [...state.messages, { role: "user", content: question }];
      const reply = await stream({
        sessionId: request.sessionId, messages, signal: controller.signal,
        onReader(reader) {
          if (isCurrent(request)) request.reader = reader;
          else if (reader) void reader.cancel().catch(() => {});
        },
        onText(text) {
          if (!text || !isCurrent(request)) return;
          request.receivedText += text;
          row.status = "streaming";
          request.queue.push(...Array.from(text));
          if (request.timer === null) paint(request);
        },
        onCompression(compact) {
          if (!isCurrent(request)) return;
          state.messages = compact;
          request.compressed = true;
          notify();
        },
      });
      if (!isCurrent(request)) return false;
      // 一个共享队列驱动两个视图；中途打开悬浮框也直接看到同一份显示进度。
      if (request.queue.length) await new Promise((resolve) => { request.resolveDrain = resolve; });
      return finalize(request, reply, "complete");
    } catch (error) {
      if (!isCurrent(request)) return false;
      stopSchedule(request);
      // 网络异常保留已收到的文字供查看，但不把未完成回答写入模型上下文。
      row.content = request.receivedText;
      row.status = "error";
      if (request.compressed) state.messages = state.messages.slice(0, -1);
      state.error = error?.message || "回复中断，请重试这条问题。";
      retryContext = { question, userId: request.userId, assistantId: row.id };
      state.retryAvailable = true;
      state.regenerateId = null;
      active = null;
      notify();
      return false;
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    setDraft(value) {
      state.draft = String(value).slice(0, 1000);
      notify();
    },
    send(question = state.draft) {
      if (active) return Promise.resolve(false);
      const text = String(question).trim();
      // 先校验再清草稿，达到上限或输入不合法时不会丢失文字。
      if (!validQuestion(text)) return Promise.resolve(false);
      state.draft = "";
      return run(text);
    },
    stop() {
      const request = active;
      if (!request) return false;
      // 主动停止作为有效回答提交。保存全部已收到内容，而不只保存已打出的几个字。
      const reply = `${request.receivedText}[已停止]`;
      // finalize 必须在 abort 前执行，否则身份校验会把合法的主动停止当成旧请求。
      const saved = finalize(request, reply, "stopped");
      request.controller.abort();
      void request.reader?.cancel().catch(() => {});
      return saved;
    },
    regenerate() {
      if (active || !regenerateContext || !state.regenerateId) return Promise.resolve(false);
      const context = regenerateContext;
      const last = state.messages.at(-1);
      const previous = state.messages.at(-2);
      if (last?.role !== "assistant" || last.content !== context.reply
        || previous?.role !== "user" || previous.content !== context.question) return Promise.resolve(false);
      // 原问题只会在 run 的请求中追加一次，现有用户气泡不重复创建。
      state.messages = state.messages.slice(0, -2);
      return run(context.question, context);
    },
    retry() {
      if (active || !retryContext) return Promise.resolve(false);
      return run(retryContext.question, retryContext);
    },
    newChat() {
      const old = active;
      active = null; // 先撤销身份，abort 后的任何迟到回调都不能写进新会话。
      if (old) {
        stopSchedule(old);
        old.controller.abort();
        void old.reader?.cancel().catch(() => {});
      }
      retryContext = null;
      regenerateContext = null;
      state.sessionId = createSessionId();
      state.messages = [];
      state.transcript = [];
      state.draft = "";
      state.error = "";
      state.retryAvailable = false;
      state.regenerateId = null;
      notify();
    },
    setConfigured(value) {
      state.configured = Boolean(value);
      notify();
    },
  };
}
