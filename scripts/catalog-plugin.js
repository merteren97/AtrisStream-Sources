var pageSize = 24;
var catalogCache = {};
var contentPaths = {
  racz: /^\/tr\/(?:movie|tv)\/[0-9]+$|^\/tr\/anime\/[a-z0-9-]+$/,
  basement: /^\/media\/tmdb-(movie|tv)-[0-9]+-[a-z0-9-]+$/,
  cno: /^\/(movie|show)\/[0-9]+-[a-z0-9-]+$|^\/anime\/[a-z0-9-]+-[0-9]+$/
};
var categoryLabels = manifest.languages[0] === 'tr'
  ? {MOVIE: 'Filmler', TV: 'Diziler', ANIME: 'Anime'}
  : {MOVIE: 'Movies', TV: 'TV Shows', ANIME: 'Anime'};

function categoryOf(id) {
  if (!contentPaths[manifest.id].test(id)) return null;
  if (/^\/(?:tr\/)?anime\//.test(id)) return 'ANIME';
  if (/^\/(?:tr\/)?(?:tv|show)\//.test(id) || /^\/media\/tmdb-tv-/.test(id)) return 'TV';
  return 'MOVIE';
}

function asUrl(value) {
  if (typeof value !== 'string') return null;
  if (/^https:\/\//.test(value)) return value;
  if (/^\/[^/]/.test(value)) return manifest.baseUrl + value;
  return null;
}

function fetchHtml(url) {
  if (!url) throw new Error('Invalid request URL for provider: ' + manifest.id);
  var html = httpGet(url, '{}');
  if (typeof html !== 'string' || !html.trim()) {
    throw new Error('Empty or invalid HTTP response from ' + url);
  }
  return html;
}

function decodeText(value) {
  var entities = {amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' '};
  return value.replace(/<[^>]*>/g, '').replace(/&(#x[\da-f]+|#\d+|\w+);/gi, function (original, key) {
    if (key[0] !== '#') return entities[key] || original;
    var code = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : original;
  }).trim();
}

function yearOf(value) {
  var match = /^\d{4}/.exec(String(value || ''));
  return match ? Number(match[0]) : null;
}

function ratingOf(value) {
  return value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

function nextData(html) {
  if (typeof html !== 'string' || !html.trim()) {
    throw new Error('Cannot parse __NEXT_DATA__ from empty HTML');
  }
  var match = /<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!match || !match[1] || !match[1].trim()) return {};
  try {
    var parsed = JSON.parse(match[1]);
    return (parsed && parsed.props && parsed.props.pageProps) || {};
  } catch (err) {
    throw new Error('Invalid __NEXT_DATA__ JSON: ' + (err && err.message ? err.message : String(err)));
  }
}

function schemaDetails(html) {
  var scripts = /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  var match;
  while ((match = scripts.exec(html))) {
    try {
      var data = JSON.parse(match[1]);
      if (['Movie', 'TVSeries', 'TVSeason'].indexOf(data['@type']) >= 0 && data.name) return data;
    } catch (_) {
      // Other page metadata can still provide the title.
    }
  }
  return {};
}

function schemaImages(data) {
  return [].concat(data.image || []).filter(function (image) { return typeof image === 'string'; });
}

function catalogRows(html, type) {
  var items = [];
  var seen = {};
  function add(card) {
    if (card.type === type && card.title && !seen[card.id]) {
      seen[card.id] = true;
      items.push(card);
    }
  }
  if (manifest.id === 'racz') {
    (nextData(html).initialGrid || []).forEach(function (row) {
      var id = '/tr' + row.slug;
      add({id: id, sourceId: manifest.id, type: categoryOf(id), title: row.title,
        year: yearOf(row.release_date), posterUrl: asUrl(row.poster), rating: ratingOf(row.rating)});
    });
    return items;
  }
  var anchor = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([^<]+)<\/a>/gi;
  var match;
  while ((match = anchor.exec(html))) {
    var id = match[1];
    if (categoryOf(id) !== type) continue;
    var label = decodeText(match[2]);
    var year = /\s+\((\d{4})\)$/.exec(label);
    add({id: id, sourceId: manifest.id, type: type, title: year ? label.slice(0, year.index) : label,
      year: year ? Number(year[1]) : null});
  }
  return items;
}

function catalog(type) {
  var route = categoryPaths[type];
  if (!route) return [];
  var cached = catalogCache[route];
  if (!cached || Date.now() - cached.time > 300000) {
    var html = fetchHtml(manifest.baseUrl + route);
    cached = {html: html, time: Date.now()};
    catalogCache[route] = cached;
  }
  return catalogRows(cached.html, type);
}

function getHome() {
  return manifest.supportedTypes.map(function (type) {
    return {title: categoryLabels[type], items: catalog(type).slice(0, pageSize)};
  }).filter(function (section) { return section.items.length > 0; });
}

function paginate(items, page) {
  page = Math.max(1, Number(page) || 1);
  return {items: items.slice((page - 1) * pageSize, page * pageSize),
    page: page, hasNextPage: items.length > page * pageSize};
}

function browse(type, page) {
  return paginate(catalog(type), page);
}

function search(query, page) {
  var term = String(query || '').trim().toLocaleLowerCase();
  if (!term) return paginate([], page);
  var matches = manifest.supportedTypes.reduce(function (results, type) {
    return results.concat(catalog(type).filter(function (item) {
      return item.title.toLocaleLowerCase().indexOf(term) >= 0;
    }));
  }, []);
  return paginate(matches, page);
}

function playbackUrl(id, type, html) {
  if (manifest.id === 'racz') return asUrl(id + '?play=true');
  if (manifest.id === 'cno') {
    var link = /<a\b[^>]*\bhref=["'](\/watch\/[a-z0-9/-]+)["']/i.exec(html || '');
    if (link) return asUrl(link[1]);
    if (type === 'MOVIE') return asUrl(id.replace('/movie/', '/watch/'));
  }
  return asUrl(id);
}

function getDetails(id, type) {
  if (categoryOf(id) !== type) throw new Error('Invalid catalog item');
  var html = fetchHtml(asUrl(id));
  var schema = schemaDetails(html);
  var details = manifest.id === 'racz' ? nextData(html).details || {} : {};
  var images = schemaImages(schema);
  var card = details.title || schema.name ? {} : catalog(type).find(function (item) {
    return item.id === id;
  }) || {};
  var title = details.title || schema.name || card.title;
  if (!title) throw new Error('The provider did not return title details.');
  return {
    id: id, sourceId: manifest.id, type: type, title: title,
    description: details.desc || schema.description || null,
    posterUrl: asUrl(details.poster || images[images.length - 1] || card.posterUrl),
    backdropUrl: asUrl(details.background || (images.length > 1 ? images[0] : null)),
    year: yearOf(details.year || schema.datePublished || schema.startDate || card.year),
    rating: ratingOf(details.score || (schema.aggregateRating || {}).ratingValue || card.rating),
    genres: [].concat(details.categories || schema.genre || []),
    runtimeMinutes: Number.isInteger(details.duration) ? details.duration : null,
    seasons: [],
    browserPlaybackUrl: playbackUrl(id, type, html)
  };
}

function getEpisodes(id, season) {
  // Season and episode navigation is available on the provider's watch page.
  return [];
}

function getStreams(mediaId, type, season, episode) {
  if (categoryOf(mediaId) !== type) throw new Error('Invalid catalog item');
  var url = manifest.id === 'cno' && type !== 'MOVIE'
    ? getDetails(mediaId, type).browserPlaybackUrl : playbackUrl(mediaId, type);
  throw new Error('This preview uses browser playback: ' + url);
}
