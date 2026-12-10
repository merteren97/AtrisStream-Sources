var manifest = {
  "id": "tranimeizle",
  "name": "TRAnimeİzle",
  "baseUrl": "https://www.tranimeizle.live",
  "supportedTypes": [
    "ANIME"
  ],
  "languages": [
    "tr"
  ],
  "version": "1.1.1",
  "browsePresets": [
    {
      "id": "recent",
      "label": "Son Eklenenler",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": true
    },
    {
      "id": "today",
      "label": "Bugün Yayınlananlar",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    },
    {
      "id": "trending",
      "label": "Trendler",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    },
    {
      "id": "popular",
      "label": "Popüler",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    },
    {
      "id": "score",
      "label": "En Yüksek Puanlı",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    },
    {
      "id": "year",
      "label": "Yıla Göre",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    }
  ]
};

var TR_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var TR_HEADERS = JSON.stringify({
  'Referer': 'https://www.tranimeizle.live/',
  'Origin': 'https://www.tranimeizle.live',
  'User-Agent': TR_USER_AGENT
});
var TR_JSON_HEADERS = JSON.stringify({
  'Content-Type': 'application/json',
  'Referer': 'https://www.tranimeizle.live/',
  'Origin': 'https://www.tranimeizle.live',
  'User-Agent': TR_USER_AGENT
});

var PAGE_SIZE = 24;
var episodesCache = {};

