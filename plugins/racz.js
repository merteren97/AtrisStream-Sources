var manifest = {
  "id": "racz",
  "name": "Racz",
  "baseUrl": "https://www.racz.to",
  "supportedTypes": [
    "MOVIE",
    "TV",
    "ANIME"
  ],
  "languages": [
    "tr",
    "en"
  ],
  "version": "1.0.4"
};

var TMDB_BASE = 'https://db.wecollege.net/3';
var TMDB_IMG = 'https://image.tmdb.org/t/p/w500';
var TMDB_BACKDROP = 'https://image.tmdb.org/t/p/w1280';
var ANIME_API = 'https://anime.vidy.st/api';
var STREAM_API = 'https://api.wecollege.net';
var SUBTITLE_API = 'https://subtitles.vidy.st';
var SERVERS = ['miami', 'boise', 'seattle', 'phoenix', 'nashville', 'chicago', 'vegas'];
var MAX_SERVER_ATTEMPTS = SERVERS.length;
var MAX_DISTINCT_SERVERS = 3;
var MAX_STREAMS_PER_SERVER = 2;
var SEED_CACHE_TTL_MS = 8 * 60 * 1000;

var RACZ_HEADERS = JSON.stringify({
  'Referer': 'https://www.racz.to/',
  'Origin': 'https://www.racz.to',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9'
});

var SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
  0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174
];

var detailsCache = {};
var animeEpisodesCache = {};
var seedCache = {};

function fetchText(url, headersJson) {
  var body = httpGet(url, headersJson || '{}');
  if (typeof body !== 'string' || !body.trim()) {
    throw new Error('Empty or invalid HTTP response from ' + url);
  }
  return body;
}

function fetchJson(url, headersJson) {
  var raw = fetchText(url, headersJson);
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error('Invalid JSON from ' + url + ': ' + (err && err.message ? err.message : String(err)));
  }
}

