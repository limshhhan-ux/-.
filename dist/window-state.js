export function createWindowState(ids) {
  const windows = Object.fromEntries(ids.map(id => [id, { status:'closed', zoomed:false }]));
  let stack = [];
  const known = id => { if (!windows[id]) throw new Error(`Unknown app: ${id}`); };
  return {
    windows,
    get stack() { return [...stack]; },
    get active() { return stack.at(-1) || null; },
    open(id) { known(id); windows[id].status = 'open'; stack = [...stack.filter(key => key !== id), id]; },
    focus(id) { known(id); if (windows[id].status === 'open') stack = [...stack.filter(key => key !== id), id]; },
    close(id) { known(id); windows[id].status = 'closed'; windows[id].zoomed = false; stack = stack.filter(key => key !== id); },
    minimize(id) { known(id); if (windows[id].status === 'open') windows[id].status = 'minimized'; stack = stack.filter(key => key !== id); },
    zoom(id) { known(id); if (windows[id].status === 'open') windows[id].zoomed = !windows[id].zoomed; },
    desktop() { for (const id of stack) windows[id].status = 'minimized'; stack = []; },
  };
}
