// Copy into plugins/ and implement using a documented API you may access.
// Do not add to repo.json until all methods and playback have been validated.
//
// Runtime globals provided by AtrisStream (QuickJS):
//   httpGet(url, headersJson)         -> returns response body string (throws on network error)
//   httpPost(url, body, headersJson)  -> returns response body string (throws on network error)
//
// Required manifest fields:
//   id, name, version (semver), baseUrl (https://), supportedTypes (MOVIE|TV|ANIME|LIVE), languages

var manifest = {
  "id": "your-source",
  "name": "Your Source",
  "version": "1.0.0",
  "baseUrl": "https://example.com",
  "supportedTypes": ["MOVIE", "TV"],
  "languages": ["en"]
};

// 1. getHome() -> [{ title, items: [{ id, sourceId, type, title, year?, posterUrl?, rating? }] }]
function getHome() {
  return JSON.stringify([]);
}

// 2. browse(type, page) -> { items: [...], page, hasNextPage }
function browse(type, page) {
  return JSON.stringify({items: [], page: page, hasNextPage: false});
}

// 3. search(query, page) -> { items: [...], page, hasNextPage }
function search(query, page) {
  return JSON.stringify({items: [], page: page, hasNextPage: false});
}

// 4. getDetails(id, type) -> {
//      id, sourceId, type, title, description?, posterUrl?, backdropUrl?,
//      year?, rating?, genres?, runtimeMinutes?, seasons?,
//      browserPlaybackUrl? // Optional https:// watch-page URL for browser-playback sources
//    }
function getDetails(id, type) {
  throw new Error("Not implemented");
}

// 5. getEpisodes(id, season) -> [{ id, season, episode, title, overview?, airDate? }]
function getEpisodes(id, season) {
  return JSON.stringify([]);
}

// 6. getStreams(mediaId, type, season, episode) -> {
//      streams: [{ url, quality?, format?, headers? }],
//      subtitles: [{ url, language, label? }]
//    }
function getStreams(mediaId, type, season, episode) {
  return JSON.stringify({streams: [], subtitles: []});
}
