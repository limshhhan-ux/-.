import { garlicArt, loadGarlicArt } from '../garlic-art.js';
// 聊天思考动画保留 currentColor 几何蒜；悬浮入口用用户原素材做透明分层。
const NS = "http://www.w3.org/2000/svg";
export const GARLIC_PATHS = {
  one: ["M29 10 C20 12 14 18 15 25 C16 31 23 33 29 29 C34 25 35 17 29 10 Z"],
  half: [
    "M28 8 C24 13 18 13 14 18 C8 24 11 31 19 33 C25 35 33 34 37 30 C43 24 38 16 31 13 C30 11 29 9 28 8 Z",
    "M26 14 C20 20 18 26 21 32",
    "M29 14 C33 20 34 26 31 32",
  ],
  full: [
    "M28 5 C26 8 26 10 25 12 C19 13 13 17 9 21 C4 26 8 31 14 33 C22 36 34 36 42 33 C48 31 52 26 47 21 C43 17 37 13 31 12 C30 10 30 8 28 5 Z",
    "M24 14 C18 19 15 26 19 32",
    "M32 14 C38 19 41 26 37 32",
    "M28 14 L28 33",
  ],
};

function svgNode(name, attributes = {}) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function canvas(className) {
  return svgNode("svg", {
    viewBox: "0 0 56 40", width: "42", height: "30", class: className,
    "aria-hidden": "true", focusable: "false",
  });
}

export function createThinkingAnimation() {
  const thinking = document.createElement("span");
  thinking.className = "garlic-thinking";
  thinking.setAttribute("role", "status");
  thinking.setAttribute("aria-label", "小蒜瓣正在思考");
  const svg = canvas("garlic-growth");
  for (const [stage, paths] of Object.entries(GARLIC_PATHS)) {
    const layer = svgNode("g", { class: `garlic-stage garlic-stage--${stage}` });
    for (const d of paths) layer.append(svgNode("path", { d }));
    svg.append(layer);
  }
  const label = document.createElement("span");
  label.className = "garlic-thinking-label";
  label.setAttribute("aria-hidden", "true");
  label.textContent = "正在思考…";
  thinking.append(svg, label);
  return thinking;
}

let bubbleSequence = 0;

/**
 * 悬浮入口使用用户提供的气泡和笑脸单瓣原图，分层组成透明 UI，而非一张合成图。
 * 气泡源图的黑色经 SVG 颜色矩阵转为 0 alpha；原高光仍由源图提供。
 * 单瓣图按它自己的轮廓遮住白底，玻璃反光使用独立图层。
 */
export function createBubbleGarlic() {
  const element = document.createElement('span');
  element.className = 'assistant-glass-bubble';
  element.setAttribute('aria-hidden', 'true');
  const suffix = ++bubbleSequence;
  const filterId = `assistant-bubble-alpha-${suffix}`;
  const clipId = `assistant-clove-clip-${suffix}`;

  // CSS 的实时 backdrop-filter 在底层，源图的高光纹理在上层。
  const glass = document.createElement('span');
  glass.className = 'assistant-glass-lens';
  const reflection = svgNode('svg', {
    class: 'assistant-glass-reflection', viewBox: '28 26 192 192',
    'aria-hidden': 'true', focusable: 'false',
  });
  const reflectionDefs = svgNode('defs');
  const alphaFilter = svgNode('filter', {
    id: filterId, x: '0%', y: '0%', width: '100%', height: '100%',
    'color-interpolation-filters': 'sRGB',
  });
  // 原图外部为约 #1f1f1f；alpha = 1.22 * 亮度 - .15 将其精确压至透明。
  // 输出 RGB 是白色，亮度决定透明度，避免把源图的黑底或暗色矩形贴到网页上。
  alphaFilter.append(svgNode('feColorMatrix', {
    type: 'matrix', values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .2594 .8725 .0881 0 -.15',
  }));
  reflectionDefs.append(alphaFilter);
  reflection.append(reflectionDefs, svgNode('image', {
    href: '/static/assets/bubble-glass-source.png', x: '0', y: '0', width: '248', height: '248',
    filter: `url(#${filterId})`,
  }));

  const clove = svgNode('svg', {
    class: 'assistant-smile-clove', viewBox: '79 70 455 333',
    'aria-hidden': 'true', focusable: 'false',
  });
  const cloveDefs = svgNode('defs');
  const clip = svgNode('clipPath', { id: clipId, clipPathUnits: 'userSpaceOnUse' });
  clip.append(svgNode('path', {
    d: 'M450 75 Q457 72 462 78 Q468 78 473 84 C488 96 507 120 521 141 C529 161 531 194 528 221 C525 265 509 303 481 333 C446 372 388 398 332 398 C271 399 210 374 161 340 C127 314 98 283 85 258 Q79 250 87 238 C105 207 155 172 201 149 C255 122 315 109 369 97 C402 90 433 83 450 75 Z',
  }));
  cloveDefs.append(clip);
  const cloveFrame = {
    x: '0', y: '0', width: '653', height: '478',
    'clip-path': `url(#${clipId})`,
  };
  clove.append(cloveDefs, svgNode('image', {...cloveFrame,href:garlicArt.clove.tiny}),
    svgNode('image', {...cloveFrame,'data-garlic-detail':'clove'}));
  loadGarlicArt(clove);

  // 玻璃盖在照片外面，高光掠过蒜瓣时仍保留“装在泡泡里”的层次。
  element.append(glass, clove, reflection);
  return {
    element,
    setCollapsed(collapsed) {
      // 无论展开或闲置，里面始终是一瓣笑脸小蒜；只缩小入口，不变成整头蒜。
      element.classList.toggle('is-compact', collapsed);
    },
    destroy() {},
  };
}

