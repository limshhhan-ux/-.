import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { Window } from 'happy-dom';
import { photos as travelOriginals } from '../dist/static/intro/photos.js';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('DOM integration: unlock, five apps, window controls, portfolio, photos and shared chat',async t=>{
  const window=new Window({url:'http://127.0.0.1:8787',width:1280,height:900,settings:{disableCSSFileLoading:true,disableJavaScriptFileLoading:true,enableJavaScriptEvaluation:false}});
  const native={fetch:globalThis.fetch,setInterval:globalThis.setInterval};
  let width=1280,clipboard='',requestCount=0,reduceMotion=true;
  const intervals=[];
  Object.defineProperty(window.navigator,'clipboard',{value:{writeText:async text=>{clipboard=text;}}});
  for(const key of ['window','document','navigator','location','HTMLElement','Element','Node','NodeFilter','DocumentFragment','HTMLTemplateElement','DOMParser','CustomEvent','MouseEvent','KeyboardEvent','ResizeObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame']){
    const value=key==='window'?window:window[key];Object.defineProperty(globalThis,key,{value:typeof value==='function'&&['getComputedStyle','requestAnimationFrame','cancelAnimationFrame'].includes(key)?value.bind(window):value,writable:true,configurable:true});
  }
  globalThis.innerWidth=1280;globalThis.innerHeight=900;
  globalThis.matchMedia=query=>({get matches(){return query.includes('reduced-motion')&&reduceMotion||query.includes('640')&&width<=640;},addEventListener(){},removeEventListener(){}});
  window.matchMedia=globalThis.matchMedia;
  globalThis.setInterval=(callback,ms)=>{const timer=native.setInterval(callback,ms);intervals.push(timer);return timer;};
  globalThis.fetch=async(url,options)=>{
    if(url==='/api/status')return Response.json({configured:true});
    assert.equal(url,'/api/chat');requestCount++;
    const body=JSON.parse(options.body);assert.equal(typeof body.sessionId,'string');
    return new Response('data: {"text":"这是测试响应，验证 **同一会话**。"}\n\ndata: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
  };
  try{
    document.write((await fs.readFile(new URL('../dist/index.html',import.meta.url),'utf8')).replace(/<script[^>]*><\/script>/g,''));
    const app=await import('../dist/app.js');
    const $=selector=>document.querySelector(selector),$$=selector=>[...document.querySelectorAll(selector)];
    const click=selector=>{const el=$(selector);assert.ok(el,selector);el.click();return el;};
    const key=(target,key)=>target.dispatchEvent(new window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
    await delay(40);
    await t.test('unlock through keyboard and visit all five destinations',()=>{
      assert.equal($('#desktop').inert,true);key($('#unlock-button'),'Enter');assert.equal($('#lock-screen').hidden,true);assert.equal($('#desktop').inert,false);
      assert.equal(document.activeElement,$('[data-dock=works]'));
      for(const id of ['notes','works','resume','email','messages']){click(`[data-dock=${id}]`);assert.equal($(`#window-${id}`).hidden,false);assert.equal($(`#window-${id}`).dataset.active,'true');click(`#window-${id} [data-action=close]`);assert.equal($(`#window-${id}`).hidden,true);}
    });
    await t.test('focus, zoom, minimize, restore and return to desktop',()=>{
click('[data-dock=notes]');click('#window-notes [data-action=zoom]');assert.equal($('#window-notes').dataset.zoomed,'true');
      assert.equal($('#dock').inert,true);click('#window-notes [data-action=minimize]');assert.equal($('#dock').inert,false);
      click('[data-dock=works]');click('#window-works .close-pill');assert.equal($('#window-works').hidden,true);
      click('[data-dock=notes]');assert.equal($('#window-notes').dataset.zoomed,'true');click('#window-notes [data-action=zoom]');assert.equal($('#window-notes').dataset.zoomed,'false');
    });
    await t.test('eight continuous sections, two independent About albums and focus return',()=>{
      const sections = ['about','what','experience','side','off','photos','travel','campus'];
      assert.deepEqual($$('.note-section').map(el=>el.dataset.section),sections);
      assert.deepEqual($$('.notes-sidebar [data-note]').map(el=>el.dataset.note),sections);
      assert.deepEqual($$('#note-select option').map(el=>el.value),sections);
      assert.equal($$('#note-about img').length,1);
      for (const id of sections) {click('.notes-sidebar [data-note='+id+']');assert.equal($('#note-'+id+' h2').textContent,$('[data-note='+id+']').textContent);}
      assert.deepEqual($$('.interest-list li').map(item=>item.textContent),['🎬 电影','🧳 旅行','⚽ 足球','🎧 氛围音乐','🎸 摇滚','🤖 探索AI世界','✈️ 飞友','🇰🇷 韩语','🇯🇵 日语','📖 阅读']);
      assert.equal($('#note-photos').textContent.trim(),'照片');
      assert.deepEqual($$('#note-travel .photo-caption').map(node=>node.textContent), travelOriginals.map(photo=>photo.caption));
      for (const [id,n] of [['photos',3],['travel',11],['campus',4]]) {
        assert.equal($$('#note-'+id+' .photo-card').length,n);
        const opener=click('#note-'+id+' [data-photo="0"]');
        assert.equal($('#photo-caption').hidden,id!=='travel');
        assert.equal($('#photo-caption').textContent,opener.textContent.trim());
        assert.ok($('#photo-large').alt);
        assert.equal($('#photo-dialog').open,true);click('#photo-previous');assert.equal($('#photo-counter').textContent,n+' / '+n);
        click('#photo-next');assert.equal($('#photo-counter').textContent,'1 / '+n);
        click('#photo-close');assert.equal(document.activeElement,opener);
      }
      click('#window-notes .close-pill');
    });
    await t.test('33 catalogue entries, group navigation, search, details and résumé shortcut',()=>{
      click('[data-dock=works]');assert.equal($$('.work-card').length,8);
      const categories=$$('.works-sidebar [data-category]');
      const counts=categories.map(item=>{
        item.click();
        const n=$$('.work-card').length;
        assert.equal(Number(item.querySelector('.item-count').textContent),n);return n;
      });
      assert.deepEqual(counts,[8,2,5,2,2,8,6]);
      assert.equal($('.side-item[data-category=photography]'),null);
      assert.equal($('#category-select option[value=photography]'),null);
      click('.side-item[data-category=comic]');
      assert.equal($('[data-work=comic-agent-eyes], [data-work=comic-harness]'),null);
      click('.side-item[data-category=video]');click('.work-card[data-work=office]');assert.ok($('video[controls]'));click('[data-back-works]');assert.equal($$('.work-card').length,5);
      click('.side-item[data-category=web]');const search=$('#work-search');search.value='海底';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal($$('.work-card').length,1);click('.work-card[data-work=tide]');assert.equal($('.detail-scroll a').href,'https://below-the-tide.netlify.app/');click('[data-back-works]');
      click('.works-sidebar .resume-tile');assert.equal($('#window-resume').hidden,false);assert.equal($('#window-works').hidden,true);assert.equal($('[data-dock=works]').dataset.status,'minimized');
    });
    await t.test('the résumé uses one file for every action and verified contact actions work',async()=>{
      const file=$('#window-resume a[download]').href;
      assert.ok(file.endsWith('/Shuhan-Lin-resume.pdf'));
      assert.equal(new URL($('.resume-sheet img').src).pathname,'/media/resume-page1.webp');
      assert.equal($('.resume-sheet').getAttribute('aria-pressed'),'false');
      const sheet=click('.resume-sheet');
      assert.equal(sheet.getAttribute('aria-pressed'),'true');
      key(sheet,'Escape');
      assert.equal(sheet.getAttribute('aria-pressed'),'false');
      assert.equal(document.activeElement,sheet);
      assert.deepEqual($$('#window-resume a').map(a=>a.href),[file,file]);
      click('#window-resume .close-pill');click('[data-dock=email]');
      for (const value of ['limshhhan@gmail.com','ybmhwl2-','蒜说天下','@limshhhan']) {
        const button=click('.contact-pane [data-copy="'+value+'"]');await delay(0);assert.equal(clipboard,value);assert.equal(button.textContent,'Copied');
      }
      assert.equal($('#window-email a[href^="mailto:"]').href,'mailto:limshhhan@gmail.com');assert.equal($('#window-email a[href^="weixin:"]').getAttribute('href'),'weixin://');
      const qr=click('[aria-controls="qr-dialog"]');assert.equal($('#qr-dialog').open,true);
      assert.equal($('#open-official-account').getAttribute('href'),'http://weixin.qq.com/r/mp/qxM6Ij3EAWB_rXlB90a5');
      click('#qr-close');assert.equal(document.activeElement,qr);click('#window-email .close-pill');
    });
    await t.test('floating UI and Messages share drafts, response and one request',async()=>{
      click('[data-assistant-handle]');assert.equal($('#quick-chat').hidden,false);
      const input=$('[data-chat-view=floating] textarea');input.value='测试共享草稿';input.dispatchEvent(new window.Event('input',{bubbles:true}));
      click('[data-floating-main]');assert.equal($('#quick-chat').hidden,true);assert.equal($('#window-messages').hidden,false);assert.equal($('[data-chat-view=main] textarea').value,'测试共享草稿');
      const suggestions = $('[data-chat-view=main] [data-chat-suggestions]');
      assert.ok(suggestions.hidden);
      suggestions.firstElementChild.click();
      assert.equal(requestCount,0);
      assert.equal(app.chatStore.getState().draft,'测试共享草稿');
      await app.chatStore.send();assert.equal(requestCount,1);assert.equal(app.chatStore.getState().transcript.length,2);
      assert.match($('[data-chat-view=main] [data-chat-messages]').textContent,/同一会话/);assert.match($('[data-chat-view=floating] [data-chat-messages]').textContent,/同一会话/);
      assert.ok($('[data-chat-view=main] .chat-markdown strong'));
      assert.deepEqual($$('[data-contact] strong').map(item=>item.textContent),['小蒜瓣','Lang DAI','叶子','袁老师']);
      assert.equal(suggestions.hidden,false);
      const prompt=suggestions.firstElementChild;
      assert.deepEqual([...suggestions.children].map(item=>item.textContent),['实习经历','未来规划','期望薪资','项目经历']);
      prompt.click();prompt.click();
      await delay(250);
      assert.equal(requestCount,2);
      assert.equal(app.chatStore.getState().transcript.filter(item=>item.role==='user'&&item.content==='舒涵做过哪些实习，分别负责什么？').length,1);
      click('[data-assistant-handle]');key(document,'Escape');assert.equal($('#quick-chat').hidden,true);assert.equal($('#window-messages').hidden,false);
    });
    await t.test('double click and mobile conversation alternatives reach garlic',async()=>{
      app.showDesktop();const handle=$('[data-assistant-handle]');handle.dispatchEvent(new window.MouseEvent('click',{detail:1,bubbles:true,cancelable:true}));handle.dispatchEvent(new window.MouseEvent('click',{detail:2,bubbles:true,cancelable:true}));assert.equal($('#window-messages').hidden,false);assert.equal($('[data-contact=garlic]').getAttribute('aria-current'),'true');
      width=390;window.happyDOM.setWindowSize({width:390,height:844});window.dispatchEvent(new window.Event('resize'));
      click('[data-conversation-back]');assert.equal($('.messages-layout').dataset.mobilePane,'list');click('[data-contact=garlic]');assert.equal($('.messages-layout').dataset.mobilePane,'chat');
      click('#lock-button');assert.equal($('#lock-screen').hidden,false);$('#lock-screen').dispatchEvent(new window.WheelEvent('wheel',{deltaY:120,bubbles:true,cancelable:true}));assert.equal($('#lock-screen').hidden,true);assert.equal($('#desktop').style.transform,'none');
    });
    await t.test('semantic controls have names and DOM IDs are unique',()=>{
      const allIds=$$('[id]').map(el=>el.id);assert.equal(new Set(allIds).size,allIds.length);
      for(const button of $$('button'))assert.ok(button.getAttribute('aria-label')||button.textContent.trim(),'Unnamed button');
    });
    await t.test('touch drag unlock and rapid close/reopen remain functional with normal motion',async()=>{
      reduceMotion=false;
      click('#lock-button');
      const screen=$('#lock-screen');
      screen.dispatchEvent(new window.PointerEvent('pointerdown',{pointerId:7,isPrimary:true,pointerType:'touch',button:0,clientY:650,bubbles:true}));
      await delay(30);
      screen.dispatchEvent(new window.PointerEvent('pointermove',{pointerId:7,isPrimary:true,pointerType:'touch',clientY:400,bubbles:true}));
      assert.match(screen.style.transform,/translateY\(-/);
      screen.dispatchEvent(new window.PointerEvent('pointerup',{pointerId:7,isPrimary:true,pointerType:'touch',clientY:400,bubbles:true}));
      await delay(1100);
      assert.equal(screen.hidden,true);
      document.dispatchEvent(new window.PointerEvent('pointerdown',{bubbles:true}));
      app.openApp('notes');app.closeApp('notes');app.openApp('notes');await delay(350);
      assert.equal($('#window-notes').hidden,false);assert.equal($('#window-notes').inert,false);assert.equal($('#window-notes').hasAttribute('aria-hidden'),false);
      reduceMotion=true;
    });
  } finally {globalThis.fetch=native.fetch;globalThis.setInterval=native.setInterval;for(const timer of intervals)clearInterval(timer);await window.happyDOM.abort();window.close();}
});
