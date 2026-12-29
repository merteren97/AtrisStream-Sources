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

// Reference encoder for MovyCipher (mvm1) used in offline unit/E2E tests.
function encryptMvm1ForTest(plaintext, seed, mediaId) {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174
  ];
  const mix = e => {
    e >>>= 0;
    e ^= e >>> 16;
    e = Math.imul(e, 0x85ebca6b) >>> 0;
    e ^= e >>> 13;
    e = Math.imul(e, 0xc2b2ae35) >>> 0;
    return (e ^ (e >>> 16)) >>> 0;
  };
  const rotl = (e, a) => {
    e >>>= 0;
    a &= 31;
    return a === 0 ? e : ((e << a) | (e >>> (32 - a))) >>> 0;
  };
  let fnv = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    fnv = Math.imul(fnv ^ seed.charCodeAt(i), 0x01000193) >>> 0;
  }
  const S = new Array(61);
  let n = mix(mix(fnv) ^ mix((Number(mediaId) >>> 0) ^ 0x9e3779b9)) >>> 0;
  for (let i = 0; i < 8; i++) {
    if ((i * (i + 1) & 1) === 0) {
      const idx = n % 61;
      n = rotl((n + 0x9e3779b9) >>> 0, 7 + (i & 7));
      S[idx] = (n ^ mix(n)) >>> 0;
      n = mix((n + idx) >>> 0);
    } else {
      S[i] = K[i & 15];
    }
  }
  let acc = mix(0xa5a5a5a5 ^ n) >>> 0;
  const plainBuf = Buffer.concat([Buffer.from([109, 118, 109, 49]), Buffer.from(plaintext, 'utf8')]);
  const out = Buffer.alloc(plainBuf.length);
  let step = 0;
  for (let i = 0; i < plainBuf.length;) {
    const idx = acc % 61;
    const inS = 0 - Number(idx in S);
    const val = S[idx] >>> 0;
    const c = Math.imul(0x9e3779b9, (step++) + 1) >>> 0;
    const x = (val ^ c) >>> 0;
    let b = ((acc ^ x) >>> 0 | (acc & x & inS) >>> 0) >>> 0;
    b = (rotl((b + acc) >>> 0, idx & 31) ^ rotl(acc, Math.imul(idx, 7) & 31)) >>> 0;
    acc = mix((b + 0x9e3779b9) >>> 0);
    S[idx] = acc >>> 0;
    const w = acc >>> 0;
    out[i] = plainBuf[i] ^ (w & 255);
    if (i + 1 < plainBuf.length) out[i + 1] = plainBuf[i + 1] ^ ((w >>> 8) & 255);
    if (i + 2 < plainBuf.length) out[i + 2] = plainBuf[i + 2] ^ ((w >>> 16) & 255);
    if (i + 3 < plainBuf.length) out[i + 3] = plainBuf[i + 3] ^ ((w >>> 24) & 255);
    i += 4;
  }
  return out.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

test('repo.json satisfies every rule in schemas/repo.schema.json and sha256 integrity', () => {
  assert.ok(Buffer.byteLength(read('repo.json')) <= 2 * 1024 * 1024, 'Index exceeds webOS 2 MiB limit');
  for (const reqKey of schema.required) {
    assert.ok(Object.hasOwn(index, reqKey), `Missing required top-level field: ${reqKey}`);
  }
  assert.equal(typeof index.name, 'string');
  assert.ok(index.name.trim().length >= 1);
  assert.match(index.version, semverPattern);
  assert.equal(index.version, '2.0.0');
  assert.equal(index.schemaVersion, 2);
  if (index.description !== undefined) {
    assert.equal(typeof index.description, 'string');
  }
  if (index.homepage !== undefined) {
    assertHttpsUri(index.homepage, 'repo.homepage');
  }
  assert.ok(Array.isArray(index.sources));
  assert.equal(index.sources.length, 9);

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
    assert.equal(entry.status, 'stable');
    assert.equal(entry.playbackMode, 'native');

    if (entry.description !== undefined) {
      assert.equal(typeof entry.description, 'string');
    }
    if (entry.iconUrl !== undefined) {
      assertHttpsUri(entry.iconUrl, `${entry.id}.iconUrl`);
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
    assert.ok(Buffer.byteLength(rawContent) <= 512 * 1024, relative + " exceeds webOS 512 KiB limit");
    const actualSha = crypto.createHash('sha256').update(rawContent, 'utf8').digest('hex');
    assert.equal(entry.sha256, actualSha, `SHA-256 mismatch for ${relative}`);

    const metadata = validatePlugin(rawContent, entry.driverType);
    for (const key of ['id', 'name', 'version', 'supportedTypes', 'languages']) {
      assert.deepEqual(entry[key], metadata[key], `Mismatch in ${entry.id}.${key}`);
    }
  }
});

test('racz.js pure-JS mvm1 cipher round-trip works in QuickJS-like VM without atob or TextDecoder', () => {
  const script = read('plugins/racz.js');
  const context = vm.createContext({
    httpGet() { return '{}'; },
    httpPost() { return '{}'; }
  });
  vm.runInContext(script, context, {timeout: 1000});

  const payload = JSON.stringify({
    sources: [{quality: '1080p', url: 'https://cdn.example.com/master.m3u8'}],
    note: 'Türkçe ğüşıöç ĞÜŞİÖÇ'
  });
  const seed = '59880502.bbmcevrvli6qT7WuwYHMFF';
  const mediaId = 278;
  const encrypted = encryptMvm1ForTest(payload, seed, mediaId);
  const decrypted = context.decryptMvm1(encrypted, seed, mediaId);
  assert.equal(decrypted, payload);
});

test('racz.js mock E2E contract for Movie, TV, Anime and error handling', () => {
  const script = read('plugins/racz.js');
  let mode = 'ok';
  let getCalls = 0;

  const mockMovieEnc = encryptMvm1ForTest(JSON.stringify({
    sources: [{quality: '1080p', url: 'https://cdn.example.com/movie/master.m3u8'}],
    subtitles: [{url: 'https://cdn.example.com/sub.vtt', language: 'tr', display: 'Turkish', format: 'vtt'}]
  }), 'test-seed-278', 278);

  const mockTvEnc = encryptMvm1ForTest(JSON.stringify({
    sources: [{quality: '720p', url: 'https://cdn.example.com/tv/master.m3u8'}],
    subtitles: []
  }), 'test-seed-243006', 243006);

  const context = vm.createContext({
    httpGet(url) {
      getCalls += 1;
      assert.equal(typeof url, 'string');
      if (mode === 'empty') return '   ';
      if (mode === 'throw') throw new Error('Simulated network failure');

      if (url.includes('/discover/movie')) {
        return JSON.stringify({page: 1, total_pages: 5, results: [{id: 278, title: 'Esaretin Bedeli', release_date: '1994-09-23', poster_path: '/p.jpg', vote_average: 8.7}]});
      }
      if (url.includes('/discover/tv')) {
        return JSON.stringify({page: 1, total_pages: 5, results: [{id: 243006, name: 'Test Dizi', first_air_date: '2024-01-01', poster_path: '/tv.jpg', vote_average: 8.2}]});
      }
      if (url.includes('anime.vidy.st/api/filter')) {
        return JSON.stringify({success: true, results: {totalPages: 3, data: [{slug: 'solo-leveling-3eukp/ep-1', animeId: '7457', title: 'Solo Leveling', poster: 'https://cdn.example.com/a.jpg', rating: '8.87'}]}});
      }
      if (url.includes('/search/multi')) {
        return JSON.stringify({page: 1, total_pages: 1, results: [{id: 278, media_type: 'movie', title: 'Esaretin Bedeli', release_date: '1994-09-23', poster_path: '/p.jpg', vote_average: 8.7}]});
      }
      if (url.includes('anime.vidy.st/api/search')) {
        return JSON.stringify({success: true, results: {totalPages: 1, data: [{slug: 'solo-leveling-3eukp/ep-1', animeId: '7457', title: 'Solo Leveling', poster: 'https://cdn.example.com/a.jpg', rating: '8.87'}]}});
      }
      if (url.includes('/3/movie/278')) {
        return JSON.stringify({id: 278, title: 'Esaretin Bedeli', original_title: 'The Shawshank Redemption', overview: 'Synopsis', poster_path: '/p.jpg', backdrop_path: '/b.jpg', release_date: '1994-09-23', vote_average: 8.7, genres: [{name: 'Drama'}], runtime: 142, external_ids: {imdb_id: 'tt0111161'}});
      }
      if (url.includes('/3/tv/243006/season/1')) {
        return JSON.stringify({episodes: [{episode_number: 1, name: 'Pilot', overview: 'First', still_path: '/s.jpg', runtime: 45, air_date: '2024-01-01'}]});
      }
      if (url.includes('/3/tv/243006')) {
        return JSON.stringify({id: 243006, name: 'Test Dizi', original_name: 'Test Show', overview: 'TV Synopsis', poster_path: '/tv.jpg', backdrop_path: '/tvb.jpg', first_air_date: '2024-01-01', vote_average: 8.2, genres: [{name: 'Sci-Fi'}], episode_run_time: [45], number_of_seasons: 1, seasons: [{season_number: 1, name: 'Season 1', episode_count: 8}], external_ids: {imdb_id: 'tt9999999'}});
      }
      if (url.includes('anime.vidy.st/api/info')) {
        return JSON.stringify({success: true, results: {animeId: '7457', title: 'Solo Leveling', description: 'Anime desc', poster: 'https://cdn.example.com/a.jpg', totalEpisodes: 13, genres: ['Action'], rating: '8.87'}});
      }
      if (url.includes('anime.vidy.st/api/episodes')) {
        return JSON.stringify({success: true, results: {animeId: '7457', episodes: [{id: '114623', episode_no: 1, title: 'Episode 1'}]}});
      }
      if (url.includes('/seed?mediaId=278')) {
        return JSON.stringify({seed: 'test-seed-278'});
      }
      if (url.includes('/seed?mediaId=243006')) {
        return JSON.stringify({seed: 'test-seed-243006'});
      }
      if (url.includes('/miami/sources') && url.includes('tmdbId=278')) {
        return mockMovieEnc;
      }
      if (url.includes('/miami/sources') && url.includes('tmdbId=243006')) {
        return mockTvEnc;
      }
      if (url.includes('/anikoto/sources-id')) {
        return JSON.stringify({mediaSources: {sources: [{server: 'Vidstream', quality: '1080p - SUB', url: 'https://cdn.example.com/anime/master.m3u8'}], subtitles: [{url: 'https://cdn.example.com/anime.vtt', lang: 'en', label: 'English'}]}});
      }
      if (url.includes('subtitles.vidy.st/search')) {
        return JSON.stringify([{url: 'https://subtitles.vidy.st/download?id=1', language: 'tr', display: 'Turkish', format: 'srt'}]);
      }
      throw new Error('Unexpected URL in mock: ' + url);
    },
    httpPost() { return '{}'; }
  });

  vm.runInContext(script, context, {timeout: 1000});

  mode = 'empty';
  assert.throws(() => context.getHome(), /Empty|invalid/i);
  const callsAfterEmpty = getCalls;

  mode = 'ok';
  const home = context.getHome();
  assert.ok(getCalls > callsAfterEmpty);
  assert.equal(home.length, 3);
  assert.equal(home[2].items[0].id, 'anime:solo-leveling-3eukp|7457');

  const browsed = context.browse('MOVIE', 1);
  assert.equal(browsed.page, 1);
  assert.equal(browsed.hasNextPage, true);
  assert.equal(browsed.items[0].id, 'movie:278');

  const searched = context.search('Solo', 1);
  assert.equal(searched.items.length, 2);

  // Movie E2E
  const movieDetails = context.getDetails('movie:278', 'MOVIE');
  assert.equal(movieDetails.title, 'Esaretin Bedeli');
  assert.equal(movieDetails.browserPlaybackUrl, undefined);
  const movieStreams = context.getStreams('movie:278', 'MOVIE', null, null);
  assert.ok(movieStreams.streams.length >= 1);
  assert.match(movieStreams.streams[0].url, /\.m3u8$/);
  assert.equal(movieStreams.streams[0].headers.Referer, 'https://www.racz.to/');
  assert.ok(movieStreams.subtitles.length >= 1);

  // TV E2E
  const tvDetails = context.getDetails('tv:243006', 'TV');
  assert.equal(tvDetails.seasons.length, 1);
  assert.equal(tvDetails.browserPlaybackUrl, undefined);
  const tvEpisodes = context.getEpisodes('tv:243006', 1);
  assert.equal(tvEpisodes.length, 1);
  const tvStreams = context.getStreams('tv:243006', 'TV', 1, 1);
  assert.ok(tvStreams.streams.length >= 1);
  assert.match(tvStreams.streams[0].url, /\.m3u8$/);

  // Anime E2E
  const animeDetails = context.getDetails('anime:solo-leveling-3eukp|7457', 'ANIME');
  assert.equal(animeDetails.browserPlaybackUrl, undefined);
  const animeEps = context.getEpisodes('anime:solo-leveling-3eukp|7457', 1);
  assert.equal(animeEps.length, 1);
  const animeStreams = context.getStreams('anime:solo-leveling-3eukp|7457', 'ANIME', 1, 1);
  assert.ok(animeStreams.streams.length >= 1);
  assert.match(animeStreams.streams[0].url, /\.m3u8$/);

  mode = 'throw';
  assert.throws(() => context.getDetails('movie:999', 'MOVIE'), /Simulated network failure/);
});

