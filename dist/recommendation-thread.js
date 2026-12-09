// Each selection owns one pending timer. Returning to a person reads the complete
// local quote, even if their first delivery was interrupted.
export function mountRecommendationThread(log, reducedMotion) {
  const visited = new Set();
  let selected = null;
  let timer;

  function cancel() {
    clearTimeout(timer);
    selected = null;
    log.querySelector('.recommendation-typing')?.remove();
  }
  function bubble(text, arriving) {
    const item = document.createElement('div');
    item.className = arriving ? 'message recommendation-arrival' : 'message';
    const body = document.createElement('p');
    body.className = 'message-text';
    body.textContent = text;
    item.append(body);
    return item;
  }
  function show(person) {
    if (selected === person) return;
    cancel();
    selected = person;
    const split = person.secondBubbleAt ? person.quote.indexOf(person.secondBubbleAt) : -1;
    const parts = split > 0 ? [person.quote.slice(0,split), person.quote.slice(split)] : [person.quote];
    const instant = visited.has(person) || reducedMotion.matches;
    visited.add(person);
    log.replaceChildren();
    log.scrollTop = 0;
    if (instant) {
      log.append(...parts.map(text=>bubble(text,false)));
      return;
    }
    function indicate(index) {
      if (selected !== person) return;
      const typing = document.createElement('span');
      typing.className = 'recommendation-typing';
      typing.setAttribute('aria-hidden','true');
      typing.innerHTML = '<i></i><i></i><i></i>';
      log.append(typing);
      timer = setTimeout(()=>{
        if (selected !== person || typing.parentNode !== log) return;
        typing.replaceWith(bubble(parts[index],true));
        if (index+1 < parts.length) indicate(index+1);
      },index===0 ? 390 : 670);
    }
    timer = setTimeout(()=>indicate(0),80);
  }
  reducedMotion.addEventListener('change',()=>{
    if (reducedMotion.matches && selected) {
      const person = selected;
      cancel();
      show(person);
    }
  });
  return { show, cancel };
}
