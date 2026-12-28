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
  "version": "1.0.0"
};

var SITE_BASE = 'https://bingr.st';
var API_BASE = 'https://api.bingr.st/api';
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

function getStreams(id, type, season, episode) {
  var parsed = parseMediaId(id, type);
  var isTv = parsed.type === 'TV';
  var sNum = isTv ? Math.max(1, Number(season) || 1) : 1;
  var eNum = isTv ? Math.max(1, Number(episode) || 1) : 1;

  var watchUrl = isTv
    ? (SITE_BASE + '/watch/tv/' + encodeURIComponent(parsed.tmdbId) + '/' + sNum + '/' + eNum)
    : (SITE_BASE + '/watch/movie/' + encodeURIComponent(parsed.tmdbId));

  var html = fetchText(watchUrl, API_HEADERS);
  var urls = extractMasterUrls(html);
  if (urls.length === 0) {
    return { streams: [], subtitles: [] };
  }

  var streams = [];
  for (var i = 0; i < urls.length; i++) {
    var url = urls[i];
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

  return { streams: streams, subtitles: [] };
}