test('cno.js mock E2E contract for Anime and error handling', () => {
  const script = read('plugins/cno.js');
  let mode = 'ok';
  let getCalls = 0;

  const context = vm.createContext({
    httpGet(url) {
      getCalls += 1;
      assert.equal(typeof url, 'string');
      if (mode === 'empty') return '   ';
      if (mode === 'throw') throw new Error('Simulated network failure');

      if (url.includes('/api/anime/browse')) {
        return JSON.stringify({
          page: 1,
          hasNextPage: true,
          items: [{id: 1642, anilistId: 21, title: 'One Piece', year: 1999, score: 8.72, poster: '/api/anime/cover?key=abc'}]
        });
      }
      if (url.includes('/api/anime/series/1642')) {
        return JSON.stringify({
          id: 1642,
          anilistId: 21,
          title: 'One Piece',
          synopsis: 'Pirate King',
          poster: '/api/anime/cover?key=abc',
          banner: '/api/anime/cover?key=def',
          year: 1999,
          score: 8.72,
          duration: 24,
          genres: ['Action'],
          episodeCount: 1,
          episodes: [{number: 1, title: "I'm Luffy!", thumbnail: '/api/anime/art/still/21/1', runtime: 25, description: 'Ep 1'}]
        });
      }
      if (url.includes('/library.json')) {
        return '[{"id":20,"lib":{"folder":"20-naruto"}},{"id":21,"title":"ONE PIECE","lib":{"folder":"21-one-piece"}}]';
      }
      throw new Error('Unexpected URL in mock: ' + url);
    },
    httpPost() { return '{}'; }
  });

  vm.runInContext(script, context, {timeout: 1000});

  mode = 'empty';
  assert.throws(() => context.getHome(), /Empty|invalid/i);
  const callsAfterEmpty = getCalls;

  mode = 'ok';
  const home = context.getHome();
  assert.ok(getCalls > callsAfterEmpty);
  assert.equal(home.length, 1);
  assert.equal(home[0].items[0].id, '1642|21');
  assert.equal(home[0].items[0].posterUrl, 'https://beta.cno.to/api/anime/cover?key=abc');

  const browsed = context.browse('ANIME', 1);
  assert.equal(browsed.items.length, 1);
  assert.equal(browsed.hasNextPage, true);

  const searched = context.search('One Piece', 1);
  assert.equal(searched.items.length, 1);

  const details = context.getDetails('1642|21', 'ANIME');
  assert.equal(details.title, 'One Piece');
  assert.equal(details.browserPlaybackUrl, undefined);

  const episodes = context.getEpisodes('1642|21', 1);
  assert.equal(episodes.length, 1);
  assert.equal(episodes[0].episodeNumber, 1);

  const streams = context.getStreams('1642|21', 'ANIME', 1, 1);
  assert.equal(streams.streams.length, 1);
  assert.equal(streams.streams[0].url, 'https://beta.cno.to/hls/21-one-piece/E0001/master.m3u8');
  assert.equal(streams.streams[0].headers.Referer, 'https://beta.cno.to/');

  mode = 'throw';
  assert.throws(() => context.getDetails('999|999', 'ANIME'), /Simulated network failure/);
});

test('tranimeizle.js mock E2E contract for Anime, Nuxt payload, wid cookie, and error handling', () => {
  const script = read('plugins/tranimeizle.js');
  let mode = 'ok';
  let getCalls = 0;
  const animeListUrls = [];

  const mockNuxt = JSON.stringify([
    {data: 1, state: 12},
    ['ShallowReactive', 2],
    {'episode-watch': 3},
    {videos: 4},
    [5, 10],
    {id: 6, fansubName: 7, providerName: 8, hls: 9},
    'vid-hls-1',
    'TRanimeizle',
    'AitrVip',
    true,
    {id: 11, fansubName: 7, providerName: 12, hls: 13},
    'vid-embed-2',
    'Filesfm',
    false
  ]);

  const context = vm.createContext({
    httpGet(url) {
      getCalls += 1;
      assert.equal(typeof url, 'string');
      if (mode === 'empty') return '   ';
      if (mode === 'throw') throw new Error('Simulated network failure');

      if (url.includes('/api/anime/schedule')) {
        const dayEntry = {
          anime: {
            slug: 'tetsuryo-izle',
            title: {primary: 'Tetsuryo!'},
            year: 2026,
            posterUrl: 'https://cdn.tranimeizle.me/covers/tetsuryo.webp',
            averageScore: 7.0
          },
          episodeNumber: 10,
          time: '19:40'
        };
        return JSON.stringify({
          week: {
            monday: [dayEntry],
            tuesday: [dayEntry],
            wednesday: [dayEntry],
            thursday: [dayEntry],
            friday: [dayEntry],
            saturday: [dayEntry],
            sunday: [dayEntry]
          }
        });
      }
      if (url.includes('/api/anime/recent?limit=24&offset=0')) {
        return JSON.stringify({
          items: [
            {
              anime: {
                slug: 'flag-izle',
                title: {primary: 'Flag'},
                year: 2006,
                posterUrl: 'https://cdn.tranimeizle.me/covers/flag.webp',
                averageScore: null
              },
              latestEpisode: {number: 4}
            }
          ],
          pagination: {limit: 24, offset: 0, hasMore: true}
        });
      }
      if (url.includes('/api/anime/trending?limit=24&offset=0')) {
        return JSON.stringify({
          items: [
            {
              anime: {
                slug: 'one-piece-izle',
                title: {primary: 'One Piece'},
                year: 1999,
                posterUrl: 'https://cdn.tranimeizle.me/covers/one-piece.webp',
                averageScore: 7.9
              },
              rank: 1
            }
          ],
          pagination: {limit: 24, offset: 0, hasMore: true}
        });
      }
      if (url.includes('/api/anime/popular?limit=24&offset=0')) {
        return JSON.stringify({
          items: [
            {
              slug: 'naruto-shippuuden-izle-5',
              title: {primary: 'Naruto Shippuuden'},
              year: 2007,
              posterUrl: 'https://cdn.tranimeizle.me/covers/naruto.webp',
              averageScore: 7.54
            }
          ],
          pagination: {limit: 24, offset: 0, hasMore: true}
        });
      }
      if (url.includes('/api/anime?limit=24&offset=0')) {
        animeListUrls.push(url);
        return JSON.stringify({
          items: [
            {
              slug: 'naruto-shippuuden-izle-5',
              title: {primary: 'Naruto Shippuuden'},
              year: 2007,
              posterUrl: 'https://cdn.tranimeizle.me/covers/naruto.webp',
              averageScore: 7.54
            }
          ],
          pagination: {limit: 24, offset: 0, hasMore: true}
        });
      }
      if (url.includes('/api/anime/naruto-shippuuden-izle-5/episodes')) {
        return JSON.stringify({
          items: [
            {
              slug: 'naruto-shippuuden-1-bolum-izle-1',
              number: 1,
              title: 'Naruto Shippuuden 1. Bölüm İzle',
              thumbnailUrl: '/img/episode/ep1.webp'
            }
          ],
          pagination: {limit: 500, offset: 0, hasMore: false}
        });
      }
      if (url.includes('/api/anime/naruto-shippuuden-izle-5')) {
        return JSON.stringify({
          slug: 'naruto-shippuuden-izle-5',
          title: {primary: 'Naruto Shippuuden'},
          synopsis: '<p>Ninja <strong>macera</strong> &amp; dostluk.</p>',
          posterUrl: 'https://cdn.tranimeizle.me/covers/naruto.webp',
          bannerUrl: 'https://cdn.tranimeizle.me/banners/naruto.webp',
          year: 2007,
          averageScore: 7.54,
          genres: [{slug: 'aksiyon', name: 'Aksiyon'}],
          duration: '23 min per ep'
        });
      }
      if (url.endsWith('/naruto-shippuuden-1-bolum-izle-1')) {
        return '<html><head><script id="__NUXT_DATA__" type="application/json">' + mockNuxt + '</script></head></html>';
      }
      throw new Error('Unexpected GET URL in mock: ' + url);
    },
    httpPost(url, body) {
      assert.equal(typeof url, 'string');
      if (mode === 'empty') return '   ';
      if (mode === 'throw') throw new Error('Simulated network failure');
      if (url.includes('/api/search/catalog')) {
        const parsed = JSON.parse(body);
        assert.equal(parsed.requests[0].indexName, 'anime');
        return JSON.stringify({
          results: [
            {
              hits: [
                {
                  slug: 'naruto-shippuuden-izle-5',
                  title: {primary: 'Naruto Shippuuden'},
                  year: 2007,
                  posterUrl: 'https://cdn.tranimeizle.me/covers/naruto.webp',
                  averageScore: 7.54
                }
              ],
              nbPages: 3
            }
          ]
        });
      }
      throw new Error('Unexpected POST URL in mock: ' + url);
    },
    httpGetResponse(url) {
      assert.equal(url, 'https://www.tranimeizle.live/api/watch/vid-hls-1');
      return {
        status: 200,
        body: '/w/mock-token-123\n',
        headers: {
          'set-cookie': 'wid=mock-wid-abc; Max-Age=15552000; Path=/; HttpOnly'
        }
      };
    }
  });

  vm.runInContext(script, context, {timeout: 1000});

  mode = 'empty';
  assert.throws(() => context.getHome(), /Empty|invalid/i);
  const callsAfterEmpty = getCalls;

  mode = 'ok';
  const home = context.getHome();
  assert.equal(home.length, 4);
  assert.equal(home[0].title, 'Bugün Yayınlananlar');
  assert.equal(home[0].items[0].id, 'tetsuryo-izle');
  assert.equal(home[1].title, 'Son Eklenenler');
  assert.equal(home[1].items[0].id, 'flag-izle');
  assert.equal(home[2].title, 'Trendler');
  assert.equal(home[2].items[0].id, 'one-piece-izle');
  assert.equal(home[3].title, 'Popüler Animeler');
  assert.equal(home[3].items[0].id, 'naruto-shippuuden-izle-5');

  const today = context.browse('ANIME', 1, JSON.stringify({presetId: 'today'}));
  assert.equal(today.items[0].id, 'tetsuryo-izle');
  assert.equal(today.hasNextPage, false);

  const recent = context.browse('ANIME', 1, JSON.stringify({presetId: 'recent'}));
  assert.equal(recent.items[0].id, 'flag-izle');
  assert.equal(recent.hasNextPage, true);

  const trending = context.browse('ANIME', 1, JSON.stringify({presetId: 'trending'}));
  assert.equal(trending.items[0].id, 'one-piece-izle');
  assert.equal(trending.hasNextPage, true);

  const popular = context.browse('ANIME', 1, JSON.stringify({presetId: 'popular'}));
  assert.equal(popular.items[0].id, 'naruto-shippuuden-izle-5');
  assert.equal(popular.hasNextPage, true);

  const byScore = context.browse('ANIME', 1, JSON.stringify({presetId: 'score'}));
  assert.equal(byScore.items.length, 1);
  assert.equal(byScore.hasNextPage, true);
  assert.ok(animeListUrls.at(-1).includes('sort=score'));

  const byYear = context.browse('ANIME', 1, JSON.stringify({presetId: 'year'}));
  assert.equal(byYear.items.length, 1);
  assert.equal(byYear.hasNextPage, true);
  assert.ok(animeListUrls.at(-1).includes('sort=year'));

  const genreWithScore = context.browse('ANIME', 1, JSON.stringify({presetId: 'score', genre: 'Aksiyon'}));
  assert.equal(genreWithScore.items.length, 1);
  assert.ok(animeListUrls.at(-1).includes('sort=score'));
  assert.ok(animeListUrls.at(-1).includes('genre=aksiyon'));

  const genreDefaultSort = context.browse('ANIME', 1, JSON.stringify({genre: 'Aksiyon'}));
  assert.equal(genreDefaultSort.items.length, 1);
  assert.ok(animeListUrls.at(-1).includes('sort=newest'));
  assert.ok(animeListUrls.at(-1).includes('genre=aksiyon'));

  const emptyMovie = JSON.parse(JSON.stringify(context.browse('MOVIE', 1)));
  assert.deepEqual(emptyMovie, {items: [], page: 1, hasNextPage: false});

  const searched = context.search('naruto', 1);
  assert.equal(searched.items.length, 1);
  assert.equal(searched.hasNextPage, true);

  const details = context.getDetails('naruto-shippuuden-izle-5', 'ANIME');
  assert.equal(details.title, 'Naruto Shippuuden');
  assert.equal(details.description, 'Ninja macera & dostluk.');
  assert.deepEqual(JSON.parse(JSON.stringify(details.genres)), ['Aksiyon']);
  assert.deepEqual(JSON.parse(JSON.stringify(details.seasons)), [
    {seasonNumber: 1, name: '1. Sezon', episodes: []}
  ]);

  const episodes = context.getEpisodes('naruto-shippuuden-izle-5', 1);
  assert.equal(episodes.length, 1);
  assert.equal(episodes[0].id, 'naruto-shippuuden-1-bolum-izle-1');
  assert.equal(episodes[0].thumbnailUrl, 'https://www.tranimeizle.live/img/episode/ep1.webp');
  assert.ok(getCalls > callsAfterEmpty);

  const streams = context.getStreams('naruto-shippuuden-izle-5', 'ANIME', 1, 1);
  assert.equal(streams.streams.length, 1);
  assert.equal(streams.streams[0].url, 'https://www.tranimeizle.live/w/mock-token-123');
  assert.equal(streams.streams[0].format, 'HLS');
  assert.equal(streams.streams[0].serverName, 'TRanimeizle (AitrVip)');
  assert.equal(streams.streams[0].audioLang, 'ja');
  assert.equal(streams.streams[0].headers.Cookie, 'wid=mock-wid-abc');
  assert.equal(streams.streams[0].headers.Referer, 'https://www.tranimeizle.live/naruto-shippuuden-1-bolum-izle-1');

  mode = 'throw';
  assert.throws(() => context.getDetails('unknown-slug', 'ANIME'), /Simulated network failure/);
});

