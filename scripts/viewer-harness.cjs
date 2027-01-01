const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
function releases(sourceOnly = false) {
  const source = fs.readFileSync(path.join(root, 'src/index.template.html'), 'utf8');
  const releases = [['source', source]];
  if (sourceOnly) return releases;
  releases.push(['readable', fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8')]);
  releases.push(['root download', fs.readFileSync(path.join(root, 'json-yaml-csv-viewer.html'), 'utf8')]);
  const wrapper = fs.readFileSync(path.join(root, 'dist/index.self-extract.html'), 'utf8');
  releases.push(['restored self-extract', zlib.gunzipSync(Buffer.from(wrapper.match(/<script id="self-extract-payload" type="application\/octet-stream">([A-Za-z0-9+/=\r\n]+)<\/script>/)[1], 'base64')).toString('utf8')]);
  return releases;
}

const decode = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function harness(html, language = 'en', protocol = 'https:') {
  const elements = new Map(), groups = new Map(), writes = [], copied = [], errors = [], downloads = [];
  let native = text => { writes.push(text); return Promise.resolve(); }, fallback = () => true;
  function element(selector) {
    if (!elements.has(selector)) {
      const classes = new Set();
      const el = { value: '', textContent: '', dataset: {}, style: {}, isConnected: true,
        classList: { add: v => classes.add(v), remove: v => classes.delete(v), contains: v => classes.has(v), toggle: (v, on) => on ? classes.add(v) : classes.delete(v) },
        setAttribute() {}, addEventListener() {}, focus() { document.activeElement = this; }, select() {}, remove() { this.isConnected = false; }, click() {}, showModal() {}, close() {} };
      let content = '';
      Object.defineProperty(el, 'innerHTML', { get: () => content, set: value => {
        content = value;
        for (const old of groups.get(selector) || []) old.isConnected = false;
        const buttons = [...value.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, label]) => {
          const b = { dataset: {}, textContent: decode(label), isConnected: true };
          for (const [, name, val] of attrs.matchAll(/data-([\w-]+)="([^"]*)"/g)) b.dataset[name.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = decode(val);
          const id = attrs.match(/id="([^"]+)"/); if (id) elements.set('#' + id[1], b);
          return b;
        });
        groups.set(selector, buttons);
      }});
      elements.set(selector, el);
    }
    return elements.get(selector);
  }
  const document = {
    querySelector: element,
    querySelectorAll(selector) {
      if (selector === '.tab') return ['tree', 'table', 'formatted', 'analysis'].map(v => { const el = element('#tab-' + v); el.dataset.view = v; return el; });
      const m = selector.match(/^\[data-([\w-]+)\]$/); if (!m) return [];
      const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      return [...groups.values()].flat().filter(b => b.isConnected && Object.hasOwn(b.dataset, key));
    },
    documentElement: {}, addEventListener() {},
    createElement() { return { value: '', style: {}, select() { copied.push(this.value); }, remove() { this.removed = true; } }; },
    body: { appendChild() {} }, execCommand: () => fallback()
  };
  const app = vm.createContext({ document, navigator: { language, clipboard: { writeText: text => native(text) } }, location: { protocol }, TextEncoder, TextDecoder, console: { error: e => errors.push(e) }, setTimeout: () => 1, clearTimeout() {} });
  const start = html.indexOf("'use strict';\nconst $=");
  const end = html.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start, 'locate the application script before the About controls');
  const code = html.slice(start, html.lastIndexOf('})();', end));
  vm.runInContext(code + '\nglobalThis.appState=state;', app);
  app.downloadText = (text, name, type) => downloads.push({ text, name, type });
  return { app, state: app.appState, element, document, writes, copied, errors, downloads,
    async open(name, text) {
      const bytes = new TextEncoder().encode(text);
      await app.loadFile({ name, size: bytes.length, arrayBuffer: async () => bytes.buffer });
    },
    buttons(key = 'copyJson') { return document.querySelectorAll('[data-' + key.replace(/[A-Z]/g, c => '-' + c.toLowerCase()) + ']'); },
    load(value) { app.loadText('test.json', JSON.stringify(value), 'json'); },
    native(fn) { native = fn; }, fallback(fn) { fallback = fn; },
    click(button) { const e = { prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } }; assert.equal(typeof button?.onclick, 'function', 'Expected a bound copy button'); button.onclick(e); return e; },
    toast() { return [element('#toast').textContent, element('#toast').className]; }
  };
}
const settle = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };

module.exports = { releases, harness, settle };
