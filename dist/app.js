import { profile, experienceGroups, capabilities, categories, workCaptions, noteSections, campusReports, recommendations, appNames } from './content.js';
import { groups, portfolioWorks } from './catalogue.js';
import { albums, arrangeGallery } from './photos.js';
import { photoBases, certificate, workPreviews } from './preview-sources.js';
import { recordings } from './motion-sources.js';
import { observePane, refreshPreviews, sources } from './preview-images.js';
import { mountWorkMotion } from './work-motion.js';
import { garlicArt, loadGarlicArt } from './garlic-art.js';
import { mountRecommendationThread } from './recommendation-thread.js';
import { mountContactPanel } from './contact.js';
import { rememberTextLinks } from './link-feedback.js';
import { cancelFlight, sampleWindow, unfoldWindow } from './window-motion.js';
import { appIcon, glyph } from './icons.js';
import { createWindowState } from './window-state.js';
import { createChatStore } from './static/chat-store.js';
import { mountChatView } from './static/chat-view.js';
import { mountFloatingAssistant } from './static/floating-assistant.js';
import { assistantPlainText } from './static/chat-markdown.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const safeURL = value => { try { const url = new URL(value, location.origin); return ['http:','https:','mailto:'].includes(url.protocol) ? url.href : '#'; } catch { return '#'; } };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 640px)');
const ids = Object.keys(appNames);
const model = createWindowState(ids);
const allWorks = Object.entries(portfolioWorks).flatMap(([category, entries]) => entries.map(work => ({ ...work, category })));
const windows = new Map();
const origins = new Map();
let selectedCategory = categories[0].id, workQuery = '', selectedWork = null, currentPhoto = 0, photoAlbum = 'photos', photoOpener = null;
let detailOpener = null, listScrollTop = 0;
let keyboardInput = false;
let mainView, floating, recommendationThread, workMotion;
export const chatStore = createChatStore();

const dockElement = $('#dock');
let frontLayer = 10;
function raiseWindow(element) { element.style.zIndex = String(++frontLayer); }
const dockIcon = id => $(`[data-dock="${id}"] .app-icon`);
const canAnimate = element => !reduced.matches && !keyboardInput && typeof element.animate === 'function';

function updateWindows() {
  const hasWindow = Boolean(model.active);
  if (model.active !== 'messages') recommendationThread?.cancel();
  document.body.dataset.hasWindow = String(hasWindow);
  $('.desktop-scene').inert = hasWindow;
  dockElement.inert = hasWindow;
  floating?.reposition();
  $('#active-app-label').textContent = appNames[model.active] || '桌面';
  ids.forEach(id => {
    const element = windows.get(id), state = model.windows[id];
    const visible = state.status === 'open';
    const leaving = !visible && element.dataset.flight === 'leaving';
    element.hidden = !(visible || leaving);
    element.inert = !visible;
    if (leaving) element.setAttribute('aria-hidden', 'true');
    else element.removeAttribute('aria-hidden');
    element.dataset.active = String(model.active === id); element.dataset.zoomed = String(state.zoomed);
    $('[data-action=zoom]', element).setAttribute('aria-label', state.zoomed ? `还原${appNames[id]}窗口` : `放大${appNames[id]}窗口`);
    $('[data-action=zoom]', element).setAttribute('aria-pressed', String(state.zoomed));
    const dock = $(`[data-dock=${id}]`); dock.dataset.status = state.status;
    dock.setAttribute('aria-current', String(model.active === id));
    dock.setAttribute('aria-label', `${state.status === 'minimized' ? '恢复' : '打开'} ${appNames[id]}`);
  });
  workMotion?.sync();
}

export function openApp(id, opener = document.activeElement) {
  if (!windows.has(id)) return;
  const element = windows.get(id);
  const wasOpen = model.windows[id].status === 'open';
  const interrupted = element.dataset.flight === 'leaving' ? sampleWindow(element) : null;
  // Measure the live opener before changing the foreground window or its launcher.
  const external = opener && !element.contains(opener) && opener !== document.body && opener.getClientRects().length;
  if (external) origins.set(id, opener);
  const source = external ? opener.querySelector('.app-icon, .small-folder, .assistant-icon') || opener : dockIcon(id);
  const from = interrupted?.box ?? source.getBoundingClientRect();
  if (interrupted) cancelFlight(element);
  if (model.active && model.active !== id) {
    const previous = windows.get(model.active);
    stopMedia(previous);
    cancelFlight(previous);
    model.minimize(model.active);
  }
  if (id === 'works' && model.windows[id].status === 'closed') selectCategory(categories[0].id);
  if (id === 'resume' && !wasOpen) {
    initResume();
    setResumeZoom(false);
  }
  model.open(id);
  raiseWindow(element);
  updateWindows();
  if (id === 'notes' || id === 'works') refreshPreviews(element.querySelector('.reading-pane, .works-pane'));
  if (id === 'messages') loadGarlicArt(element);
  if (!wasOpen && canAnimate(element) && from.width && from.height) {
    const rest = element.getBoundingClientRect();
    if (rest.width && rest.height) unfoldWindow(element, {
      from, to: rest, rest, opening: true, opacity: interrupted?.opacity ?? 0, onFinish: updateWindows,
    });
  }
  element.focus({ preventScroll: true });
  if (id === 'messages') selectContact('garlic');
}
function stopMedia(element) { $$('video', element).forEach(video => video.pause()); }
function focusAfter(id) {
  if (model.active) windows.get(model.active).focus({ preventScroll:true });
  else { const prior = origins.get(id); (prior?.isConnected && !prior.closest('[inert],[hidden]') && prior.getClientRects().length ? prior : $(`[data-dock=${id}]`)).focus({ preventScroll:true }); }
}
function leaveWindow(id, minimized) {
  const element = windows.get(id);
  if (!element || model.windows[id].status !== 'open') return;
  const snapshot = sampleWindow(element);
  stopMedia(element);
  cancelFlight(element);
  if (minimized) model.minimize(id);
  else {
    model.close(id);
    if (id === 'works') dismissWorkDetail();
    element.style.left = '';
    element.style.top = '';
  }
  updateWindows();
  const to = dockIcon(id).getBoundingClientRect();
  if (snapshot?.box.width && to.width && canAnimate(element)) {
    element.hidden = false;
    element.setAttribute('aria-hidden','true');
    unfoldWindow(element, {
      from: snapshot.box, to, rest: snapshot.rest, opening: false, opacity: snapshot.opacity, onFinish: updateWindows,
    });
  }
  focusAfter(id);
}
export function closeApp(id) { leaveWindow(id, false); }
export function minimizeApp(id) { leaveWindow(id, true); }
export function showDesktop() {
  for (const element of windows.values()) { cancelFlight(element); stopMedia(element); }
  model.desktop(); updateWindows(); $('#desktop-button').focus({ preventScroll: true });
}
function zoomApp(id) {
  const element = windows.get(id);
  cancelFlight(element); model.zoom(id); element.style.left = ''; element.style.top = ''; updateWindows();
}