function encryptHotstreamForTest(payload, videoId, saltHex, ivHex) {
  const salt = Buffer.from(saltHex, 'hex');
  const password = Buffer.from(videoId, 'utf8');
  let derived = Buffer.alloc(0);
  let prev = Buffer.alloc(0);
  while (derived.length < 48) {
    const hash = crypto.createHash('md5');
    if (prev.length > 0) hash.update(prev);
    hash.update(password);
    hash.update(salt);
    prev = hash.digest();
    derived = Buffer.concat([derived, prev]);
  }
  const key = derived.subarray(0, 32);
  const iv = ivHex ? Buffer.from(ivHex, 'hex') : derived.subarray(32, 48);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  let enc = cipher.update(JSON.stringify(payload), 'utf8');
  enc = Buffer.concat([enc, cipher.final()]);
  return JSON.stringify({ct: enc.toString('base64'), iv: iv.toString('hex'), s: saltHex});
}

test('hdfull720pizle.js QuickJS VM contract, AES-256-CBC decryption, browse/search/details/episodes/streams', () => {
  const script = read('plugins/hdfull720pizle.js');
  let mode = 'ok';
  const fetchedUrls = [];

  const dubSettings = encryptHotstreamForTest(
    {
      video_location: 'https://hotstream.club/list/dub-token',
      strSubtitles: null
    },
    'vid-dub-1',
    '9425d5aa892f7ab7',
    '41aed8eb166776ca7904f8e0f914435e'
  );
  const subSettings = encryptHotstreamForTest(
    {
      video_location: 'https://hotstream.club/list/sub-token',
      strSubtitles: [
        {file: '/upload/subtitles/2026/08/sample.srt', label: 'Türkçe', kind: 'captions', language: 'tr', default: true},
        {file: null, kind: null}
      ]
    },
    'vid-sub-2',
    '0102030405060708',
    '101112131415161718191a1b1c1d1e1f'
  );
  const ep2Settings = encryptHotstreamForTest(
    {
      video_location: 'https://hotstream.club/list/ep2-token',
      strSubtitles: []
    },
    'vid-ep-2',
    'aabbccddeeff0011',
    '00112233445566778899aabbccddeeff'
  );

  const encodeAttr = str => str.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const cardHtml = (slug, title, year, poster) => `
    <div class="listmovie"><div class="movie-box">
      <div class="film-yil">${year}</div>
      <div class="poster"><div class="img"><a href="https://hd720pizle.com/hd/${slug}/">
        <img data-src="${poster}" alt="${title}" />
      </a></div></div>
      <div class="bolum-alt"><div class="film-ismi"><a href="https://hd720pizle.com/hd/${slug}/">${title}</a></div></div>
    </div></div>`;

  const context = vm.createContext({
    httpGet(url) {
      fetchedUrls.push(url);
      if (mode === 'empty') return '';
      if (mode === 'throw') throw new Error('Simulated network failure');

      if (url === 'https://hd720pizle.com/') {
        return `
          ${cardHtml('featured-izle', 'Featured Film (2026)', 2026, '/wp-content/uploads/feat.jpg')}
          <div id="listehizala">
            ${cardHtml('odyssey-izle-s', 'Odyssey &#8211; 2026', 2026, 'https://hd720pizle.com/wp-content/uploads/odyssey.jpg')}
            ${cardHtml('gassal-4-sezon-izle', 'Gassal 4.Sezon', 2026, 'https://hd720pizle.com/wp-content/uploads/gassal.webp')}
          </div>
          <div class="sayfalama"><strong class="on">1</strong><a href="https://hd720pizle.com/page/2/">2</a></div>
          <div id="contentx">${cardHtml('sidebar-extra', 'Sidebar Card', 2020, '/s.jpg')}</div>`;
      }
      if (url === 'https://hd720pizle.com/kategori/dizi/') {
        return `<div id="listehizala">${cardHtml('gassal-4-sezon-izle', 'Gassal 4.Sezon', 2026, 'https://hd720pizle.com/wp-content/uploads/gassal.webp')}</div>
          <div class="sayfalama"><strong class="on">1</strong><a href="https://hd720pizle.com/kategori/dizi/page/2/">2</a></div>`;
      }
      if (url.includes('/kategori/vahsi-bati/') || url.includes('/yil/2025/') || url.includes('/imdb-en-iyiler/') || url.includes('/turkce-dublaj-filmler/') || url.includes('/turkce-altyazili-filmler/') || url.includes('/yerli-filmler/')) {
        return `<div id="listehizala">${cardHtml('odyssey-izle-s', 'Odyssey (2026)', 2026, 'https://hd720pizle.com/wp-content/uploads/odyssey.jpg')}</div><div class="sayfalama"><strong class="on">1</strong></div>`;
      }
      if (url === 'https://hd720pizle.com/?s=odyssey') {
        return `<div id="listehizala">${cardHtml('odyssey-izle-s', 'Odyssey (2026)', 2026, 'https://hd720pizle.com/wp-content/uploads/odyssey.jpg')}</div><div class="sayfalama"><strong class="on">1</strong><a href="https://hd720pizle.com/page/2/?s=odyssey">&raquo;</a></div>`;
      }
      if (url === 'https://hd720pizle.com/?s=missing') {
        return '<html><body><h1>Sonuç bulunamadı</h1></body></html>';
      }
      if (url === 'https://hd720pizle.com/hd/odyssey-izle-s/') {
        return `
          <h1 class="title-border bd-purple">Odyssey (2026)</h1>
          <div class="bolum-ismi">The Odyssey</div>
          <div class="filmplus_sources"><div class="sources">
            <span class="dil current_dil">Türkçe Dublajlı</span>
            <a href="https://hd720pizle.com/hd/odyssey-izle-s/2/" class="post-page-numbers"><span class="dil">Türkçe Altyazılı</span></a>
            <a href="https://hd720pizle.com/hd/odyssey-izle-s/3/" class="post-page-numbers"><span class="dil">Fragman</span></a>
          </div></div>
          <div class="filmalani"><div class="video"><div class="video-container">
            <iframe src="https://hotstream.club/embed/dub1"></iframe>
          </div></div></div>
          <div class="film-afis"><img src="https://hd720pizle.com/wp-content/uploads/odyssey.jpg" /></div>
          <iframe class="trailer-video" src="https://www.youtube.com/embed/trailer123"></iframe>
          <div id="listelements">
            <div class="elements">IMDb: 8,4</div>
            <div class="elements"><a href="/kategori/macera/">Macera</a></div>
            <div class="elements"><a href="/kategori/fantastik/">Fantastik</a></div>
          </div>
          <div id="film-aciklama">Destansı yolculuk &amp; macera.</div>
          <div class="list-item"><span class="infoelements">Oyuncular: </span><a href="/o/a/">Matt Damon</a>, <a href="/o/b/">Tom Holland</a></div>
          <div class="list-item"><span class="infoelements">Yapım Yılı: </span><a href="/yil/2026/">2026</a></div>
          <div class="gallery-item"><a href="https://image.tmdb.org/t/p/original/odyssey-bg.jpg"><img src="x.jpg"/></a></div>`;
      }
      if (url === 'https://hd720pizle.com/hd/odyssey-izle-s/2/') {
        return `<div class="video-container"><iframe src="https://hotstream.club/embed/sub2"></iframe></div>`;
      }
      if (url === 'https://hd720pizle.com/hd/gassal-4-sezon-izle/') {
        return `
          <h1 class="title-border bd-purple">Gassal 4.Sezon</h1>
          <div class="filmplus_sources"><div class="sources">
            <span class="dil current_dil">1.BÖLÜM</span>
            <a href="https://hd720pizle.com/hd/gassal-4-sezon-izle/2/" class="post-page-numbers"><span class="dil">2.BÖLÜM</span></a>
          </div></div>
          <div class="video-container"><iframe src="https://hotstream.club/embed/ep1"></iframe></div>
          <div class="film-afis"><img src="https://hd720pizle.com/wp-content/uploads/gassal.webp" /></div>
          <div id="listelements"><div class="elements"><a href="/kategori/dizi/">Dizi</a></div></div>
          <div id="film-aciklama">Kara mizah dizisi.</div>`;
      }
      if (url === 'https://hd720pizle.com/hd/gassal-4-sezon-izle/2/') {
        return `<iframe src="https://www.youtube.com/embed/skipme"></iframe><div class="video-container"><iframe src="https://hotstream.club/embed/ep2"></iframe></div>`;
      }
      if (url === 'https://hotstream.club/embed/dub1') {
        const cfg = JSON.stringify({videoId: 'vid-dub-1', settings: dubSettings});
        return `<div id="be-player-config" hidden data-config="${encodeAttr(cfg)}"></div>`;
      }
      if (url === 'https://hotstream.club/embed/sub2') {
        const cfg = JSON.stringify({videoId: 'vid-sub-2', settings: subSettings});
        return `<div id="be-player-config" hidden data-config="${encodeAttr(cfg)}"></div>`;
      }
      if (url === 'https://hotstream.club/embed/ep2') {
        const cfg = JSON.stringify({videoId: 'vid-ep-2', settings: ep2Settings});
        return `<div id="be-player-config" hidden data-config="${encodeAttr(cfg)}"></div>`;
      }
      throw new Error('Unexpected GET URL in mock: ' + url);
    },
    httpPost() {
      return '{}';
    }
  });

  vm.runInContext(script, context, {timeout: 1000});

  mode = 'empty';
  assert.throws(() => context.getHome(), /Empty|invalid/i);

  mode = 'ok';
  const home = context.getHome();
  assert.equal(home.length, 3);
  assert.equal(home[0].title, 'Öne Çıkanlar');
  assert.equal(home[0].items[0].id, 'featured-izle');
  assert.equal(home[1].title, 'Son Eklenen Filmler');
  assert.equal(home[1].items.length, 1);
  assert.equal(home[1].items[0].id, 'odyssey-izle-s');
  assert.equal(home[1].items[0].title, 'Odyssey \u2013 2026');
  assert.equal(home[2].title, 'Diziler');
  assert.equal(home[2].items[0].type, 'TV');

  const western = context.browse('MOVIE', 1, JSON.stringify({genre: 'Vahşi Batı'}));
  assert.equal(western.items.length, 1);
  assert.equal(western.hasNextPage, false);
  assert.ok(fetchedUrls.includes('https://hd720pizle.com/kategori/vahsi-bati/'));

  const byYear = context.browse('MOVIE', 2, JSON.stringify({year: 2025}));
  assert.equal(byYear.page, 2);
  assert.ok(fetchedUrls.includes('https://hd720pizle.com/yil/2025/page/2/'));

  const searched = context.search('odyssey', 1);
  assert.equal(searched.items.length, 1);
  assert.equal(searched.hasNextPage, true);

  const emptySearch = context.search('missing', 1);
  assert.equal(emptySearch.items.length, 0);
  assert.equal(emptySearch.hasNextPage, false);

  const movieDetails = context.getDetails('odyssey-izle-s', 'MOVIE');
  assert.equal(movieDetails.type, 'MOVIE');
  assert.equal(movieDetails.rating, 8.4);
  assert.equal(movieDetails.year, 2026);
  assert.equal(movieDetails.backdropUrl, 'https://image.tmdb.org/t/p/original/odyssey-bg.jpg');
  assert.deepEqual(JSON.parse(JSON.stringify(movieDetails.altTitles)), ['The Odyssey']);
  assert.deepEqual(JSON.parse(JSON.stringify(movieDetails.cast)), ['Matt Damon', 'Tom Holland']);
  assert.deepEqual(JSON.parse(JSON.stringify(movieDetails.genres)), ['Macera', 'Fantastik']);

  const movieStreams = context.getStreams('odyssey-izle-s', 'MOVIE', null, null);
  assert.equal(movieStreams.streams.length, 2);
  assert.equal(movieStreams.streams[0].url, 'https://hotstream.club/list/dub-token');
  assert.equal(movieStreams.streams[0].serverName, 'Hotstream (Türkçe Dublajlı)');
  assert.equal(movieStreams.streams[0].audioLang, 'tr');
  assert.equal(movieStreams.streams[0].headers.Accept, '*/*');
  assert.equal(movieStreams.streams[1].url, 'https://hotstream.club/list/sub-token');
  assert.equal(movieStreams.streams[1].serverName, 'Hotstream (Türkçe Altyazılı)');
  assert.equal(movieStreams.streams[1].audioLang, undefined);
  assert.equal(movieStreams.subtitles.length, 1);
  assert.equal(movieStreams.subtitles[0].url, 'https://hotstream.club/upload/subtitles/2026/08/sample.srt');
  assert.equal(movieStreams.subtitles[0].format, 'SRT');
  assert.equal(movieStreams.subtitles[0].isExternal, true);

  const tvDetails = context.getDetails('gassal-4-sezon-izle', 'TV');
  assert.equal(tvDetails.type, 'TV');
  assert.deepEqual(JSON.parse(JSON.stringify(tvDetails.seasons)), [
    {seasonNumber: 4, name: '4. Sezon', episodeCount: 2, episodes: []}
  ]);

  const episodes = context.getEpisodes('gassal-4-sezon-izle', 4);
  assert.equal(episodes.length, 2);
  assert.equal(episodes[1].id, '2');
  assert.equal(episodes[1].episodeNumber, 2);
  assert.equal(episodes[1].title, '2.BÖLÜM');

  const ep2Streams = context.getStreams('gassal-4-sezon-izle', 'TV', 4, 2);
  assert.equal(ep2Streams.streams.length, 1);
  assert.equal(ep2Streams.streams[0].url, 'https://hotstream.club/list/ep2-token');
  assert.equal(ep2Streams.streams[0].format, 'HLS');

  mode = 'throw';
  assert.throws(() => context.getDetails('unknown-slug', 'MOVIE'), /Simulated network failure/);
});

