// Copy into plugins/ and implement using a documented API you may access.
// Do not add to repo.json until all methods and playback have been validated.
var manifest = {
  "id": "your-source",
  "name": "Your Source",
  "version": "1.0.0",
  "baseUrl": "https://example.com",
  "supportedTypes": ["MOVIE", "TV"],
  "languages": ["en"]
};
function getHome() { return JSON.stringify([]); }
function browse(type, page) { return JSON.stringify({items: [], page: page, hasNextPage: false}); }
function search(query, page) { return JSON.stringify({items: [], page: page, hasNextPage: false}); }
function getDetails(id, type) { throw new Error("Not implemented"); }
function getEpisodes(id, season) { return JSON.stringify([]); }
function getStreams(mediaId, type, season, episode) { return JSON.stringify({streams: [], subtitles: []}); }
