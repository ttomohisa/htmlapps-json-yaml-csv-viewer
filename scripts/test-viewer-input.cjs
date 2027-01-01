'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { harness, releases, settle } = require('./viewer-harness.cjs');

const sample = name => readFileSync(path.join(__dirname, '../samples', name), 'utf8');
const plain = data => JSON.parse(JSON.stringify(data));

for (const [label, html] of releases(process.env.VIEWER_SOURCE_ONLY)) {
  test(label + ': literal and folded YAML survive tree copy, formatting and both structured exports', async () => {
    const h = harness(html);
    for (const [source, text] of [
      ['text: |\n  hello # world\n  next\n', 'hello # world\nnext\n'],
      ['text: |\n  hello\n  # keep me\n  world', 'hello\n# keep me\nworld'],
      ['text: |\n  hello\n\n  world\n\n', 'hello\n\nworld\n'],
      ['text: |\n    hello\n      indented', 'hello\n  indented'],
      ['text: | # comment\r\n\r\n  # first\r\n  ---\r\n  ...\r\n  a\tb  \r\n', '\n# first\n---\n...\na\tb  \n'],
      ['text: >\n  one\n  two\n\n  three\n    four\n  five\n', 'one two\nthree\n  four\nfive\n'],
      ['text: >-\n  a\n\n\n  b\n\n', 'a\n\nb'],
      ['text: |+\n  a\n\n\n', 'a\n\n\n'],
      ['text: |2-\n    leading and trailing  \n', '  leading and trailing  '],
      ['text: |\n', '']
    ]) {
      await h.open('block.yaml', source);
      assert.deepEqual(plain(h.state.data), { text }, source);
      h.click(h.buttons('copyValue')[0]);
      assert.equal(h.writes.at(-1), text);
      h.click(h.buttons()[0]);
      assert.deepEqual(JSON.parse(h.writes.at(-1)), { text });
      assert.equal(h.app.parseYAML(h.app.prettyText()).text, text);
      h.app.saveAs('json');
      assert.deepEqual(JSON.parse(h.downloads.at(-1).text), { text });
      h.app.saveAs('yaml');
      assert.equal(h.app.parseYAML(h.downloads.at(-1).text).text, text);
    }
  });

  test(label + ': block bodies stop at siblings and ordinary YAML comments still work', () => {
    const { app } = harness(html);
    const input = [
      'items:', '  - text: |', '      line # data', '    tag: hello # comment',
      '    note: >', '      next', '      line', '  - |', '    body',
      '  - name: "# literal" # comment', "    tag: 'a # b'", 'empty: |', 'next: true'
    ].join('\n');
    assert.deepEqual(plain(app.parseYAML(input)), {
      items: [{ text: 'line # data\n', tag: 'hello', note: 'next line\n' },
        'body\n', { name: '# literal', tag: 'a # b' }], empty: '', next: true
    });
    assert.equal(app.parseYAML(sample('sample.yaml')).owners[1].name, 'Mina');
    const block = app.parseYAML('note: |-\n  Example:\nother: []\nempty: {}');
    const yaml = app.toYAML(block);
    assert.match(yaml, /note: "Example:"/);
    assert.deepEqual(plain(app.parseYAML(yaml)), { note: 'Example:', other: [], empty: {} });
  });

  test(label + ': a single YAML scalar, flow collection or block can be the document', async () => {
    const h = harness(html);
    for (const [source, expected] of [
      ['42', 42], ['null', null], ['true', true], ['0', 0], ['-42', -42], ['false', false],
      ['hello', 'hello'], ['---\n"hello # world"\n...', 'hello # world'], ["''", ''],
      ['https://example.com', 'https://example.com'], ['|\n  hi\n', 'hi\n'],
      ['[1, 2]', [1, 2]], ['{name: Aki}', { name: 'Aki' }]
    ]) {
      await h.open('scalar.yaml', source);
      assert.deepEqual(plain(h.state.data), expected, source);
      assert.deepEqual(plain(h.app.parseYAML(h.app.prettyText())), expected);
      for (const view of ['tree', 'formatted', 'analysis']) {
        h.state.view = view;
        h.app.renderView();
        assert.ok(h.element('#mainPanel').innerHTML);
      }
    }
  });

  test(label + ': YAML overflow stays a string through copy, export and reimport', async () => {
    const h = harness(html);
    await h.open('numbers.yaml', 'n: 1e309\nnested: [-1E+400, 1e3]');
    const expected = { n: '1e309', nested: ['-1E+400', 1000] };
    assert.deepEqual(plain(h.state.data), expected);
    h.click(h.buttons()[0]);
    assert.deepEqual(JSON.parse(h.writes[0]), expected);
    h.app.saveAs('json');
    assert.deepEqual(JSON.parse(h.downloads[0].text), expected);
    h.app.saveAs('yaml');
    assert.deepEqual(plain(h.app.parseYAML(h.downloads[1].text)), expected);
  });

  for (const language of ['ja', 'en']) {
    test(label + ': unsafe numbers never silently change on copy or export (' + language + ')', async () => {
      for (const [name, input] of [['n.yaml', 'n: -0'], ['n.yaml', 'nested: [-0.0]'],
        ['n.json', '{"n":1e309}'], ['n.jsonl', '{"n":-0}\n{"n":1}']]) {
        const h = harness(html, language);
        await h.open(name, input);
        assert.match(h.app.prettyText(), /-0|1e309/);
        h.click(h.buttons()[0]);
        assert.match(h.toast()[1], /error/);
        assert.equal(h.writes.length, 0);
        h.state.view = 'formatted'; h.app.renderView();
        h.click(h.element('#copyFormatted'));
        assert.equal(h.writes.length, 0);
        assert.match(h.toast()[1], /error/);
        h.app.showExport();
        for (const id of ['#saveJsonBtn', '#saveYamlBtn', '#saveCsvBtn']) assert.equal(h.element(id).disabled, true);
        for (const kind of ['json', 'yaml', 'csv']) {
          h.app.saveAs(kind);
          assert.match(h.element('#exportHint').textContent, language === 'ja' ? /非有限数.*-0/ : /non-finite.*-0/i);
          assert.equal(h.downloads.length, 0);
        }
        h.app.saveAs('schema');
        assert.equal(h.downloads[0].name, 'n.schema.json');
      }
    });

    test(label + ': JSONL counts physical lines including leading and embedded blanks (' + language + ')', async () => {
      const h = harness(html, language);
      for (const [input, line] of [['{"a":1}\n\n{"a":}', 3], ['\r\n \t\r\ntrue\r\n\r\n{', 5]]) {
        await h.open('bad.ndjson', input);
        assert.match(h.toast()[0], new RegExp(language === 'ja' ? line + ' 行目' : 'line ' + line));
        assert.equal(h.state.bytes, null);
      }
      await h.open('sample.jsonl', sample('sample.jsonl'));
      assert.equal(h.state.data[2].name, 'Ren');
    });
  }

  test(label + ': recognize repeated YAML mappings before delimiter scores without overriding explicit extensions', async () => {
    const h = harness(html);
    const yaml = 'note: hello, world, again\nmore: x, y, z';
    for (const name of ['note.txt', 'note']) {
      await h.open(name, yaml);
      assert.deepEqual(plain(h.state.data), { note: 'hello, world, again', more: 'x, y, z' });
      assert.equal(h.app.detectFormat(name, sample('sample.csv')), 'csv');
      assert.equal(h.app.detectFormat(name, 'name,note\nAki,example: hello\nMina,example: bye'), 'csv');
      assert.equal(h.app.detectFormat(name, '{"a":1}\n{"a":2}'), 'jsonl');
    }
    for (const [ext, format] of Object.entries({ csv: 'csv', tsv: 'csv', json: 'json', ndjson: 'jsonl', yml: 'yaml' })) {
      assert.equal(h.app.detectFormat('test.' + ext, yaml), format);
    }
  });

  test(label + ': unsuccessful replacements preserve the current data, UI, copy actions, bytes and save name', async () => {
    const h = harness(html);
    const good = sample('sample.json');
    await h.open('sample.json', good);
    h.element('#searchInput').value = 'Aki'; h.app.runSearch();
    const previous = { ...h.state };
    const tree = h.element('#mainPanel').innerHTML;
    for (const fail of [
      () => h.open('broken.json', '{'),
      () => h.app.loadText('invalid.json', '{', 'json'),
      () => h.open('broken.yaml', 'a: 1\n  b: 2'),
      () => h.open('broken.yaml', 'key: [unfinished'),
      () => h.open('broken.jsonl', '{"a":1}\n{'),
      () => h.open('empty.csv', ''),
      () => h.open('unknown.txt', 'unrecognized'),
      () => h.app.loadFile({ name: 'huge.json', size: 50 * 1024 * 1024 + 1 }),
      () => h.app.loadFile({ name: 'unreadable.json', size: 1, async arrayBuffer() { throw Error('Read failed'); } })
    ]) {
      await fail();
      assert.match(h.toast()[1], /error/);
      for (const [key, value] of Object.entries(previous)) assert.equal(h.state[key], value, key);
      assert.equal(h.element('#fileName').textContent, 'sample.json');
      assert.equal(h.element('#mainPanel').innerHTML, tree);
      h.writes.length = 0;
      h.click(h.buttons()[0]); await settle();
      assert.deepEqual(JSON.parse(h.writes[0]), JSON.parse(good));
      h.app.saveAs('json');
      assert.equal(h.downloads.at(-1).name, 'sample.json');
      assert.deepEqual(JSON.parse(h.downloads.at(-1).text), JSON.parse(good));
    }
    h.element('#langBtn').onclick();
    h.click(h.buttons('copyValue')[0]);
    assert.equal(h.writes.at(-1), 'Local Data Viewer');
    h.element('#encodingSelect').value = 'utf-16le'; h.element('#encodingSelect').onchange();
    assert.match(h.toast()[1], /error/);
    assert.equal(h.element('#encodingSelect').value, 'utf-8');
    assert.equal(h.state.bytes, previous.bytes);
    h.element('#encodingSelect').value = 'utf-8'; h.element('#encodingSelect').onchange();
    assert.deepEqual(plain(h.state.data), JSON.parse(good));
    assert.equal(h.toast()[0], '読み込みました');
    await h.open('next.yaml', 'ok: true');
    h.app.saveAs('json');
    assert.equal(h.downloads.at(-1).name, 'next.json');
    assert.deepEqual(JSON.parse(h.downloads.at(-1).text), { ok: true });
  });

  test(label + ': only the latest read can activate a file or re-enable copy, and closing cancels it', async () => {
    const h = harness(html);
    h.load({ previous: 1 });
    const deferred = () => {
      const bytes = Promise.withResolvers();
      const done = h.app.loadFile({ name: 'late.json', size: 2, arrayBuffer: () => bytes.promise });
      return { finish() { bytes.resolve(new TextEncoder().encode('{}').buffer); return done; } };
    };
    const first = deferred(), second = deferred();
    await first.finish();
    h.click(h.buttons()[0]); assert.equal(h.writes.length, 0);
    await h.open('latest.json', '{"latest":true}');
    await second.finish();
    assert.equal(h.state.name, 'latest.json');
    h.click(h.buttons()[0]); assert.deepEqual(JSON.parse(h.writes[0]), { latest: true });
    const third = deferred();
    h.app.reset(); await third.finish();
    assert.equal(h.state.bytes, null);
    assert.equal(h.element('#workspace').classList.contains('active'), false);
  });
}