test('movy.js mock E2E contract for Movie, TV, Anime and mvm1 cipher in QuickJS-like VM', () => {
  const script = read('plugins/movy.js');
  const seed = 'movy-seed-2026';
  const context = vm.createContext({
    httpGet(url) {
      if (url === 'https://www.movy.sx/tr') {
        const nextData = {
          props: {
            pageProps: {
              defaultSections: [
                {
                  name: 'Popüler Filmler',
                  movies: [{ id: 550, title: 'Fight Club', mediaType: 'movie', poster: '/fc.jpg', release_date: '1999-10-15', vote_average: 8.4 }]
                }
              ],
              recent4k: [{ id: 1396, title: 'Breaking Bad', slug: '/tv/1396', mediaType: 'tv', poster: '/bb.jpg' }]
            }
          }
        };
        return `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></html>`;
      }
      if (url.startsWith('https://db.wecollege.net/3/discover/movie')) {
        return JSON.stringify({ total_pages: 3, results: [{ id: 550, title: 'Fight Club', poster_path: '/fc.jpg', release_date: '1999-10-15', vote_average: 8.4 }] });
      }
      if (url.startsWith('https://db.wecollege.net/3/search/multi')) {
        return JSON.stringify({ total_pages: 1, results: [{ id: 550, media_type: 'movie', title: 'Fight Club', poster_path: '/fc.jpg' }] });
      }
      if (url.startsWith('https://anime.vidy.st/api/search')) {
        return JSON.stringify({ results: { totalPages: 1, data: [{ slug: '/tr/anime/frieren', title: 'Frieren', poster: '/fr.jpg', rating: '9.1' }] } });
      }
      if (url.startsWith('https://db.wecollege.net/3/movie/550')) {
        return JSON.stringify({
          id: 550,
          title: 'Dövüş Kulübü',
          original_title: 'Fight Club',
          overview: 'Test',
          poster_path: '/fc.jpg',
          backdrop_path: '/fcb.jpg',
          release_date: '1999-10-15',
          vote_average: 8.4,
          runtime: 139,
          genres: [{ name: 'Drama' }],
          credits: { cast: [{ name: 'Brad Pitt' }] },
          external_ids: { imdb_id: 'tt0137523' }
        });
      }
      if (url.startsWith('https://db.wecollege.net/3/tv/1396/season/1')) {
        return JSON.stringify({ episodes: [{ episode_number: 1, name: 'Pilot', air_date: '2008-01-20', runtime: 58 }] });
      }
      if (url === 'https://api.wecollege.net/seed?mediaId=550') {
        return JSON.stringify({ seed, ttlMs: 60000 });
      }
      if (url.startsWith('https://api.wecollege.net/miami/sources')) {
        return encryptMvm1ForTest(JSON.stringify({
          sources: [{ url: 'https://cdn.movy.sx/550/master.m3u8', quality: '1080p' }],
          subtitles: [{ url: 'https://sub.movy.sx/550.vtt', lang: 'en', label: 'English' }]
        }), seed, 550);
      }
      if (url.startsWith('https://subtitles.vidy.st/search?id=550')) {
        return JSON.stringify([{ url: 'https://sub.vidy.st/550-tr.srt', language: 'tr', display: 'Türkçe', format: 'srt' }]);
      }
      throw new Error('Unexpected URL: ' + url);
    },
    httpPost() { return '{}'; }
  });
  vm.runInContext(script, context, { timeout: 2000 });

  const home = context.getHome();
  assert.equal(home.length, 2);
  assert.equal(home[0].items[0].id, '550');
  assert.equal(home[1].items[0].type, 'TV');

  const browsed = context.browse('MOVIE', 1, null);
  assert.equal(browsed.hasNextPage, true);
  assert.equal(browsed.items[0].posterUrl, 'https://www.movy.sx/img/w342/fc.jpg/q50.webp');

  const searched = context.search('fight', 1);
  assert.equal(searched.items.length, 2);
  assert.equal(searched.items[1].id, 'frieren');

  const details = context.getDetails('550', 'MOVIE');
  assert.equal(details.externalIds.imdbId, 'tt0137523');
  assert.deepEqual(JSON.parse(JSON.stringify(details.altTitles)), ['Fight Club']);

  const eps = context.getEpisodes('1396', 1);
  assert.equal(eps[0].id, '1396_s1_e1');

  const streams = context.getStreams('550', 'MOVIE', null, null);
  assert.equal(streams.streams.length, 1);
  assert.equal(streams.streams[0].url, 'https://cdn.movy.sx/550/master.m3u8');
  assert.equal(streams.subtitles.length, 2);
  assert.equal(streams.subtitles[0].language, 'tr');
});