function asUrl(value, prefix) {
  if (typeof value !== 'string' || !value) return null;
  if (/^https?:\/\//.test(value)) return value;
  if (value.charAt(0) === '/' && prefix) return prefix + value;
  return null;
}

function yearOf(value) {
  var match = /^\d{4}/.exec(String(value || ''));
  return match ? Number(match[0]) : null;
}

function ratingOf(value) {
  return value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

function todayIsoUtc() {
  return new Date().toISOString().slice(0, 10);
}

function stripEpSuffix(slug) {
  return String(slug || '').replace(/\/ep-\d+.*$/i, '');
}

function parseMediaId(id, expectedType) {
  var str = String(id || '');
  if (str.indexOf('movie:') === 0) {
    return { type: 'MOVIE', tmdbId: str.slice(6) };
  }
  if (str.indexOf('tv:') === 0) {
    return { type: 'TV', tmdbId: str.slice(3) };
  }
  if (str.indexOf('anime:') === 0) {
    var rest = str.slice(6);
    var pipe = rest.indexOf('|');
    var slug = stripEpSuffix(pipe >= 0 ? rest.slice(0, pipe) : rest);
    var animeId = pipe >= 0 ? rest.slice(pipe + 1) : '';
    return { type: 'ANIME', slug: slug, animeId: animeId };
  }
  throw new Error('Invalid Racz media ID: ' + str + (expectedType ? ' (' + expectedType + ')' : ''));
}

function mapTmdbCard(item, forcedType) {
  var type = forcedType || (item.media_type === 'tv' ? 'TV' : 'MOVIE');
  var title = item.title || item.name || item.original_title || item.original_name;
  if (!title || !item.id) return null;
  return {
    id: (type === 'TV' ? 'tv:' : 'movie:') + item.id,
    sourceId: manifest.id,
    type: type,
    title: title,
    year: yearOf(item.release_date || item.first_air_date),
    posterUrl: asUrl(item.poster_path, TMDB_IMG),
    rating: ratingOf(item.vote_average)
  };
}

function mapAnimeCard(item) {
  var slug = stripEpSuffix(item.slug);
  if (!slug || !item.title) return null;
  return {
    id: 'anime:' + slug + '|' + (item.animeId || ''),
    sourceId: manifest.id,
    type: 'ANIME',
    title: item.title,
    year: yearOf(item.year),
    posterUrl: asUrl(item.poster, manifest.baseUrl),
    rating: ratingOf(item.rating)
  };
}

function getHome() {
  var moviesData = fetchJson(TMDB_BASE + '/discover/movie?language=tr-TR&page=1&sort_by=popularity.desc');
  var tvData = fetchJson(TMDB_BASE + '/discover/tv?language=tr-TR&page=1&sort_by=popularity.desc');
  var animeData = fetchJson(ANIME_API + '/filter?page=1&sort=most-viewed');

  var movieItems = (moviesData.results || []).map(function (r) { return mapTmdbCard(r, 'MOVIE'); }).filter(Boolean);
  var tvItems = (tvData.results || []).map(function (r) { return mapTmdbCard(r, 'TV'); }).filter(Boolean);
  var animeList = (animeData.results && animeData.results.data) || [];
  var animeItems = animeList.map(mapAnimeCard).filter(Boolean);

  var sections = [];
  if (movieItems.length > 0) sections.push({ title: 'Popüler Filmler', items: movieItems });
  if (tvItems.length > 0) sections.push({ title: 'Popüler Diziler', items: tvItems });
  if (animeItems.length > 0) sections.push({ title: 'Popüler Animeler', items: animeItems });
  return sections;
}

function browse(type, page) {
  page = Math.max(1, Number(page) || 1);
  if (type === 'MOVIE' || type === 'TV') {
    var kind = type === 'TV' ? 'tv' : 'movie';
    var data = fetchJson(TMDB_BASE + '/discover/' + kind + '?language=tr-TR&page=' + page + '&sort_by=popularity.desc');
    var items = (data.results || []).map(function (r) { return mapTmdbCard(r, type); }).filter(Boolean);
    return {
      items: items,
      page: page,
      hasNextPage: page < (Number(data.total_pages) || 1)
    };
  }
  if (type === 'ANIME') {
    var animeData = fetchJson(ANIME_API + '/filter?page=' + page + '&sort=most-viewed');
    var res = animeData.results || {};
    var animeItems = (res.data || []).map(mapAnimeCard).filter(Boolean);
    return {
      items: animeItems,
      page: page,
      hasNextPage: page < (Number(res.totalPages) || 1)
    };
  }
  return { items: [], page: page, hasNextPage: false };
}

function search(query, page) {
  page = Math.max(1, Number(page) || 1);
  var term = String(query || '').trim();
  if (!term) return { items: [], page: page, hasNextPage: false };
  var enc = encodeURIComponent(term);

  var tmdbData = fetchJson(TMDB_BASE + '/search/multi?query=' + enc + '&language=tr-TR&page=' + page);
  var tmdbItems = (tmdbData.results || [])
    .filter(function (r) { return r.media_type === 'movie' || r.media_type === 'tv'; })
    .map(function (r) { return mapTmdbCard(r, null); })
    .filter(Boolean);

  var animeItems = [];
  var animeTotalPages = 1;
  try {
    var animeData = fetchJson(ANIME_API + '/search?keyword=' + enc + '&page=' + page);
    var res = animeData.results || {};
    animeTotalPages = Number(res.totalPages) || 1;
    animeItems = (res.data || []).map(mapAnimeCard).filter(Boolean);
  } catch (_) {}

  var hasNext = page < Math.max(Number(tmdbData.total_pages) || 1, animeTotalPages);
  return {
    items: tmdbItems.concat(animeItems),
    page: page,
    hasNextPage: hasNext
  };
}

function getDetails(id, type) {
  var parsed = parseMediaId(id, type);
  if (parsed.type === 'ANIME') {
    var infoData = fetchJson(ANIME_API + '/info?id=' + encodeURIComponent(parsed.slug));
    var info = infoData.results || {};
    var title = info.title || info.japaneseTitle;
    if (!title) throw new Error('Anime details missing title');
    var totalEps = Number(info.totalEpisodes) || 0;
    if (!parsed.animeId && info.animeId) {
      parsed.animeId = String(info.animeId);
    }
    detailsCache[id] = {
      type: 'ANIME',
      slug: parsed.slug,
      animeId: parsed.animeId || String(info.animeId || ''),
      title: title
    };
    return {
      id: id,
      sourceId: manifest.id,
      type: 'ANIME',
      title: title,
      description: info.description || info.synopsis || null,
      posterUrl: asUrl(info.poster, manifest.baseUrl),
      backdropUrl: asUrl(info.backgroundImage || info.poster, manifest.baseUrl),
      year: yearOf(info.aired || info.year),
      rating: ratingOf(info.rating),
      genres: Array.isArray(info.genres) ? info.genres : [],
      runtimeMinutes: Number.isFinite(Number(info.duration)) ? Number(info.duration) : null,
      seasons: [
        {
          seasonNumber: 1,
          name: '1. Sezon',
          episodeCount: totalEps,
          episodes: []
        }
      ]
    };
  }

  var kind = parsed.type === 'TV' ? 'tv' : 'movie';
  var d = fetchJson(TMDB_BASE + '/' + kind + '/' + encodeURIComponent(parsed.tmdbId) + '?language=tr-TR&append_to_response=external_ids');
  var mediaTitle = d.title || d.name || d.original_title || d.original_name;
  if (!mediaTitle) throw new Error('TMDB details missing title');

  var imdbId = (d.external_ids && d.external_ids.imdb_id) || d.imdb_id || '';
  var year = yearOf(d.release_date || d.first_air_date);
  var seasons = parsed.type === 'TV'
    ? (d.seasons || []).filter(function (s) { return Number(s.season_number) > 0; }).map(function (s) {
      return {
        seasonNumber: s.season_number,
        name: s.name || (s.season_number + '. Sezon'),
        episodeCount: Number(s.episode_count) || 0,
        episodes: []
      };
    })
    : [];

  detailsCache[id] = {
    type: parsed.type,
    tmdbId: parsed.tmdbId,
    title: d.original_title || d.original_name || mediaTitle,
    year: year,
    imdbId: imdbId,
    totalSeasons: seasons.length || Number(d.number_of_seasons) || ''
  };

  var runtime = Number.isInteger(d.runtime)
    ? d.runtime
    : (Array.isArray(d.episode_run_time) && d.episode_run_time.length > 0 ? d.episode_run_time[0] : null);

  return {
    id: id,
    sourceId: manifest.id,
    type: parsed.type,
    title: mediaTitle,
    description: d.overview || null,
    posterUrl: asUrl(d.poster_path, TMDB_IMG),
    backdropUrl: asUrl(d.backdrop_path, TMDB_BACKDROP),
    year: year,
    rating: ratingOf(d.vote_average),
    genres: (d.genres || []).map(function (g) { return g.name; }).filter(Boolean),
    runtimeMinutes: Number.isInteger(runtime) ? runtime : null,
    seasons: seasons
  };
}

function getEpisodes(id, season) {
  var parsed = parseMediaId(id);
  if (parsed.type === 'ANIME') {
    var epData = animeEpisodesCache[parsed.slug];
    if (!epData) {
      epData = fetchJson(ANIME_API + '/episodes/' + encodeURIComponent(parsed.slug));
      animeEpisodesCache[parsed.slug] = epData;
    }
    var list = (epData.results && epData.results.episodes) || [];
    return list.map(function (ep) {
      return {
        id: String(ep.id),
        seasonNumber: 1,
        episodeNumber: Number(ep.episode_no),
        title: ep.title || (ep.episode_no + '. Bölüm'),
        overview: null,
        thumbnailUrl: null,
        runtimeMinutes: null,
        isReleased: true
      };
    });
  }

  if (parsed.type === 'TV') {
    var seasonNum = Math.max(1, Number(season) || 1);
    var sData = fetchJson(TMDB_BASE + '/tv/' + encodeURIComponent(parsed.tmdbId) + '/season/' + seasonNum + '?language=tr-TR');
    var today = todayIsoUtc();
    return (sData.episodes || []).map(function (ep) {
      return {
        id: String(ep.episode_number),
        seasonNumber: seasonNum,
        episodeNumber: Number(ep.episode_number),
        title: ep.name || (ep.episode_number + '. Bölüm'),
        overview: ep.overview || null,
        thumbnailUrl: asUrl(ep.still_path, TMDB_IMG),
        runtimeMinutes: Number.isInteger(ep.runtime) ? ep.runtime : null,
        isReleased: !ep.air_date || ep.air_date <= today
      };
    });
  }

  return [];
}

// --- Pure-JS Base64url + UTF-8 + MovyCipher (mvm1) for QuickJS (no atob/TextDecoder) ---

var B64_LOOKUP = (function () {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var map = {};
  for (var i = 0; i < chars.length; i++) {
    map[chars.charAt(i)] = i;
  }
  return map;
})();

function base64UrlToBytes(str) {
  var clean = String(str || '').replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/=]/g, '');
  var pad = clean.length % 4;
  if (pad === 2) clean += '==';
  else if (pad === 3) clean += '=';
  var out = [];
  for (var i = 0; i < clean.length; i += 4) {
    var c0 = B64_LOOKUP[clean.charAt(i)] || 0;
    var c1 = B64_LOOKUP[clean.charAt(i + 1)] || 0;
    var ch2 = clean.charAt(i + 2);
    var ch3 = clean.charAt(i + 3);
    var c2 = ch2 === '=' ? 0 : (B64_LOOKUP[ch2] || 0);
    var c3 = ch3 === '=' ? 0 : (B64_LOOKUP[ch3] || 0);
    var n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out.push((n >>> 16) & 255);
    if (ch2 !== '=') out.push((n >>> 8) & 255);
    if (ch3 !== '=') out.push(n & 255);
  }
  return out;
}

