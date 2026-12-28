var manifest = {
  "id": "vumeto",
  "name": "Vumeto",
  "baseUrl": "https://vumeto.live",
  "supportedTypes": [
    "MOVIE",
    "TV"
  ],
  "languages": [
    "en"
  ],
  "version": "1.0.1"
};

var SITE_BASE = 'https://vumeto.live';
var API_BASE = 'https://vumeto.live/api';
var PLAYER_BASE = 'https://player.vumeto.live';
var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var SITE_HEADERS = JSON.stringify({
  'Referer': SITE_BASE + '/',
  'User-Agent': USER_AGENT,
  'Accept-Language': 'en-US,en;q=0.9'
});

var PRIORITY_PROVIDERS = ['stream-library', 'uwu'];
// aniembed returns embed pages; moviebox-0930/vidy-miami hang or 503; streamm4u hangs or returns /media/* 403-only URLs.
var SKIP_PROVIDERS = {
  'aniembed': true,
  'moviebox-0930': true,
  'streamm4u': true,
  'vidy-miami': true
};

function fetchText(url, headersJson) {
  var body = httpGet(url, headersJson || SITE_HEADERS);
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

function asUrl(value) {
  if (typeof value !== 'string') return null;
  var trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.indexOf('//') === 0) return 'https:' + trimmed;
  if (trimmed.charAt(0) === '/') return SITE_BASE + trimmed;
  return null;
}