test('movy.js extractNextDataJson and getHome handle Turkish İ characters before __NEXT_DATA__', () => {
  const script = read('plugins/movy.js');
  const nextData = {
    props: {
      pageProps: {
        defaultSections: [
          {
            name: 'Trend Filmler',
            movies: [{ id: 550, title: 'Fight Club', mediaType: 'movie', poster: '/fc.jpg' }]
          }
        ]
      }
    }
  };
  const prefixWithTurkishI = '<html><head><title>' + 'İ'.repeat(48) + ' İzle</title><script>var s="İİİ";</script></head><body>';
  const html = `${prefixWithTurkishI}<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></body></html>`;

  const context = vm.createContext({
    httpGet(url) {
      if (url === 'https://www.movy.sx/tr') return html;
      throw new Error('Unexpected URL: ' + url);
    },
    httpPost() { return '{}'; }
  });
  vm.runInContext(script, context, { timeout: 2000 });

  const extracted = context.extractNextDataJson(html);
  assert.equal(extracted, JSON.stringify(nextData));

  const uppercaseHtml = `${prefixWithTurkishI}<SCRIPT type="application/json" ID='__NEXT_DATA__'>${JSON.stringify(nextData)}</SCRIPT></body></html>`;
  assert.equal(context.extractNextDataJson(uppercaseHtml), JSON.stringify(nextData));

  const home = context.getHome();
  assert.equal(home.length, 1);
  assert.equal(home[0].title, 'Trend Filmler');
  assert.equal(home[0].items[0].id, '550');
  assert.equal(home[0].items[0].title, 'Fight Club');
});

function buildFlixcloudTestFixture({ decryptedPayload, topLevelSubs, topLevelTracks, apiSubs, apiTracks }) {
  // Build minimal valid WASM with _s(i32), _r(i32x5)->i32, _c()->i32
  const fnS = [0x00, 0x20, 0x00, 0x24, 0x00, 0x0b];
  const fnR = [
    0x01, 0x01, 0x7f, // local 5 = i
    0x03, 0x40, // loop
    0x20, 0x05, 0x20, 0x04, 0x49, // i < len
    0x04, 0x40, // if
    0x20, 0x03, 0x20, 0x05, 0x6a, // out + i
    0x20, 0x00, 0x20, 0x05, 0x6a, 0x2d, 0x00, 0x00,
    0x20, 0x01, 0x20, 0x05, 0x6a, 0x2d, 0x00, 0x00, 0x73,
    0x20, 0x02, 0x20, 0x05, 0x6a, 0x2d, 0x00, 0x00, 0x73,
    0x3a, 0x00, 0x00,
    0x20, 0x05, 0x41, 0x01, 0x6a, 0x21, 0x05,
    0x0c, 0x01,
    0x0b, 0x0b, 0x41, 0x00, 0x0b
  ];
  const fnC = [0x00, 0x41, 0x80, 0x10, 0x0b]; // returns 2048

  const xorKey = Buffer.from(Array.from({ length: 32 }, (_, i) => (i * 7 + 3) & 0xff));
  const wasm = [];
  wasm.push(0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00);
  const typeSec = [0x03, 0x60, 0x01, 0x7f, 0x00, 0x60, 0x05, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x01, 0x7f, 0x60, 0x00, 0x01, 0x7f];
  wasm.push(1, typeSec.length, ...typeSec);
  wasm.push(3, 4, 3, 0, 1, 2);
  wasm.push(5, 3, 1, 0, 1);
  wasm.push(6, 6, 1, 0x7f, 0x01, 0x41, 0x00, 0x0b);
  const expSec = [0x03, 0x02, 95, 115, 0x00, 0x00, 0x02, 95, 114, 0x00, 0x01, 0x02, 95, 99, 0x00, 0x02];
  wasm.push(7, expSec.length, ...expSec);
  const codeSec = [0x03, fnS.length, ...fnS, fnR.length, ...fnR, fnC.length, ...fnC];
  wasm.push(10, codeSec.length, ...codeSec);
  const dataSec = [0x01, 0x00, 0x41, 0x80, 0x10, 0x0b, 32, ...xorKey];
  wasm.push(11, dataSec.length, ...dataSec);
  const wasmB64 = Buffer.from(wasm).toString('base64');

  const seed = '12345678abcdef0123456789abcdef01';
  let e = seed;
  for (let r = 0; r < 3; r++) e = crypto.createHash('sha256').update(e + String(r)).digest('hex');
  let a = e;
  for (let r = 0; r < 3; r++) a = crypto.createHash('sha256').update(a + String(r)).digest('hex');

  const keyField = 'kf_' + e.slice(8, 16);
  const ivField = 'ivf_' + e.slice(16, 24);
  const cd = 'cd_' + e.slice(24, 32);
  const ad = 'ad_' + e.slice(32, 40);
  const od = 'od_' + e.slice(40, 48);
  const tokenField = e.slice(48, 64) + '_' + e.slice(56, 64);
  const keyFrag2Field = a.slice(0, 16) + '_' + a.slice(16, 24);
  const mToken = 'tok_test_123';

  const frag1 = Buffer.from('AAAA');
  const frag2 = Buffer.from('BBBB');
  const frag3 = Buffer.from('CCCC');
  const oBytes = Buffer.from([0, 1, 2, 3].map(i => frag1[i] ^ frag2[i] ^ frag3[i]));

  const h = crypto.pbkdf2Sync(oBytes, Buffer.from(seed, 'utf8'), 1000, 32, 'sha256');
  const seedBuf = Buffer.from(seed, 'utf8');
  const q = Buffer.from(Array.from({ length: 32 }, (_, i) => h[i] ^ seedBuf[i % seedBuf.length]));
  const pe = crypto.createHash('sha256').update(q).digest();
  const iv = Buffer.alloc(16, 0x09);

  const cipher = crypto.createCipheriv('aes-256-cbc', pe, iv);
  const ct = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(decryptedPayload), 'utf8')), cipher.final()]);

  const vidKey = crypto.createHash('sha256').update(mToken + 'vid').digest('hex').slice(0, 10);
  const keyKey = crypto.createHash('sha256').update(mToken + 'key').digest('hex').slice(0, 10);

  const embedDataJson = JSON.stringify({
    type: 'data',
    nodes: [{
      type: 'data',
      data: [{
        obfuscation_seed: 1,
        obfuscated_crypto_data: 2,
        [keyFrag2Field]: 3,
        [tokenField]: 4,
        w_payload: 5,
        ...(topLevelSubs ? { subtitles: 6 } : {}),
        ...(topLevelTracks ? { tracks: topLevelSubs ? 7 : 6 } : {})
      },
      seed,
      { [cd]: { [ad]: [{ [od]: { [keyField]: frag1.toString('base64'), [ivField]: iv.toString('base64') } }] } },
      frag2.toString('base64'),
      mToken,
      wasmB64,
      ...(topLevelSubs ? [topLevelSubs] : []),
      ...(topLevelTracks ? [topLevelTracks] : [])]
    }]
  });

  const apiM3u8Json = JSON.stringify({
    [vidKey]: ct.toString('base64'),
    [keyKey]: frag3.toString('base64'),
    ...(apiSubs ? { subtitles: apiSubs } : {}),
    ...(apiTracks ? { tracks: apiTracks } : {})
  });

  return { embedDataJson, apiM3u8Json, xorKeyB64: xorKey.toString('base64') };
}

test('reanime.js pure-JS TinyWasmVm + PBKDF2 + AES-CBC + subtitle extraction in QuickJS-like VM', () => {
  const script = read('plugins/reanime.js');
  const flix = buildFlixcloudTestFixture({
    decryptedPayload: {
      url: 'https://cdn.flixcloud.cc/v7/reanime/master.m3u8',
      subtitles: [
        { file: '/subs/en.vtt', lang: 'en', label: 'English' },
        { src: 'https://cdn.flixcloud.cc/subs/ja.srt', language: 'ja', display: 'Japanese' }
      ],
      tracks: [
        { url: '/subs/en.vtt', lang: 'en', label: 'English Duplicate' },
        { src: 'subs/tr.ass', lang: 'tr', name: 'Türkçe' }
      ]
    }
  });

  const context = vm.createContext({
    httpGet(url) {
      if (url === 'https://reanime.cz/api/v1/home') {
        return JSON.stringify({
          data: {
            latest_aired: [{ anime_id: 'solo-leveling', title: { english: 'Solo Leveling' }, cover_image: { large: 'https://cdn.reanime.cz/sl.jpg' }, season_year: 2024, average_score: 88 }]
          }
        });
      }
      if (url.startsWith('https://reanime.cz/api/v1/search?q=solo')) {
        return JSON.stringify({ items: [{ anime_id: 'solo-leveling', title: 'Solo Leveling', poster: 'https://cdn.reanime.cz/sl.jpg' }] });
      }
      if (url === 'https://reanime.cz/api/v1/anime/solo-leveling') {
        return JSON.stringify({ data: { anime_id: 'solo-leveling', anilist_id: 151807, mal_id: 52299, title: { english: 'Solo Leveling', romaji: 'Ore dake Level Up na Ken' } } });
      }
      if (url === 'https://reanime.cz/watch/solo-leveling/__data.json?ep=1') {
        return JSON.stringify({
          type: 'data',
          nodes: [{ type: 'data', data: [{ episodes: 1 }, [2], { id: 3, number: 4, title: 5, playable: 6 }, 'ep1', 1, 'Episode 1', true] }]
        });
      }
      if (url === 'https://reanime.cz/api/flix/151807/1?mal=52299') {
        return JSON.stringify({
          servers: [{ serverName: 'HD-1', dataLink: 'https://flixcloud.cc/e/re1?v=1', dataType: 'sub' }]
        });
      }
      if (url === 'https://flixcloud.cc/e/re1/__data.json?v=1') return flix.embedDataJson;
      if (url === 'https://flixcloud.cc/api/m3u8/tok_test_123') return flix.apiM3u8Json;
      throw new Error('Unexpected URL: ' + url);
    },
    httpPost() { return '{}'; }
  });
  vm.runInContext(script, context, { timeout: 3000 });

  const home = context.getHome();
  assert.equal(home[0].items[0].id, 'solo-leveling');
  assert.equal(home[0].items[0].rating, 8.8);

  const details = context.getDetails('solo-leveling', 'ANIME');
  assert.equal(details.externalIds.anilistId, 151807);
  assert.equal(details.seasons[0].episodes.length, 1);

  const streams = context.getStreams('solo-leveling', 'ANIME', 1, 1);
  assert.equal(streams.streams.length, 1);
  assert.equal(streams.streams[0].url, 'https://cdn.flixcloud.cc/v7/reanime/master.m3u8');
  assert.equal(streams.streams[0].headers['X-Atris-Playlist-Xor-Key'], flix.xorKeyB64);
  assert.equal(streams.streams[0].headers.Referer, 'https://flixcloud.cc/');
  assert.equal(streams.streams[0].audioLang, 'sub');
  assert.equal(streams.subtitles.length, 3);
  assert.equal(streams.subtitles[0].url, 'https://flixcloud.cc/subs/en.vtt');
  assert.equal(streams.subtitles[1].url, 'https://cdn.flixcloud.cc/subs/ja.srt');
  assert.equal(streams.subtitles[1].format, 'SRT');
  assert.equal(streams.subtitles[2].url, 'https://flixcloud.cc/subs/tr.ass');
  assert.equal(streams.subtitles[2].format, 'ASS');
  assert.equal(streams.subtitles[2].headers.Referer, 'https://flixcloud.cc/');
});