$('#dock').innerHTML = ids.map(id => `<button class="dock-button" data-dock="${id}" data-open="${id}" aria-controls="window-${id}" aria-label="打开${appNames[id]}"><span class="dock-art">${appIcon(id)}</span><span class="dock-label">${appNames[id]}</span></button>`).join('');
let pressedShortcut, pressedPointer;
function releaseShortcut(event) {
  if (!pressedShortcut || (event?.pointerId != null && event.pointerId !== pressedPointer)) return;
  pressedShortcut.removeAttribute('data-pressed');
  pressedShortcut = null;
}
dockElement.addEventListener('pointerdown',event=>{
  if (event.pointerType==='mouse' || !event.isPrimary || event.button!==0) return;
  const button = event.target.closest('.dock-button');
  if (!button) return;
  releaseShortcut();
  pressedPointer = event.pointerId;
  pressedShortcut = button;
  button.setAttribute('data-pressed','');
});
dockElement.addEventListener('pointermove',event=>{
  if (!pressedShortcut || event.pointerId!==pressedPointer) return;
  const box = pressedShortcut.getBoundingClientRect();
  if (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) releaseShortcut(event);
});
for (const event of ['pointerup','pointercancel']) window.addEventListener(event,releaseShortcut,true);
window.addEventListener('blur',releaseShortcut);
$('#lock-button').innerHTML = glyph('lock');
for (const id of ids) {
  const element = document.createElement('section');
  element.className = `app-window app-${id}`; element.id = `window-${id}`; element.tabIndex = -1;
  element.setAttribute('role','dialog'); element.setAttribute('aria-modal','false'); element.setAttribute('aria-labelledby',`title-${id}`); element.hidden = true;
  element.innerHTML = `
    <div class="window-miniature" aria-hidden="true"></div>
    <div class="window-seed-bar" aria-hidden="true"></div>
    <div class="window-interior">
      <header class="window-bar" data-drag-handle tabindex="0" aria-label="${appNames[id]} 窗口标题栏，可拖动或按方向键移动">
        <div class="traffic-lights">
          <button data-action="close" aria-label="关闭 ${appNames[id]} 窗口" title="关闭"><span aria-hidden="true">×</span></button>
          <button data-action="minimize" aria-label="最小化 ${appNames[id]} 窗口" title="最小化"><span aria-hidden="true">−</span></button>
          <button data-action="zoom" aria-label="放大 ${appNames[id]} 窗口" title="放大 / 还原"><span aria-hidden="true">⤢</span></button>
        </div>
        <h2 class="window-title" id="title-${id}">${appNames[id]}</h2>
        <button class="close-pill" data-action="dismiss" aria-label="Close"><span aria-hidden="true">×</span> Close <kbd aria-hidden="true">esc</kbd></button>
      </header>
      <div class="window-body"></div>
    </div>`;
  $('#window-layer').append(element); windows.set(id, element);
  element.addEventListener('pointerdown', () => { if (model.active !== id) { model.focus(id); raiseWindow(element); updateWindows(); } });
  element.addEventListener('focusin', () => { if (model.active !== id && model.windows[id].status === 'open') { model.focus(id); raiseWindow(element); updateWindows(); } });
  $('.window-bar', element).addEventListener('click', event => {
    const button = event.target.closest('[data-action]'); if (!button) return;
    ({ close:closeApp, minimize:minimizeApp, zoom:zoomApp, dismiss:closeApp })[button.dataset.action](id);
  });
  $('.window-bar', element).addEventListener('dblclick', event => { if (!event.target.closest('button') && !mobile.matches) zoomApp(id); });
  bindWindowDrag(id, element);
}

