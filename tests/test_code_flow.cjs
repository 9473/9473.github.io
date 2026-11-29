const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(join(__dirname, '../assets/code-flow.js'), 'utf8');

function page({ enabled = true, reduced = false } = {}) {
  const queue = new Map(), events = new Map(), added = [];
  let id = 0, scrollY = 0, draws = 0;
  const rect = () => ({ left: 330, right: 950, top: 200 - scrollY, bottom: 30200 - scrollY });
  const section = { getBoundingClientRect: rect };
  const title = { getBoundingClientRect: () => ({ bottom: 400 - scrollY }) };
  const content = { closest: () => section, querySelector: () => title, querySelectorAll: () => [], getBoundingClientRect: rect };
  const context = {
    setTransform() {}, clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    fillText() {}, fillRect() {}, putImageData() {}, drawImage() { draws++; },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
  };
  const document = {
    hidden: false, readyState: 'complete', documentElement: { clientWidth: 1280 },
    querySelector: () => enabled ? content : null,
    createElement: () => ({ style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getContext: () => context }),
    body: { prepend: node => added.push(node) },
    fonts: { ready: { then: callback => callback() } },
    addEventListener: (type, callback) => events.set(type, callback)
  };
  const motion = { matches: reduced, addEventListener: (_, callback) => events.set('motion', callback) };
  const printing = { matches: false, addEventListener: (_, callback) => events.set('print', callback) };
  runInNewContext(script, {
    document, window: { innerHeight: 800, devicePixelRatio: 2, addEventListener: (type, callback) => events.set(type, callback) },
    matchMedia: query => query === 'print' ? printing : motion,
    ResizeObserver: class { observe() {} },
    requestAnimationFrame: callback => { queue.set(++id, callback); return id; },
    cancelAnimationFrame: key => queue.delete(key)
  });
  return {
    document, motion, printing, added, queue, get draws() { return draws; },
    emit: type => events.get(type)(),
    scroll(y) { scrollY = y; events.get('scroll')(); },
    frame(now = 100) {
      const callbacks = [...queue.values()];
      queue.clear();
      for (const callback of callbacks) callback(now);
    }
  };
}

test('ordinary pages create no decoration or animation loop', () => {
  const p = page({ enabled: false });
  assert.equal(p.added.length, 0);
  assert.equal(p.queue.size, 0);
});

test('long posts use a viewport canvas with no interactive controls', () => {
  const p = page();
  p.frame();
  assert.equal(p.added.length, 1);
  assert.equal(p.added[0].attrs['aria-hidden'], 'true');
  assert.equal(p.added[0].width, 2560);
  assert.equal(p.added[0].height, 1600);
  p.scroll(20000);
  p.frame(140);
  assert.equal(p.added[0].height, 1600);
  assert.equal(p.queue.size, 1);
});

test('reduced motion renders once and redraws only on layout/scroll changes', () => {
  const p = page({ reduced: true });
  p.frame();
  assert.equal(p.draws, 1);
  assert.equal(p.queue.size, 0);
  p.scroll(1200);
  p.frame(140);
  assert.equal(p.draws, 2);
  assert.equal(p.queue.size, 0);
  p.motion.matches = false;
  p.emit('motion');
  p.frame(180);
  assert.equal(p.queue.size, 1);
});

test('hidden tabs and print stop rendering, and returning resumes it', () => {
  const p = page();
  p.frame();
  p.document.hidden = true;
  p.emit('visibilitychange');
  assert.equal(p.queue.size, 0);
  p.document.hidden = false;
  p.emit('visibilitychange');
  p.frame(140);
  assert.equal(p.queue.size, 1);
  p.printing.matches = true;
  p.emit('print');
  assert.equal(p.queue.size, 0);
});

test('scrolling beyond the article stops the loop and scrolling back restarts it', () => {
  const p = page();
  p.frame();
  p.scroll(31000);
  p.frame(140);
  assert.equal(p.queue.size, 0);
  p.scroll(1200);
  p.frame(180);
  assert.equal(p.queue.size, 1);
});