test('animex.js pure-JS TinyWasmVm + NDJSON + AniList GraphQL + subtitle extraction in QuickJS-like VM', () => {
  const script = read('plugins/animex.js');
  const flix = buildFlixcloudTestFixture({
    decryptedPayload: {
      m3u8: 'https://cdn.flixcloud.cc/v7/animex/master.m3u8',
      tracks: [{ file: '/tracks/en.vtt', srclang: 'en', label: 'English' }]
    },
    apiTracks: [{ src: 'https://cdn.flixcloud.cc/tracks/es.srt', lang: 'es', label: 'Spanish' }]
  });

  const context = vm.createContext({
    httpGet(url) {
      if (url === 'https://animex.one/home/__data.json') {
        return JSON.stringify({
          sectionsData: {
            trendingAnime: [{ anilistId: 185660, title: { english: 'DAN DA DAN Season 2' }, averageScore: 86 }]
          }
        });
      }
      if (url === 'https://animex.one/anime/185660/__data.json') {
        return JSON.stringify({
          animeInfo: { anilistId: 185660, malId: 60000, title: { english: 'DAN DA DAN: Season 2!' }, totalEpisodes: 3, nextAiringEpisode: { episode: 3 }, averageScore: 86 }
        });
      }
      if (url === 'https://animex.one/watch/dan-da-dan-season-2-185660-episode-1/__data.json?x-sveltekit-invalidated=01') {
        return '{"type":"data","nodes":[{"type":"data","data":[{"title":1},"Dandadan"]}]}\n' +
          '{"type":"chunk","id":1,"data":[{"zen":1},{"data":2},[3],{"player_url":4},"https://flixcloud.cc/e/ax1?v=2"]}';
      }
      if (url === 'https://flixcloud.cc/e/ax1/__data.json?v=2') return flix.embedDataJson;
      if (url === 'https://flixcloud.cc/api/m3u8/tok_test_123') return flix.apiM3u8Json;
      throw new Error('Unexpected URL: ' + url);
    },
    httpPost(url, body) {
      if (url === 'https://graphql.anilist.co') {
        const parsed = JSON.parse(body);
        assert.ok(parsed.query.includes('Page'));
        return JSON.stringify({
          data: {
            Page: {
              pageInfo: { hasNextPage: true },
              media: [{ id: 185660, title: { english: 'DAN DA DAN Season 2' }, averageScore: 86 }]
            }
          }
        });
      }
      throw new Error('Unexpected POST URL: ' + url);
    }
  });
  vm.runInContext(script, context, { timeout: 3000 });

  const home = context.getHome();
  assert.equal(home[0].items[0].id, '185660');

  const browsed = context.browse('ANIME', 1, JSON.stringify({ presetId: 'popular' }));
  assert.equal(browsed.hasNextPage, true);
  assert.equal(browsed.items[0].rating, 8.6);

  const details = context.getDetails('185660', 'ANIME');
  assert.equal(details.seasons[0].episodes.length, 3);
  assert.equal(details.seasons[0].episodes[2].isReleased, false);

  const streams = context.getStreams('185660', 'ANIME', 1, 1);
  assert.equal(streams.streams.length, 1);
  assert.equal(streams.streams[0].url, 'https://cdn.flixcloud.cc/v7/animex/master.m3u8');
  assert.equal(streams.streams[0].headers['X-Atris-Playlist-Xor-Key'], flix.xorKeyB64);
  assert.equal(streams.subtitles.length, 2);
  assert.equal(streams.subtitles[0].url, 'https://flixcloud.cc/tracks/en.vtt');
  assert.equal(streams.subtitles[1].url, 'https://cdn.flixcloud.cc/tracks/es.srt');
});

test('vumeto.js mock E2E contract for Movie, TV, directUrl priority, /media/ filtering, and error handling', () => {
  const script = read('plugins/vumeto.js');
  let mode = 'ok';
  const requestedUrls = [];

  const context = vm.createContext({
    httpGet(url, headersJson) {
      requestedUrls.push({ url, headers: headersJson ? JSON.parse(headersJson) : {} });
      if (mode === 'empty') return '   ';
      if (mode === 'throw') throw new Error('Simulated network failure');

      if (url === 'https://vumeto.live/api/home') {
        return JSON.stringify({
          items: [
            { id: 27205, kind: 'movies', type: 'movie', title: 'Inception', year: '2010', rating: 8.37, poster: 'https://image.tmdb.org/t/p/w500/p.jpg' },
            { id: 1396, kind: 'series', type: 'tv', title: 'Breaking Bad', year: '2008', rating: 8.96, poster: 'https://image.tmdb.org/t/p/w500/bb.jpg' },
            { id: 85937, kind: 'anime', type: 'tv', title: 'Demon Slayer', year: '2019', rating: 8.6, poster: 'https://image.tmdb.org/t/p/w500/ds.jpg' }
          ]
        });
      }
      if (url === 'https://vumeto.live/api/trending?type=movie&window=week') {
        return JSON.stringify({
          items: [{ id: 27205, kind: 'movies', type: 'movie', title: 'Inception', year: '2010', rating: 8.37, poster: 'https://image.tmdb.org/t/p/w500/p.jpg' }]
        });
      }
      if (url.startsWith('https://vumeto.live/api/search?q=inception')) {
        return JSON.stringify({
          items: [{ id: 27205, kind: 'movies', type: 'movie', title: 'Inception', year: '2010', rating: 8.37, poster: 'https://image.tmdb.org/t/p/w500/p.jpg' }]
        });
      }
      if (url === 'https://vumeto.live/api/title?id=27205&type=movie') {
        return JSON.stringify({
          item: {
            id: 27205,
            type: 'movie',
            title: 'Inception',
            originalTitle: 'Inception',
            overview: 'Dream heist',
            year: '2010',
            rating: 8.37,
            poster: 'https://image.tmdb.org/t/p/w500/p.jpg',
            backdrop: 'https://image.tmdb.org/t/p/original/b.jpg',
            genres: ['Action', 'Sci-Fi'],
            runtime: 148,
            cast: [{ name: 'Leonardo DiCaprio' }]
          }
        });
      }
      if (url === 'https://vumeto.live/api/title?id=1396&type=tv') {
        return JSON.stringify({
          item: {
            id: 1396,
            type: 'tv',
            title: 'Breaking Bad',
            overview: 'Chemistry teacher',
            year: '2008',
            rating: 8.96,
            poster: 'https://image.tmdb.org/t/p/w500/bb.jpg',
            backdrop: 'https://image.tmdb.org/t/p/original/bbb.jpg',
            genres: ['Drama'],
            seasons: [{ number: 1, name: 'Season 1', count: 7 }]
          }
        });
      }
      if (url === 'https://vumeto.live/api/season?id=1396&season=1') {
        return JSON.stringify({
          episodes: [{ number: 1, title: 'Pilot', overview: 'First ep', image: 'https://image.tmdb.org/t/p/w300/e1.jpg', runtime: 59, airDate: '2008-01-20' }]
        });
      }
      if (url === 'https://player.vumeto.live/embed/movie/27205') {
        return '<html><head><meta name="vumeto-session" content="tok-movie-1" data-providers="stream-library,uwu,streamm4u,aniembed"></head></html>';
      }
      if (url === 'https://player.vumeto.live/embed/tv/1396/1/1') {
        return '<html><head><meta name="vumeto-session" content="tok-tv-1" data-providers="stream-library,uwu"></head></html>';
      }
      if (url === 'https://player.vumeto.live/_player/resolve?type=movie&id=27205&provider=stream-library') {
        return JSON.stringify({
          providers: [{ id: 'stream-library', name: 'Astra' }],
          sources: [{
            url: 'https://media.vumeto.live/movies/4s/tmdb-27205/index.m3u8',
            quality: '1600p',
            type: 'application/x-mpegurl',
            provider: 'stream-library',
            subtitles: [
              { url: 'https://subs.example.com/en.vtt', lang: 'en', label: 'English' },
              { url: '/media/proxied-sub/stream.vtt', lang: 'fr', label: 'French' },
              { url: 'https://player.vumeto.live/media/blocked/sub.vtt', lang: 'es', label: 'Spanish' }
            ]
          }]
        });
      }
      if (url === 'https://player.vumeto.live/_player/resolve?type=movie&id=27205&provider=uwu') {
        return JSON.stringify({
          providers: [{ id: 'uwu', name: 'Kumo' }],
          sources: [{
            directUrl: 'https://img1.mlcoxn.com/hls_mps/210544560/720/index_384.m3u8',
            url: '/media/_6z56/index.m3u8',
            quality: '720p',
            type: 'application/x-mpegurl',
            provider: 'uwu',
            preferredAudioLang: 'en',
            subtitles: [{ url: '/media/proxied/stream.mp4', lang: 'en', label: 'English' }]
          }]
        });
      }
      if (url === 'https://player.vumeto.live/_player/resolve?type=movie&id=27205&provider=streamm4u') {
        return JSON.stringify({
          providers: [{ id: 'streamm4u', name: 'Flux' }],
          sources: [
            { url: '/media/abc/stream.mp4', type: 'video/mp4', quality: 'Auto', provider: 'streamm4u', subtitles: [] },
            { url: 'https://player.vumeto.live/media/def/stream.mp4', type: 'video/mp4', quality: 'Auto', provider: 'streamm4u', subtitles: [] }
          ]
        });
      }
      if (url === 'https://player.vumeto.live/_player/resolve?type=tv&id=1396&season=1&episode=1&provider=stream-library') {
        return JSON.stringify({
          providers: [{ id: 'stream-library', name: 'Astra' }],
          sources: [{
            url: 'https://media.vumeto.live/tv_shows/4s/1396/ep_01/master.m3u8',
            quality: 'auto',
            type: 'application/x-mpegurl',
            provider: 'stream-library',
            subtitles: []
          }]
        });
      }
      if (url === 'https://player.vumeto.live/_player/resolve?type=tv&id=1396&season=1&episode=1&provider=uwu') {
        return JSON.stringify({
          providers: [{ id: 'uwu', name: 'Kumo' }],
          sources: [{ url: '/media/tv-proxied/index.m3u8', type: 'application/x-mpegurl', quality: '720p', provider: 'uwu', subtitles: [] }]
        });
      }
      throw new Error('Unexpected URL in mock: ' + url);
    },
    httpPost() { return '{}'; }
  });

  vm.runInContext(script, context, { timeout: 2000 });

  mode = 'empty';
  assert.throws(() => context.getHome(), /Empty|invalid/i);

  mode = 'ok';
  const home = context.getHome();
  assert.equal(home.length, 3);
  assert.equal(home[0].items[0].id, 'movie:27205');
  assert.equal(home[1].items[0].id, 'tv:1396');
  assert.equal(home[2].items[0].type, 'TV');

  const browsed = context.browse('MOVIE', 1);
  assert.equal(browsed.items.length, 1);
  assert.equal(browsed.hasNextPage, false);
  assert.equal(context.browse('MOVIE', 2).items.length, 0);

  const searched = context.search('inception', 1);
  assert.equal(searched.items.length, 1);
  assert.equal(searched.items[0].id, 'movie:27205');

  const mDetails = context.getDetails('movie:27205', 'MOVIE');
  assert.equal(mDetails.title, 'Inception');
  assert.equal(mDetails.runtimeMinutes, 148);
  assert.deepEqual(JSON.parse(JSON.stringify(mDetails.cast)), ['Leonardo DiCaprio']);

  const mStreams = context.getStreams('movie:27205', 'MOVIE', null, null);
  assert.equal(mStreams.streams.length, 2);
  assert.equal(mStreams.streams[0].url, 'https://media.vumeto.live/movies/4s/tmdb-27205/index.m3u8');
  assert.equal(mStreams.streams[0].serverName, 'Astra');
  assert.equal(mStreams.streams[0].headers.Referer, 'https://player.vumeto.live/');
  assert.equal(mStreams.streams[1].url, 'https://img1.mlcoxn.com/hls_mps/210544560/720/index_384.m3u8');
  assert.equal(mStreams.streams[1].serverName, 'Kumo');
  assert.equal(mStreams.streams[1].audioLang, 'en');
  assert.equal(mStreams.subtitles.length, 1);
  assert.equal(mStreams.subtitles[0].url, 'https://subs.example.com/en.vtt');
  assert.ok(!requestedUrls.some(r => r.url.includes('provider=aniembed')), 'aniembed must be skipped');

  const tvDetails = context.getDetails('tv:1396', 'TV');
  assert.equal(tvDetails.seasons.length, 1);
  const tvEps = context.getEpisodes('tv:1396', 1);
  assert.equal(tvEps.length, 1);
  assert.equal(tvEps[0].episodeNumber, 1);
  const tvStreams = context.getStreams('tv:1396', 'TV', 1, 1);
  assert.equal(tvStreams.streams.length, 1);
  assert.equal(tvStreams.streams[0].url, 'https://media.vumeto.live/tv_shows/4s/1396/ep_01/master.m3u8');

  mode = 'throw';
  assert.throws(() => context.getDetails('movie:999', 'MOVIE'), /Simulated network failure/);
});