function bindWindowDrag(id, element) {
  const bar = $('.window-bar', element); let drag;
  const place = (left, top) => {
    const width = element.offsetWidth, height = element.offsetHeight;
    left = Math.min(innerWidth - width / 2 - 8, Math.max(width / 2 + 8, left));
    const menuBottom = $('.menu-bar').getBoundingClientRect().bottom + 4;
    top = Math.min(Math.max(menuBottom, innerHeight - height - 6), Math.max(menuBottom, top));
    element.style.left = `${left}px`; element.style.top = `${top}px`;
    if (id === 'works') workMotion?.sync();
  };
  bar.addEventListener('pointerdown', event => {
    if (mobile.matches || model.windows[id].zoomed || !event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
    cancelFlight(element);
    const box = element.getBoundingClientRect(); drag = { id:event.pointerId,x:event.clientX,y:event.clientY,left:box.left+box.width/2,top:box.top };
    bar.setPointerCapture(event.pointerId);
  });
  bar.addEventListener('pointermove', event => { if (drag?.id === event.pointerId) place(drag.left+event.clientX-drag.x, drag.top+event.clientY-drag.y); });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) bar.addEventListener(name, event => { if (drag?.id === event.pointerId) { drag = null; if (bar.hasPointerCapture(event.pointerId)) bar.releasePointerCapture(event.pointerId); } });
  bar.addEventListener('keydown', event => {
    if (event.target !== bar || mobile.matches || model.windows[id].zoomed || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault(); const box = element.getBoundingClientRect(), n = event.shiftKey ? 32 : 12;
    place(box.left+box.width/2+(event.key==='ArrowLeft'?-n:event.key==='ArrowRight'?n:0),box.top+(event.key==='ArrowUp'?-n:event.key==='ArrowDown'?n:0));
  });
}

const notesBody = $('.window-body', windows.get('notes'));
function photoTile(photo, index, album) {
  const caption = photo.caption ? `<span class="photo-caption">${esc(photo.caption)}</span>` : '';
  return `<button class="photo-card" data-photo="${index}" data-album="${esc(album)}" aria-label="查看照片：${esc(photo.alt)}">
    <span class="photo-frame" style="aspect-ratio:${photo.width}/${photo.height};background-image:url('${photoBases[photo.id]}')"><img data-gallery-src="${esc(photo.thumbnail)}" alt="${esc(photo.alt)}" decoding="async" width="${photo.width}" height="${photo.height}"></span>${caption}</button>`;
}
function gallery(album) {
  return `<div class="photo-grid" data-album="${album}">${albums[album].map((photo, index) => photoTile(photo, index, album)).join('')}</div>`;
}
function experienceEntry(item) {
  return `<article class="experience"><span class="experience-dates">${esc(item.dates)}</span><div>
    <h4>${esc(item.company)}</h4><p class="role">${esc(item.role)}</p>
    ${item.description ? `<p>${esc(item.description)}</p>` : ''}
    <ul>${item.points.map(point => `<li>${esc(point)}</li>`).join('')}</ul>
    ${item.certificate ? `<a href="${esc(item.certificate)}" data-certificate aria-haspopup="dialog" aria-controls="certificate-dialog">查看项目证书</a>` : ''}
  </div></article>`;
}
const sections = {
  about: profile.introduction.map(text => `<p>${esc(text).replace('Message-小蒜瓣', '<button type="button" class="inline-link" data-open="messages">Message-小蒜瓣</button>')}</p>`).join('') +
    `<img class="about-mountain" data-gallery-src="/media/about-mountain-840.webp" data-srcset="/media/about-mountain-480.webp 480w, /media/about-mountain-840.webp 840w, /media/about-mountain-1440.webp 1440w" width="1440" height="960" decoding="async" alt="林舒涵背着登山包站在山间步道上，身后是连绵的山脊。">` +
    `<p><strong>${esc(profile.education)}</strong><br>${esc(profile.educationDetail)}</p><div class="tag-list">${profile.languages.map(item=>`<span>${esc(item)}</span>`).join('')}</div>`,
  what: `<p class="intro-line">${esc(profile.role)}</p><div class="capability-grid">${capabilities.map(item=>`<div class="capability"><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></div>`).join('')}</div>`,
  experience: experienceGroups.map(group => `<section class="experience-group"><h3>${esc(group.title)}</h3>${group.entries.map(experienceEntry).join('')}</section>`).join(''),
  side: `<div class="note-projects">${['tide','interview','grass','article-1'].map(id=>{const work=allWorks.find(item=>item.id===id);return `<button class="note-project" data-work="${id}"><span>${esc(id==='article-1'?'公众号「蒜说天下」':work.title)}</span><small>${esc(categories.find(item=>item.id===work.category).label)}</small><span aria-hidden="true">↗</span></button>`;}).join('')}</div><button class="text-button" data-open="works">浏览作品 ↗</button>`,
  off: `<ul class="interest-list">${profile.interests.map(item=>`<li><span aria-hidden="true">${item.slice(0,item.indexOf(' '))}</span> ${esc(item.slice(item.indexOf(' ')+1))}</li>`).join('')}</ul>`,
  photos: gallery('photos'),
  travel: profile.travel.map(text => `<p>${esc(text)}</p>`).join('') + gallery('travel'),
  campus: `${campusReports.map(report => {
    const quote = esc(report.quote);
    const excerpt = report.id === 'football' ? quote.replace('林舒涵', '<span class="football-player">林舒涵</span>') : quote;
    return `<article class="campus-report" data-report="${report.id}">
      <p class="campus-topic">${esc(report.topic)}</p><h3>${esc(report.title)}</h3>
      ${report.context ? `<p>${esc(report.context)}</p>` : ''}
      <blockquote>${excerpt}</blockquote>
      <a class="campus-source" href="${esc(report.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(report.title)}，阅读原文">原文 ↗</a>
      ${report.id==='athletics' ? gallery('campus') : ''}
    </article>`;
  }).join('')}`,
};
notesBody.innerHTML = `<div class="split-view"><aside class="sidebar notes-sidebar"><nav aria-label="关于我章节">${noteSections.map(section=>`<button class="side-item" data-note="${section.id}" aria-controls="note-${section.id}">${glyph(section.icon)}${section.label}</button>`).join('')}</nav></aside>
  <div class="compact-nav"><label for="note-select">章节</label><select id="note-select">${noteSections.map(section=>`<option value="${section.id}">${section.label}</option>`).join('')}</select></div>
  <article id="note-content" class="reading-pane" tabindex="0" aria-label="关于我正文">${noteSections.map(section=>`<section id="note-${section.id}" class="note-section" data-section="${section.id}" aria-labelledby="heading-${section.id}"><h2 id="heading-${section.id}">${section.label}</h2>${sections[section.id]}</section>`).join('')}</article></div>`;
const readingPane = $('#note-content');
const noteElements = $$('.note-section', readingPane);
const noteSelect = $('#note-select');
$$('.photo-grid', readingPane).forEach(arrangeGallery);
observePane(readingPane);
function markNote(id) {
  noteSelect.value = id;
  for (const button of $$('[data-note]', notesBody)) button.setAttribute('aria-current', String(button.dataset.note === id));
}
function jumpToNote(id) {
  const section = document.getElementById('note-' + id);
  if (!section) return;
  markNote(id);
  refreshPreviews(readingPane,section);
  const offset = section.getBoundingClientRect().top - readingPane.getBoundingClientRect().top;
  const inset = parseFloat(getComputedStyle(readingPane).paddingTop) || 0;
  readingPane.scrollTo({top: readingPane.scrollTop + offset - inset, behavior: reduced.matches ? 'instant' : 'smooth'});
}
let scrollFrame = 0;
readingPane.addEventListener('scroll', () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    const edge = readingPane.getBoundingClientRect().top + Math.min(110,readingPane.clientHeight*.27);
    const section = noteElements.findLast(item=>item.getBoundingClientRect().top <= edge) || noteElements[0];
    const atEnd = readingPane.scrollTop + readingPane.clientHeight >= readingPane.scrollHeight - 2;
    markNote(atEnd ? noteElements.at(-1).dataset.section : section.dataset.section);
  });
}, {passive:true});
noteSelect.addEventListener('change', () => jumpToNote(noteSelect.value));
markNote('about');

