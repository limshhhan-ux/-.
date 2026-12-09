import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindowState } from '../dist/window-state.js';
test('minimized apps restore in front without losing zoom; closed apps reset',()=>{
  const desktop=createWindowState(['notes','works','messages']);
  desktop.open('notes');desktop.zoom('notes');desktop.open('works');
  desktop.minimize('works');assert.equal(desktop.active,'notes');
  desktop.minimize('notes');assert.equal(desktop.active,null);
  desktop.open('notes');assert.equal(desktop.windows.notes.zoomed,true);
  desktop.close('notes');assert.equal(desktop.windows.notes.zoomed,false);
});
test('show desktop preserves open applications and focus cannot resurrect closed apps',()=>{
  const desktop=createWindowState(['notes','works','messages']);
  desktop.open('notes');desktop.open('works');desktop.open('notes');
  assert.deepEqual(desktop.stack,['works','notes']);
  desktop.desktop();assert.equal(desktop.active,null);
  assert.equal(desktop.windows.works.status,'minimized');
  desktop.focus('messages');assert.equal(desktop.active,null);
  desktop.open('works');assert.equal(desktop.active,'works');
});