test('bingr.js mock E2E contract for Movie, TV, HLS playlist inspection, and error handling', () => {
  const script = read('plugins/bingr.js');
  let mode = 'ok';
  const requestedUrls = [];

  const mockMasterM3u8 = [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English",LANGUAGE="en",DEFAULT=YES,AUTOSELECT=YES',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Turkish",LANGUAGE="tr",DEFAULT=NO,AUTOSELECT=YES',
    '#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080,AUDIO="audio"',
    '1080/index.m3u8',
    '#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720,AUDIO="audio"',
    '720/index.m3u8'
  ].join('\n');

  const context = vm.createContext({
    httpGet(url, headersJson) {
      requestedUrls.push({ url, headers: headersJson ? JSON.parse(headersJson) : {} });
      if (mode === 'empty') return '   ';
      if (mode === 'throw') throw new Error('Simulated network failure');

      if (url === 'https://api.bingr.st/api/trending/all?page=1') {
        return JSON.stringify({
          results: [
            { id: 550, type: 'movie', title: 'Fight Club', year: '1999', rating: 8.4, poster: 'https://image.tmdb.org/t/p/w500/fc.jpg' },
            { id: 1396, type: 'tv', title: 'Breaking Bad', year: '2008', rating: 8.9, poster: '/posters/bb.jpg' },
            { id: 999, type: 'person', title: 'Ignored Person' }
          ]
        });
      }
      if (url === 'https://api.bingr.st/api/discover/movie?page=1') {
        return JSON.stringify({
          total_pages: 3,
          results: [{ id: 27205, type: 'movie', title: 'Inception', year: '2010', rating: 8.4, poster: 'https://image.tmdb.org/t/p/w500/inc.jpg' }]
        });
      }
      if (url === 'https://api.bingr.st/api/discover/movie?page=2') {
        return JSON.stringify({
          total_pages: 2,
          results: [{ id: 603, type: 'movie', title: 'The Matrix', year: '1999', rating: 8.7, poster: 'https://image.tmdb.org/t/p/w500/mx.jpg' }]
        });
      }
      if (url === 'https://api.bingr.st/api/discover/tv?page=1') {
        return JSON.stringify({
          total_pages: 1,
          results: [{ id: 1396, type: 'tv', title: 'Breaking Bad', year: '2008', rating: 8.9, poster: 'https://image.tmdb.org/t/p/w500/bb.jpg' }]
        });
      }
      if (url === 'https://api.bingr.st/api/search?q=matrix&page=1') {
        return JSON.stringify({
          total_pages: 1,
          results: [
            { id: 603, type: 'movie', title: 'The Matrix', year: '1999', rating: 8.7, poster: 'https://image.tmdb.org/t/p/w500/mx.jpg' },
            { id: 888, type: 'person', title: 'Ignored' }
          ]
        });
      }
      if (url === 'https://api.bingr.st/api/details/movie/550') {
        return JSON.stringify({
          id: 550,
          title: 'Fight Club',
          overview: 'Soap and rules',
          poster: 'https://image.tmdb.org/t/p/w500/fc.jpg',
          backdrop: 'https://image.tmdb.org/t/p/original/fcb.jpg',
          year: '1999',
          rating: 8.4,
          genres: ['Drama'],
          runtime: 139,
          cast: [{ name: 'Brad Pitt' }, { name: 'Edward Norton' }]
        });
      }
      if (url === 'https://api.bingr.st/api/details/tv/1396') {
        return JSON.stringify({
          id: 1396,
          title: 'Breaking Bad',
          overview: 'Chemistry teacher',
          poster: 'https://image.tmdb.org/t/p/w500/bb.jpg',
          backdrop_original: 'https://image.tmdb.org/t/p/original/bbb.jpg',
          release_date: '2008-01-20',
          rating: 8.9,
          genres: ['Drama', 'Crime'],
          seasons: [{ season: 1, name: 'Season 1', episodes: 7 }]
        });
      }
      if (url === 'https://api.bingr.st/api/episodes/1396/1') {
        return JSON.stringify({
          episodes: [
            { episode: 1, title: 'Pilot', overview: 'First ep', still: '/still/1.jpg', runtime: 58, air_date: '2008-01-20' }
          ]
        });
      }
      if (url === 'https://bingr.st/watch/movie/550') {
        return '<html><script>self.__next_f.push([1,"{\\"src\\":\\"https:\\/\\/cdn.bingr.st\\/hls\\/movie\\/550\\/master.m3u8?token=abc\\"}"])</script></html>';
      }
      if (url === 'https://bingr.st/watch/tv/1396/1/1') {
        return '<html><script>var u="https:\\u002f\\u002fcdn.bingr.st\\u002fhls\\u002ftv\\u002f1396\\u002f1\\u002f1\\u002fmaster.m3u8";</script></html>';
      }
      if (url === 'https://cdn.bingr.st/hls/movie/550/master.m3u8?token=abc') {
        return mockMasterM3u8;
      }
      if (url === 'https://cdn.bingr.st/hls/tv/1396/1/1/master.m3u8') {
        return '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1800000,RESOLUTION=1280x720\n720/index.m3u8\n';
      }
      throw new Error('Unexpected URL in mock: ' + url);
    },
    httpPost() { return '{}'; }
  });

  vm.runInContext(script, context, { timeout: 2000 });

  mode = 'empty';
  assert.throws(() => context.getHome(), /Empty|invalid/i);

  mode = 'ok';
  const home = context.getHome();
  assert.equal(home.length, 4);
  assert.equal(home[0].title, 'Trending Movies');
  assert.equal(home[0].items[0].id, 'movie:550');
  assert.equal(home[1].title, 'Trending TV Shows');
  assert.equal(home[1].items[0].id, 'tv:1396');
  assert.equal(home[1].items[0].posterUrl, 'https://bingr.st/posters/bb.jpg');
  assert.equal(home[2].title, 'Discover Movies');
  assert.equal(home[3].title, 'Discover TV Shows');

  const browsed = context.browse('MOVIE', 1);
  assert.equal(browsed.items.length, 1);
  assert.equal(browsed.hasNextPage, true);
  const browsedP2 = context.browse('MOVIE', 2);
  assert.equal(browsedP2.hasNextPage, false);
  assert.equal(context.browse('ANIME', 1).items.length, 0);

  const searched = context.search('matrix', 1);
  assert.equal(searched.items.length, 1);
  assert.equal(searched.items[0].id, 'movie:603');
  assert.equal(context.search('   ', 1).items.length, 0);

  const mDetails = context.getDetails('movie:550', 'MOVIE');
  assert.equal(mDetails.title, 'Fight Club');
  assert.equal(mDetails.runtimeMinutes, 139);
  assert.deepEqual(JSON.parse(JSON.stringify(mDetails.cast)), ['Brad Pitt', 'Edward Norton']);

  const mStreams = context.getStreams('movie:550', 'MOVIE', null, null);
  assert.equal(mStreams.streams.length, 1);
  assert.equal(mStreams.streams[0].url, 'https://cdn.bingr.st/hls/movie/550/master.m3u8?token=abc');
  assert.equal(mStreams.streams[0].format, 'HLS');
  assert.equal(mStreams.streams[0].quality, '1080p');
  assert.equal(mStreams.streams[0].audioLang, 'en');
  assert.equal(mStreams.streams[0].serverName, 'Bingr HLS (2 Audio)');
  assert.equal(mStreams.streams[0].headers.Referer, 'https://bingr.st/');
  assert.equal(mStreams.streams[0].headers.Origin, 'https://bingr.st');
  assert.equal(mStreams.subtitles.length, 0);

  const tvDetails = context.getDetails('tv:1396', 'TV');
  assert.equal(tvDetails.backdropUrl, 'https://image.tmdb.org/t/p/original/bbb.jpg');
  assert.equal(tvDetails.seasons.length, 1);
  assert.equal(tvDetails.seasons[0].episodeCount, 7);

  const tvEps = context.getEpisodes('tv:1396', 1);
  assert.equal(tvEps.length, 1);
  assert.equal(tvEps[0].episodeNumber, 1);
  assert.equal(tvEps[0].thumbnailUrl, 'https://bingr.st/still/1.jpg');
  assert.equal(tvEps[0].isReleased, true);

  const tvStreams = context.getStreams('tv:1396', 'TV', 1, 1);
  assert.equal(tvStreams.streams.length, 1);
  assert.equal(tvStreams.streams[0].url, 'https://cdn.bingr.st/hls/tv/1396/1/1/master.m3u8');
  assert.equal(tvStreams.streams[0].quality, '720p');
  assert.equal(tvStreams.streams[0].serverName, 'Bingr HLS');
  assert.ok(requestedUrls.some(r => r.url === 'https://bingr.st/watch/tv/1396/1/1'));

  mode = 'throw';
  assert.throws(() => context.getDetails('movie:999', 'MOVIE'), /Simulated network failure/);
});