const worksBody = $('.window-body', windows.get('works'));
function categoryIcon(id) {
  return `<img class="category-icon" src="/media/categories/${id}.png" width="26" height="26" alt="" aria-hidden="true">`;
}
function renderWorksShell() {
  const options = categories.map(({id, label}) => `<option value="${id}">${esc(label)} (${portfolioWorks[id].length})</option>`).join('');
  const sidebar = categories.map(({id, label}) => `<button class="side-item" data-category="${id}">${categoryIcon(id)}<span>${esc(label)}</span><span class="item-count">${portfolioWorks[id].length}</span></button>`).join('');
  const fileTile = `<button class="resume-tile" data-open="resume">${glyph('note')}<span>resume.pdf</span></button>`;
  worksBody.innerHTML = `<div class="split-view works-browser"><aside class="sidebar works-sidebar"><nav aria-label="作品分类">${sidebar}</nav>${fileTile}</aside>
    <div class="compact-nav"><span class="compact-category-icon" aria-hidden="true"></span><label for="category-select">分类</label><select id="category-select">${options}</select>${fileTile}</div>
    <section class="works-pane"><div class="works-toolbar"><h2 id="works-heading"></h2><label class="search-field">${glyph('search')}<input id="work-search" type="search" placeholder="搜索作品" aria-label="搜索当前分类"></label></div>
      <div id="works-grid" aria-labelledby="works-heading"></div>
    </section></div>`;
  $('#category-select').addEventListener('change', event => selectCategory(event.target.value));
  $('#work-search').addEventListener('input', event => { workQuery = event.target.value; renderWorkGrid(); });
  const pane = $('.works-pane', worksBody);
  workMotion = mountWorkMotion(pane, () => model.active === 'works' && !selectedWork &&
    document.body.dataset.locked === 'false' && !windows.get('works').dataset.flight, mobile, reduced);
  renderWorkGrid();
  observePane(pane);
}
function workCard(work) {
  const original = work.cover || work.images?.[0];
  if (!original) {
    return `<a class="work-card article-link" data-article="${work.id}" href="${esc(work.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(work.title)}</span><span aria-hidden="true">↗</span></a>`;
  }
  const caption = work.caption || workCaptions[work.id] || work.description;
  const recording = recordings[work.id];
  const {width,height} = recording || workPreviews[work.id];
  return `<button class="work-card" data-work="${esc(work.id)}" data-category="${work.category}"${work.portrait ? ' data-portrait' : ''} aria-label="打开作品：${esc(work.title)}">
    <div class="work-card-media"${recording ? ` data-motion-clip="${esc(recording.clip)}"` : ''}><img data-work-preview="${esc(work.id)}" alt="${esc(work.alt || work.title)}" width="${width}" height="${height}" decoding="async">${work.duration ? `<span class="media-badge">${esc(work.duration)}</span>` : ''}</div>
    <span class="work-card-title">${esc(work.title)}</span><span class="work-description">${esc(caption)}</span>
  </button>`;
}
function gridOf(records) {
  const layout = {web:'web-previews', comic:'compact-covers', visual:'compact-covers'}[selectedCategory] || '';
  return `<div class="works-grid ${layout}">${records.map(workCard).join('')}</div>`;
}
function renderWorkGrid() {
  const category = categories.find(item => item.id === selectedCategory);
  const sections = groups[category.id];
  const query = workQuery.trim().toLowerCase();
  const matches = allWorks.filter(work => work.category === category.id && [
    work.title || work.alt, work.description, work.caption || workCaptions[work.id], sections?.[work.group],
  ].join(' ').toLowerCase().includes(query));
  $$('.side-item[data-category]', worksBody).forEach(button => button.setAttribute('aria-current', String(button.dataset.category === category.id)));
  const heading = category.id === 'article' ? profile.newsletter : category.label;
  $('#works-heading').innerHTML = `${categoryIcon(category.id)}<span>${esc(heading)}</span>`;
  $('.compact-category-icon', worksBody).innerHTML = categoryIcon(category.id);
  $('#category-select').value = category.id;
  let cards;
  if (!matches.length) cards = `<p class="no-results">没有找到「${esc(workQuery)}」相关作品。<br>试试其他关键词。</p>`;
  else if (sections) {
    cards = Object.entries(sections).map(([id, label]) => {
      const items = matches.filter(work => work.group === id);
      if (!items.length) return '';
      return `<section class="work-group" data-group="${id}" aria-labelledby="group-${id}"><h3 id="group-${id}">${esc(label)}<span>${items.length}</span></h3>${gridOf(items)}</section>`;
    }).join('');
  } else cards = gridOf(matches);
  $('#works-grid').innerHTML = cards;
  workMotion.setGrid();
  refreshPreviews($('.works-pane',worksBody),$('#works-grid'));
}
function dismissWorkDetail() {
  if (!selectedWork) return;
  const detail = $('.work-detail', worksBody);
  const video = detail.querySelector('video');
  if (video) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  detail.remove();
  $('.works-browser', worksBody).hidden = false;
  selectedWork = null;
}
function selectCategory(id) {
  dismissWorkDetail();
  selectedCategory = id;
  detailOpener = null;
  workQuery = '';
  $('#work-search').value = '';
  renderWorkGrid();
  $('.works-pane', worksBody).scrollTop = 0;
}
function originalArtwork(src, alt) {
  return `<a class="original-art" href="${esc(src)}" target="_blank" rel="noopener" aria-label="查看原图：${esc(alt)}"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy"></a>`;
}
export function openWork(id, opener) {
  const work = allWorks.find(item => item.id === id);
  if (!work) return;
  const fromList = opener && worksBody.contains(opener);
  if (model.active !== 'works') openApp('works', opener);
  if (!fromList) selectCategory(work.category);
  const browser = $('.works-browser', worksBody);
  detailOpener = fromList ? opener : $(`[data-work="${id}"]`, browser);
  listScrollTop = $('.works-pane', browser).scrollTop;
  selectedWork = id;
  workMotion.sync();
  const category = categories.find(item => item.id === work.category);
  const meta = [category.label, groups[category.id]?.[work.group]].filter(Boolean).map(esc).join(' · ');
  let media = '';
  const recording = recordings[work.id];
  if (work.src) media = `<video controls playsinline preload="metadata" src="${esc(work.src)}" poster="${esc(work.videoCover || work.cover)}" aria-label="${esc(work.title)}视频"><a href="${esc(work.src)}">打开视频文件</a></video>`;
  else if (recording?.demo) media = `<div class="recording-player"><video playsinline preload="none" data-demo-src="${esc(recording.demo)}" poster="${esc(recording.poster)}" width="${recording.width}" height="${recording.height}" aria-label="${esc(work.title)}完整交互录屏"></video><button type="button" class="recording-play" aria-label="播放${esc(work.title)}完整录屏"></button></div>`;
  else if (work.images) media = `<div class="detail-media-list">${work.images.map((src,i) => originalArtwork(src, work.title + ' · ' + (i+1))).join('')}</div>`;
  else if (work.category === 'comic') media = originalArtwork(work.cover, work.alt || work.title);
  else if (work.cover) media = `<img class="work-image-poster" src="${esc(work.cover)}" alt="${esc(work.alt || work.title)}">`;
  const link = work.url ? `<a class="primary-button" href="${esc(safeURL(work.url))}" target="_blank" rel="noopener noreferrer">${['article','comic'].includes(category.id) ? '阅读原文' : '打开作品网站'}</a>` : '';
  browser.hidden = true;
  worksBody.insertAdjacentHTML('beforeend', `<article class="work-detail" data-category="${category.id}"><div class="detail-toolbar"><button class="back-button" data-back-works>${glyph('back')}返回作品</button><span class="detail-meta">${meta}</span></div>
    <div class="detail-scroll" tabindex="0"><h2>${esc(work.title)}</h2>${work.description ? `<p>${esc(work.description)}</p>` : ''}${media}${link}</div></article>`);
  $('[data-back-works]', worksBody).focus({preventScroll:true});
}
function backToWorks() {
  dismissWorkDetail();
  const pane = $('.works-pane', worksBody);
  pane.scrollTop = listScrollTop;
  const item = detailOpener || $('#work-search');
  item.focus({preventScroll:true});
  const bounds = item.getBoundingClientRect(), view = pane.getBoundingClientRect();
  if (bounds.bottom < view.top || bounds.top > view.bottom) item.scrollIntoView({block:'nearest'});
  workMotion.sync();
}
renderWorksShell();

