var manifest = {
  "id": "movy",
  "name": "Movy.sx (TR)",
  "baseUrl": "https://www.movy.sx/tr",
  "supportedTypes": [
    "MOVIE",
    "TV",
    "ANIME"
  ],
  "languages": [
    "tr",
    "en"
  ],
  "version": "1.0.0",
  "browsePresets": [
    {
      "id": "popular",
      "label": "Popular",
      "labelKey": "browse.preset.popular",
      "mediaTypes": [
        "MOVIE",
        "TV"
      ],
      "isDefault": true
    },
    {
      "id": "latest",
      "label": "Latest",
      "labelKey": "browse.preset.latest",
      "mediaTypes": [
        "MOVIE",
        "TV"
      ],
      "isDefault": false
    },
    {
      "id": "trending",
      "label": "Trending",
      "labelKey": "browse.preset.trending",
      "mediaTypes": [
        "MOVIE",
        "TV"
      ],
      "isDefault": false
    },
    {
      "id": "top_rated",
      "label": "Top Rated",
      "labelKey": "browse.preset.topRated",
      "mediaTypes": [
        "MOVIE",
        "TV"
      ],
      "isDefault": false
    },
    {
      "id": "now_playing",
      "label": "Now Playing",
      "labelKey": "browse.preset.nowPlaying",
      "mediaTypes": [
        "MOVIE"
      ],
      "isDefault": false
    },
    {
      "id": "on_air",
      "label": "On Air",
      "labelKey": "browse.preset.onAir",
      "mediaTypes": [
        "TV"
      ],
      "isDefault": false
    }
  ]
};

var SITE_ORIGIN = 'https://www.movy.sx';
var SITE_URL = 'https://www.movy.sx/tr';
var TMDB_PROXY = 'https://db.wecollege.net/3';
var STREAM_API = 'https://api.wecollege.net';
var ANIME_API = 'https://anime.vidy.st/api';
var SUBTITLES_API = 'https://subtitles.vidy.st/search';
var STREAM_PROVIDERS = ['miami', 'boise', 'seattle', 'atlanta', 'phoenix', 'berlin', 'paris'];
var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var SITE_HEADERS_JSON = JSON.stringify({
  'User-Agent': USER_AGENT,
  'Referer': SITE_ORIGIN + '/'
});

var STREAM_HEADERS = {
  'Origin': SITE_ORIGIN,
  'Referer': SITE_ORIGIN + '/',
  'User-Agent': USER_AGENT
};
var STREAM_HEADERS_JSON = JSON.stringify(STREAM_HEADERS);

var SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
  0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174
];

var seedCache = {};

