var manifest = {
  "id": "bingr",
  "name": "Bingr",
  "baseUrl": "https://bingr.st",
  "supportedTypes": [
    "MOVIE",
    "TV"
  ],
  "languages": [
    "en",
    "tr"
  ],
  "version": "1.0.1"
};

var SITE_BASE = 'https://bingr.st';
var API_BASE = 'https://api.bingr.st/api';
var SEAL_KEY = 'vY7#qL2!mZ9@wK4$';
var PREFERRED_SERVERS = ['prism', 'zephyr', 'flux', 'citadel'];
var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var API_HEADERS = JSON.stringify({
  'Referer': SITE_BASE + '/',
  'Origin': SITE_BASE,
  'User-Agent': USER_AGENT,
  'Accept-Language': 'en-US,en;q=0.9'
});

var PLAYBACK_HEADERS = {
  'Referer': SITE_BASE + '/',
  'Origin': SITE_BASE
};

function fetchText(url, headersJson) {
  var body = httpGet(url, headersJson || API_HEADERS);
  if (typeof body !== 'string' || !body.replace(/^\s+|\s+$/g, '')) {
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

function trimStr(value) {
  return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
}

function asUrl(value) {
  if (typeof value !== 'string') return null;
  var trimmed = trimStr(value);
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.indexOf('//') === 0) return 'https:' + trimmed;
  if (trimmed.charAt(0) === '/') return SITE_BASE + trimmed;
  return null;
}

function yearOf(value) {
  var match = /^\d{4}/.exec(String(value || ''));
  return match ? Number(match[0]) : null;
}

function ratingOf(value) {
  if (value == null || value === '') return null;
  var n = Number(value);
  return isFinite(n) ? n : null;
}

function positiveIntOf(value) {
  var n = Number(value);
  if (typeof n !== 'number' || !isFinite(n) || n <= 0 || Math.floor(n) !== n) {
    return null;
  }
  return n;
}

function todayIsoUtc() {
  return new Date().toISOString().slice(0, 10);
}

function parseMediaId(id, expectedType) {
  var str = trimStr(id);
  if (str.indexOf('movie:') === 0) {
    return { type: 'MOVIE', tmdbId: str.slice(6) };
  }
  if (str.indexOf('tv:') === 0) {
    return { type: 'TV', tmdbId: str.slice(3) };
  }
  if (/^\d+$/.test(str) && (expectedType === 'MOVIE' || expectedType === 'TV')) {
    return { type: expectedType, tmdbId: str };
  }
  throw new Error('Invalid Bingr media ID: ' + str + (expectedType ? ' (' + expectedType + ')' : ''));
}

function mapCard(item, forcedType) {
  if (!item || item.id == null) return null;
  var rawType = String(item.type || '').toLowerCase();
  var type = forcedType || (rawType === 'tv' ? 'TV' : 'MOVIE');
  var title = item.title || item.name || item.original_title || item.originalTitle;
  if (!title) return null;
  return {
    id: (type === 'TV' ? 'tv:' : 'movie:') + item.id,
    sourceId: manifest.id,
    type: type,
    title: title,
    year: yearOf(item.year || item.release_date || item.first_air_date),
    posterUrl: asUrl(item.poster),
    rating: ratingOf(item.rating)
  };
}

function mapResults(list, forcedType) {
  var out = [];
  if (!list || !(list instanceof Array)) return out;
  for (var i = 0; i < list.length; i++) {
    var raw = list[i];
    if (!raw) continue;
    if (!forcedType) {
      var rt = String(raw.type || '').toLowerCase();
      if (rt && rt !== 'movie' && rt !== 'tv') continue;
    }
    var card = mapCard(raw, forcedType);
    if (card) out.push(card);
  }
  return out;
}

function getHome() {
  var sections = [];
  var trendingMovies = [];
  var trendingTv = [];

  var trending = fetchJson(API_BASE + '/trending/all?page=1', API_HEADERS);
  var tList = trending && trending.results instanceof Array ? trending.results : [];
  for (var i = 0; i < tList.length; i++) {
    var card = mapCard(tList[i], null);
    if (!card) continue;
    if (card.type === 'TV') {
      trendingTv.push(card);
    } else {
      trendingMovies.push(card);
    }
  }
  if (trendingMovies.length > 0) {
    sections.push({ title: 'Trending Movies', items: trendingMovies });
  }
  if (trendingTv.length > 0) {
    sections.push({ title: 'Trending TV Shows', items: trendingTv });
  }

  try {
    var discMovies = fetchJson(API_BASE + '/discover/movie?page=1', API_HEADERS);
    var dmItems = mapResults(discMovies && discMovies.results, 'MOVIE');
    if (dmItems.length > 0) {
      sections.push({ title: 'Discover Movies', items: dmItems });
    }
  } catch (e) {}

  try {
    var discTv = fetchJson(API_BASE + '/discover/tv?page=1', API_HEADERS);
    var dtItems = mapResults(discTv && discTv.results, 'TV');
    if (dtItems.length > 0) {
      sections.push({ title: 'Discover TV Shows', items: dtItems });
    }
  } catch (e) {}

  return sections;
}

function browse(type, page) {
  page = Math.max(1, Number(page) || 1);
  if (type !== 'MOVIE' && type !== 'TV') {
    return { items: [], page: page, hasNextPage: false };
  }
  var kind = type === 'TV' ? 'tv' : 'movie';
  var data = fetchJson(API_BASE + '/discover/' + kind + '?page=' + page, API_HEADERS);
  var items = mapResults(data && data.results, type);
  var totalPages = Number(data && data.total_pages) || 0;
  return {
    items: items,
    page: page,
    hasNextPage: totalPages > 0 ? (page < totalPages) : (items.length >= 20)
  };
}

function search(query, page) {
  page = Math.max(1, Number(page) || 1);
  var term = trimStr(query);
  if (!term) return { items: [], page: page, hasNextPage: false };
  var url = API_BASE + '/search?q=' + encodeURIComponent(term) + '&page=' + page;
  var data = fetchJson(url, API_HEADERS);
  var rawList = data && data.results instanceof Array ? data.results : [];
  var items = [];
  for (var i = 0; i < rawList.length; i++) {
    var raw = rawList[i];
    if (!raw) continue;
    var rt = String(raw.type || '').toLowerCase();
    if (rt !== 'movie' && rt !== 'tv') continue;
    var card = mapCard(raw, rt === 'tv' ? 'TV' : 'MOVIE');
    if (card) items.push(card);
  }
  var totalPages = Number(data && data.total_pages) || 0;
  return {
    items: items,
    page: page,
    hasNextPage: totalPages > 0 ? (page < totalPages) : (rawList.length >= 20)
  };
}

function getDetails(id, type) {
  var parsed = parseMediaId(id, type);
  var kind = parsed.type === 'TV' ? 'tv' : 'movie';
  var item = fetchJson(API_BASE + '/details/' + kind + '/' + encodeURIComponent(parsed.tmdbId), API_HEADERS);
  if (!item || !item.title) {
    throw new Error('Bingr details missing item for ' + id);
  }

  var seasons = [];
  if (parsed.type === 'TV' && item.seasons instanceof Array) {
    for (var i = 0; i < item.seasons.length; i++) {
      var s = item.seasons[i];
      var sNum = positiveIntOf(s && s.season);
      if (!sNum) continue;
      seasons.push({
        seasonNumber: sNum,
        name: s.name || ('Season ' + sNum),
        episodeCount: Number(s.episodes) || 0,
        episodes: []
      });
    }
  }

  var genres = [];
  if (item.genres instanceof Array) {
    for (var g = 0; g < item.genres.length; g++) {
      if (typeof item.genres[g] === 'string' && item.genres[g]) {
        genres.push(item.genres[g]);
      }
    }
  }

  var cast = [];
  if (item.cast instanceof Array) {
    for (var c = 0; c < item.cast.length && c < 15; c++) {
      var member = item.cast[c];
      if (member && member.name) cast.push(member.name);
    }
  }

  var details = {
    id: (parsed.type === 'TV' ? 'tv:' : 'movie:') + parsed.tmdbId,
    sourceId: manifest.id,
    type: parsed.type,
    title: item.title,
    description: item.overview || null,
    posterUrl: asUrl(item.poster),
    backdropUrl: asUrl(item.backdrop || item.backdrop_original),
    year: yearOf(item.year || item.release_date),
    rating: ratingOf(item.rating),
    genres: genres,
    runtimeMinutes: positiveIntOf(item.runtime),
    seasons: seasons
  };
  if (cast.length > 0) details.cast = cast;
  return details;
}

function getEpisodes(id, season) {
  var parsed = parseMediaId(id, 'TV');
  if (parsed.type !== 'TV') return [];
  var seasonNum = Math.max(1, Number(season) || 1);
  var data = fetchJson(
    API_BASE + '/episodes/' + encodeURIComponent(parsed.tmdbId) + '/' + encodeURIComponent(String(seasonNum)),
    API_HEADERS
  );
  var list = data && data.episodes instanceof Array ? data.episodes : [];
  var today = todayIsoUtc();
  var episodes = [];
  for (var i = 0; i < list.length; i++) {
    var ep = list[i];
    if (!ep || ep.episode == null) continue;
    var epNum = Number(ep.episode);
    if (!isFinite(epNum) || epNum <= 0) continue;
    episodes.push({
      id: String(epNum),
      seasonNumber: seasonNum,
      episodeNumber: epNum,
      title: ep.title || ('Episode ' + epNum),
      overview: ep.overview || null,
      thumbnailUrl: asUrl(ep.still),
      runtimeMinutes: positiveIntOf(ep.runtime),
      isReleased: !ep.air_date || String(ep.air_date) <= today
    });
  }
  return episodes;
}

function extractMasterUrls(html) {
  var text = String(html || '')
    .replace(/\\u002[fF]/g, '/')
    .replace(/\\\//g, '/');
  var re = /https?:\/\/[^"\\\s<>]+\.m3u8(?:\?[^"\\\s<>]*)?/g;
  var match;
  var urls = [];
  var seen = {};
  while ((match = re.exec(text)) !== null) {
    var u = match[0];
    if (seen[u]) continue;
    seen[u] = true;
    urls.push(u);
  }
  return urls;
}

function inspectMasterPlaylist(m3u8Text) {
  var info = {
    quality: 'Auto',
    defaultAudioLang: null,
    audioLangs: []
  };
  if (typeof m3u8Text !== 'string' || m3u8Text.indexOf('#EXTM3U') !== 0) {
    return info;
  }

  var maxHeight = 0;
  var resRe = /RESOLUTION=(\d+)x(\d+)/gi;
  var rm;
  while ((rm = resRe.exec(m3u8Text)) !== null) {
    var h = Number(rm[2]) || 0;
    if (h > maxHeight) maxHeight = h;
  }
  if (maxHeight >= 2160) info.quality = '4K';
  else if (maxHeight >= 1440) info.quality = '1440p';
  else if (maxHeight >= 1080) info.quality = '1080p';
  else if (maxHeight >= 720) info.quality = '720p';
  else if (maxHeight >= 480) info.quality = '480p';
  else if (maxHeight > 0) info.quality = maxHeight + 'p';

  var lines = m3u8Text.split(/\r?\n/);
  var seenLang = {};
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (line.indexOf('#EXT-X-MEDIA:') !== 0) continue;
    if (line.indexOf('TYPE=AUDIO') === -1) continue;
    var lm = /LANGUAGE="([^"]+)"/.exec(line);
    var lang = lm ? lm[1].toLowerCase() : '';
    if (!lang) continue;
    if (!seenLang[lang]) {
      seenLang[lang] = true;
      info.audioLangs.push(lang);
    }
    if (!info.defaultAudioLang && line.indexOf('DEFAULT=YES') >= 0) {
      info.defaultAudioLang = lang;
    }
  }
  if (!info.defaultAudioLang && info.audioLangs.length > 0) {
    info.defaultAudioLang = info.audioLangs[0];
  }
  return info;
}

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

