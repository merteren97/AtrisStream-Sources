const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const prefix = 'https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/';
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const json = relative => JSON.parse(read(relative));
const index = json('repo.json');
const candidates = json('candidates.json');
const methods = ['getHome','browse','search','getDetails','getEpisodes','getStreams'];
const version = /^\d+\.\d+\.\d+$/;
const id = /^[a-z0-9][a-z0-9-]*$/;

function validateMetadata(meta) {
  assert.match(meta.id, id);
  assert.ok(typeof meta.name === 'string' && meta.name.trim());
  assert.match(meta.version, version);
  assert.equal(new URL(meta.baseUrl).protocol, 'https:');
  assert.ok(Array.isArray(meta.supportedTypes) && meta.supportedTypes.length);
  assert.ok(meta.supportedTypes.every(t => ['MOVIE','TV','ANIME','LIVE'].includes(t)));
  assert.equal(new Set(meta.supportedTypes).size, meta.supportedTypes.length);
  assert.ok(Array.isArray(meta.languages) && meta.languages.length);
  assert.ok(meta.languages.every(t => typeof t === 'string' && t.length >= 2));
  assert.equal(new Set(meta.languages).size, meta.languages.length);
}
function validatePlugin(content, driver) {
  let metadata;
  if (driver === 'JS_PLUGIN') {
    const match = content.match(/(?:var|let|const)\s+manifest\s*=\s*(\{[\s\S]*?\})\s*;/);
    assert.ok(match, 'Strict JSON-compatible manifest required');
    metadata = JSON.parse(match[1]);
    new vm.Script(content);
    for (const method of methods) assert.ok(new RegExp('function\\s+' + method + '\\s*\\(').test(content), method);
  } else {
    assert.equal(driver, 'JSON_MANIFEST');
    metadata = JSON.parse(content);
    assert.equal(metadata.driverType, driver);
    for (const key of ['endpoints','selectors']) assert.ok(metadata[key] && typeof metadata[key] === 'object' && !Array.isArray(metadata[key]));
  }
  validateMetadata(metadata);
  return metadata;
}
test('index metadata and published providers', () => {
  assert.ok(index.name);
  assert.match(index.version, version);
  assert.equal(new URL(index.homepage).protocol, 'https:');
  assert.ok(Array.isArray(index.sources));
  const ids = new Set();
  const files = new Set();
  for (const entry of index.sources) {
    assert.ok(!ids.has(entry.id), 'Duplicate ID'); ids.add(entry.id);
    assert.ok(!candidates.candidates.some(c => c.id === entry.id && !['preview', 'verified'].includes(c.status)));
    assert.ok(entry.manifestUrl.startsWith(prefix + 'plugins/'));
    const relative = entry.manifestUrl.slice(prefix.length);
    assert.match(relative, /^plugins\/[a-z0-9][a-z0-9_/-]*\.(js|json)$/);
    assert.ok(!files.has(relative), 'Duplicate plugin URL'); files.add(relative);
    const metadata = validatePlugin(read(relative), entry.driverType);
    for (const key of ['id','name','version','supportedTypes','languages']) assert.deepEqual(entry[key], metadata[key], key);
  }
});
test('candidate registry and review metadata', () => {
  assert.match(candidates.lastReviewed, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Array.isArray(candidates.candidates));
  const ids = new Set();
  for (const candidate of candidates.candidates) {
    assert.match(candidate.id, id);
    assert.ok(!ids.has(candidate.id)); ids.add(candidate.id);
    assert.ok(candidate.name && candidate.notes);
    assert.equal(new URL(candidate.baseUrl).protocol, 'https:');
    assert.ok(['pending','preview','verified','rejected'].includes(candidate.status));
    assert.ok(['unavailable','accessible','unverified'].includes(candidate.homepageReview));
    assert.ok(['unverified','verified'].includes(candidate.apiReview));
    if (candidate.status === 'verified') assert.equal(candidate.apiReview, 'verified');
  }
});
test('both provider templates satisfy metadata and syntax contract', () => {
  validatePlugin(read('templates/plugin.js'), 'JS_PLUGIN');
  validatePlugin(read('templates/manifest.json'), 'JSON_MANIFEST');
  const context = vm.createContext({});
  vm.runInContext(read('templates/plugin.js'), context, {timeout: 1000});
  for (const method of methods) assert.equal(typeof context[method], 'function');
  assert.deepEqual(JSON.parse(vm.runInContext('getHome()', context)), []);
  assert.deepEqual(JSON.parse(vm.runInContext('getStreams("example","MOVIE",null,null)', context)), {streams: [], subtitles: []});
});
test('documentation and schema are present', () => {
  for (const file of ['README.md','README-TR.md']) {
    assert.ok(read(file).includes(prefix + 'repo.json'));
  }
  const schema = json('schemas/repo.schema.json');
  assert.ok(schema.required.includes('sources'));
});
