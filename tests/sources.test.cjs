const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const prefix = 'https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/';
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const json = relative => JSON.parse(read(relative));
const index = json('repo.json');
const schema = json('schemas/repo.schema.json');
const candidates = json('candidates.json');
const methods = ['getHome', 'browse', 'search', 'getDetails', 'getEpisodes', 'getStreams'];

const semverPattern = new RegExp(schema.properties.version.pattern);
const idPattern = new RegExp(schema.properties.sources.items.properties.id.pattern);
const sha256Pattern = new RegExp(schema.properties.sources.items.properties.sha256.pattern);
const httpsPattern = new RegExp(schema.properties.sources.items.properties.manifestUrl.pattern);

function assertHttpsUri(value, label) {
  assert.equal(typeof value, 'string', `${label} must be a string`);
  assert.match(value, httpsPattern, `${label} must start with https://`);
  const parsed = new URL(value);
  assert.equal(parsed.protocol, 'https:', `${label} must use https:`);
}

function validateMetadata(meta) {
  assert.match(meta.id, idPattern);
  assert.ok(typeof meta.name === 'string' && meta.name.trim());
  assert.match(meta.version, semverPattern);
  assertHttpsUri(meta.baseUrl, `${meta.id}.baseUrl`);
  assert.ok(Array.isArray(meta.supportedTypes) && meta.supportedTypes.length >= 1);
  assert.ok(meta.supportedTypes.every(t => ['MOVIE', 'TV', 'ANIME', 'LIVE'].includes(t)));
  assert.equal(new Set(meta.supportedTypes).size, meta.supportedTypes.length);
  assert.ok(Array.isArray(meta.languages) && meta.languages.length >= 1);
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
    for (const method of methods) {
      assert.ok(new RegExp('function\\s+' + method + '\\s*\\(').test(content), `Missing function ${method}`);
    }
  } else {
    assert.equal(driver, 'JSON_MANIFEST');
    metadata = JSON.parse(content);
    assert.equal(metadata.driverType, driver);
    for (const key of ['endpoints', 'selectors']) {
      assert.ok(metadata[key] && typeof metadata[key] === 'object' && !Array.isArray(metadata[key]), `Missing ${key}`);
    }
  }
  validateMetadata(metadata);
  return metadata;
}

function mockHtmlFor(sourceId) {
  if (sourceId === 'racz') {
    return '<html><script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({
      props: {
        pageProps: {
          initialGrid: [
            {slug: '/movie/123', title: 'Test Movie', release_date: '2024-01-01', poster: '/p.jpg', rating: 8.1}
          ],
          details: {
            title: 'Test Movie',
            desc: 'Test synopsis',
            poster: '/p.jpg',
            background: '/bg.jpg',
            year: 2024,
            score: 8.1,
            categories: ['Drama'],
            duration: 115
          }
        }
      }
    }) + '</script></html>';
  }
  if (sourceId === 'basement') {
    return '<html><a href="/media/tmdb-movie-123-test">Test Movie (2024)</a>' +
      '<script type="application/ld+json">' + JSON.stringify({
        '@type': 'Movie',
        name: 'Test Movie',
        description: 'Test synopsis',
        image: 'https://basement.rest/p.jpg',
        datePublished: '2024-01-01'
      }) + '</script></html>';
  }
  return '<html><a href="/movie/123-test">Test Movie (2024)</a>' +
    '<a href="/watch/123-test">Watch</a>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@type': 'Movie',
      name: 'Test Movie',
      description: 'Test synopsis',
      image: 'https://beta.cno.to/p.jpg',
      datePublished: '2024-01-01'
    }) + '</script></html>';
}

function sampleItemIdFor(sourceId) {
  if (sourceId === 'racz') return '/tr/movie/123';
  if (sourceId === 'basement') return '/media/tmdb-movie-123-test';
  return '/movie/123-test';
}

