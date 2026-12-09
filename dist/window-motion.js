// Animate an opaque frame, then reveal a full-size document through a moving
// clip. The browser can composite both without resizing the document per frame.
const flights = new Map();

export function sampleWindow(element) {
  if (element.hidden) return null;
  const flight = flights.get(element);
  if (!flight) {
    const box = element.getBoundingClientRect();
    return { box, rest: box, opacity: 1 };
  }
  return {
    box: flight.frame.getBoundingClientRect(),
    rest: flight.rest,
    opacity: Number(getComputedStyle(flight.interior).opacity),
  };
}

export function cancelFlight(element) {
  const flight = flights.get(element);
  if (!flight) return;
  flights.delete(element);
  for (const animation of flight.animations) animation.cancel();
  element.removeAttribute('data-flight');
  element.style.left = flight.left;
  element.style.top = flight.top;
  for (const name of ['--flight-width','--flight-height','--seed-width']) element.style.removeProperty(name);
}

export function unfoldWindow(element, { from, to, rest, opening, opacity, onFinish }) {
  const frame = element.querySelector('.window-miniature');
  const interior = element.querySelector('.window-interior');
  const seed = element.querySelector('.window-seed-bar');
  const flight = { frame, interior, rest, left: element.style.left, top: element.style.top, animations: [] };
  flights.set(element, flight);
  element.style.left = rest.left + 'px';
  element.style.top = rest.top + 'px';
  element.style.setProperty('--flight-width', rest.width + 'px');
  element.style.setProperty('--flight-height', rest.height + 'px');
  element.style.setProperty('--seed-width', Math.max(18, (opening ? from.width : to.width) - 2) + 'px');
  element.dataset.flight = opening ? 'opening' : 'leaving';

  const duration = opening ? 420 : 240;
  const options = { duration, fill: 'both' };
  const easing = opening ? 'cubic-bezier(.31,.71,.21,1)' : 'cubic-bezier(.48,.04,.7,1)';
  const holdMiniature = opening && opacity < 0.01;
  function travel(node, project) {
    const first = project(from), last = project(to);
    const frames = holdMiniature
      ? [{ ...first, offset: 0 }, { ...first, offset: .085, easing }, last]
      : [{ ...first, easing }, last];
    const animation = node.animate(frames, options);
    flight.animations.push(animation);
    return animation;
  }
  function fade(node, frames) { flight.animations.push(node.animate(frames, options)); }
  const move = box => 'translate3d(' + (box.left - rest.left) + 'px,' + (box.top - rest.top) + 'px,0)';
  const shell = travel(frame, box => ({
    transform: move(box) + ' scale(' + box.width / rest.width + ',' + box.height / rest.height + ')',
  }));
  travel(interior, box => ({
    transform: move(box),
    clipPath: 'inset(0px ' + Math.max(0,rest.width-box.width) + 'px ' + Math.max(0,rest.height-box.height) + 'px 0px round 13px)',
  }));
  travel(seed, box => ({ transform: move(box) }));
  fade(interior, opening
    ? [{ opacity }, { opacity, offset: holdMiniature ? .24 : .04 }, { opacity: 1, offset: .86 }, { opacity: 1 }]
    : [{ opacity }, { opacity: 0, offset: .68 }, { opacity: 0 }]);
  const mini = 1-opacity;
  fade(seed, opening
    ? [{ opacity: mini }, { opacity: mini, offset: .12 }, { opacity: 0, offset: .44 }, { opacity: 0 }]
    : [{ opacity: mini }, { opacity: 1, offset: .82 }, { opacity: 1 }]);
  shell.finished.then(() => {
    if (flights.get(element) !== flight) return;
    cancelFlight(element);
    onFinish();
  }, () => {});
}