function unsealPayload(sealed) {
  if (typeof sealed !== 'string') return null;
  var raw = trimStr(sealed);
  if (raw.indexOf('v1.') !== 0) return null;
  var bytes = base64UrlToBytes(raw.slice(3));
  if (bytes.length <= 12) return null;
  var st = [0, 0, 0, 0];
  for (var idx = 0; idx < 4; idx++) {
    var h = (0x811c9dc5 ^ Math.imul(0x9e3779b9, idx)) >>> 0;
    for (var k = 0; k < SEAL_KEY.length; k++) {
      h = Math.imul(h ^ SEAL_KEY.charCodeAt(k), 0x01000193) >>> 0;
    }
    for (var n = 0; n < 12; n++) {
      h = Math.imul(h ^ (bytes[n] & 0xff), 0x01000193) >>> 0;
    }
    st[idx] = h;
  }
  var a = st[0], b = st[1], c = st[2], d = st[3];
  var word = 0;
  var outLen = bytes.length - 12;
  var out = new Array(outLen);
  for (var i = 0; i < outLen; i++) {
    if ((i & 3) === 0) {
      a = a >>> 0;
      b = b >>> 0;
      c = c >>> 0;
      d = d >>> 0;
      var t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      word = t >>> 0;
    }
    out[i] = (bytes[12 + i] ^ ((word >>> ((i & 3) * 8)) & 255)) & 0xff;
  }
  try {
    return JSON.parse(utf8BytesToString(out, 0));
  } catch (e) {
    return null;
  }
}

