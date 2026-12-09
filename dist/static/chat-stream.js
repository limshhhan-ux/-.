// SSE 传输层只负责协议，不保存会话，也不操作任何聊天视图。
// 主聊天和悬浮聊天都通过唯一的 chat-store 调用这里，避免同一个问题发出两次请求。

function aborted() {
  return new DOMException("Aborted", "AbortError");
}

export function validateCompression(compact, messages) {
  const roles = ["system", "assistant", "user", "assistant", "user"];
  const recent = messages.slice(-4);
  const valid = Array.isArray(compact) && compact.length === roles.length
    && compact.every((entry, index) => entry && typeof entry === "object"
      && entry.role === roles[index] && typeof entry.content === "string" && entry.content.trim())
    && compact[0].content.startsWith("【访客历史备录】")
    && recent.length === 4
    && compact.slice(1).every((entry, index) => entry.role === recent[index].role
      && entry.content === recent[index].content);
  if (!valid) throw new Error("对话记忆暂时未能同步，请重试这条问题。");
  // 只允许约定的两个字段进入下一轮上下文。
  return compact.map(({ role, content }) => ({ role, content }));
}

export async function streamChat({
  sessionId, messages, signal, onText = () => {}, onCompression = () => {},
  onReader = () => {}, fetchImpl = globalThis.fetch,
}) {
  let response;
  try {
    response = await fetchImpl("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({ sessionId, messages }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw aborted();
    throw new Error("暂时连不上问答服务，请稍后再试。");
  }
  if (signal.aborted) {
    void response.body?.cancel().catch(() => {});
    throw aborted();
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(typeof data?.detail === "string" && data.detail.trim()
      ? data.detail : "这条问题没能发送，请再试一次。");
  }
  if (!response.headers.get("content-type")?.includes("text/event-stream") || !response.body) {
    throw new Error("问答服务未返回文字流，请刷新页面后重试。");
  }

  const reader = response.body.getReader();
  onReader(reader);
  // stream 模式会保留不完整的 UTF-8 字节；中文和 emoji 即使跨网络包也不会被拆坏。
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let buffer = "";
  let dataLines = [];
  let eventLength = 0;
  let reply = "";
  let doneReceived = false;
  let compressed = false;

  function dispatch() {
    if (!dataLines.length) return;
    const data = dataLines.join("\n");
    dataLines = [];
    eventLength = 0;
    if (data === "[DONE]") {
      if (!reply.trim()) throw new Error("没有收到助手的回复，请再试一次。");
      doneReceived = true;
      return;
    }
    let event;
    try { event = JSON.parse(data); }
    catch { throw new Error("回复数据格式异常，请重试这条问题。"); }
    if (!event || typeof event !== "object" || Array.isArray(event)) {
      throw new Error("回复数据格式异常，请重试这条问题。");
    }
    if (event.type === "error") {
      throw new Error(typeof event.detail === "string" && event.detail.trim()
        ? event.detail : "回复中断，请重试这条问题。");
    }
    if (event.type === "compression") {
      if (compressed || reply.length) throw new Error("对话记忆事件顺序异常，请重试。");
      const compact = validateCompression(event.compressed_messages, messages);
      onCompression(compact);
      compressed = true;
    } else if (event.type == null && typeof event.text === "string") {
      reply += event.text;
      onText(event.text);
    } else {
      throw new Error("回复数据格式异常，请重试这条问题。");
    }
  }

  function consume() {
    let newline;
    while (!doneReceived && (newline = buffer.indexOf("\n")) !== -1) {
      // 支持 CRLF，空行才代表事件结束；一个网络包可能有多条事件，也可能只有半条。
      const line = buffer.slice(0, newline).replace(/\r$/, "");
      buffer = buffer.slice(newline + 1);
      if (line === "") dispatch();
      else if (line === "data" || line.startsWith("data:")) {
        const value = line === "data" ? "" : line.slice(5).replace(/^ /, "");
        dataLines.push(value);
        eventLength += value.length;
      }
      // 忽略保活注释与 event/id/retry 字段。
      if (eventLength > 65536) throw new Error("回复数据过长，请重新提问。");
    }
    if (buffer.length > 262144) throw new Error("回复数据过长，请重新提问。");
  }

  try {
    while (!doneReceived) {
      const { value, done } = await reader.read();
      if (signal.aborted) throw aborted();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      consume();
      if (done) break;
    }
    // 网络 EOF 不等于回答成功；只有显式 DONE 才能把完整回答保存到模型历史。
    if (!doneReceived) throw new Error("回复中断，已收到的文字暂未保存，请重试这条问题。");
    return reply;
  } catch (error) {
    if (signal.aborted) throw aborted();
    if (error instanceof TypeError) throw new Error("回复连接中断，请重试这条问题。");
    throw error;
  } finally {
    onReader(null);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