function fetchText(url, headersJson) {
  var body = httpGet(url, headersJson || TR_HEADERS);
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

function postJson(url, payload, headersJson) {
  var body = httpPost(url, JSON.stringify(payload), headersJson || TR_JSON_HEADERS);
  if (typeof body !== 'string' || !body.trim()) {
    throw new Error('Empty or invalid HTTP response from ' + url);
  }
  try {
    return JSON.parse(body);
  } catch (err) {
    throw new Error('Invalid JSON from ' + url + ': ' + (err && err.message ? err.message : String(err)));
  }
}

function absoluteUrl(value) {
  if (typeof value !== 'string') return null;
  var trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//.test(trimmed)) return trimmed;
  if (trimmed.indexOf('//') === 0) return 'https:' + trimmed;
  if (trimmed.charAt(0) === '/') return manifest.baseUrl + trimmed;
  return manifest.baseUrl + '/' + trimmed;
}

function ratingOf(value) {
  return value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

function yearOf(value) {
  var match = /^\d{4}/.exec(String(value || ''));
  return match ? Number(match[0]) : null;
}

function pickTitle(titleObj) {
  if (typeof titleObj === 'string') return titleObj.trim();
  if (titleObj && typeof titleObj === 'object') {
    var chosen = titleObj.primary || titleObj.english || titleObj.romaji || '';
    return typeof chosen === 'string' ? chosen.trim() : '';
  }
  return '';
}

function stripHtml(html) {
  if (typeof html !== 'string' || !html) return null;
  var text = html
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return text || null;
}

function slugifyGenre(value) {
  return String(value || '')
    .trim()
    .replace(/[İI]/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/[Şş]/g, 's')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[Üü]/g, 'u')
    .replace(/[Öö]/g, 'o')
    .replace(/[Çç]/g, 'c')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapAnimeCard(item) {
  if (!item || !item.slug) return null;
  var title = pickTitle(item.title);
  if (!title) return null;
  return {
    id: String(item.slug),
    sourceId: manifest.id,
    type: 'ANIME',
    title: title,
    year: Number.isInteger(item.year) ? item.year : yearOf(item.year),
    posterUrl: absoluteUrl(item.posterUrl),
    rating: ratingOf(item.averageScore)
  };
}

function queryCatalog(query, page) {
  var zeroPage = Math.max(0, (Number(page) || 1) - 1);
  var data = postJson(manifest.baseUrl + '/api/search/catalog', {
    requests: [
      {
        indexName: 'anime',
        params: {
          query: String(query || ''),
          hitsPerPage: PAGE_SIZE,
          page: zeroPage
        }
      }
    ]
  });
  var res0 = (data && Array.isArray(data.results) && data.results[0]) || {};
  var hits = Array.isArray(res0.hits) ? res0.hits : [];
  var items = hits.map(mapAnimeCard).filter(Boolean);
  var hasNext = typeof res0.nbPages === 'number'
    ? res0.nbPages > (zeroPage + 1)
    : hits.length >= PAGE_SIZE;
  return {
    items: items,
    hasNextPage: hasNext
  };
}

function dedupeCards(cards) {
  var seen = {};
  var out = [];
  for (var i = 0; i < cards.length; i += 1) {
    var card = cards[i];
    if (!card || !card.id || seen[card.id]) continue;
    seen[card.id] = true;
    out.push(card);
  }
  return out;
}

function queryRecentEpisodes(page) {
  var offset = Math.max(0, (page - 1) * PAGE_SIZE);
  var url = manifest.baseUrl + '/api/anime/recent?limit=' + PAGE_SIZE + '&offset=' + offset;
  var data = fetchJson(url);
  var list = Array.isArray(data && data.items) ? data.items : [];
  var items = dedupeCards(list.map(function (entry) {
    return mapAnimeCard(entry && entry.anime ? entry.anime : entry);
  }));
  var pagination = (data && data.pagination) || {};
  return {
    items: items,
    hasNextPage: Boolean(pagination.hasMore)
  };
}

function queryTodaySchedule(page) {
  if (page > 1) {
    return { items: [], hasNextPage: false };
  }
  var data = fetchJson(manifest.baseUrl + '/api/anime/schedule');
  var week = (data && data.week) || {};
  var dayKeys = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  var trNow = new Date(Date.now() + 3 * 3600 * 1000);
  var todayKey = dayKeys[trNow.getUTCDay()];
  var list = Array.isArray(week[todayKey]) ? week[todayKey] : [];
  var items = dedupeCards(list.map(function (entry) {
    return mapAnimeCard(entry && entry.anime ? entry.anime : entry);
  }));
  return {
    items: items,
    hasNextPage: false
  };
}

function queryTrending(page) {
  var offset = Math.max(0, (page - 1) * PAGE_SIZE);
  var url = manifest.baseUrl + '/api/anime/trending?limit=' + PAGE_SIZE + '&offset=' + offset;
  var data = fetchJson(url);
  var list = Array.isArray(data && data.items) ? data.items : [];
  var items = dedupeCards(list.map(function (entry) {
    return mapAnimeCard(entry && entry.anime ? entry.anime : entry);
  }));
  var pagination = (data && data.pagination) || {};
  return {
    items: items,
    hasNextPage: Boolean(pagination.hasMore)
  };
}

function queryPopular(page) {
  var offset = Math.max(0, (page - 1) * PAGE_SIZE);
  var url = manifest.baseUrl + '/api/anime/popular?limit=' + PAGE_SIZE + '&offset=' + offset;
  var data = fetchJson(url);
  var list = Array.isArray(data && data.items) ? data.items : [];
  var items = dedupeCards(list.map(function (entry) {
    return mapAnimeCard(entry && entry.anime ? entry.anime : entry);
  }));
  var pagination = (data && data.pagination) || {};
  return {
    items: items,
    hasNextPage: Boolean(pagination.hasMore)
  };
}

function queryAnimeList(page, genreSlug, sort) {
  var offset = Math.max(0, (page - 1) * PAGE_SIZE);
  var url = manifest.baseUrl + '/api/anime?limit=' + PAGE_SIZE + '&offset=' + offset + '&sort=' + encodeURIComponent(sort || 'newest');
  if (genreSlug) {
    url += '&genre=' + encodeURIComponent(genreSlug);
  }
  var data = fetchJson(url);
  var list = Array.isArray(data && data.items) ? data.items : [];
  var items = list.map(mapAnimeCard).filter(Boolean);
  var pagination = (data && data.pagination) || {};
  return {
    items: items,
    hasNextPage: Boolean(pagination.hasMore)
  };
}

function getHome() {
  var today = queryTodaySchedule(1);
  var recent = queryRecentEpisodes(1);
  var trending = queryTrending(1);
  var popular = queryPopular(1);
  var sections = [];
  if (today.items.length > 0) {
    sections.push({ title: 'Bugün Yayınlananlar', items: today.items });
  }
  if (recent.items.length > 0) {
    sections.push({ title: 'Son Eklenenler', items: recent.items });
  }
  if (trending.items.length > 0) {
    sections.push({ title: 'Trendler', items: trending.items });
  }
  if (popular.items.length > 0) {
    sections.push({ title: 'Popüler Animeler', items: popular.items });
  }
  return sections;
}

function browse(type, page, filterJson) {
  page = Math.max(1, Number(page) || 1);
  if (type !== 'ANIME') {
    return { items: [], page: page, hasNextPage: false };
  }

  var filter = {};
  if (typeof filterJson === 'string' && filterJson.trim()) {
    try {
      filter = JSON.parse(filterJson) || {};
    } catch (_) {
      filter = {};
    }
  } else if (filterJson && typeof filterJson === 'object') {
    filter = filterJson;
  }

  var presetId = filter.presetId ? String(filter.presetId) : 'recent';
  var genreSlug = filter.genre ? slugifyGenre(filter.genre) : '';
  var result;
  if (genreSlug) {
    var genreSort = (presetId === 'score' || presetId === 'year') ? presetId : 'newest';
    result = queryAnimeList(page, genreSlug, genreSort);
  } else if (presetId === 'today') {
    result = queryTodaySchedule(page);
  } else if (presetId === 'trending') {
    result = queryTrending(page);
  } else if (presetId === 'popular') {
    result = queryPopular(page);
  } else if (presetId === 'score' || presetId === 'year') {
    result = queryAnimeList(page, '', presetId);
  } else {
    result = queryRecentEpisodes(page);
  }

  return {
    items: result.items,
    page: page,
    hasNextPage: result.hasNextPage
  };
}

function search(query, page) {
  page = Math.max(1, Number(page) || 1);
  var term = String(query || '').trim();
  if (!term) {
    return { items: [], page: page, hasNextPage: false };
  }
  var result = queryCatalog(term, page);
  return {
    items: result.items,
    page: page,
    hasNextPage: result.hasNextPage
  };
}

function getDetails(id, type) {
  var slug = String(id || '').trim();
  if (!slug) throw new Error('Missing anime slug');

  var d = fetchJson(manifest.baseUrl + '/api/anime/' + encodeURIComponent(slug));
  var title = pickTitle(d && d.title);
  if (!title) throw new Error('Anime details missing title');

  var genres = (Array.isArray(d.genres) ? d.genres : []).map(function (g) {
    if (typeof g === 'string') return g;
    return g && g.name ? String(g.name) : '';
  }).filter(Boolean);

  var durationMatch = /^\d+/.exec(String(d.duration || ''));
  var runtimeMinutes = durationMatch ? Number(durationMatch[0]) : null;

  return {
    id: slug,
    sourceId: manifest.id,
    type: type || 'ANIME',
    title: title,
    description: stripHtml(d.synopsis),
    posterUrl: absoluteUrl(d.posterUrl),
    backdropUrl: absoluteUrl(d.bannerUrl || d.posterUrl),
    year: Number.isInteger(d.year) ? d.year : yearOf(d.year),
    rating: ratingOf(d.averageScore),
    genres: genres,
    runtimeMinutes: runtimeMinutes,
    seasons: [
      {
        seasonNumber: 1,
        name: '1. Sezon',
        episodes: []
      }
    ]
  };
}

function getEpisodes(id, season) {
  var slug = String(id || '').trim();
  if (!slug) return [];
  if (episodesCache[slug]) return episodesCache[slug];

  var allItems = [];
  var offset = 0;
  var limit = 500;
  for (var pageIdx = 0; pageIdx < 20; pageIdx++) {
    var data = fetchJson(
      manifest.baseUrl + '/api/anime/' + encodeURIComponent(slug) + '/episodes?limit=' + limit + '&offset=' + offset
    );
    var items = Array.isArray(data && data.items) ? data.items : [];
    for (var i = 0; i < items.length; i++) {
      allItems.push(items[i]);
    }
    var hasMore = Boolean(data && data.pagination && data.pagination.hasMore);
    if (!hasMore || items.length === 0) break;
    offset += items.length;
  }

  var mapped = allItems.map(function (ep) {
    var num = Number(ep.number);
    return {
      id: String(ep.slug),
      seasonNumber: 1,
      episodeNumber: num,
      title: ep.title || ('Bölüm ' + num),
      overview: null,
      thumbnailUrl: absoluteUrl(ep.thumbnailUrl),
      runtimeMinutes: null,
      isReleased: true
    };
  });

  episodesCache[slug] = mapped;
  return mapped;
}

function derefNuxt(arr, val) {
  var current = val;
  for (var depth = 0; depth < 8; depth++) {
    if (typeof current === 'number' && Math.floor(current) === current && current >= 0 && current < arr.length) {
      current = arr[current];
      continue;
    }
    if (Array.isArray(current) && current.length >= 2 &&
        (current[0] === 'ShallowReactive' || current[0] === 'Reactive' || current[0] === 'Ref' || current[0] === 'ShallowRef')) {
      current = current[1];
      continue;
    }
    break;
  }
  return current;
}

function parseNuxtVideos(html) {
  var match = /<script[^>]*id=["']__NUXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!match || !match[1]) {
    throw new Error('Missing __NUXT_DATA__ payload on episode page');
  }

  var arr;
  try {
    arr = JSON.parse(match[1]);
  } catch (err) {
    throw new Error('Invalid __NUXT_DATA__ JSON: ' + (err && err.message ? err.message : String(err)));
  }
  if (!Array.isArray(arr) || arr.length < 3) {
    return [];
  }

  var rootObj = null;
  if (arr[0] && typeof arr[0] === 'object' && arr[0].data !== undefined) {
    rootObj = derefNuxt(arr, arr[0].data);
  }
  if (!rootObj || typeof rootObj !== 'object' || Array.isArray(rootObj)) {
    rootObj = derefNuxt(arr, 2);
  }
  if (!rootObj || typeof rootObj !== 'object') {
    return [];
  }

  var ew = derefNuxt(arr, rootObj['episode-watch']);
  if (!ew || typeof ew !== 'object' || !ew.videos) {
    var keys = Object.keys(rootObj);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('episode-watch') >= 0) {
        var candidate = derefNuxt(arr, rootObj[keys[i]]);
        if (candidate && typeof candidate === 'object' && candidate.videos !== undefined) {
          ew = candidate;
          break;
        }
      }
    }
  }
  if (!ew || typeof ew !== 'object') return [];

  var rawVideos = derefNuxt(arr, ew.videos);
  if (!Array.isArray(rawVideos)) return [];

  var videos = [];
  for (var j = 0; j < rawVideos.length; j++) {
    var v = derefNuxt(arr, rawVideos[j]);
    if (!v || typeof v !== 'object') continue;
    var vidId = derefNuxt(arr, v.id);
    if (typeof vidId !== 'string' || !vidId) continue;
    var fansubName = derefNuxt(arr, v.fansubName);
    var providerName = derefNuxt(arr, v.providerName);
    var hls = derefNuxt(arr, v.hls);
    videos.push({
      id: vidId,
      fansubName: typeof fansubName === 'string' ? fansubName : '',
      providerName: typeof providerName === 'string' ? providerName : '',
      hls: hls
    });
  }
  return videos;
}