const resumeBody = $('.window-body', windows.get('resume'));
function initResume() {
  if (resumeBody.firstElementChild) return;
  const source = esc(profile.resume);
  resumeBody.innerHTML = `<div class="detail-toolbar resume-toolbar">
    <button type="button" class="secondary-button" data-resume-fit aria-controls="resume-stage">在线预览</button>
    <a class="secondary-button" href="${source}" download>下载 PDF</a>
    <a class="resume-original" href="${source}" target="_blank" rel="noopener">打开原文件</a>
  </div><div class="resume-stage" id="resume-stage">
    <button class="resume-sheet" type="button" aria-label="放大简历" aria-pressed="false">
      <img src="/media/resume-page1.webp" width="1980" height="2800" loading="eager" alt="林舒涵的完整简历，第 1 页，共 1 页">
    </button>
  </div>`;
  $('.resume-sheet', resumeBody).addEventListener('click', event => {
    setResumeZoom(event.currentTarget.getAttribute('aria-pressed') !== 'true');
  });
  $('[data-resume-fit]', resumeBody).addEventListener('click', () => {
    setResumeZoom(false);
    $('.resume-sheet', resumeBody).focus({preventScroll:true});
  });
}
function setResumeZoom(zoomed) {
  const sheet = $('.resume-sheet', resumeBody);
  sheet.setAttribute('aria-pressed', String(zoomed));
  sheet.setAttribute('aria-label', zoomed ? '返回整页预览' : '放大简历');
  const stage = sheet.parentElement;
  stage.dataset.enlarged = String(zoomed);
  stage.scrollTop = stage.scrollLeft = 0;
}
mountContactPanel($('.window-body', windows.get('email')));
rememberTextLinks();

const messagesBody = $('.window-body', windows.get('messages'));
// On phones that resize only the visual viewport, keep the composer above the keyboard.
if (window.visualViewport) {
  const viewport = window.visualViewport;
  const messageWindow = windows.get('messages');
  const fitVisibleArea = () => {
    const contracted = mobile.matches && Math.abs(viewport.scale - 1) < .01 && innerHeight - viewport.height > 100;
    messageWindow.toggleAttribute('data-keyboard', contracted);
    if (!contracted) return;
    const top = Math.max($('.menu-bar').getBoundingClientRect().bottom, viewport.offsetTop) + 4;
    messageWindow.style.setProperty('--keyboard-top', top + 'px');
    messageWindow.style.setProperty('--keyboard-height', (viewport.offsetTop + viewport.height - top - 4) + 'px');
  };
  viewport.addEventListener('resize', fitVisibleArea);
  viewport.addEventListener('scroll', fitVisibleArea);
  fitVisibleArea();
}
const avatar = `<span class="conversation-avatar"><img src="${garlicArt.avatar.tiny}" alt="小蒜瓣头像"><img data-garlic-detail="avatar" alt="" aria-hidden="true"></span>`;
function personAvatar(person) {
  return person.monogram
    ? `<span class="conversation-avatar monogram" aria-hidden="true" style="--avatar-color:${esc(person.color)}">${esc(person.monogram)}</span>`
    : `<span class="conversation-avatar person-avatar"><img src="${esc(person.avatar)}" alt="" width="128" height="128"></span>`;
}
const pin = '<span class="contact-pin" role="img" aria-label="置顶"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="rotate(32 10 10)"><path d="M7 3h6l-1 5 2.5 2v1H5.5v-1L8 8z" fill="currentColor" stroke="none"/><path d="M10 11v6"/></g></svg></span>';
messagesBody.innerHTML = `<div class="messages-layout" data-mobile-pane="chat">
  <aside class="messages-sidebar"><h2>对话</h2>
    <button class="conversation-item" data-contact="garlic" aria-current="true">${avatar}<span class="contact-summary"><strong>小蒜瓣</strong><small>大蒜的作品集 AI 助理</small></span>${pin}</button>
    ${recommendations.map((person,i)=>`<button class="conversation-item" data-contact="${i}" aria-label="${esc(person.name)}，${esc(person.role)}" aria-current="false">${personAvatar(person)}<span class="contact-summary"><strong>${esc(person.name)}</strong><small>${esc(person.quote)}</small></span></button>`).join('')}
  </aside>
  <section class="message-conversation"><header class="conversation-header">
    <button class="conversation-back" data-conversation-back>对话</button>
    <div class="conversation-identity"><span data-contact-avatar>${avatar}</span><div><strong id="message-contact-name" data-contact-name>小蒜瓣</strong><small data-service-status>正在连接…</small><small data-contact-role hidden></small></div></div>
    <button data-chat-new>新对话</button>
  </header><div class="messages-chat" data-chat-view="main"></div>
  <article class="testimonial-content" aria-labelledby="message-contact-name" hidden><div class="recommendation-log" role="log" aria-label="推荐语" aria-live="polite" tabindex="0"></div></article></section></div>`;