function sealBingrPayloadForTest(obj, nonceBytes) {
  const key = 'vY7#qL2!mZ9@wK4$';
  const nonce = nonceBytes || Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const plain = Buffer.from(JSON.stringify(obj), 'utf8');
  const st = [0, 0, 0, 0];
  for (let idx = 0; idx < 4; idx++) {
    let h = (0x811c9dc5 ^ Math.imul(0x9e3779b9, idx)) >>> 0;
    for (let k = 0; k < key.length; k++) {
      h = Math.imul(h ^ key.charCodeAt(k), 0x01000193) >>> 0;
    }
    for (let n = 0; n < 12; n++) {
      h = Math.imul(h ^ (nonce[n] & 0xff), 0x01000193) >>> 0;
    }
    st[idx] = h;
  }
  let [a, b, c, d] = st;
  let word = 0;
  const cipher = Buffer.alloc(plain.length);
  for (let i = 0; i < plain.length; i++) {
    if ((i & 3) === 0) {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
      let t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      word = t >>> 0;
    }
    cipher[i] = (plain[i] ^ ((word >>> ((i & 3) * 8)) & 255)) & 0xff;
  }
  const combined = Buffer.concat([nonce, cipher]);
  return 'v1.' + combined.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

test('bingr.js unseals multi-server payloads and prefers English over Hindi-only orbit', () => {
  const script = read('plugins/bingr.js');
  const sealedInit = sealBingrPayloadForTest({
    providers: [{ id: 'orbit' }, { id: 'prism' }, { id: 'zephyr' }]
  });
  const sealedPrism = sealBingrPayloadForTest({
    sources: [
      { url: 'https://cdn.prism.example/hi-1080.mp4', quality: '1080p', lang: 'Hindi' },
      { url: 'https://cdn.prism.example/en-1080.mp4', quality: '1080p', lang: 'English' },
      { url: 'https://cdn.prism.example/en-720.mp4', quality: '720p', lang: 'en' }
    ],
    subtitles: [
      { url: 'https://subs.prism.example/en.vtt', lang: 'en', label: 'English' }
    ]
  });
  const sealedZephyr = sealBingrPayloadForTest({
    sources: [
      { url: 'https://cdn.zephyr.example/en/master.m3u8', quality: 'Auto', lang: 'English' }
    ]
  });

  const hindiOnlyOrbitM3u8 = [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Hindi",LANGUAGE="hi",DEFAULT=YES,AUTOSELECT=YES',
    '#EXT-X-STREAM-INF:BANDWIDTH=4000000,RESOLUTION=1920x1080,AUDIO="audio"',
    '1080/index.m3u8'
  ].join('\n');

  const requestedUrls = [];
  const context = vm.createContext({
    httpGet(url) {
      requestedUrls.push(url);
      if (url === 'https://bingr.st/watch/tv/153312/1/1') {
        return `<html><script>self.__next_f.push([1,"{\\"token\\":\\"tok-123\\",\\"sealed\\":\\"${sealedInit}\\",\\"src\\":\\"https:\\/\\/orbit.example\\/master.m3u8\\"}"])</script></html>`;
      }
      if (url === 'https://orbit.example/master.m3u8') {
        return hindiOnlyOrbitM3u8;
      }
      if (url === 'https://bingr.st/api/sources?kind=tv&t=tok-123&provider=prism&tmdb=153312&s=1&e=1') {
        return sealedPrism;
      }
      if (url === 'https://bingr.st/api/sources?kind=tv&t=tok-123&provider=zephyr&tmdb=153312&s=1&e=1') {
        return sealedZephyr;
      }
      throw new Error('Unexpected URL in mock: ' + url);
    },
    httpPost() { return '{}'; }
  });

  vm.runInContext(script, context, { timeout: 2000 });

  // Verify direct round-trip of unsealPayload
  assert.deepEqual(
    JSON.parse(JSON.stringify(context.unsealPayload(sealedPrism))),
    {
      sources: [
        { url: 'https://cdn.prism.example/hi-1080.mp4', quality: '1080p', lang: 'Hindi' },
        { url: 'https://cdn.prism.example/en-1080.mp4', quality: '1080p', lang: 'English' },
        { url: 'https://cdn.prism.example/en-720.mp4', quality: '720p', lang: 'en' }
      ],
      subtitles: [
        { url: 'https://subs.prism.example/en.vtt', lang: 'en', label: 'English' }
      ]
    }
  );

  const res = context.getStreams('tv:153312', 'TV', 1, 1);
  assert.equal(res.streams.length, 5);
  // English streams (HLS zephyr first, then MP4 prism) come before Hindi-only streams
  assert.equal(res.streams[0].url, 'https://cdn.zephyr.example/en/master.m3u8');
  assert.equal(res.streams[0].audioLang, 'en');
  assert.equal(res.streams[0].format, 'HLS');
  assert.equal(res.streams[0].serverName, 'Bingr Zephyr (English)');
  assert.equal(res.streams[1].url, 'https://cdn.prism.example/en-1080.mp4');
  assert.equal(res.streams[1].audioLang, 'en');
  assert.equal(res.streams[1].format, 'MP4');
  assert.equal(res.streams[1].serverName, 'Bingr Prism (English)');
  // Hindi-only orbit stream is preserved at the end
  assert.ok(res.streams.some(s => s.url === 'https://orbit.example/master.m3u8' && s.audioLang === 'hi'));
  assert.ok(res.streams.at(-1).audioLang === 'hi');
  // Subtitles extracted
  assert.equal(res.subtitles.length, 1);
  assert.equal(res.subtitles[0].url, 'https://subs.prism.example/en.vtt');
  assert.equal(res.subtitles[0].language, 'en');
  // Only servers in sealed providers list (plus preferred filter) were queried
  assert.ok(!requestedUrls.some(u => u.includes('provider=flux')));
});

test('racz.js caches seeds, retries once on 403, diversifies across servers, and labels DASH', () => {
  const script = read('plugins/racz.js');
  let seedCalls = 0;
  let boiseFailOnce = true;
  const serverHits = [];

  const makeEnc = (sources, seed) => encryptMvm1ForTest(JSON.stringify({ sources, subtitles: [] }), seed, 550);

  const context = vm.createContext({
    httpGet(url) {
      if (url.includes('/3/movie/550')) {
        return JSON.stringify({
          id: 550,
          title: 'Fight Club',
          original_title: 'Fight Club',
          release_date: '1999-10-15',
          vote_average: 8.4,
          genres: [],
          external_ids: { imdb_id: 'tt0137523' }
        });
      }
      if (url.includes('/seed?mediaId=550')) {
        seedCalls += 1;
        return JSON.stringify({ seed: 'seed-v' + seedCalls });
      }
      if (url.includes('/miami/sources')) {
        serverHits.push('miami');
        const activeSeed = new URL(url).searchParams.get('seed');
        return makeEnc([
          { quality: '2160p', url: 'https://moon.goldenkite.top/vd/2160.m3u8' },
          { quality: '1080p', url: 'https://moon.goldenkite.top/vd/1080.m3u8' },
          { quality: '720p', url: 'https://moon.goldenkite.top/vd/720.m3u8' },
          { quality: '480p', url: 'https://moon.goldenkite.top/vd/480.m3u8' }
        ], activeSeed);
      }
      if (url.includes('/boise/sources')) {
        serverHits.push('boise');
        if (boiseFailOnce) {
          boiseFailOnce = false;
          throw new Error('HTTP 403 forbidden');
        }
        const activeSeed = new URL(url).searchParams.get('seed');
        return makeEnc([
          { quality: '1080p', url: 'https://boise.example/master.m3u8' }
        ], activeSeed);
      }
      if (url.includes('/seattle/sources')) {
        serverHits.push('seattle');
        const activeSeed = new URL(url).searchParams.get('seed');
        return makeEnc([
          { quality: '720p', url: 'https://seattle.example/master.m3u8' }
        ], activeSeed);
      }
      if (url.includes('/nashville/sources')) {
        serverHits.push('nashville');
        const activeSeed = new URL(url).searchParams.get('seed');
        return makeEnc([
          { quality: '1080p', url: 'https://nashville.example/manifest.mpd' }
        ], activeSeed);
      }
      if (url.includes('subtitles.vidy.st/search')) {
        return JSON.stringify([]);
      }
      throw new Error('Unexpected URL in mock: ' + url);
    },
    httpPost() { return '{}'; }
  });

  vm.runInContext(script, context, { timeout: 2000 });

  const first = context.getStreams('movie:550', 'MOVIE', null, null);
  // 403 on boise triggered exactly 1 force-refresh of seed
  assert.equal(seedCalls, 2);
  // miami (2 max) + boise (1) + seattle (1) = 4 streams across 3 distinct servers
  const servers = new Set(first.streams.map(s => s.serverName));
  assert.ok(servers.has('miami'));
  assert.ok(servers.has('boise'));
  assert.ok(servers.has('seattle'));
  assert.equal(first.streams.filter(s => s.serverName === 'miami').length, 2);
  assert.ok(first.streams.every(s => s.format === 'HLS'));

  // Second call should reuse cached seed (no extra /seed call)
  const second = context.getStreams('movie:550', 'MOVIE', null, null);
  assert.equal(seedCalls, 2);
  assert.equal(second.streams.length, 4);

  // DASH detection & deprioritization (nashville / .mpd)
  assert.equal(context.detectStreamFormat('nashville', { url: 'https://nashville.example/stream' }), 'DASH');
  assert.equal(context.detectStreamFormat('phoenix', { url: 'https://phoenix.example/manifest.mpd' }), 'DASH');
  assert.equal(context.detectStreamFormat('phoenix', { url: 'https://phoenix.example/stream', type: 'application/dash+xml' }), 'DASH');
  assert.equal(context.detectStreamFormat('miami', { url: 'https://miami.example/video.mp4' }), 'MP4');
  assert.equal(context.detectStreamFormat('miami', { url: 'https://miami.example/master.m3u8' }), 'HLS');
  assert.ok(context.formatPriority('HLS') < context.formatPriority('MP4'));
  assert.ok(context.formatPriority('MP4') < context.formatPriority('DASH'));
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
    assert.ok(['pending', 'preview', 'verified', 'rejected', 'offline'].includes(candidate.status));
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