test('repo.json satisfies every rule in schemas/repo.schema.json and sha256 integrity', () => {
  for (const reqKey of schema.required) {
    assert.ok(Object.hasOwn(index, reqKey), `Missing required top-level field: ${reqKey}`);
  }
  assert.equal(typeof index.name, 'string');
  assert.ok(index.name.trim().length >= 1);
  assert.match(index.version, semverPattern);
  if (index.schemaVersion !== undefined) {
    assert.ok(Number.isInteger(index.schemaVersion) && index.schemaVersion >= 1, 'schemaVersion must be integer >= 1');
  }
  if (index.description !== undefined) {
    assert.equal(typeof index.description, 'string');
  }
  if (index.homepage !== undefined) {
    assertHttpsUri(index.homepage, 'repo.homepage');
  }
  assert.ok(Array.isArray(index.sources));

  const ids = new Set();
  const files = new Set();
  const sourceSchemaProps = schema.properties.sources.items.properties;

  for (const entry of index.sources) {
    for (const reqKey of schema.properties.sources.items.required) {
      assert.ok(Object.hasOwn(entry, reqKey), `Missing required source field ${reqKey} on ${entry.id || 'unknown'}`);
    }

    assert.match(entry.id, idPattern);
    assert.ok(!ids.has(entry.id), `Duplicate source ID: ${entry.id}`);
    ids.add(entry.id);

    assert.ok(!candidates.candidates.some(c => c.id === entry.id && !['preview', 'verified'].includes(c.status)));
    assert.equal(typeof entry.name, 'string');
    assert.ok(entry.name.trim().length >= 1);
    assert.match(entry.version, semverPattern);
    assert.ok(sourceSchemaProps.driverType.enum.includes(entry.driverType));
    assertHttpsUri(entry.manifestUrl, `${entry.id}.manifestUrl`);
    assert.ok(entry.manifestUrl.startsWith(prefix + 'plugins/'));

    if (entry.description !== undefined) {
      assert.equal(typeof entry.description, 'string');
    }
    if (entry.iconUrl !== undefined) {
      assertHttpsUri(entry.iconUrl, `${entry.id}.iconUrl`);
    }
    if (entry.status !== undefined) {
      assert.ok(sourceSchemaProps.status.enum.includes(entry.status), `Invalid status on ${entry.id}`);
    }
    if (entry.playbackMode !== undefined) {
      assert.ok(sourceSchemaProps.playbackMode.enum.includes(entry.playbackMode), `Invalid playbackMode on ${entry.id}`);
    }
    if (entry.minAppVersion !== undefined) {
      assert.match(entry.minAppVersion, semverPattern);
    }

    assert.ok(entry.sha256, `Missing sha256 on ${entry.id}`);
    assert.match(entry.sha256, sha256Pattern);

    const relative = entry.manifestUrl.slice(prefix.length);
    assert.match(relative, /^plugins\/[a-z0-9][a-z0-9_/-]*\.(js|json)$/);
    assert.ok(!files.has(relative), `Duplicate plugin URL: ${relative}`);
    files.add(relative);

    const rawContent = read(relative);
    const actualSha = crypto.createHash('sha256').update(rawContent, 'utf8').digest('hex');
    assert.equal(entry.sha256, actualSha, `SHA-256 mismatch for ${relative}`);

    const metadata = validatePlugin(rawContent, entry.driverType);
    for (const key of ['id', 'name', 'version', 'supportedTypes', 'languages']) {
      assert.deepEqual(entry[key], metadata[key], `Mismatch in ${entry.id}.${key}`);
    }
  }
});

