# AtrisStream Sources

[![Validate sources](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml/badge.svg)](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Extensible media source plugins and repository index for AtrisStream Desktop and Android TV.**

[English](README.md) · [Türkçe](README-TR.md) · [AtrisStream](https://github.com/merteren97/AtrisStream)

## Overview

AtrisStream Sources is a standalone repository for external media providers. It separates source integrations from application releases and uses the same source contracts on Desktop (Rust/QuickJS) and Android TV (Kotlin/QuickJS).

- JSON manifests for declarative source configuration.
- QuickJS plugins for authorized media APIs that need custom parsing.
- A central v2 repository index (`schemaVersion: 2`) with SHA-256 plugin integrity digests.
- Shared plugin templates, metadata conventions, and automated validation.

## Repository URL

```text
https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/repo.json
```

Open **Resources → Add Source** and paste the repository URL. The index installs the active native-streaming providers listed below.

## Playback modes (`native` vs `preview`)

| Source | Catalog | Status | Playback Mode |
| --- | --- | --- | --- |
| Racz | Movies, series, and anime | `stable` | `native` (HLS/MP4 + external subtitles) |
| CNO Anime | Anime | `stable` | `native` (HLS with embedded multi-audio & subtitles) |
| TRAnimeİzle | Turkish-subtitled anime | `stable` | `native` (HLS via cookie-bound playlists) |
| 720pizle | Turkish movies & TV series | `stable` | `native` (HLS + external SRT subtitles) |

- **`native`**: The plugin returns direct playable stream URLs from `getStreams()`.
- **`browser`**: The plugin reads public catalog pages and returns `browserPlaybackUrl` in `getDetails()` so supported AtrisStream builds can open the provider's watch page externally.
- **`hybrid`**: Supports both native streams and a browser watch-page fallback.

See [candidates.json](candidates.json) for integration review records.

## Repository schema (v2)

The repository index follows [schemas/repo.schema.json](schemas/repo.schema.json):

- **Top-level fields**: `schemaVersion` (`2`), `name`, `version`, `description`, `homepage`, `sources`.
- **Per-source required fields**: `id`, `name`, `version`, `driverType` (`JS_PLUGIN` or `JSON_MANIFEST`), `manifestUrl`, `supportedTypes`, `languages`.
- **Per-source v2 metadata & integrity fields**:
  - `description`: Short catalog summary.
  - `status`: `stable`, `beta`, `preview`, or `broken`.
  - `playbackMode`: `native`, `browser`, or `hybrid`.
  - `minAppVersion`: Minimum compatible AtrisStream version (e.g. `0.1.3`).
  - `sha256`: Lowercase hex SHA-256 digest of the published plugin file.
  - `iconUrl`: Optional HTTPS icon URL.

## Repository layout

```text
AtrisStream-Sources/
├── repo.json                     # Installable v2 source index
├── candidates.json               # Requested integrations and review status
├── plugins/                      # Published providers
├── scripts/
│   ├── build-plugins.cjs         # Deterministic plugin builder & SHA-256 indexer
│   └── catalog-plugin.js         # Shared catalog plugin implementation
├── templates/
│   ├── plugin.js                 # QuickJS starter
│   └── manifest.json             # JSON manifest starter
├── schemas/
│   └── repo.schema.json          # Index JSON Schema
├── tests/
│   └── sources.test.cjs          # Offline contract & integrity tests
├── .github/workflows/
│   └── validate.yml              # CI
├── README.md
├── README-TR.md
└── LICENSE
```

## Developing a provider

Follow the [AtrisStream source engine contracts](https://github.com/merteren97/AtrisStream/blob/main/CONTRIBUTING.md).

1. Confirm permission to access the source's catalog and playback interface. Use documented or explicitly authorized APIs.
2. Start with [templates/manifest.json](templates/manifest.json) or [templates/plugin.js](templates/plugin.js). Assign a unique ID, semantic version, supported media types, and languages.
3. Implement and verify home, browsing, search, details, episodes, and playback as applicable.
4. Test on Desktop and Android TV. Add a provider-specific regression test.
5. Publish the provider in `plugins/` and register its absolute raw URL, `sha256`, `status`, `playbackMode`, and `minAppVersion` in `repo.json`.

QuickJS plugins declare a JSON-compatible global `var manifest = {...};` and expose synchronous functions `getHome`, `browse`, `search`, `getDetails`, `getEpisodes`, and `getStreams`. The application supplies `httpGet` and `httpPost`; browser DOM, Node.js modules, and browser `fetch` are not available.

Do not include secrets, access-control bypasses, or unauthorized media extraction.

## Build & Validation

Requires Node.js 20 or newer; no npm dependencies are needed.

```sh
# Regenerate plugins/*.js and repo.json (updates SHA-256 digests)
node scripts/build-plugins.cjs

# Verify committed plugins/*.js and repo.json match generated output
node scripts/build-plugins.cjs --check

# Run schema, SHA-256 integrity, sandboxed VM contract, and template tests
node --test tests/sources.test.cjs
```

CI runs both `node scripts/build-plugins.cjs --check` and `node --test tests/sources.test.cjs` on pushes to `main` and pull requests.

## Updates

The current importer downloads and stores plugin configurations locally. Re-import the repository URL after a provider is updated. Automatic client-side updates are not implemented by this repository.

## License

Source code is licensed under the [MIT License](LICENSE). Third-party services and media remain subject to their respective rights and terms.