const conversationHeader = $('.conversation-header',messagesBody);
const conversationIdentity = $('.conversation-identity',messagesBody);
const recommendationPane = $('.testimonial-content',messagesBody);
recommendationThread = mountRecommendationThread($('.recommendation-log',recommendationPane),reduced);
mainView = mountChatView($('[data-chat-view="main"]'), chatStore, [
  ['实习经历','舒涵做过哪些实习，分别负责什么？'],
  ['未来规划','舒涵接下来想做什么方向的工作？'],
  ['期望薪资','舒涵的期望薪资是多少？'],
  ['项目经历','舒涵有哪些项目经历？'],
]);
mountChatView($('[data-chat-view="floating"]'), chatStore);
function setMessagePane(pane) {
  $('.messages-layout').dataset.mobilePane = pane;
  if (pane==='list') recommendationThread.cancel();
  loadGarlicArt(messagesBody);
}
window.addEventListener('online',()=>loadGarlicArt());
function selectContact(id) {
  const isGarlic = id==='garlic';
  const person = isGarlic ? null : recommendations[Number(id)];
  if (!isGarlic && !person) return;
  const changed = $('.conversation-item[aria-current=true]',messagesBody)?.dataset.contact !== id;
  $$('[data-contact]', messagesBody).forEach(button => button.setAttribute('aria-current', String(button.dataset.contact===id)));
  $('.messages-chat').hidden=!isGarlic; recommendationPane.hidden=isGarlic;
  conversationHeader.toggleAttribute('data-recommendation',!isGarlic);
  $('[data-chat-new]', messagesBody).hidden=!isGarlic; $('[data-service-status]').hidden=!isGarlic;
  if (changed) {
    $('[data-contact-avatar]',conversationIdentity).innerHTML = isGarlic ? avatar : personAvatar(person);
    if (isGarlic) conversationHeader.insertBefore(conversationIdentity,$('[data-chat-new]',conversationHeader));
    else recommendationPane.prepend(conversationIdentity);
  }
  $('[data-contact-name]').textContent = isGarlic ? '小蒜瓣' : person.name;
  $('[data-contact-role]').hidden = isGarlic;
  $('[data-contact-role]').textContent = person?.role || '';
  setMessagePane('chat');
  if (person) recommendationThread.show(person);
  else recommendationThread.cancel();
}
export function openGarlic() { openApp('messages', $('[data-assistant-handle]')); mainView.focus(); }
floating = mountFloatingAssistant($('#floating-assistant'), {
  goMain: openGarlic,
  mainLabel: 'Message',
  defaultAnchor() {
    if (!model.active) return null;
    const slot = $('.assistant-menu-slot').getBoundingClientRect();
    return { x: slot.left, y: Math.max(0, slot.top) };
  },
});
// Double-clicking the floating panel's non-interactive chrome has the same handoff.
$('#quick-chat').addEventListener('dblclick', event => { if (!event.target.closest('button,a,textarea,input,.message-text')) { floating.close(); openGarlic(); } });
let announcement='';
chatStore.subscribe(state => {
  floating.setBusy(state.busy);
  $('[data-service-status]').textContent=state.configured?'作品集 AI 助理':'服务暂时未连接';
  const last=state.transcript.at(-1), key=state.error||(!state.busy&&last?.role==='assistant'?`${last.id}:${last.status}`:'');
  if (key&&key!==announcement) { announcement=key; $('#chat-announcer').textContent=state.error||`小蒜瓣：${assistantPlainText(last.content)}`; }
  if (!state.transcript.length) { announcement=''; $('#chat-announcer').textContent=''; }
});
fetch('/api/status',{cache:'no-store'}).then(response=>response.ok?response.json():null).then(status=>chatStore.setConfigured(Boolean(status?.configured))).catch(()=>chatStore.setConfigured(false));

function loadDialogImage(image, url, onState, {variants, size, retry = false} = {}) {
  const suffix = retry ? '?retry='+Date.now() : '';
  image.dataset.imageState = 'loading';
  image.fetchPriority = 'high';
  onState();
  const complete = () => {
    if (!image.naturalWidth) return;
    image.dataset.imageState = 'ready';
    onState();
  };
  image.onload = () => image.decode ? image.decode().then(complete,complete) : complete();
  image.onerror = () => { image.dataset.imageState = 'error'; onState(); };
  if (variants) {
    image.sizes = size+'px';
    image.srcset = sources(variants,suffix);
  }
  image.src = url+suffix;
}
function showPhoto(index, opener=document.activeElement, album=photoAlbum, retry=false) {
  photoAlbum = album;
  const photos = albums[album];
  currentPhoto=(Number(index)+photos.length)%photos.length;
  $('#photo-previous').disabled = $('#photo-next').disabled = photos.length === 1;
  const photo = photos[currentPhoto];
  const image = document.createElement('img');
  image.id = 'photo-large';
  image.width = photo.width;
  image.height = photo.height;
  image.alt = photo.alt;
  const paper = $('.photo-paper');
  paper.style.setProperty('--photo-ratio',String(photo.width/photo.height));
  paper.style.backgroundImage = photo.enlarged ? `url("${photo.thumbnail}"), url("${photoBases[photo.id]}")` : 'url('+photoBases[photo.id]+')';
  $('#photo-large').replaceWith(image);
  loadDialogImage(image,photo.enlarged || photo.thumbnail,()=>{
    if (image.isConnected) $('#photo-retry').hidden=image.dataset.imageState!=='error';
  },{retry});
  $('#photo-original').href=photo.src;
  const caption = $('#photo-caption');
  caption.textContent = photo.caption || '';
  caption.hidden = !photo.caption;
  $('#photo-counter').textContent = `${currentPhoto+1} / ${photos.length}`;
  if (!$('#photo-dialog').open) { photoOpener=opener; floating.close(); $('#photo-dialog').showModal(); $('#photo-close').focus(); }
}
$('#photo-close').addEventListener('click',()=>$('#photo-dialog').close());
$('#photo-previous').addEventListener('click',()=>showPhoto(currentPhoto-1));
$('#photo-next').addEventListener('click',()=>showPhoto(currentPhoto+1));
$('#photo-retry').addEventListener('click',()=>showPhoto(currentPhoto,photoOpener,photoAlbum,true));
$('#photo-dialog').addEventListener('close',()=>photoOpener?.isConnected&&photoOpener.focus({preventScroll:true}));
$('#photo-dialog').addEventListener('click',event=>{if(event.target===$('#photo-dialog')){const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.target.close();}});

