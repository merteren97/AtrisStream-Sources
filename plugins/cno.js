var manifest = {
  "id": "cno",
  "name": "CNO Anime",
  "baseUrl": "https://beta.cno.to",
  "supportedTypes": [
    "ANIME"
  ],
  "languages": [
    "en"
  ],
  "version": "1.0.0"
};

var CNO_HEADERS = JSON.stringify({
  'Referer': 'https://beta.cno.to/',
  'Origin': 'https://beta.cno.to',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
});

var seriesCache = {};
var folderCache = {};

function fetchText(url, headersJson) {
  var body = httpGet(url, headersJson || CNO_HEADERS);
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
  if (typeof value !== 'string' || !value) return null;
  if (/^https?:\/\//.test(value)) return value;
  if (value.charAt(0) === '/') return manifest.baseUrl + value;
  return null;
}

function ratingOf(value) {
  return value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

function pad4(n) {
  var s = String(Math.max(1, Number(n) || 1));
  while (s.length < 4) s = '0' + s;
  return s;
}

function parseMediaId(id) {
  var str = String(id || '');
  var pipe = str.indexOf('|');
  if (pipe >= 0) {
    return { seriesId: str.slice(0, pipe), anilistId: str.slice(pipe + 1) };
  }
  return { seriesId: str, anilistId: '' };
}

function mapAnimeCard(item) {
  if (!item || !item.id || !item.title) return null;
  var alId = item.anilistId ? String(item.anilistId) : '';
  return {
    id: String(item.id) + (alId ? '|' + alId : ''),
    sourceId: manifest.id,
    type: 'ANIME',
    title: item.title,
    year: Number.isInteger(item.year) ? item.year : null,
    posterUrl: asUrl(item.poster),
    rating: ratingOf(item.score)
  };
}

function getHome() {
  var data = fetchJson(manifest.baseUrl + '/api/anime/browse?page=1&sfw=1');
  var items = (data.items || []).map(mapAnimeCard).filter(Boolean);
  if (items.length === 0) return [];
  return [{ title: 'Popular Anime', items: items }];
}

function browse(type, page) {
  page = Math.max(1, Number(page) || 1);
  if (type !== 'ANIME') {
    return { items: [], page: page, hasNextPage: false };
  }
  var data = fetchJson(manifest.baseUrl + '/api/anime/browse?page=' + page + '&sfw=1');
  var items = (data.items || []).map(mapAnimeCard).filter(Boolean);
  return {
    items: items,
    page: page,
    hasNextPage: Boolean(data.hasNextPage)
  };
}

function search(query, page) {
  page = Math.max(1, Number(page) || 1);
  var term = String(query || '').trim();
  if (!term) return { items: [], page: page, hasNextPage: false };
  var data = fetchJson(manifest.baseUrl + '/api/anime/browse?q=' + encodeURIComponent(term) + '&page=' + page + '&sfw=1');
  var items = (data.items || []).map(mapAnimeCard).filter(Boolean);
  return {
    items: items,
    page: page,
    hasNextPage: Boolean(data.hasNextPage)
  };
}

function loadSeries(seriesId) {
  if (seriesCache[seriesId]) return seriesCache[seriesId];
  var data = fetchJson(manifest.baseUrl + '/api/anime/series/' + encodeURIComponent(seriesId));
  seriesCache[seriesId] = data;
  return data;
}

function getDetails(id, type) {
  var parsed = parseMediaId(id);
  var s = loadSeries(parsed.seriesId);
  if (!s || !s.title) throw new Error('Series details missing title');
  var eps = Array.isArray(s.episodes) ? s.episodes : [];
  return {
    id: id,
    sourceId: manifest.id,
    type: type || 'ANIME',
    title: s.title,
    description: s.synopsis || null,
    posterUrl: asUrl(s.poster),
    backdropUrl: asUrl(s.heroBackdrop || s.banner || s.poster),
    year: Number.isInteger(s.year) ? s.year : null,
    rating: ratingOf(s.score),
    genres: Array.isArray(s.genres) ? s.genres : [],
    runtimeMinutes: Number.isFinite(Number(s.duration)) ? Number(s.duration) : null,
    seasons: [
      {
        seasonNumber: 1,
        name: 'Season 1',
        episodeCount: Number(s.episodeCount) || eps.length,
        episodes: []
      }
    ]
  };
}

function getEpisodes(id, season) {
  var parsed = parseMediaId(id);
  var s = loadSeries(parsed.seriesId);
  var eps = Array.isArray(s.episodes) ? s.episodes : [];
  return eps.map(function (ep) {
    var num = Number(ep.number);
    return {
      id: String(num),
      seasonNumber: 1,
      episodeNumber: num,
      title: ep.title || ('Episode ' + num),
      overview: ep.description || null,
      thumbnailUrl: asUrl(ep.thumbnail),
      runtimeMinutes: Number.isFinite(Number(ep.runtime)) ? Number(ep.runtime) : null,
      isReleased: true
    };
  });
}

function resolveFolder(anilistId) {
  var key = String(anilistId);
  if (folderCache[key]) return folderCache[key];

  // Stream-scan library.json without JSON.parse on the ~6.2 MB file to keep QuickJS memory minimal.
  var raw = fetchText(manifest.baseUrl + '/library.json');
  var needle = '{"id":' + key + ',';
  var idx = raw.indexOf(needle);
  if (idx < 0) {
    throw new Error('Anime folder not found in CNO library for anilistId ' + key);
  }
  var slice = raw.slice(idx, idx + 1500);
  var match = /"folder"\s*:\s*"([^"]+)"/.exec(slice);
  if (!match || !match[1]) {
    throw new Error('Malformed library entry for anilistId ' + key);
  }
  folderCache[key] = match[1];
  return match[1];
}

function getStreams(id, type, season, episode) {
  var parsed = parseMediaId(id);
  var anilistId = parsed.anilistId;
  if (!anilistId) {
    var s = loadSeries(parsed.seriesId);
    anilistId = s && s.anilistId ? String(s.anilistId) : '';
  }
  if (!anilistId) throw new Error('Missing anilistId for CNO stream resolution');

  var folder = resolveFolder(anilistId);
  var m3u8Url = manifest.baseUrl + '/hls/' + folder + '/E' + pad4(episode) + '/master.m3u8';
  return {
    streams: [
      {
        url: m3u8Url,
        quality: '1080p',
        format: 'HLS',
        serverName: 'CNO HLS',
        headers: {
          'Referer': 'https://beta.cno.to/',
          'Origin': 'https://beta.cno.to'
        }
      }
    ],
    subtitles: []
  };
}