var LANG_NAME_MAP = {
  english: 'en', eng: 'en', en: 'en', 'en-us': 'en', 'en-gb': 'en',
  hindi: 'hi', hin: 'hi', hi: 'hi',
  turkish: 'tr', tur: 'tr', tr: 'tr',
  french: 'fr', fre: 'fr', fra: 'fr', fr: 'fr',
  spanish: 'es', spa: 'es', es: 'es',
  german: 'de', ger: 'de', deu: 'de', de: 'de',
  italian: 'it', ita: 'it', it: 'it',
  portuguese: 'pt', por: 'pt', pt: 'pt', 'pt-br': 'pt',
  japanese: 'ja', jpn: 'ja', ja: 'ja',
  korean: 'ko', kor: 'ko', ko: 'ko',
  russian: 'ru', rus: 'ru', ru: 'ru',
  arabic: 'ar', ara: 'ar', ar: 'ar',
  chinese: 'zh', chi: 'zh', zho: 'zh', zh: 'zh',
  tamil: 'ta', tam: 'ta', ta: 'ta',
  telugu: 'te', tel: 'te', te: 'te'
};

var LANG_LABEL_MAP = {
  en: 'English', hi: 'Hindi', tr: 'Turkish', fr: 'French', es: 'Spanish',
  de: 'German', it: 'Italian', pt: 'Portuguese', ja: 'Japanese', ko: 'Korean',
  ru: 'Russian', ar: 'Arabic', zh: 'Chinese', ta: 'Tamil', te: 'Telugu'
};

