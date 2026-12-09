import { createBubbleGarlic } from "./garlic-icon.js";

// 入口仅管理悬浮 UI；聊天数据与模型请求由应用唯一的 ChatStore 管理。
export function mountFloatingAssistant(root, { goMain = () => {}, defaultAnchor = () => null, mainLabel = "主对话" } = {}) {
  const handle = root.querySelector("[data-assistant-handle]");
  const iconHost = root.querySelector("[data-assistant-icon]");
  const panel = root.querySelector(".floating-panel");
  const welcome = root.querySelector("[data-assistant-welcome]");
  const closeButton = root.querySelector("[data-floating-close]");
  const mainButton = root.querySelector("[data-floating-main]");
  if (!handle || !panel || !iconHost) throw new Error("悬浮聊天的 DOM 结构不完整");
  const icon = createBubbleGarlic();
  iconHost.replaceChildren(icon.element);
  handle.classList.add("assistant-handle");
  handle.setAttribute("aria-haspopup", "dialog");
  iconHost.classList.add("assistant-icon");

  let opened = false;
  let collapsed = false;
  let busy = false;
  let destroyed = false;
  let keyboardMode = false;
  let drag = null;
  let idleTimer = 0;
  let clickTimer = 0;
  let clickAt = 0;
  let suppressClickUntil = 0;
  let lastMoveAt = 0;
  let layoutFrame = 0;
  let position = null;
  let manuallyPlaced = false;
  const listeners = [];
  // 用真实 CSS padding 读取刘海屏安全区，避免直接解析尚未计算的 env() 自定义属性。
  const safeProbe = document.createElement("span");
  safeProbe.className = "assistant-safe-probe";
  safeProbe.setAttribute("aria-hidden", "true");
  root.append(safeProbe);

  function listen(target, event, callback, options) {
    target.addEventListener(event, callback, options);
    listeners.push(() => target.removeEventListener(event, callback, options));
  }
  function viewport() {
    const visual = window.visualViewport;
    const safe = getComputedStyle(safeProbe);
    return {
      left: visual?.offsetLeft || 0, top: visual?.offsetTop || 0,
      width: visual?.width || window.innerWidth, height: visual?.height || window.innerHeight,
      insetTop: Math.max(16, parseFloat(safe.paddingTop) || 0),
      insetBottom: Math.max(16, parseFloat(safe.paddingBottom) || 0),
      insetLeft: Math.max(16, parseFloat(safe.paddingLeft) || 0),
      insetRight: Math.max(16, parseFloat(safe.paddingRight) || 0),
    };
  }
  const clamp = (value, low, high) => Math.min(Math.max(low, high), Math.max(low, value));
  function limits(view = viewport()) {
    return {
      minX: view.left + view.insetLeft,
      maxX: view.left + view.width - view.insetRight - root.offsetWidth,
      minY: view.top + view.insetTop,
      maxY: view.top + view.height - view.insetBottom - root.offsetHeight,
    };
  }
  function placeFloating(element, width, height, view, gap = 12) {
    const anchor = handle.getBoundingClientRect();
    const left = clamp(anchor.right - width, view.left + view.insetLeft,
      view.left + view.width - view.insetRight - width);
    const above = anchor.top - gap - height;
    const below = anchor.bottom + gap;
    const preferred = above >= view.top + view.insetTop ? above : below;
    const top = clamp(preferred, view.top + view.insetTop,
      view.top + view.height - view.insetBottom - height);
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
  }
  function layout() {
    layoutFrame = 0;
    if (destroyed) return;
    const view = viewport();
    const bounds = limits(view);
    const anchor = manuallyPlaced ? null : defaultAnchor();
    if (anchor) {
      position = { x: anchor.x, y: anchor.y };
    } else {
      if (!manuallyPlaced || !position) position = { x: bounds.maxX, y: bounds.maxY };
      position.x = clamp(position.x, bounds.minX, bounds.maxX);
      position.y = clamp(position.y, bounds.minY, bounds.maxY);
    }
    root.style.left = `${position.x}px`;
    root.style.top = `${position.y}px`;
    if (welcome && !welcome.hidden) {
      welcome.style.maxWidth = `${Math.max(100, Math.min(252, view.width - view.insetLeft - view.insetRight))}px`;
      placeFloating(welcome, welcome.offsetWidth, welcome.offsetHeight, view);
    }
    if (opened) {
      panel.style.width = `${Math.min(370, view.width - view.insetLeft - view.insetRight)}px`;
      panel.style.maxHeight = `${Math.max(100, view.height - view.insetTop - view.insetBottom)}px`;
      placeFloating(panel, panel.offsetWidth, panel.offsetHeight, view);
    }
  }
  function scheduleLayout() {
    if (!layoutFrame) layoutFrame = requestAnimationFrame(layout);
  }
  function dismissWelcome() {
    root.dataset.welcomeDismissed = "true";
    if (welcome) welcome.hidden = true;
  }
  function isIdleBlocked() {
    return busy || opened || drag !== null
      || (keyboardMode && root.contains(document.activeElement));
  }
  function resetIdle() {
    clearTimeout(idleTimer);
    // 单瓣状态保持到下次点击，不因普通鼠标移动或页面滚动来回变形。
    if (collapsed || destroyed || isIdleBlocked()) return;
    idleTimer = setTimeout(() => {
      if (isIdleBlocked()) { resetIdle(); return; }
      dismissWelcome();
      setCollapsed(true);
    }, 5000);
  }
  function setCollapsed(value) {
    collapsed = value;
    root.dataset.state = value ? "clove" : "full";
    icon.setCollapsed(value);
    scheduleLayout();
  }
  function openPanel({ focus = true } = {}) {
    if (destroyed) return;
    clearTimeout(clickTimer);
    clickTimer = 0;
    dismissWelcome();
    setCollapsed(false);
    opened = true;
    root.dataset.open = "true";
    panel.hidden = false;
    handle.setAttribute("aria-expanded", "true");
    handle.setAttribute("aria-label", "关闭小蒜瓣聊天；双击前往 " + mainLabel);
    resetIdle();
    layout();
    panel.dispatchEvent(new CustomEvent("floating:open", { bubbles: true }));
    if (focus) panel.querySelector("textarea")?.focus({ preventScroll: true });
  }
  function closePanel({ focus = false } = {}) {
    opened = false;
    root.dataset.open = "false";
    panel.hidden = true;
    handle.setAttribute("aria-expanded", "false");
    handle.setAttribute("aria-label", "打开小蒜瓣聊天；双击前往 " + mainLabel);
    if (focus) handle.focus({ preventScroll: true });
    resetIdle();
  }
  function togglePanel() { if (opened) closePanel(); else openPanel(); }
  function jumpToMain() {
    clearTimeout(clickTimer);
    clickTimer = 0;
    dismissWelcome();
    setCollapsed(false);
    closePanel();
    goMain();
  }
  function activity(event) {
    // 欢迎只服务于初次进入；页面开始滚动后收起，不跟着用户遮住底部快捷提问。
    // 这里只隐藏欢迎提示，闲置收缩的计时仍由本次操作正常重置。
    if (event.type === "scroll" && window.scrollY > 24 && welcome && !welcome.hidden) dismissWelcome();
    if (event.type === "mousemove") {
      const now = performance.now();
      if (now - lastMoveAt < 80) return;
      lastMoveAt = now;
    }
    if (event.type === "keydown") keyboardMode = true;
    else if (event.type === "pointerdown" || event.type === "touchstart") keyboardMode = false;
    resetIdle();
  }
  function click(event) {
    event.preventDefault();
    if (event.detail !== 0 && performance.now() < suppressClickUntil) return;
    if (event.detail === 0) {
      // 键盘激活没有双击需求，立即响应，不引入 300ms 等待。
      clearTimeout(clickTimer);
      clickTimer = 0;
      togglePanel();
      return;
    }
    const now = performance.now();
    if (clickTimer && now - clickAt <= 300) { jumpToMain(); return; }
    clearTimeout(clickTimer);
    clickAt = now;
    clickTimer = setTimeout(() => { clickTimer = 0; togglePanel(); }, 300);
  }
  function pointerDown(event) {
    if (!event.isPrimary || event.button !== 0) return;
    const current = position || { x: root.getBoundingClientRect().left, y: root.getBoundingClientRect().top };
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: current.x, top: current.y, moved: false };
    clearTimeout(idleTimer);
    handle.setPointerCapture(event.pointerId);
  }
  function pointerMove(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) <= 6) return;
    if (!drag.moved) {
      drag.moved = true;
      manuallyPlaced = true;
      clearTimeout(clickTimer);
      clickTimer = 0;
      dismissWelcome();
      root.dataset.dragging = "true";
    }
    event.preventDefault();
    position = { x: drag.left + dx, y: drag.top + dy };
    layout();
  }
  function pointerEnd(event) {
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.moved) suppressClickUntil = performance.now() + 450;
    drag = null;
    root.dataset.dragging = "false";
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
    resetIdle();
  }
  listen(handle, "click", click);
  // 双击由上面的单一计时器判定，原生 dblclick 只阻止选择文本，不执行第二遍动作。
  listen(handle, "dblclick", (event) => event.preventDefault());
  listen(handle, "pointerdown", pointerDown);
  listen(handle, "pointermove", pointerMove);
  listen(handle, "pointerup", pointerEnd);
  listen(handle, "pointercancel", pointerEnd);
  listen(handle, "lostpointercapture", pointerEnd);
  if (closeButton) listen(closeButton, "click", () => closePanel({ focus: true }));
  if (mainButton) listen(mainButton, "click", jumpToMain);
  listen(document, "pointerdown", (event) => {
    if (opened && !root.contains(event.target)) closePanel();
  }, true);
  listen(document, "keydown", (event) => {
    if (opened && event.key === "Escape") { event.preventDefault(); closePanel({ focus: true }); }
  });
  for (const event of ["mousemove", "scroll", "click", "pointerdown", "keydown", "touchstart", "touchmove"]) {
    listen(document, event, activity, { passive: true, capture: true });
  }
  listen(root, "focusin", resetIdle);
  listen(root, "focusout", () => setTimeout(resetIdle, 0));
  listen(window, "resize", scheduleLayout, { passive: true });
  if (window.visualViewport) {
    listen(window.visualViewport, "resize", scheduleLayout, { passive: true });
    listen(window.visualViewport, "scroll", scheduleLayout, { passive: true });
  }
  const observer = new ResizeObserver(scheduleLayout);
  observer.observe(panel);
  observer.observe(handle);
  if (welcome && root.dataset.welcomeDismissed === "true") welcome.hidden = true;
  setCollapsed(false);
  layout();
  resetIdle();
  return {
    reposition: scheduleLayout,
    open: openPanel,
    close(options) {
      // 介绍弹层与同页聊天导航需要同时取消尚未完成的单击展开，避免延迟浮窗拦截 Esc。
      clearTimeout(clickTimer);
      clickTimer = 0;
      clickAt = 0;
      closePanel(options);
    },
    setBusy(value) {
      if (busy === Boolean(value)) return;
      busy = Boolean(value);
      resetIdle();
    },
    destroy() {
      destroyed = true;
      clearTimeout(idleTimer);
      clearTimeout(clickTimer);
      cancelAnimationFrame(layoutFrame);
      for (const unlisten of listeners) unlisten();
      observer.disconnect();
      icon.destroy();
      safeProbe.remove();
    },
  };
}
