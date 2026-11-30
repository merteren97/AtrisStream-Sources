const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const prefix = 'https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/';
const index = JSON.parse(fs.readFileSync(path.join(root, 'repo.json'), 'utf8'));
const candidates = JSON.parse(fs.readFileSync(path.join(root, 'candidates.json'), 'utf8'));
const methods = ['getHome','browse','search','getDetails','getEpisodes','getStreams'];
test('index includes only valid local, installable plugins', () => {
  assert.match(index.version, /^\d+\.\d+\.\d+$/);
  assert.ok(index.sources.length > 0);
  const ids = new Set();
  for (const entry of index.sources) {
    assert.ok(!ids.has(entry.id)); ids.add(entry.id);
    assert.ok(!candidates.candidates.some(c => c.id === entry.id));
    assert.match(entry.version, /^\d+\.\d+\.\d+$/);
    assert.ok(entry.manifestUrl.startsWith(prefix + 'plugins/'));
    const relative = entry.manifestUrl.slice(prefix.length);
    assert.ok(!relative.includes('..'));
    const content = fs.readFileSync(path.join(root, relative), 'utf8');
    let metadata;
    if (entry.driverType === 'JS_PLUGIN') {
      const match = content.match(/(?:var|let|const)\s+manifest\s*=\s*(\{[\s\S]*?\})\s*;/);
      assert.ok(match, 'Strict JSON-compatible manifest declaration required');
      metadata = JSON.parse(match[1]);
      new vm.Script(content);
      for (const method of methods) assert.ok(new RegExp('function\\s+' + method + '\\s*\\(').test(content), method);
    } else {
      assert.equal(entry.driverType, 'JSON_MANIFEST');
      metadata = JSON.parse(content);
      assert.equal(metadata.driverType, 'JSON_MANIFEST');
      assert.ok(metadata.endpoints && metadata.selectors);
    }
    for (const key of ['id','name','version','supportedTypes','languages']) assert.deepEqual(entry[key], metadata[key], key);
    assert.equal(new URL(metadata.baseUrl).protocol, 'https:');
    assert.ok(entry.supportedTypes.length > 0 && entry.supportedTypes.every(t => ['MOVIE','TV','ANIME','LIVE'].includes(t)));
  }
});
test('demo provider contract and playback URL', () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root,'plugins','demo-hls.js'),'utf8'), ctx, {timeout: 1000});
  const call = expression => JSON.parse(vm.runInContext(expression,ctx,{timeout:1000}));
  const home = call('getHome()');
  const item = home[0].items[0];
  assert.equal(item.sourceId,'atris-demo-hls');
  assert.equal(call('browse("MOVIE",1)').items[0].id,item.id);
  assert.equal(call('browse("TV",1)').items.length,0);
  assert.equal(call('search("hls",1)').items[0].id,item.id);
  assert.equal(call('search("not-found",1)').items.length,0);
  assert.equal(call('getDetails("hls-demo","MOVIE")').id,item.id);
  assert.deepEqual(call('getEpisodes("hls-demo",1)'),[]);
  const result=call('getStreams("hls-demo","MOVIE",null,null)');
  assert.equal(result.streams[0].format,'HLS');
  assert.match(result.streams[0].url,/^https:\/\/.*\.m3u8$/);
  assert.deepEqual(call('getStreams("unknown","MOVIE",null,null)').streams,[]);
});