function extractWidCookie(headers) {
  if (!headers || typeof headers !== 'object') return '';
  var keys = Object.keys(headers);
  var rawCookie = '';
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i]).toLowerCase() === 'set-cookie') {
      var val = headers[keys[i]];
      rawCookie = Array.isArray(val) ? val.join('; ') : String(val || '');
      break;
    }
  }
  if (!rawCookie) return '';
  var match = /wid=[^;,\s]+/.exec(rawCookie);
  return match ? match[0] : '';
}

function fetchWatchHandle(videoId, watchHeadersJson) {
  if (typeof httpGetResponse === 'function') {
    var resp = httpGetResponse(manifest.baseUrl + '/api/watch/' + encodeURIComponent(videoId), watchHeadersJson);
    if (typeof resp === 'string') {
      var trimmed = resp.trim();
      if (trimmed.charAt(0) === '{') {
        try {
          resp = JSON.parse(trimmed);
        } catch (_) {
          return { body: trimmed, widCookie: '' };
        }
      } else {
        return { body: trimmed, widCookie: '' };
      }
    }
    if (!resp || typeof resp !== 'object') {
      return { body: '', widCookie: '' };
    }
    var body = typeof resp.body === 'string'
      ? resp.body
      : (typeof resp.text === 'string' ? resp.text : '');
    var widCookie = extractWidCookie(resp.headers);
    if (!widCookie && typeof resp.setCookie === 'string') {
      var m = /wid=[^;,\s]+/.exec(resp.setCookie);
      if (m) widCookie = m[0];
    }
    return { body: body.trim(), widCookie: widCookie };
  }

  var rawBody = httpGet(manifest.baseUrl + '/api/watch/' + encodeURIComponent(videoId), watchHeadersJson);
  return {
    body: typeof rawBody === 'string' ? rawBody.trim() : '',
    widCookie: ''
  };
}

