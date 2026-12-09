import { profile } from './content.js';
import { glyph } from './icons.js';

function dismissible(dialog, closeButton, opener) {
  const restore = () => { if (!dialog.open) opener()?.focus({preventScroll:true}); };
  function dismiss() {
    if (dialog.open) dialog.close();
    restore();
  }
  closeButton.addEventListener('click',dismiss);
  dialog.addEventListener('keydown',event=>{
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    dismiss();
  });
  dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
  dialog.addEventListener('close',restore);
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
  });
}
const copyAttempts = new WeakMap();
const announcedAttempt = new WeakMap();
async function copyAccount(value, button, account, feedback, chinese=false) {
  const normal = chinese ? '复制微信号' : 'Copy';
  const attempt = {};
  clearTimeout(copyAttempts.get(button)?.timer);
  copyAttempts.set(button,attempt);
  announcedAttempt.set(feedback,attempt);
  button.textContent = normal;
  feedback.textContent = '';
  try {
    await navigator.clipboard.writeText(value);
    if (copyAttempts.get(button) !== attempt) return;
    button.textContent = chinese ? '已复制' : 'Copied';
    if (announcedAttempt.get(feedback) === attempt) feedback.textContent = chinese ? '已复制微信号。' : 'Copied ' + value + '.';
    attempt.timer = setTimeout(()=>{
      button.textContent = normal;
      if (announcedAttempt.get(feedback) === attempt) feedback.textContent = '';
    },1700);
  } catch {
    if (announcedAttempt.get(feedback) !== attempt) return;
    button.textContent = normal;
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(account);
    selection.removeAllRanges();
    selection.addRange(range);
    feedback.textContent = chinese ? '请选择微信号并手动复制。' : 'Select the account value and copy it manually.';
  }
}

function mountSocial() {
  const icon = document.getElementById('wechat-social');
  const instagram = document.getElementById('instagram-social');
  icon.innerHTML = glyph('wechat');
  instagram.innerHTML = glyph('instagram');
  instagram.querySelector('svg').insertAdjacentHTML('afterbegin', `<defs>
    <linearGradient id="home-instagram-ink" gradientUnits="userSpaceOnUse" x1="3" y1="22" x2="21" y2="2">
      <stop stop-color="#ffbc65"/><stop offset=".43" stop-color="#ff5880"/><stop offset="1" stop-color="#b28bff"/>
    </linearGradient>
  </defs>`);
  instagram.href = profile.socialLinks[0].url;
  const dialog = document.getElementById('social-dialog');
  const copy = document.getElementById('social-copy');
  const id = document.getElementById('social-wechat-id');
  id.textContent = profile.wechat;
  document.getElementById('social-official-name').textContent = profile.newsletter;
  document.getElementById('social-qr').src = profile.newsletterQR;
  document.getElementById('social-official-link').href = profile.newsletterURL;
  copy.addEventListener('click',()=>copyAccount(profile.wechat,copy,id,document.getElementById('social-status'),true));
  icon.addEventListener('click',()=>{dialog.showModal();copy.focus({preventScroll:true});});
  dismissible(dialog,dialog.querySelector('[data-close-social]'),()=>icon);
}

export function mountContactPanel(root) {
  mountSocial();
  const card = document.createElement('section');
  card.className = 'contact-pane';
  card.lang = 'en';
  card.setAttribute('aria-label','Contact details');
  card.innerHTML = `<h2>Let’s talk.</h2><p class="contact-intro" lang="zh-CN">Hey!~ 你可以在下面这些地方找到我</p><div class="contact-main contact-rows"></div><h3>Also on</h3><div class="contact-secondary contact-rows"></div><p class="copy-status" aria-live="polite" role="status"></p>`;
  root.append(card);
  const feedback = card.querySelector('.copy-status');
  const qr = document.getElementById('qr-dialog');
  const qrClose = document.getElementById('qr-close');
  let qrOpener;
  document.getElementById('official-qr').src = profile.newsletterQR;
  document.getElementById('open-official-account').href = profile.newsletterURL;
  dismissible(qr,qrClose,()=>qrOpener);

  function addRow(group, service, value, icon, label, href) {
    const row = document.createElement('div');
    row.className = 'contact-row';
    row.dataset.service = icon;
    row.innerHTML = `<span class="contact-icon">${glyph(icon)}</span><div class="contact-identity"><span class="contact-service"></span><strong class="account-value"></strong></div><div class="contact-actions"><button type="button" class="contact-copy">Copy</button></div>`;
    const account = row.querySelector('.account-value');
    row.querySelector('.contact-service').textContent = service;
    account.textContent = value;
    const copy = row.querySelector('.contact-copy');
    copy.dataset.copy = value;
    copy.setAttribute('aria-label','Copy ' + service + ' · ' + value);
    const copyValue = () => copyAccount(value,copy,account,feedback);
    copy.addEventListener('click',copyValue);
    const action = document.createElement(href ? 'a' : 'button');
    action.className = 'contact-destination';
    action.textContent = label;
    if (href) {
      action.href = href;
      if (href.startsWith('https:')) { action.target='_blank'; action.rel='noopener noreferrer'; }
      // The anchor's native default requests WeChat during this same activation.
      // Start the clipboard write before leaving the gesture; each result is independent.
      if (href === 'weixin://') action.addEventListener('click',copyValue);
    } else {
      action.type='button'; action.setAttribute('aria-haspopup','dialog'); action.setAttribute('aria-controls',qr.id);
      action.addEventListener('click',()=>{qrOpener=action;qr.showModal();qrClose.focus();});
    }
    row.querySelector('.contact-actions').append(action);
    group.append(row);
  }
  const primary = card.querySelector('.contact-main'), secondary = card.querySelector('.contact-secondary');
  addRow(primary,'WeChat',profile.wechat,'wechat','Open chat','weixin://');
  addRow(primary,'Email',profile.email,'mail','Send email','mailto:'+profile.email);
  for (const social of profile.socialLinks) addRow(secondary,social.platform,social.label,'instagram','Open profile',social.url);
  addRow(secondary,'WeChat Official Account',profile.newsletter,'wechat','Show QR code',null);
}
