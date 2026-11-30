// Test-only source. Uses the HLS test stream from AtrisStream's sample plugin.
var manifest = {
  "id": "atris-demo-hls",
  "name": "AtrisStream Demo (HLS)",
  "version": "1.0.0",
  "baseUrl": "https://test-streams.mux.dev",
  "supportedTypes": [
    "MOVIE"
  ],
  "languages": [
    "en",
    "tr"
  ]
};

var demoId = "hls-demo";
function card() {
  return {id: demoId, sourceId: manifest.id, title: "HLS Playback Test", type: "MOVIE"};
}
function getHome() {
  return JSON.stringify([{title: "Playback test", items: [card()]}]);
}
function browse(type, page) {
  return JSON.stringify({items: type === "MOVIE" && page === 1 ? [card()] : [], page: page, hasNextPage: false});
}
function search(query, page) {
  var q = String(query || "").toLowerCase();
  return JSON.stringify({items: page === 1 && (!q || "hls playback test".indexOf(q) !== -1) ? [card()] : [], page: page, hasNextPage: false});
}
function getDetails(id, type) {
  if (id !== demoId || type !== "MOVIE") throw new Error("Unknown demo media");
  return JSON.stringify({id: id, sourceId: manifest.id, title: "HLS Playback Test", type: "MOVIE", description: "A test stream for validating source import and player compatibility.", genres: [], seasons: []});
}
function getEpisodes(id, season) {
  return JSON.stringify([]);
}
function getStreams(mediaId, type, season, episode) {
  return JSON.stringify({streams: mediaId === demoId && type === "MOVIE" ? [{url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", quality: "Auto", format: "HLS", serverName: "Mux test stream", audioLang: "en", headers: {}}] : [], subtitles: []});
}