function getStreams(mediaId, type, season, episode) {
  var episodes = getEpisodes(mediaId, 1);
  if (!episodes || episodes.length === 0) {
    return { streams: [], subtitles: [] };
  }

  var targetEpNum = Number(episode || 1);
  var target = null;
  for (var i = 0; i < episodes.length; i++) {
    if (episodes[i].episodeNumber === targetEpNum) {
      target = episodes[i];
      break;
    }
  }
  if (!target) target = episodes[0];

  var epSlug = String(target.id || '').replace(/^\/+/, '');
  if (!epSlug) return { streams: [], subtitles: [] };

  var pageUrl = manifest.baseUrl + '/' + epSlug;
  var html = fetchText(pageUrl, TR_HEADERS);
  var videos = parseNuxtVideos(html);
  if (videos.length === 0) {
    return { streams: [], subtitles: [] };
  }

  var hlsVideos = videos.filter(function (v) { return v.hls !== false; });
  var candidates = hlsVideos.length > 0 ? hlsVideos : videos;

  var watchHeadersJson = JSON.stringify({
    'Referer': pageUrl,
    'Origin': manifest.baseUrl,
    'User-Agent': TR_USER_AGENT
  });

  var streams = [];
  var seenUrls = {};

  for (var j = 0; j < candidates.length; j++) {
    var v = candidates[j];
    try {
      var watch = fetchWatchHandle(v.id, watchHeadersJson);
      var handlePath = watch.body;
      if (!handlePath) continue;

      var streamUrl = null;
      if (handlePath.charAt(0) === '/') {
        streamUrl = manifest.baseUrl + handlePath;
      } else if (/^https?:\/\//.test(handlePath)) {
        streamUrl = handlePath;
      }
      if (!streamUrl) continue;

      var isDirectNative = v.hls !== false ||
        handlePath.indexOf('/w/') === 0 ||
        /\.(m3u8|mp4)(\?|$)/i.test(streamUrl);
      if (!isDirectNative) continue;

      var dedupeKey = streamUrl + '|' + watch.widCookie;
      if (seenUrls[dedupeKey]) continue;
      seenUrls[dedupeKey] = true;

      var streamHeaders = {
        'Referer': pageUrl,
        'Origin': manifest.baseUrl
      };
      if (watch.widCookie) {
        streamHeaders['Cookie'] = watch.widCookie;
      }

      var serverName = (v.fansubName || 'TRAnimeİzle') + (v.providerName ? ' (' + v.providerName + ')' : '');
      streams.push({
        url: streamUrl,
        quality: 'Auto',
        format: /\.mp4(\?|$)/i.test(streamUrl) ? 'MP4' : 'HLS',
        serverName: serverName,
        audioLang: 'ja',
        headers: streamHeaders
      });
    } catch (_) {}
  }

  return {
    streams: streams,
    subtitles: []
  };
}