function utf8BytesToString(bytes, start) {
  var out = '';
  var i = start || 0;
  var len = bytes.length;
  while (i < len) {
    var b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < len) {
      var b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < len) {
      var b1e = bytes[i++];
      var b2e = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1e & 0x3f) << 6) | (b2e & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < len) {
      var b1f = bytes[i++];
      var b2f = bytes[i++];
      var b3f = bytes[i++];
      var cp = (((b0 & 0x07) << 18) | ((b1f & 0x3f) << 12) | ((b2f & 0x3f) << 6) | (b3f & 0x3f)) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >>> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

function mix32(e) {
  e = e >>> 0;
  e ^= e >>> 16;
  e = Math.imul(e, 0x85ebca6b) >>> 0;
  e ^= e >>> 13;
  e = Math.imul(e, 0xc2b2ae35) >>> 0;
  return (e ^ (e >>> 16)) >>> 0;
}

function rotl32(e, a) {
  e = e >>> 0;
  a = a & 31;
  return a === 0 ? e : ((e << a) | (e >>> (32 - a))) >>> 0;
}

function fnv1a32(str) {
  var a = 0x811c9dc5;
  for (var i = 0; i < str.length; i++) {
    a = Math.imul(a ^ str.charCodeAt(i), 0x01000193) >>> 0;
  }
  return mix32(a);
}

function initMvmState(seed, mediaId) {
  var S = new Array(61);
  var n = mix32(fnv1a32(seed) ^ mix32((mediaId >>> 0) ^ 0x9e3779b9)) >>> 0;
  for (var i = 0; i < 8; i++) {
    if ((i * (i + 1) & 1) === 0) {
      var idx = n % 61;
      n = rotl32((n + 0x9e3779b9) >>> 0, 7 + (i & 7));
      S[idx] = (n ^ mix32(n)) >>> 0;
      n = mix32((n + idx) >>> 0);
    } else {
      S[i] = SHA256_K[i & 15];
    }
  }
  return { S: S, acc: mix32(0xa5a5a5a5 ^ n) >>> 0 };
}

function nextMvmWord(state, step) {
  var S = state.S;
  var acc = state.acc;
  var idx = acc % 61;
  var inS = 0 - Number(idx in S);
  var val = S[idx] >>> 0;
  var c = Math.imul(0x9e3779b9, step + 1) >>> 0;
  var x = (val ^ c) >>> 0;
  var b = ((acc ^ x) >>> 0 | (acc & x & inS) >>> 0) >>> 0;
  b = (rotl32((b + acc) >>> 0, idx & 31) ^ rotl32(acc, Math.imul(idx, 7) & 31)) >>> 0;
  acc = mix32((b + 0x9e3779b9) >>> 0);
  S[idx] = acc >>> 0;
  state.acc = acc;
  return acc >>> 0;
}

function decryptMvm1(encStr, seed, mediaId) {
  var bytes = base64UrlToBytes(String(encStr || '').trim());
  if (bytes.length < 4) throw new Error('Encrypted mvm1 payload too short');
  var state = initMvmState(String(seed), Number(mediaId));
  var step = 0;
  for (var i = 0; i < bytes.length;) {
    var w = nextMvmWord(state, step++);
    bytes[i] ^= w & 255;
    if (i + 1 < bytes.length) bytes[i + 1] ^= (w >>> 8) & 255;
    if (i + 2 < bytes.length) bytes[i + 2] ^= (w >>> 16) & 255;
    if (i + 3 < bytes.length) bytes[i + 3] ^= (w >>> 24) & 255;
    i += 4;
  }
  if (bytes[0] !== 109 || bytes[1] !== 118 || bytes[2] !== 109 || bytes[3] !== 49) {
    throw new Error('decrypt failed: bad seed or tampered payload');
  }
  return utf8BytesToString(bytes, 4);
}

function mapSubtitleTrack(sub, defaultHeaders, isExternal) {
  if (!sub || !sub.url) return null;
  var url = String(sub.url).trim();
  if (!url) return null;
  if (url.toLowerCase().indexOf('sub.ourmovie.net') >= 0) return null;
  var fmt = String(sub.format || '').toUpperCase();
  if (fmt !== 'VTT' && fmt !== 'SRT' && fmt !== 'ASS') {
    if (url.toLowerCase().indexOf('.ass') >= 0 || url.toLowerCase().indexOf('.ssa') >= 0) {
      fmt = 'ASS';
    } else if (url.toLowerCase().indexOf('.vtt') >= 0) {
      fmt = 'VTT';
    } else {
      fmt = 'SRT';
    }
  }
  return {
    url: url,
    language: sub.language || sub.lang || 'en',
    label: sub.display || sub.label || sub.language || 'Subtitle',
    format: fmt,
    headers: defaultHeaders || {},
    isExternal: Boolean(isExternal)
  };
}

function getAnimeStreams(id, parsed, episode) {
  var epNum = Math.max(1, Number(episode) || 1);
  var epData = animeEpisodesCache[parsed.slug];
  if (!epData) {
    epData = fetchJson(ANIME_API + '/episodes/' + encodeURIComponent(parsed.slug));
    animeEpisodesCache[parsed.slug] = epData;
  }
  var episodes = (epData.results && epData.results.episodes) || [];
  var target = null;
  for (var i = 0; i < episodes.length; i++) {
    if (Number(episodes[i].episode_no) === epNum) {
      target = episodes[i];
      break;
    }
  }
  if (!target && episodes.length > 0) target = episodes[0];
  if (!target) return { streams: [], subtitles: [] };

  var providerId = parsed.animeId || (epData.results && epData.results.animeId) || '';
  var srcUrl = STREAM_API + '/anikoto/sources-id?providerId=' + encodeURIComponent(providerId) +
    '&episodeId=' + encodeURIComponent(String(target.id)) + '&dub=false';
  var res = fetchJson(srcUrl, RACZ_HEADERS);
  var mediaSources = res.mediaSources || {};
  var headers = { 'Referer': 'https://www.racz.to/', 'Origin': 'https://www.racz.to', 'Accept-Language': 'en-US,en;q=0.9' };

  var streams = (mediaSources.sources || []).map(function (s) {
    if (!s || !s.url) return null;
    return {
      url: s.url,
      quality: s.quality || '1080p',
      format: s.url.indexOf('.mp4') >= 0 ? 'MP4' : 'HLS',
      serverName: s.server || 'Anikoto',
      audioLang: /dub/i.test(s.quality || '') ? 'en' : 'ja',
      headers: headers
    };
  }).filter(Boolean);

  // Deprioritize hosts frequently returning HTTP 403 so players hit a working stream first
  var KNOWN_403_ANIME_SERVERS = /^(vidstream-2|hd-2)$/i;
  streams.sort(function (a, b) {
    var aBad = KNOWN_403_ANIME_SERVERS.test(String(a.serverName || '').trim()) ? 1 : 0;
    var bBad = KNOWN_403_ANIME_SERVERS.test(String(b.serverName || '').trim()) ? 1 : 0;
    return aBad - bBad;
  });

  var subtitles = (mediaSources.subtitles || []).map(function (s) {
    return mapSubtitleTrack(s, headers, false);
  }).filter(Boolean);
  return { streams: streams, subtitles: subtitles };
}

function qualityPriority(q) {
  var s = String(q || '').toLowerCase();
  if (s.indexOf('1080') >= 0) return 1;
  if (s.indexOf('720') >= 0) return 2;
  if (s === 'auto' || !s) return 3;
  if (s.indexOf('480') >= 0) return 4;
  if (s.indexOf('2160') >= 0 || s.indexOf('4k') >= 0) return 5;
  return 6;
}

function detectStreamFormat(server, source) {
  var url = String((source && source.url) || '').toLowerCase();
  var rawType = String((source && (source.type || source.format)) || '').toLowerCase();
  var srv = String(server || '').toLowerCase();
  if (url.indexOf('.mpd') >= 0 || rawType.indexOf('dash') >= 0 || rawType.indexOf('mpd') >= 0 || srv === 'nashville') {
    return 'DASH';
  }
  if (url.indexOf('.mp4') >= 0 || rawType.indexOf('mp4') >= 0) {
    return 'MP4';
  }
  return 'HLS';
}

function formatPriority(fmt) {
  var f = String(fmt || '').toUpperCase();
  if (f === 'HLS') return 1;
  if (f === 'MP4') return 2;
  if (f === 'DASH') return 3;
  return 4;
}

function isForbiddenError(err) {
  var msg = String(err && err.message ? err.message : err);
  return /\b403\b|forbidden/i.test(msg);
}

function getSeed(mediaId, forceRefresh) {
  var key = String(mediaId);
  var now = Date.now();
  if (!forceRefresh && seedCache[key] && seedCache[key].expiresAt > now) {
    return seedCache[key].seed;
  }
  var seedRes = fetchJson(STREAM_API + '/seed?mediaId=' + encodeURIComponent(key), RACZ_HEADERS);
  var seed = seedRes && seedRes.seed;
  if (!seed) throw new Error('Failed to acquire stream seed');
  seedCache[key] = { seed: seed, expiresAt: now + SEED_CACHE_TTL_MS };
  return seed;
}

function getStreams(id, type, season, episode) {
  var parsed = parseMediaId(id, type);
  if (parsed.type === 'ANIME') {
    return getAnimeStreams(id, parsed, episode);
  }

  var info = detailsCache[id];
  if (!info) {
    getDetails(id, parsed.type);
    info = detailsCache[id];
  }

  var seed = getSeed(parsed.tmdbId, false);
  var seedRefreshed = false;

  var mediaType = parsed.type === 'TV' ? 'tv' : 'movie';
  var sNum = parsed.type === 'TV' ? Math.max(1, Number(season) || 1) : 1;
  var eNum = parsed.type === 'TV' ? Math.max(1, Number(episode) || 1) : 1;
  var headers = { 'Referer': 'https://www.racz.to/', 'Origin': 'https://www.racz.to', 'Accept-Language': 'en-US,en;q=0.9' };

  var streams = [];
  var subtitles = [];
  var seenUrls = {};
  var seenSubUrls = {};
  var distinctServers = 0;
  var maxAttempts = Math.min(SERVERS.length, MAX_SERVER_ATTEMPTS);

  for (var i = 0; i < maxAttempts; i++) {
    if (distinctServers >= MAX_DISTINCT_SERVERS) break;
    var server = SERVERS[i];
    var attempt = 0;
    while (attempt < 2) {
      attempt += 1;
      try {
        var url = STREAM_API + '/' + server + '/sources?title=' + encodeURIComponent(info.title) +
          '&mediaType=' + mediaType +
          '&year=' + encodeURIComponent(info.year || '') +
          '&totalSeasons=' + encodeURIComponent(info.totalSeasons || '') +
          '&episodeId=' + encodeURIComponent(String(eNum)) +
          '&seasonId=' + encodeURIComponent(String(sNum)) +
          '&tmdbId=' + encodeURIComponent(parsed.tmdbId) +
          '&imdbId=' + encodeURIComponent(info.imdbId || '') +
          '&seed=' + encodeURIComponent(seed);

        var raw = fetchText(url, RACZ_HEADERS);
        var encPayload = raw;
        if (raw.charAt(0) === '{') {
          var wrapped = JSON.parse(raw);
          encPayload = wrapped.payload || wrapped.data || raw;
        }
        var decoded = JSON.parse(decryptMvm1(encPayload, seed, parsed.tmdbId));
        var sources = decoded.sources || [];
        var serverStreams = [];
        for (var j = 0; j < sources.length; j++) {
          var s = sources[j];
          if (!s || !s.url || seenUrls[s.url]) continue;
          seenUrls[s.url] = true;
          serverStreams.push({
            url: s.url,
            quality: s.quality || 'Auto',
            format: detectStreamFormat(server, s),
            serverName: server,
            headers: headers
          });
        }
        serverStreams.sort(function (a, b) {
          var fp = formatPriority(a.format) - formatPriority(b.format);
          if (fp !== 0) return fp;
          return qualityPriority(a.quality) - qualityPriority(b.quality);
        });
        var addedNonDash = false;
        for (var sc = 0; sc < serverStreams.length && sc < MAX_STREAMS_PER_SERVER; sc++) {
          streams.push(serverStreams[sc]);
          if (serverStreams[sc].format !== 'DASH') {
            addedNonDash = true;
          }
        }
        if (addedNonDash) {
          distinctServers += 1;
        }
        if (Array.isArray(decoded.subtitles)) {
          for (var k = 0; k < decoded.subtitles.length; k++) {
            var track = mapSubtitleTrack(decoded.subtitles[k], headers, false);
            if (track && !seenSubUrls[track.url]) {
              seenSubUrls[track.url] = true;
              subtitles.push(track);
            }
          }
        }
        break;
      } catch (err) {
        if (isForbiddenError(err) && !seedRefreshed) {
          try {
            seed = getSeed(parsed.tmdbId, true);
            seedRefreshed = true;
            continue;
          } catch (_) {}
        }
        break;
      }
    }
  }

  // Prefer HLS > MP4 > DASH, and 1080p/720p over 2160p on initial auto-pick while keeping 2160p selectable
  streams.sort(function (a, b) {
    var fp = formatPriority(a.format) - formatPriority(b.format);
    if (fp !== 0) return fp;
    return qualityPriority(a.quality) - qualityPriority(b.quality);
  });

  if (info.imdbId) {
    try {
      var extSubs = fetchJson(SUBTITLE_API + '/search?id=' + encodeURIComponent(info.imdbId));
      if (Array.isArray(extSubs)) {
        var prioritized = extSubs.filter(function (sub) {
          return sub && (sub.language === 'tr' || sub.language === 'en');
        });
        prioritized.sort(function (a, b) {
          if (a.language === b.language) return 0;
          return a.language === 'tr' ? -1 : 1;
        });
        for (var m = 0; m < prioritized.length && m < 10; m++) {
          var extTrack = mapSubtitleTrack(prioritized[m], {}, true);
          if (extTrack && !seenSubUrls[extTrack.url]) {
            seenSubUrls[extTrack.url] = true;
            subtitles.push(extTrack);
          }
        }
      }
    } catch (_) {}
  }

  return { streams: streams, subtitles: subtitles };
}