function fetchText(url, headersJson) {
  var body = httpGet(url, headersJson || SITE_HEADERS_JSON);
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

function jsonStr(obj, key) {
  if (!obj || typeof obj !== 'object') return null;
  var v = obj[key];
  if (typeof v === 'string' && v !== 'null') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

function jsonNum(obj, key) {
  if (!obj || typeof obj !== 'object') return null;
  var v = obj[key];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    var n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function yearOf(value) {
  var m = /^\d{4}/.exec(String(value || ''));
  return m ? Number(m[0]) : null;
}

function todayIsoUtc() {
  return new Date().toISOString().slice(0, 10);
}

function normalizeImageUrl(raw) {
  if (typeof raw !== 'string') return null;
  var s = raw.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.indexOf('//') === 0) return 'https:' + s;
  if (s.charAt(0) === '/') return SITE_ORIGIN + s;
  return SITE_ORIGIN + '/' + s;
}

function tmdbPosterUrl(path) {
  var normalized = path.charAt(0) === '/' ? path : '/' + path;
  return SITE_ORIGIN + '/img/w342' + normalized + '/q50.webp';
}

function tmdbBackdropUrl(path) {
  var normalized = path.charAt(0) === '/' ? path : '/' + path;
  return SITE_ORIGIN + '/img/w780' + normalized + '/q65.webp';
}

function normalizeAnimeSlug(rawSlug) {
  if (typeof rawSlug !== 'string') return null;
  var s = rawSlug.trim().replace(/^\/+/, '');
  if (s.indexOf('tr/') === 0) s = s.slice(3);
  if (s.indexOf('anime/') === 0) s = s.slice(6);
  var slash = s.indexOf('/');
  var cleaned = (slash >= 0 ? s.slice(0, slash) : s).trim();
  return cleaned || null;
}

function extractNextDataJson(html) {
  var lower = String(html || '').toLowerCase();
  var searchFrom = 0;
  while (true) {
    var relStart = lower.indexOf('<script', searchFrom);
    if (relStart < 0) return null;
    var relEnd = html.indexOf('>', relStart);
    if (relEnd < 0) return null;
    var openTag = html.slice(relStart, relEnd + 1);
    if (openTag.indexOf('id="__NEXT_DATA__"') >= 0 || openTag.indexOf("id='__NEXT_DATA__'") >= 0) {
      var contentStart = relEnd + 1;
      var closeIdx = lower.indexOf('</script>', contentStart);
      if (closeIdx < 0) return null;
      return html.slice(contentStart, closeIdx);
    }
    searchFrom = relEnd + 1;
  }
}

function parseHomeMediaItem(obj) {
  if (!obj || typeof obj !== 'object') return null;
  var slug = jsonStr(obj, 'slug') || '';
  var rawMt = (jsonStr(obj, 'mediaType') || '').toLowerCase();
  var mediaType = 'MOVIE';
  if (rawMt === 'tv' || slug.indexOf('/tv/') === 0) {
    mediaType = 'TV';
  } else if (rawMt === 'anime' || slug.indexOf('/anime/') === 0 || slug.indexOf('/tr/anime/') === 0) {
    mediaType = 'ANIME';
  }

  var rawId = jsonStr(obj, 'id');
  var id = null;
  if (mediaType === 'ANIME') {
    id = normalizeAnimeSlug(slug) || rawId;
  } else {
    if (rawId) {
      id = rawId;
    } else if (slug) {
      var parts = slug.split('/');
      var last = parts[parts.length - 1];
      if (last) id = last;
    }
  }
  var title = jsonStr(obj, 'title');
  if (!id || !title) return null;

  return {
    id: id,
    sourceId: manifest.id,
    type: mediaType,
    title: title,
    posterUrl: normalizeImageUrl(jsonStr(obj, 'poster') || jsonStr(obj, 'image')),
    backdropUrl: normalizeImageUrl(jsonStr(obj, 'background')),
    year: yearOf(jsonStr(obj, 'release_date')),
    rating: jsonNum(obj, 'rating'),
    subtitle: jsonStr(obj, 'episodeCode')
  };
}

function parseTmdbCard(obj, mediaType) {
  if (!obj || typeof obj !== 'object') return null;
  var id = jsonStr(obj, 'id');
  var title = jsonStr(obj, 'title') || jsonStr(obj, 'name');
  if (!id || !title) return null;
  var date = jsonStr(obj, 'release_date') || jsonStr(obj, 'first_air_date');
  return {
    id: id,
    sourceId: manifest.id,
    type: mediaType,
    title: title,
    posterUrl: obj.poster_path ? tmdbPosterUrl(String(obj.poster_path)) : null,
    backdropUrl: obj.backdrop_path ? tmdbBackdropUrl(String(obj.backdrop_path)) : null,
    year: yearOf(date),
    rating: jsonNum(obj, 'vote_average'),
    subtitle: null
  };
}

function parseAnimeCard(obj) {
  if (!obj || typeof obj !== 'object') return null;
  var slug = jsonStr(obj, 'slug');
  var id = normalizeAnimeSlug(slug) || jsonStr(obj, 'id') || jsonStr(obj, 'animeId');
  var title = jsonStr(obj, 'title');
  if (!id || !title) return null;
  return {
    id: id,
    sourceId: manifest.id,
    type: 'ANIME',
    title: title,
    posterUrl: normalizeImageUrl(jsonStr(obj, 'poster')),
    backdropUrl: null,
    year: null,
    rating: jsonNum(obj, 'rating'),
    subtitle: null
  };
}

function getHome() {
  var html = fetchText(SITE_URL, SITE_HEADERS_JSON);
  var rawNext = extractNextDataJson(html);
  if (!rawNext) return [];
  var nextData = JSON.parse(rawNext);
  var pageProps = nextData && nextData.props && nextData.props.pageProps;
  if (!pageProps) return [];

  var sections = [];
  var keys = ['defaultSections', 'trendingSections', 'streamingSections'];
  for (var i = 0; i < keys.length; i++) {
    var arr = pageProps[keys[i]];
    if (!Array.isArray(arr)) continue;
    for (var j = 0; j < arr.length; j++) {
      var sec = arr[j];
      if (!sec || !sec.name || !Array.isArray(sec.movies)) continue;
      var items = sec.movies.map(parseHomeMediaItem).filter(Boolean);
      if (items.length > 0) {
        sections.push({ title: String(sec.name), items: items });
      }
    }
  }

  if (Array.isArray(pageProps.recent4k)) {
    var items4k = pageProps.recent4k.map(parseHomeMediaItem).filter(Boolean);
    if (items4k.length > 0) sections.push({ title: '4K Filmler', items: items4k });
  }

  if (Array.isArray(pageProps.upcomingTv)) {
    var itemsUp = pageProps.upcomingTv.map(parseHomeMediaItem).filter(Boolean);
    if (itemsUp.length > 0) sections.push({ title: 'Yaklaşan Diziler', items: itemsUp });
  }

  return sections;
}

function buildMovyTmdbBrowseUrl(mediaType, page, filter) {
  var mediaSeg = mediaType === 'TV' ? 'tv' : 'movie';
  var preset = (filter && filter.presetId) ? String(filter.presetId) : 'popular';
  var yearParam = '';
  if (filter && filter.year) {
    yearParam = mediaType === 'TV'
      ? '&first_air_date_year=' + encodeURIComponent(String(filter.year))
      : '&primary_release_year=' + encodeURIComponent(String(filter.year));
  }

  if (preset === 'trending') {
    return TMDB_PROXY + '/trending/' + mediaSeg + '/week?page=' + page + '&language=tr-TR';
  }
  if (preset === 'now_playing' && mediaType !== 'TV') {
    return TMDB_PROXY + '/movie/now_playing?page=' + page + '&language=tr-TR';
  }
  if (preset === 'on_air' && mediaType === 'TV') {
    return TMDB_PROXY + '/tv/on_the_air?page=' + page + '&language=tr-TR';
  }
  if (preset === 'latest') {
    var sort = mediaType === 'TV' ? 'first_air_date.desc' : 'primary_release_date.desc';
    return TMDB_PROXY + '/discover/' + mediaSeg + '?page=' + page + '&language=tr-TR&include_adult=false&include_video=false&sort_by=' + sort + yearParam;
  }
  if (preset === 'top_rated') {
    return TMDB_PROXY + '/discover/' + mediaSeg + '?page=' + page + '&language=tr-TR&include_adult=false&include_video=false&sort_by=vote_average.desc&vote_count.gte=200' + yearParam;
  }
  return TMDB_PROXY + '/discover/' + mediaSeg + '?page=' + page + '&language=tr-TR&include_adult=false&include_video=false&sort_by=popularity.desc' + yearParam;
}

function browse(type, page, filterJson) {
  page = Math.max(1, Number(page) || 1);
  var filter = {};
  if (typeof filterJson === 'string' && filterJson.trim()) {
    try { filter = JSON.parse(filterJson) || {}; } catch (_) { filter = {}; }
  } else if (filterJson && typeof filterJson === 'object') {
    filter = filterJson;
  }

  if (type === 'ANIME') {
    if (page === 1) {
      try {
        var html = fetchText(SITE_URL + '/browse/anime', SITE_HEADERS_JSON);
        var rawNext = extractNextDataJson(html);
        if (rawNext) {
          var nextData = JSON.parse(rawNext);
          var grid = nextData && nextData.props && nextData.props.pageProps && nextData.props.pageProps.initialGrid;
          if (Array.isArray(grid)) {
            var gridItems = grid.map(parseAnimeCard).filter(Boolean);
            if (gridItems.length > 0) {
              return { items: gridItems, page: 1, hasNextPage: true };
            }
          }
        }
      } catch (_) {}
    }
    var animeData = fetchJson(ANIME_API + '/genre/action?page=' + page, SITE_HEADERS_JSON);
    var res = animeData.results || {};
    var totalPages = Number(res.totalPages) || 1;
    var animeItems = (Array.isArray(res.data) ? res.data : []).map(parseAnimeCard).filter(Boolean);
    return {
      items: animeItems,
      page: page,
      hasNextPage: page < totalPages
    };
  }

  var url = buildMovyTmdbBrowseUrl(type, page, filter);
  var data = fetchJson(url, SITE_HEADERS_JSON);
  var tmdbTotal = Number(data.total_pages) || 1;
  var tmdbItems = (Array.isArray(data.results) ? data.results : []).map(function (r) {
    return parseTmdbCard(r, type === 'TV' ? 'TV' : 'MOVIE');
  }).filter(Boolean);

  return {
    items: tmdbItems,
    page: page,
    hasNextPage: page < tmdbTotal
  };
}

function search(query, page) {
  page = Math.max(1, Number(page) || 1);
  var term = String(query || '').trim();
  if (!term) return { items: [], page: page, hasNextPage: false };
  var enc = encodeURIComponent(term);

  var tmdbItems = [];
  var tmdbNext = false;
  try {
    var tmdbData = fetchJson(TMDB_PROXY + '/search/multi?query=' + enc + '&language=tr-TR&page=' + page, SITE_HEADERS_JSON);
    var tmdbTotal = Number(tmdbData.total_pages) || 1;
    tmdbNext = page < tmdbTotal;
    tmdbItems = (Array.isArray(tmdbData.results) ? tmdbData.results : []).map(function (el) {
      if (!el || el.media_type === 'person' || !el.poster_path) return null;
      var mt = el.media_type === 'tv' ? 'TV' : 'MOVIE';
      return parseTmdbCard(el, mt);
    }).filter(Boolean);
  } catch (_) {}

  var animeItems = [];
  var animeNext = false;
  try {
    var animeData = fetchJson(ANIME_API + '/search?keyword=' + enc + '&page=' + page, SITE_HEADERS_JSON);
    var res = animeData.results || {};
    var animeTotal = Number(res.totalPages) || 1;
    animeNext = page < animeTotal;
    animeItems = (Array.isArray(res.data) ? res.data : []).map(parseAnimeCard).filter(Boolean);
  } catch (_) {}

  return {
    items: tmdbItems.concat(animeItems),
    page: page,
    hasNextPage: tmdbNext || animeNext
  };
}

function getDetails(id, type) {
  var mediaId = String(id || '').trim();
  if (type === 'ANIME') {
    var infoRoot = fetchJson(ANIME_API + '/info?id=' + encodeURIComponent(mediaId), SITE_HEADERS_JSON);
    var info = infoRoot.results || {};
    var episodes = [];
    try { episodes = getEpisodes(mediaId, 1); } catch (_) {}
    var genres = Array.isArray(info.genres) ? info.genres.filter(function (g) { return typeof g === 'string'; }) : [];
    var rating = jsonNum(info, 'malScore');
    var airedMatch = /\d{4}/.exec(String(info.aired || ''));
    var year = airedMatch ? Number(airedMatch[0]) : null;
    var seasons = episodes.length > 0 ? [{
      seasonNumber: 1,
      name: 'Bölümler',
      episodeCount: episodes.length,
      posterUrl: null,
      episodes: episodes
    }] : [];

    return {
      id: mediaId,
      sourceId: manifest.id,
      type: 'ANIME',
      title: jsonStr(info, 'title') || mediaId,
      description: jsonStr(info, 'synopsis'),
      posterUrl: normalizeImageUrl(jsonStr(info, 'poster')),
      backdropUrl: normalizeImageUrl(jsonStr(info, 'backgroundImage')),
      year: year,
      rating: rating,
      genres: genres,
      cast: [],
      runtimeMinutes: null,
      seasons: seasons
    };
  }

  var seg = type === 'TV' ? 'tv' : 'movie';
  try {
    var d = fetchJson(TMDB_PROXY + '/' + seg + '/' + encodeURIComponent(mediaId) + '?language=tr-TR&append_to_response=external_ids,credits', SITE_HEADERS_JSON);
    var title = jsonStr(d, 'title') || jsonStr(d, 'name') || mediaId;
    var date = jsonStr(d, 'release_date') || jsonStr(d, 'first_air_date');
    var genresList = (Array.isArray(d.genres) ? d.genres : []).map(function (g) { return jsonStr(g, 'name'); }).filter(Boolean);
    var castList = (d.credits && Array.isArray(d.credits.cast) ? d.credits.cast : []).slice(0, 15).map(function (c) { return jsonStr(c, 'name'); }).filter(Boolean);
    var runtime = Number.isInteger(d.runtime)
      ? d.runtime
      : (Array.isArray(d.episode_run_time) && d.episode_run_time.length > 0 ? d.episode_run_time[0] : null);
    var seasonsList = (Array.isArray(d.seasons) ? d.seasons : []).filter(function (s) {
      return Number(s.season_number) > 0;
    }).map(function (s) {
      return {
        seasonNumber: s.season_number,
        name: jsonStr(s, 'name') || ('Sezon ' + s.season_number),
        episodeCount: Number(s.episode_count) || 0,
        posterUrl: s.poster_path ? tmdbPosterUrl(String(s.poster_path)) : null,
        episodes: []
      };
    });

    var imdbId = d.external_ids && jsonStr(d.external_ids, 'imdb_id');
    var altTitles = [];
    var orig = jsonStr(d, 'original_title') || jsonStr(d, 'original_name');
    if (orig && orig.toLowerCase() !== title.toLowerCase()) {
      altTitles.push(orig);
    }

    var tmdbNum = /^\d+$/.test(mediaId) ? Number(mediaId) : null;
    var externalIds = (tmdbNum || imdbId) ? {
      tmdbId: tmdbNum || undefined,
      imdbId: imdbId || undefined
    } : undefined;

    return {
      id: mediaId,
      sourceId: manifest.id,
      type: type === 'TV' ? 'TV' : 'MOVIE',
      title: title,
      description: jsonStr(d, 'overview'),
      posterUrl: d.poster_path ? tmdbPosterUrl(String(d.poster_path)) : null,
      backdropUrl: d.backdrop_path ? tmdbBackdropUrl(String(d.backdrop_path)) : null,
      year: yearOf(date),
      rating: jsonNum(d, 'vote_average'),
      genres: genresList,
      cast: castList,
      runtimeMinutes: Number.isInteger(runtime) ? runtime : null,
      seasons: seasonsList,
      externalIds: externalIds,
      altTitles: altTitles
    };
  } catch (_) {}

  // Fallback to site __NEXT_DATA__
  var html = fetchText(SITE_URL + '/' + seg + '/' + encodeURIComponent(mediaId), SITE_HEADERS_JSON);
  var rawNext = extractNextDataJson(html);
  if (!rawNext) throw new Error('No details for ' + mediaId);
  var nextData = JSON.parse(rawNext);
  var details = nextData && nextData.props && nextData.props.pageProps && nextData.props.pageProps.details;
  if (!details) throw new Error('No details in __NEXT_DATA__ for ' + mediaId);

  var fbTitle = jsonStr(details, 'title') || jsonStr(details, 'titleOriginal') || mediaId;
  var fbAlt = [];
  var fbOrig = jsonStr(details, 'titleOriginal');
  if (fbOrig && fbOrig.toLowerCase() !== fbTitle.toLowerCase()) fbAlt.push(fbOrig);

  var fbSeasons = (Array.isArray(details.seasons) ? details.seasons : []).filter(function (s) {
    return Number(s.season_number) > 0;
  }).map(function (s) {
    return {
      seasonNumber: s.season_number,
      name: jsonStr(s, 'name') || ('Sezon ' + s.season_number),
      episodeCount: Number(s.episode_count) || 0,
      posterUrl: s.poster_path ? tmdbPosterUrl(String(s.poster_path)) : null,
      episodes: []
    };
  });

  var fbTmdb = /^\d+$/.test(mediaId) ? Number(mediaId) : null;
  return {
    id: mediaId,
    sourceId: manifest.id,
    type: type === 'TV' ? 'TV' : 'MOVIE',
    title: fbTitle,
    description: jsonStr(details, 'desc'),
    posterUrl: normalizeImageUrl(jsonStr(details, 'poster')),
    backdropUrl: normalizeImageUrl(jsonStr(details, 'background')),
    year: jsonNum(details, 'year'),
    rating: jsonNum(details, 'score'),
    genres: Array.isArray(details.categories) ? details.categories.filter(function (g) { return typeof g === 'string'; }) : [],
    cast: [],
    runtimeMinutes: jsonNum(details, 'duration'),
    seasons: fbSeasons,
    externalIds: fbTmdb ? { tmdbId: fbTmdb } : undefined,
    altTitles: fbAlt
  };
}

function getEpisodes(id, season) {
  var mediaId = String(id || '').trim();
  if (!/^\d+$/.test(mediaId)) {
    var root = fetchJson(ANIME_API + '/episodes/' + encodeURIComponent(mediaId), SITE_HEADERS_JSON);
    var arr = (root.results && Array.isArray(root.results.episodes)) ? root.results.episodes : [];
    return arr.map(function (el, idx) {
      var epNo = jsonNum(el, 'episode_no') || (idx + 1);
      var epId = jsonStr(el, 'id') || String(epNo);
      var t = jsonStr(el, 'title');
      return {
        id: epId,
        seasonNumber: 1,
        episodeNumber: epNo,
        title: (t && t.trim()) ? t : ('Bölüm ' + epNo),
        overview: null,
        thumbnailUrl: null,
        runtimeMinutes: null,
        isReleased: true
      };
    });
  }

  var seasonNum = Math.max(1, Number(season) || 1);
  var tvRoot = fetchJson(TMDB_PROXY + '/tv/' + encodeURIComponent(mediaId) + '/season/' + seasonNum + '?language=tr-TR', SITE_HEADERS_JSON);
  var eps = Array.isArray(tvRoot.episodes) ? tvRoot.episodes : [];
  var today = todayIsoUtc();
  var out = [];
  for (var i = 0; i < eps.length; i++) {
    var el = eps[i];
    var epNum = jsonNum(el, 'episode_number');
    if (epNum == null) continue;
    var name = jsonStr(el, 'name');
    var airDate = jsonStr(el, 'air_date');
    var released = (!airDate || !airDate.trim()) ? true : (airDate.trim() <= today);
    out.push({
      id: mediaId + '_s' + seasonNum + '_e' + epNum,
      seasonNumber: seasonNum,
      episodeNumber: epNum,
      title: (name && name.trim()) ? name : ('Bölüm ' + epNum),
      overview: jsonStr(el, 'overview'),
      thumbnailUrl: el.still_path ? tmdbBackdropUrl(String(el.still_path)) : null,
      runtimeMinutes: jsonNum(el, 'runtime'),
      isReleased: released
    });
  }
  return out;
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

function inferStreamFormat(url) {
  var lower = String(url || '').toLowerCase();
  if (lower.indexOf('.m3u8') >= 0) return 'HLS';
  if (lower.indexOf('.mpd') >= 0) return 'DASH';
  if (lower.indexOf('.mp4') >= 0) return 'MP4';
  return 'HLS';
}

function parseSourcesArray(arr, serverName, audioLang) {
  if (!Array.isArray(arr)) return [];
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var s = arr[i];
    var url = jsonStr(s, 'url');
    if (!url) continue;
    out.push({
      url: url,
      quality: jsonStr(s, 'quality') || 'Auto',
      format: inferStreamFormat(url),
      serverName: serverName,
      audioLang: audioLang || undefined,
      headers: STREAM_HEADERS
    });
  }
  return out;
}

function parseSubtitlesArray(arr, isExternal) {
  if (!Array.isArray(arr)) return [];
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var el = arr[i];
    var url = jsonStr(el, 'url');
    if (!url) continue;
    var lang = jsonStr(el, 'lang') || jsonStr(el, 'language') || 'en';
    var label = jsonStr(el, 'display') || jsonStr(el, 'label') || jsonStr(el, 'language') || lang.toUpperCase();
    var lower = url.toLowerCase();
    var fmt = jsonStr(el, 'format');
    var format = 'VTT';
    if (fmt && fmt.toLowerCase() === 'srt' || lower.indexOf('.srt') >= 0) format = 'SRT';
    else if (fmt && fmt.toLowerCase() === 'ass' || lower.indexOf('.ass') >= 0) format = 'ASS';
    out.push({
      url: url,
      language: lang,
      label: label,
      format: format,
      headers: STREAM_HEADERS,
      isExternal: Boolean(isExternal)
    });
  }
  return out;
}

function dedupAndSortSubtitles(tracks) {
  var seen = {};
  var deduped = [];
  for (var i = 0; i < tracks.length; i++) {
    var t = tracks[i];
    if (!t || !t.url || seen[t.url]) continue;
    seen[t.url] = true;
    deduped.push(t);
  }
  deduped.sort(function (a, b) {
    var rank = function (tr) {
      var lang = String(tr.language || '').toLowerCase();
      var label = String(tr.label || '').toLowerCase();
      if (lang.indexOf('tr') === 0 || label.indexOf('turk') >= 0 || label.indexOf('türk') >= 0) return 0;
      if (lang.indexOf('en') === 0 || label.indexOf('eng') >= 0) return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });
  return deduped;
}

function getSeed(mediaId, forceRefresh) {
  var now = Date.now();
  if (!forceRefresh && seedCache[mediaId] && now < seedCache[mediaId].expiresAt) {
    return seedCache[mediaId].seed;
  }
  var obj = fetchJson(STREAM_API + '/seed?mediaId=' + encodeURIComponent(mediaId), STREAM_HEADERS_JSON);
  var seed = jsonStr(obj, 'seed');
  if (!seed) throw new Error('Missing seed in response');
  var ttlMs = Number(obj.ttlMs) || 60000;
  var safeTtl = Math.max(5000, ttlMs - 5000);
  seedCache[mediaId] = { seed: seed, expiresAt: now + safeTtl };
  return seed;
}

function getAnimeStreams(mediaId, episode) {
  var epNum = Math.max(1, Number(episode) || 1);
  var animeId = mediaId;
  try {
    var infoRoot = fetchJson(ANIME_API + '/info?id=' + encodeURIComponent(mediaId), SITE_HEADERS_JSON);
    if (infoRoot.results && jsonStr(infoRoot.results, 'animeId')) {
      animeId = jsonStr(infoRoot.results, 'animeId');
    }
  } catch (_) {}

  var episodeId = String(epNum);
  try {
    var eps = getEpisodes(mediaId, 1);
    for (var i = 0; i < eps.length; i++) {
      if (eps[i].episodeNumber === epNum) {
        episodeId = eps[i].id;
        break;
      }
    }
    if (episodeId === String(epNum) && eps.length > 0) {
      episodeId = eps[0].id;
    }
  } catch (_) {}

  var allStreams = [];
  var allSubs = [];
  var dubModes = [false, true];
  for (var m = 0; m < dubModes.length; m++) {
    var dub = dubModes[m];
    try {
      var url = STREAM_API + '/anikoto/sources-id?providerId=' + encodeURIComponent(animeId) +
        '&episodeId=' + encodeURIComponent(episodeId) + '&dub=' + dub;
      var root = fetchJson(url, STREAM_HEADERS_JSON);
      var ms = root.mediaSources || root;
      var tag = dub ? 'Dub' : 'Sub';
      allStreams = allStreams.concat(parseSourcesArray(ms.sources, 'Anikoto (' + tag + ')', tag.toLowerCase()));
      allSubs = allSubs.concat(parseSubtitlesArray(ms.subtitles, false));
    } catch (_) {}
  }

  return {
    streams: allStreams,
    subtitles: dedupAndSortSubtitles(allSubs)
  };
}

function getStreams(id, type, season, episode) {
  var mediaId = String(id || '').trim();
  if (type === 'ANIME') {
    return getAnimeStreams(mediaId, episode);
  }
  if (!/^\d+$/.test(mediaId)) {
    throw new Error('Movy requires numeric TMDB id, got: ' + mediaId);
  }

  var tmdbId = Number(mediaId);
  var seg = type === 'TV' ? 'tv' : 'movie';
  var meta = { title: mediaId, year: '', imdbId: '', totalSeasons: 1 };
  try {
    var d = fetchJson(TMDB_PROXY + '/' + seg + '/' + encodeURIComponent(mediaId) + '?language=tr-TR&append_to_response=external_ids', SITE_HEADERS_JSON);
    meta.title = jsonStr(d, 'original_title') || jsonStr(d, 'original_name') || jsonStr(d, 'title') || jsonStr(d, 'name') || mediaId;
    var date = jsonStr(d, 'release_date') || jsonStr(d, 'first_air_date') || '';
    meta.year = date.slice(0, 4);
    meta.imdbId = (d.external_ids && jsonStr(d.external_ids, 'imdb_id')) || '';
    meta.totalSeasons = jsonNum(d, 'number_of_seasons') || 1;
  } catch (_) {}

  var currentSeed = getSeed(mediaId, false);
  var mediaTypeStr = type === 'TV' ? 'tv' : 'movie';
  var sNum = Math.max(1, Number(season) || 1);
  var eNum = Math.max(1, Number(episode) || 1);

  var allStreams = [];
  var allSubs = [];
  var seenUrls = {};

  for (var i = 0; i < STREAM_PROVIDERS.length; i++) {
    var provider = STREAM_PROVIDERS[i];
    for (var attempt = 0; attempt <= 1; attempt++) {
      try {
        var params = 'title=' + encodeURIComponent(meta.title) +
          '&mediaType=' + mediaTypeStr +
          '&year=' + encodeURIComponent(meta.year) +
          '&tmdbId=' + encodeURIComponent(mediaId) +
          '&imdbId=' + encodeURIComponent(meta.imdbId) +
          '&enc=2&seed=' + encodeURIComponent(currentSeed);
        if (type === 'TV') {
          params += '&totalSeasons=' + encodeURIComponent(String(meta.totalSeasons)) +
            '&seasonId=' + encodeURIComponent(String(sNum)) +
            '&episodeId=' + encodeURIComponent(String(eNum));
        }
        var url = STREAM_API + '/' + provider + '/sources?' + params;
        var encoded = fetchText(url, STREAM_HEADERS_JSON);
        var encPayload = encoded;
        if (encoded.trim().charAt(0) === '{') {
          var wrapped = JSON.parse(encoded);
          encPayload = wrapped.payload || wrapped.data || encoded;
        }
        var decoded = JSON.parse(decryptMvm1(encPayload, currentSeed, tmdbId));
        var serverName = provider.charAt(0).toUpperCase() + provider.slice(1);
        var streams = parseSourcesArray(decoded.sources, serverName, null);
        for (var j = 0; j < streams.length; j++) {
          if (!seenUrls[streams[j].url]) {
            seenUrls[streams[j].url] = true;
            allStreams.push(streams[j]);
          }
        }
        allSubs = allSubs.concat(parseSubtitlesArray(decoded.subtitles, false));
        break;
      } catch (err) {
        var msg = err && err.message ? err.message : String(err);
        if (attempt === 0 && msg.indexOf('401') >= 0) {
          try {
            currentSeed = getSeed(mediaId, true);
            continue;
          } catch (_) {}
        }
        break;
      }
    }
  }

  try {
    var subUrl = SUBTITLES_API + '?id=' + encodeURIComponent(mediaId);
    if (type === 'TV') {
      subUrl += '&season=' + encodeURIComponent(String(sNum)) + '&episode=' + encodeURIComponent(String(eNum));
    }
    var extSubs = fetchJson(subUrl, STREAM_HEADERS_JSON);
    allSubs = allSubs.concat(parseSubtitlesArray(extSubs, true));
  } catch (_) {}

  return {
    streams: allStreams,
    subtitles: dedupAndSortSubtitles(allSubs)
  };
}