function normalizeAudioLang(value) {
  var s = trimStr(value).toLowerCase();
  if (!s) return null;
  if (LANG_NAME_MAP[s]) return LANG_NAME_MAP[s];
  var parts = s.split(/[\s\-_\/(),]+/);
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (!p) continue;
    if (LANG_NAME_MAP[p]) return LANG_NAME_MAP[p];
  }
  return null;
}

function titleCase(str) {
  var s = trimStr(str);
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function normalizeQuality(value) {
  var s = trimStr(value);
  if (!s) return 'Auto';
  if (/^\d{3,4}$/.test(s)) return s + 'p';
  if (/2160|4k/i.test(s)) return '4K';
  return s;
}

function extractSealedBundle(html) {
  var normalized = String(html || '')
    .replace(/\\"/g, '"')
    .replace(/\\u002[fF]/g, '/')
    .replace(/\\\//g, '/');
  var tokenMatch = /"token"\s*:\s*"([^"]+)"/.exec(normalized);
  var sealedMatch = /"sealed"\s*:\s*"(v1\.[A-Za-z0-9_-]+)"/.exec(normalized);
  return {
    token: tokenMatch ? tokenMatch[1] : null,
    sealed: sealedMatch ? sealedMatch[1] : null
  };
}

function mapSubtitleItem(sub) {
  if (!sub) return null;
  var url = asUrl(sub.url || sub.file || sub.src);
  if (!url) return null;
  var rawFmt = trimStr(sub.format || '').toUpperCase();
  var fmt = rawFmt;
  if (fmt !== 'VTT' && fmt !== 'SRT' && fmt !== 'ASS') {
    var lower = url.toLowerCase();
    if (lower.indexOf('.ass') >= 0 || lower.indexOf('.ssa') >= 0) fmt = 'ASS';
    else if (lower.indexOf('.srt') >= 0) fmt = 'SRT';
    else fmt = 'VTT';
  }
  var langRaw = sub.language || sub.lang || sub.srclang || sub.code || '';
  var lang = normalizeAudioLang(langRaw) || trimStr(langRaw).toLowerCase() || 'en';
  var label = trimStr(sub.label || sub.display || sub.name || '') || LANG_LABEL_MAP[lang] || lang;
  return {
    url: url,
    language: lang,
    label: label,
    format: fmt,
    headers: PLAYBACK_HEADERS,
    isExternal: false
  };
}

function mapSourceEntry(item, providerId) {
  if (!item) return null;
  var url = asUrl(item.url || item.src || item.file || item.stream);
  if (!url) return null;
  var rawType = String(item.type || item.format || '').toLowerCase();
  var format = (/\.mp4(?:\?|$)/i.test(url) || rawType.indexOf('mp4') >= 0) ? 'MP4' : 'HLS';
  var quality = normalizeQuality(item.quality || item.resolution || item.size || '');
  var audioLang = normalizeAudioLang(
    item.audioLang || item.audio_lang || item.language || item.lang || item.audio || item.label || ''
  );
  var audioLabel = audioLang ? (LANG_LABEL_MAP[audioLang] || audioLang.toUpperCase()) : '';
  var providerTitle = titleCase(providerId || 'Server');
  var serverName = 'Bingr ' + providerTitle + (audioLabel ? ' (' + audioLabel + ')' : '');
  var streamObj = {
    url: url,
    quality: quality,
    format: format,
    serverName: serverName,
    headers: PLAYBACK_HEADERS
  };
  if (audioLang) {
    streamObj.audioLang = audioLang;
  }
  return streamObj;
}

function collectFromPayload(payload, providerId, streams, subtitles, seenStreamUrls, seenSubUrls) {
  if (!payload || typeof payload !== 'object') return 0;
  var added = 0;
  var list = null;
  if (payload.sources instanceof Array) list = payload.sources;
  else if (payload.streams instanceof Array) list = payload.streams;
  else if (payload.url || payload.src || payload.file) list = [payload];

  if (list) {
    for (var i = 0; i < list.length; i++) {
      var mapped = mapSourceEntry(list[i], providerId);
      if (!mapped || seenStreamUrls[mapped.url]) continue;
      seenStreamUrls[mapped.url] = true;
      streams.push(mapped);
      added += 1;
    }
  }

  var subList = payload.subtitles || payload.tracks || payload.captions;
  if (subList instanceof Array) {
    for (var j = 0; j < subList.length; j++) {
      var sub = mapSubtitleItem(subList[j]);
      if (!sub || seenSubUrls[sub.url]) continue;
      seenSubUrls[sub.url] = true;
      subtitles.push(sub);
    }
  }
  return added;
}

function parseProviderList(sealedData) {
  var available = {};
  var rawProviders = sealedData && (sealedData.providers || sealedData.servers);
  if (rawProviders instanceof Array) {
    for (var i = 0; i < rawProviders.length; i++) {
      var p = rawProviders[i];
      var pid = typeof p === 'string' ? p : (p && (p.id || p.name || p.provider));
      if (pid) available[trimStr(pid).toLowerCase()] = true;
    }
  }
  var out = [];
  for (var j = 0; j < PREFERRED_SERVERS.length; j++) {
    var pref = PREFERRED_SERVERS[j];
    if (!rawProviders || !(rawProviders instanceof Array) || available[pref]) {
      out.push(pref);
    }
  }
  return out;
}

function streamAudioRank(stream) {
  var lang = String((stream && stream.audioLang) || '').toLowerCase();
  if (lang === 'en') return 0;
  if (lang && lang !== 'hi') return 1;
  if (!lang) return 2;
  return 3;
}

function streamQualityRank(quality) {
  var q = String(quality || '').toLowerCase();
  if (q.indexOf('1080') >= 0) return 1;
  if (q.indexOf('720') >= 0) return 2;
  if (q === 'auto' || !q) return 3;
  if (q.indexOf('480') >= 0) return 4;
  if (q.indexOf('360') >= 0) return 5;
  if (q.indexOf('4k') >= 0 || q.indexOf('2160') >= 0) return 6;
  return 7;
}

function getStreams(id, type, season, episode) {
  var parsed = parseMediaId(id, type);
  var isTv = parsed.type === 'TV';
  var kind = isTv ? 'tv' : 'movie';
  var sNum = isTv ? Math.max(1, Number(season) || 1) : 1;
  var eNum = isTv ? Math.max(1, Number(episode) || 1) : 1;

  var watchUrl = isTv
    ? (SITE_BASE + '/watch/tv/' + encodeURIComponent(parsed.tmdbId) + '/' + sNum + '/' + eNum)
    : (SITE_BASE + '/watch/movie/' + encodeURIComponent(parsed.tmdbId));

  var html = fetchText(watchUrl, API_HEADERS);
  var streams = [];
  var subtitles = [];
  var seenStreamUrls = {};
  var seenSubUrls = {};

  var bundle = extractSealedBundle(html);
  var sealedData = bundle.sealed ? unsealPayload(bundle.sealed) : null;

  // Always extract default orbit/master URLs from watch page HTML first
  var urls = extractMasterUrls(html);
  for (var i = 0; i < urls.length; i++) {
    var url = urls[i];
    if (seenStreamUrls[url]) continue;
    seenStreamUrls[url] = true;
    var quality = 'Auto';
    var audioLang = null;
    var serverName = 'Bingr HLS';

    try {
      var m3u8Text = httpGet(url, API_HEADERS);
      var meta = inspectMasterPlaylist(m3u8Text);
      quality = meta.quality;
      audioLang = meta.defaultAudioLang;
      if (meta.audioLangs.length > 1) {
        serverName = 'Bingr HLS (' + meta.audioLangs.length + ' Audio)';
      }
    } catch (e) {}

    var streamObj = {
      url: url,
      quality: quality,
      format: 'HLS',
      serverName: serverName,
      headers: PLAYBACK_HEADERS
    };
    if (audioLang) {
      streamObj.audioLang = audioLang;
    }
    streams.push(streamObj);
  }

  // If sealed data already contains direct sources/subtitles, collect them
  if (sealedData) {
    collectFromPayload(sealedData, sealedData.provider || 'orbit', streams, subtitles, seenStreamUrls, seenSubUrls);
  }

  // Query additional multi-audio / 4K servers when token is present
  if (bundle.token) {
    var providers = parseProviderList(sealedData);
    var suffix = isTv ? ('&s=' + sNum + '&e=' + eNum) : '';
    for (var p = 0; p < providers.length; p++) {
      var providerId = providers[p];
      try {
        var apiUrl = SITE_BASE + '/api/sources?kind=' + kind +
          '&t=' + encodeURIComponent(bundle.token) +
          '&provider=' + encodeURIComponent(providerId) +
          '&tmdb=' + encodeURIComponent(parsed.tmdbId) +
          suffix;
        var rawResp = trimStr(fetchText(apiUrl, API_HEADERS));
        var payload = null;
        if (rawResp.indexOf('v1.') === 0) {
          payload = unsealPayload(rawResp);
        } else if (rawResp.charAt(0) === '{') {
          var parsedJson = JSON.parse(rawResp);
          if (parsedJson && typeof parsedJson.sealed === 'string') {
            payload = unsealPayload(parsedJson.sealed);
          } else {
            payload = parsedJson;
          }
        }
        if (payload) {
          collectFromPayload(payload, providerId, streams, subtitles, seenStreamUrls, seenSubUrls);
        }
      } catch (e) {}
    }
  }

  // Prefer English/original streams before Hindi-only orbit streams
  if (streams.length > 1) {
    streams.sort(function (a, b) {
      var ar = streamAudioRank(a) - streamAudioRank(b);
      if (ar !== 0) return ar;
      var af = a.format === 'HLS' ? 0 : 1;
      var bf = b.format === 'HLS' ? 0 : 1;
      if (af !== bf) return af - bf;
      return streamQualityRank(a.quality) - streamQualityRank(b.quality);
    });
  }

  return { streams: streams, subtitles: subtitles };
}