const certificateLink = $('[data-certificate]');
const certificateDialog = $('#certificate-dialog');
const certificateZoom = $('#certificate-zoom');
const certificateHash = '#vietnam-certificate';
const fitImage = $('#certificate-fit'), fullImage = $('#certificate-full');
function updateCertificateRetry() {
  const image = certificateDialog.dataset.expanded === 'true' ? fullImage : fitImage;
  $('#certificate-retry').hidden = image.dataset.imageState !== 'error';
}
function loadCertificateFit(retry = false) {
  const paper = $('.certificate-paper');
  paper.style.backgroundImage = 'url('+certificate.base+')';
  const size = Math.max(1,paper.clientWidth);
  loadDialogImage(fitImage,certificate.variants[0][1],updateCertificateRetry,{variants:certificate.variants,size,retry});
}
function setCertificateZoom(expanded) {
  certificateDialog.dataset.expanded = String(expanded);
  certificateZoom.setAttribute('aria-pressed', String(expanded));
  certificateZoom.textContent = expanded ? '适应窗口' : '实际大小';
  $('.certificate-sheet').scrollTo(0, 0);
  if (expanded && (!fullImage.dataset.imageState || fullImage.dataset.imageState==='error')) {
    loadDialogImage(fullImage,certificateLink.href,updateCertificateRetry,{retry:fullImage.dataset.imageState==='error'});
  }
  updateCertificateRetry();
}
function showCertificate() {
  if (certificateDialog.open) return;
  setCertificateZoom(false);
  certificateDialog.showModal();
  loadCertificateFit(fitImage.dataset.imageState==='error');
  $('#certificate-close').focus({preventScroll:true});
}
function returnFromCertificate() {
  certificateDialog.close();
  if (window.history.state?.certificate) window.history.back();
  else if (location.hash === certificateHash) window.history.replaceState(null, '', location.pathname + location.search);
}
function openLinkedCertificate() {
  if (model.active !== 'notes') openApp('notes');
  certificateLink.scrollIntoView({block:'center', behavior:'instant'});
  showCertificate();
}
certificateLink.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (location.hash !== certificateHash) window.history.pushState({certificate:true}, '', certificateHash);
  showCertificate();
});
certificateZoom.addEventListener('click', () => setCertificateZoom(certificateDialog.dataset.expanded !== 'true'));
$('#certificate-retry').addEventListener('click',()=>{
  if (certificateDialog.dataset.expanded==='true') loadDialogImage(fullImage,certificateLink.href,updateCertificateRetry,{retry:true});
  else loadCertificateFit(true);
});
$('#certificate-close').addEventListener('click', returnFromCertificate);
certificateDialog.addEventListener('cancel', event => { event.preventDefault(); returnFromCertificate(); });
certificateDialog.addEventListener('close', () => certificateLink.focus({preventScroll:true}));
window.addEventListener('popstate', () => {
  if (location.hash === certificateHash && !isLocked) openLinkedCertificate();
  else if (certificateDialog.open) certificateDialog.close();
});

document.addEventListener('click', async event => {
  const target=event.target.closest('button,a'); if (!target) return;
  if (target.dataset.open) openApp(target.dataset.open,target);
  if (target.dataset.note) jumpToNote(target.dataset.note);
  if (target.matches('.side-item[data-category]')) selectCategory(target.dataset.category);
  if (target.dataset.work) openWork(target.dataset.work,target);
  if (target.matches('.recording-play')) {
    const video = target.previousElementSibling;
    video.controls = true;
    video.src = video.dataset.demoSrc;
    target.hidden = true;
    video.focus({preventScroll:true});
    try { await video.play(); }
    catch { if (video.isConnected && video.error) target.hidden = false; }
  }
  if (target.hasAttribute('data-back-works')) backToWorks();
  if (target.dataset.photo!==undefined) showPhoto(target.dataset.photo,target,target.dataset.album);
  if (target.dataset.contact) selectContact(target.dataset.contact);
  if (target.hasAttribute('data-conversation-back')) { setMessagePane('list'); $('.conversation-item[aria-current=true]').focus({preventScroll:true}); }
  if (target.hasAttribute('data-chat-new')) chatStore.newChat();
});
$('#desktop-button').addEventListener('click',showDesktop);
document.addEventListener('pointerdown',()=>{keyboardInput=false;document.body.dataset.input='pointer';},{capture:true});
document.addEventListener('keydown',event=>{
  keyboardInput=true;document.body.dataset.input='keyboard';
  if(event.defaultPrevented)return;
  if ($('#qr-dialog').open || $('#social-dialog').open || certificateDialog.open) return;
  if ($('#photo-dialog').open) { if(event.key==='ArrowLeft'){event.preventDefault();showPhoto(currentPhoto-1);} if(event.key==='ArrowRight'){event.preventDefault();showPhoto(currentPhoto+1);} return; }
  if (event.key==='Escape'&&!$('#quick-chat').hidden) return;
  if (event.key === 'Escape' && model.active === 'resume' && $('.resume-stage', resumeBody)?.dataset.enlarged === 'true') {
    event.preventDefault();
    setResumeZoom(false);
    $('.resume-sheet', resumeBody).focus({preventScroll:true});
    return;
  }
  if (event.key==='Escape'&&model.active) { event.preventDefault(); closeApp(model.active); }
});