function isDirectPlayableUrl(value) {
  if (typeof value !== 'string') return false;
  var trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/^https?:\/\/player\.vumeto\.live\/media\//i.test(trimmed)) return false;
  return true;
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

function decodeHtmlAttr(value) {
  return String(value || '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseMediaId(id, expectedType) {
  var str = String(id || '').trim();
  if (str.indexOf('movie:') === 0) {
    return { type: 'MOVIE', tmdbId: str.slice(6) };
  }
  if (str.indexOf('tv:') === 0) {
    return { type: 'TV', tmdbId: str.slice(3) };
  }
  if (/^\d+$/.test(str) && (expectedType === 'MOVIE' || expectedType === 'TV')) {
    return { type: expectedType, tmdbId: str };
  }
  throw new Error('Invalid Vumeto media ID: ' + str + (expectedType ? ' (' + expectedType + ')' : ''));
}

function mapCard(item, forcedType) {
  if (!item || !item.id) return null;
  var rawType = String(item.type || '').toLowerCase();
  var type = forcedType || (rawType === 'tv' ? 'TV' : 'MOVIE');
  var title = item.title || item.originalTitle || item.name;
  if (!title) return null;
  return {
    id: (type === 'TV' ? 'tv:' : 'movie:') + item.id,
    sourceId: manifest.id,
    type: type,
    title: title,
    year: yearOf(item.year || item.date),
    posterUrl: asUrl(item.poster),
    rating: ratingOf(item.rating)
  };
}

function getHome() {
  var data = fetchJson(API_BASE + '/home', SITE_HEADERS);
  var items = Array.isArray(data.items) ? data.items : [];
  var movies = [];
  var series = [];
  var anime = [];

  for (var i = 0; i < items.length; i++) {
    var raw = items[i];
    if (!raw) continue;
    var kind = String(raw.kind || '').toLowerCase();
    var card = mapCard(raw, null);
    if (!card) continue;
    if (card.type === 'MOVIE') {
      movies.push(card);
    } else if (kind === 'anime') {
      anime.push(card);
    } else {
      series.push(card);
    }
  }

  var sections = [];
  if (movies.length > 0) sections.push({ title: 'Movies', items: movies });
  if (series.length > 0) sections.push({ title: 'TV Shows', items: series });
  if (anime.length > 0) sections.push({ title: 'Anime Series', items: anime });
  return sections;
}

function browse(type, page) {
  page = Math.max(1, Number(page) || 1);
  if (type !== 'MOVIE' && type !== 'TV') {
    return { items: [], page: page, hasNextPage: false };
  }
  if (page > 1) {
    return { items: [], page: page, hasNextPage: false };
  }
  var kind = type === 'TV' ? 'tv' : 'movie';
  var data = fetchJson(API_BASE + '/trending?type=' + kind + '&window=week', SITE_HEADERS);
  var list = Array.isArray(data.items) ? data.items : [];
  var items = [];
  for (var i = 0; i < list.length; i++) {
    var card = mapCard(list[i], type);
    if (card) items.push(card);
  }
  return {
    items: items,
    page: page,
    hasNextPage: false
  };
}

function search(query, page) {
  page = Math.max(1, Number(page) || 1);
  var term = String(query || '').trim();
  if (!term) return { items: [], page: page, hasNextPage: false };
  var url = API_BASE + '/search?q=' + encodeURIComponent(term) + '&page=' + page;
  var data = fetchJson(url, SITE_HEADERS);
  var list = Array.isArray(data.items) ? data.items : [];
  var items = [];
  for (var i = 0; i < list.length; i++) {
    var raw = list[i];
    if (!raw) continue;
    var rawType = String(raw.type || '').toLowerCase();
    if (rawType !== 'movie' && rawType !== 'tv') continue;
    var card = mapCard(raw, rawType === 'tv' ? 'TV' : 'MOVIE');
    if (card) items.push(card);
  }
  return {
    items: items,
    page: page,
    hasNextPage: list.length >= 20
  };
}

function getDetails(id, type) {
  var parsed = parseMediaId(id, type);
  var kind = parsed.type === 'TV' ? 'tv' : 'movie';
  var data = fetchJson(API_BASE + '/title?id=' + encodeURIComponent(parsed.tmdbId) + '&type=' + kind, SITE_HEADERS);
  var item = data && data.item;
  if (!item) throw new Error('Vumeto details missing item for ' + id);
  var title = item.title || item.originalTitle || item.name;
  if (!title) throw new Error('Vumeto details missing title for ' + id);

  var seasons = [];
  if (parsed.type === 'TV' && Array.isArray(item.seasons)) {
    for (var i = 0; i < item.seasons.length; i++) {
      var s = item.seasons[i];
      var sNum = Number(s && s.number);
      if (!Number.isInteger(sNum) || sNum <= 0) continue;
      seasons.push({
        seasonNumber: sNum,
        name: s.name || ('Season ' + sNum),
        episodeCount: Number(s.count) || 0,
        episodes: []
      });
    }
  }

  var genres = [];
  if (Array.isArray(item.genres)) {
    for (var g = 0; g < item.genres.length; g++) {
      if (typeof item.genres[g] === 'string' && item.genres[g]) {
        genres.push(item.genres[g]);
      }
    }
  }

  var cast = [];
  if (Array.isArray(item.cast)) {
    for (var c = 0; c < item.cast.length && c < 15; c++) {
      var member = item.cast[c];
      if (member && member.name) cast.push(member.name);
    }
  }

  var altTitles = [];
  if (item.originalTitle && item.originalTitle !== title) {
    altTitles.push(item.originalTitle);
  }

  var details = {
    id: (parsed.type === 'TV' ? 'tv:' : 'movie:') + parsed.tmdbId,
    sourceId: manifest.id,
    type: parsed.type,
    title: title,
    description: item.overview || null,
    posterUrl: asUrl(item.poster),
    backdropUrl: asUrl(item.backdrop),
    year: yearOf(item.year || item.date),
    rating: ratingOf(item.rating),
    genres: genres,
    runtimeMinutes: Number.isInteger(Number(item.runtime)) && Number(item.runtime) > 0 ? Number(item.runtime) : null,
    seasons: seasons
  };
  if (cast.length > 0) details.cast = cast;
  if (altTitles.length > 0) details.altTitles = altTitles;
  return details;
}

function getEpisodes(id, season) {
  var parsed = parseMediaId(id);
  if (parsed.type !== 'TV') return [];
  var seasonNum = Math.max(1, Number(season) || 1);
  var data = fetchJson(
    API_BASE + '/season?id=' + encodeURIComponent(parsed.tmdbId) + '&season=' + encodeURIComponent(String(seasonNum)),
    SITE_HEADERS
  );
  var list = Array.isArray(data.episodes) ? data.episodes : [];
  var today = todayIsoUtc();
  var episodes = [];
  for (var i = 0; i < list.length; i++) {
    var ep = list[i];
    if (!ep || ep.number == null) continue;
    var epNum = Number(ep.number);
    episodes.push({
      id: String(epNum),
      seasonNumber: seasonNum,
      episodeNumber: epNum,
      title: ep.title || ('Episode ' + epNum),
      overview: ep.overview || null,
      thumbnailUrl: asUrl(ep.image),
      runtimeMinutes: Number.isInteger(Number(ep.runtime)) && Number(ep.runtime) > 0 ? Number(ep.runtime) : null,
      isReleased: !ep.airDate || String(ep.airDate) <= today
    });
  }
  return episodes;
}

function parseSessionMeta(html) {
  var metaMatch = /<meta\s+[^>]*name\s*=\s*["']vumeto-session["'][^>]*>/i.exec(String(html || ''));
  if (!metaMatch) {
    throw new Error('Missing vumeto-session meta tag in player embed');
  }
  var tag = metaMatch[0];
  var tokenMatch = /content\s*=\s*["']([^"']+)["']/i.exec(tag);
  if (!tokenMatch || !tokenMatch[1]) {
    throw new Error('Missing vumeto-session token');
  }
  var providersMatch = /data-providers\s*=\s*["']([^"']*)["']/i.exec(tag);
  var rawProviders = providersMatch ? decodeHtmlAttr(providersMatch[1]) : '';
  var parsedList = [];
  if (rawProviders) {
    if (rawProviders.charAt(0) === '[') {
      try {
        var jsonArr = JSON.parse(rawProviders);
        if (Array.isArray(jsonArr)) {
          for (var j = 0; j < jsonArr.length; j++) {
            var entry = jsonArr[j];
            var pid = typeof entry === 'string' ? entry : (entry && (entry.id || entry.name));
            if (pid) parsedList.push(String(pid).trim());
          }
        }
      } catch (_) {}
    } else {
      var parts = rawProviders.split(',');
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i].trim();
        if (part) parsedList.push(part);
      }
    }
  }
  return {
    token: tokenMatch[1].trim(),
    providers: parsedList
  };
}

function orderProviders(providers) {
  var ordered = [];
  var seen = {};
  for (var i = 0; i < PRIORITY_PROVIDERS.length; i++) {
    var pref = PRIORITY_PROVIDERS[i];
    for (var j = 0; j < providers.length; j++) {
      if (providers[j] === pref && !seen[pref] && !SKIP_PROVIDERS[pref]) {
        seen[pref] = true;
        ordered.push(pref);
      }
    }
  }
  for (var k = 0; k < providers.length; k++) {
    var pid = providers[k];
    if (!pid || seen[pid] || SKIP_PROVIDERS[pid]) continue;
    seen[pid] = true;
    ordered.push(pid);
  }
  return ordered;
}

function detectFormat(url, mimeType) {
  var lowerUrl = String(url || '').toLowerCase();
  var lowerMime = String(mimeType || '').toLowerCase();
  if (lowerMime.indexOf('mp4') >= 0 || /\.mp4(\?|$)/.test(lowerUrl)) {
    return 'MP4';
  }
  return 'HLS';
}

function detectSubtitleFormat(url, fmt) {
  var upper = String(fmt || '').toUpperCase();
  if (upper === 'VTT' || upper === 'SRT' || upper === 'ASS') return upper;
  var lower = String(url || '').toLowerCase();
  if (lower.indexOf('.ass') >= 0 || lower.indexOf('.ssa') >= 0) return 'ASS';
  if (lower.indexOf('.srt') >= 0) return 'SRT';
  return 'VTT';
}

function getStreams(id, type, season, episode) {
  var parsed = parseMediaId(id, type);
  var isTv = parsed.type === 'TV';
  var sNum = isTv ? Math.max(1, Number(season) || 1) : 1;
  var eNum = isTv ? Math.max(1, Number(episode) || 1) : 1;

  var embedUrl = isTv
    ? (PLAYER_BASE + '/embed/tv/' + encodeURIComponent(parsed.tmdbId) + '/' + sNum + '/' + eNum)
    : (PLAYER_BASE + '/embed/movie/' + encodeURIComponent(parsed.tmdbId));

  var embedHtml = fetchText(embedUrl, SITE_HEADERS);
  var session = parseSessionMeta(embedHtml);
  var providerOrder = orderProviders(session.providers);
  if (providerOrder.length === 0) {
    return { streams: [], subtitles: [] };
  }

  var resolveHeadersJson = JSON.stringify({
    'X-Vumeto-Session': session.token,
    'Referer': PLAYER_BASE + '/',
    'User-Agent': USER_AGENT,
    'Accept-Language': 'en-US,en;q=0.9'
  });

  var playbackHeaders = {
    'Referer': PLAYER_BASE + '/',
    'Origin': PLAYER_BASE
  };

  var streams = [];
  var subtitles = [];
  var seenStreamUrls = {};
  var seenSubUrls = {};

  for (var i = 0; i < providerOrder.length; i++) {
    var pid = providerOrder[i];
    if (streams.length >= 2) break;
    if (streams.length >= 1 && PRIORITY_PROVIDERS.indexOf(pid) === -1) break;
    var resolveUrl = PLAYER_BASE + '/_player/resolve?type=' + (isTv ? 'tv' : 'movie') +
      '&id=' + encodeURIComponent(parsed.tmdbId) +
      (isTv ? ('&season=' + sNum + '&episode=' + eNum) : '') +
      '&provider=' + encodeURIComponent(pid);

    var data;
    try {
      data = fetchJson(resolveUrl, resolveHeadersJson);
    } catch (_) {
      continue;
    }
    if (!data || !Array.isArray(data.sources)) continue;

    var providerNames = {};
    if (Array.isArray(data.providers)) {
      for (var p = 0; p < data.providers.length; p++) {
        var pInfo = data.providers[p];
        if (pInfo && pInfo.id && pInfo.name) {
          providerNames[pInfo.id] = pInfo.name;
        }
      }
    }

    for (var s = 0; s < data.sources.length; s++) {
      var src = data.sources[s];
      if (!src) continue;

      var directUrl = isDirectPlayableUrl(src.directUrl)
        ? src.directUrl.trim()
        : (isDirectPlayableUrl(src.url) ? src.url.trim() : null);

      if (directUrl && !seenStreamUrls[directUrl]) {
        seenStreamUrls[directUrl] = true;
        var srcProvider = src.provider || pid;
        var streamObj = {
          url: directUrl,
          quality: src.quality || src.label || 'Auto',
          format: detectFormat(directUrl, src.type),
          serverName: providerNames[srcProvider] || srcProvider,
          headers: playbackHeaders
        };
        if (src.preferredAudioLang) {
          streamObj.audioLang = src.preferredAudioLang;
        }
        streams.push(streamObj);
      }

      if (Array.isArray(src.subtitles)) {
        for (var k = 0; k < src.subtitles.length; k++) {
          var sub = src.subtitles[k];
          if (!sub || !isDirectPlayableUrl(sub.url)) continue;
          var subUrl = sub.url.trim();
          if (seenSubUrls[subUrl]) continue;
          seenSubUrls[subUrl] = true;
          subtitles.push({
            url: subUrl,
            language: sub.lang || sub.language || 'en',
            label: sub.label || sub.display || sub.lang || sub.language || 'Subtitle',
            format: detectSubtitleFormat(subUrl, sub.format),
            headers: playbackHeaders,
            isExternal: false
          });
        }
      }
    }
  }

  return { streams: streams, subtitles: subtitles };
}