test('sandboxed vm contract and empty-response error handling for every published JS plugin', () => {
  for (const entry of index.sources.filter(s => s.driverType === 'JS_PLUGIN')) {
    const relative = entry.manifestUrl.slice(prefix.length);
    const script = read(relative);

    let mode = 'ok';
    let getCalls = 0;
    const context = vm.createContext({
      httpGet(url) {
        getCalls += 1;
        assert.equal(typeof url, 'string');
        if (mode === 'empty') return '   ';
        if (mode === 'bad-json') return '<script id="__NEXT_DATA__">{invalid</script>';
        if (mode === 'throw') throw new Error('Simulated network failure');
        return mockHtmlFor(entry.id);
      },
      httpPost() {
        return '{}';
      }
    });

    vm.runInContext(script, context, {timeout: 1000});

    for (const method of methods) {
      assert.equal(typeof context[method], 'function', `${entry.id} missing ${method}`);
    }
    for (const key of ['id', 'name', 'version', 'supportedTypes', 'languages']) {
      assert.deepEqual(JSON.parse(JSON.stringify(context.manifest[key])), entry[key]);
    }

    // Empty response must throw and must NOT be cached for 5 minutes.
    mode = 'empty';
    assert.throws(() => context.getHome(), /Empty|invalid/i);
    const callsAfterEmpty = getCalls;

    mode = 'ok';
    const home = context.getHome();
    assert.ok(getCalls > callsAfterEmpty, `${entry.id} cached empty HTML instead of retrying`);
    assert.ok(Array.isArray(home) && home.length >= 1, `${entry.id} getHome should return sections`);

    const browsed = context.browse('MOVIE', 1);
    assert.equal(browsed.page, 1);
    assert.ok(Array.isArray(browsed.items) && browsed.items.length === 1);

    const searched = context.search('Test', 1);
    assert.ok(Array.isArray(searched.items) && searched.items.length >= 1);

    const details = context.getDetails(sampleItemIdFor(entry.id), 'MOVIE');
    assert.equal(details.title, 'Test Movie');
    assert.match(details.browserPlaybackUrl, /^https:\/\//);

    assert.deepEqual(Array.from(context.getEpisodes(sampleItemIdFor(entry.id), 1)), []);
    assert.throws(() => context.getStreams(sampleItemIdFor(entry.id), 'MOVIE', null, null), /browser playback/i);

    mode = 'empty';
    assert.throws(() => context.getDetails(sampleItemIdFor(entry.id), 'MOVIE'), /Empty|invalid/i);

    mode = 'throw';
    assert.throws(() => context.getDetails(sampleItemIdFor(entry.id), 'MOVIE'), /Simulated network failure/);

    if (entry.id === 'racz') {
      mode = 'bad-json';
      assert.throws(() => context.getDetails(sampleItemIdFor(entry.id), 'MOVIE'), /Invalid __NEXT_DATA__ JSON/);
    }
  }
});

test('build-plugins.cjs --check passes with zero drift', () => {
  const output = execFileSync(process.execPath, [path.join(root, 'scripts/build-plugins.cjs'), '--check'], {
    cwd: root,
    encoding: 'utf8'
  });
  assert.match(output, /up to date/i);
});

test('candidate registry and review metadata', () => {
  assert.match(candidates.lastReviewed, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Array.isArray(candidates.candidates));
  const ids = new Set();
  for (const candidate of candidates.candidates) {
    assert.match(candidate.id, idPattern);
    assert.ok(!ids.has(candidate.id));
    ids.add(candidate.id);
    assert.ok(candidate.name && candidate.notes);
    assertHttpsUri(candidate.baseUrl, `candidate.${candidate.id}.baseUrl`);
    assert.ok(['pending', 'preview', 'verified', 'rejected'].includes(candidate.status));
    assert.ok(['unavailable', 'accessible', 'unverified'].includes(candidate.homepageReview));
    assert.ok(['unverified', 'verified'].includes(candidate.apiReview));
    if (candidate.status === 'verified') assert.equal(candidate.apiReview, 'verified');
  }
});

test('both provider templates satisfy metadata, selector, and vm contract', () => {
  validatePlugin(read('templates/plugin.js'), 'JS_PLUGIN');
  const manifestTemplate = validatePlugin(read('templates/manifest.json'), 'JSON_MANIFEST');
  for (const selector of ['cardYear', 'cardRating', 'detailsBackdrop', 'subtitleTrack']) {
    assert.ok(typeof manifestTemplate.selectors[selector] === 'string' && manifestTemplate.selectors[selector].length > 0,
      `templates/manifest.json missing selector ${selector}`);
  }

  const context = vm.createContext({});
  vm.runInContext(read('templates/plugin.js'), context, {timeout: 1000});
  for (const method of methods) assert.equal(typeof context[method], 'function');
  assert.deepEqual(JSON.parse(vm.runInContext('getHome()', context)), []);
  assert.deepEqual(JSON.parse(vm.runInContext('getStreams("example","MOVIE",null,null)', context)), {streams: [], subtitles: []});
});

test('documentation and schema are present', () => {
  for (const file of ['README.md', 'README-TR.md']) {
    const content = read(file);
    assert.ok(content.includes(prefix + 'repo.json'), `${file} missing raw repo.json URL`);
    assert.ok(content.includes('build-plugins.cjs --check'), `${file} missing --check command`);
  }
  assert.ok(schema.required.includes('sources'));
  assert.ok(schema.properties.schemaVersion);
  assert.ok(schema.properties.sources.items.properties.sha256);
});