// Lock-screen progress is one spring value. Drag tracks the finger; release retains velocity.
const lock=$('#lock-screen'), desktop=$('#desktop');
let progress=0, velocity=0, targetProgress=0, frame=0, lastFrame=0, dragLock=null, wheelTimer=0, isLocked=true;
function paintLock() {
  const p=Math.max(0,Math.min(1,progress));
  lock.style.transform=reduced.matches?'none':`translateY(${-p*innerHeight}px)`;
  lock.style.opacity=String(1-p);
  desktop.style.transform=reduced.matches?'none':`scale(${.975+.025*p})`;
  desktop.style.opacity=String(.35+.65*p);
}
let initialGallery = location.hash === '#photography-sports';
function finishUnlock() {
  loadGarlicArt($('#floating-assistant'));
  isLocked=false;lock.hidden=true;desktop.inert=false;document.body.dataset.locked='false';desktop.style.transform='none';desktop.style.opacity='1';
  workMotion.sync();
  if (location.hash === certificateHash) openLinkedCertificate();
  else if (initialGallery) {
    initialGallery=false;
    openApp('notes');
    const campusGrid = $('#note-campus .photo-grid');
    campusGrid.scrollIntoView({block:'start',behavior:'instant'});
    refreshPreviews(readingPane,campusGrid);
  }
  else (windows.get(model.active) || $('[data-dock=works]')).focus({preventScroll:true});
}
function tick(now) {
  const dt=Math.min((now-(lastFrame||now-16))/1000,.032);lastFrame=now;
  velocity+=(190*(targetProgress-progress)-28*velocity)*dt;progress+=velocity*dt;paintLock();
  if(Math.abs(targetProgress-progress)<.001&&Math.abs(velocity)<.02){progress=targetProgress;velocity=0;frame=0;paintLock();if(targetProgress===1)finishUnlock();return;}
  frame=requestAnimationFrame(tick);
}
function settle(value,initialVelocity=velocity) {
  targetProgress=value;velocity=initialVelocity;
  if(reduced.matches||keyboardInput){cancelAnimationFrame(frame);frame=0;progress=value;paintLock();if(value===1)finishUnlock();return;}
  if(!frame){lastFrame=0;frame=requestAnimationFrame(tick);}
}
export function unlock() { if(isLocked)settle(1); }
function lockDesktop() { if (model.active) stopMedia(windows.get(model.active)); floating.close();clearTimeout(wheelTimer);cancelAnimationFrame(frame);frame=0;progress=0;velocity=0;targetProgress=0;isLocked=true;lock.hidden=false;desktop.inert=true;document.body.dataset.locked='true';workMotion.sync();paintLock();$('#unlock-button').focus({preventScroll:true}); }
$('#unlock-button').addEventListener('click',unlock);$('#lock-button').addEventListener('click',lockDesktop);
lock.addEventListener('wheel',event=>{
  event.preventDefault();if(!isLocked)return;
  if(reduced.matches){if(event.deltaY>0)settle(1);return;}
  cancelAnimationFrame(frame);frame=0;const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
  progress=Math.max(0,Math.min(1,progress+delta/500));velocity=0;paintLock();clearTimeout(wheelTimer);
  if(progress>.16)settle(1);else wheelTimer=setTimeout(()=>settle(progress>.08?1:0),100);
},{passive:false});
lock.addEventListener('pointerdown',event=>{
  if(!isLocked||!event.isPrimary||event.button!==0||event.target.closest('button'))return;
  cancelAnimationFrame(frame);frame=0;dragLock={id:event.pointerId,start:event.clientY,p:progress,lastY:event.clientY,time:performance.now(),v:0};lock.setPointerCapture(event.pointerId);
});
lock.addEventListener('pointermove',event=>{
  if(dragLock?.id!==event.pointerId)return;
  const now=performance.now();dragLock.v=(dragLock.lastY-event.clientY)/Math.max(8,now-dragLock.time)*1000/innerHeight;dragLock.lastY=event.clientY;dragLock.time=now;
  progress=Math.max(0,Math.min(1,dragLock.p+(dragLock.start-event.clientY)/innerHeight));paintLock();
});
function endLockDrag(event){if(dragLock?.id!==event.pointerId)return;const v=dragLock.v,commit=event.type!=='pointercancel'&&(progress>.14||(v>.25&&progress>.025));dragLock=null;if(lock.hasPointerCapture(event.pointerId))lock.releasePointerCapture(event.pointerId);settle(commit?1:0,v);}
lock.addEventListener('pointerup',endLockDrag);lock.addEventListener('pointercancel',endLockDrag);
lock.addEventListener('keydown',event=>{if(['Enter',' ','ArrowUp','PageDown'].includes(event.key)){event.preventDefault();keyboardInput=true;document.body.dataset.input='keyboard';unlock();}});
paintLock();

function settleWindows() {
  for (const element of windows.values()) cancelFlight(element);
  updateWindows();
}
window.addEventListener('resize', () => {
  settleWindows();
  for (const element of windows.values()) { element.style.left = ''; element.style.top = ''; }
  if (isLocked) paintLock();
});
reduced.addEventListener('change', () => {
  settleWindows();
  if (isLocked && frame) settle(targetProgress);
});
const beijing = { timeZone: 'Asia/Shanghai' };
const dateFormat = new Intl.DateTimeFormat('zh-CN', { ...beijing, weekday: 'long', year: 'numeric', day: 'numeric', month: 'long' });
const timeFormat = new Intl.DateTimeFormat('en-GB', { ...beijing, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const menuDate = new Intl.DateTimeFormat('zh-CN', { ...beijing, month: 'long', day: 'numeric' });
const menuWeekday = new Intl.DateTimeFormat('zh-CN', { ...beijing, weekday: 'short' });
let clockMinute;
function updateClock() {
  const now = new Date(), minute = Math.floor(now.getTime() / 60_000);
  if (minute === clockMinute) return;
  clockMinute = minute;
  const time = timeFormat.format(now);
  $('#lock-date').textContent = dateFormat.format(now).replaceAll(',', '');
  $('#lock-time').textContent = time;
  $('#lock-time').dateTime = now.toISOString();
  const menuTime = $('#menu-time');
  menuTime.dateTime = now.toISOString();
  menuTime.setAttribute('aria-label', '北京时间 ' + dateFormat.format(now) + ' ' + time);
  menuTime.innerHTML = `<span class="date-part">${menuDate.format(now)}</span><span class="menu-weekday">${menuWeekday.format(now)}</span><b>${time}</b>`;
}
updateClock(); setInterval(updateClock, 1000); updateWindows();
