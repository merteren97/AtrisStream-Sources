<div align="center">

# AtrisStream Sources

**Official extensible media source plugins and v2 repository index for AtrisStream.**

[![Validate sources](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml/badge.svg)](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Schema v2](https://img.shields.io/badge/Schema-v2-7c3aed.svg)](schemas/repo.schema.json)
[![Providers: 9 Active Native](https://img.shields.io/badge/Providers-9%20Active%20Native-10b981.svg)](repo.json)
[![Clients: Desktop | Android TV | webOS TV | Mobile | iOS](https://img.shields.io/badge/Clients-Desktop%20%7C%20Android%20TV%20%7C%20webOS%20TV%20%7C%20Mobile%20%7C%20iOS-0ea5e9.svg)](https://github.com/merteren97/AtrisStream)

[English](README.md) · [Türkçe](README-TR.md) · [AtrisStream](https://github.com/merteren97/AtrisStream) · [Repository Index](repo.json)

</div>

---

## Overview

**AtrisStream Sources** is a standalone, cryptographically verified provider repository for [AtrisStream](https://github.com/merteren97/AtrisStream). It decouples media source integrations from application releases and runs the same sandboxed QuickJS and JSON manifest contracts across **Desktop**, **Android TV**, **LG webOS TV**, **Android Mobile**, and **iOS**.

- **Zero-install distribution**: Published directly via a v2 JSON repository index (`schemaVersion: 2`) with SHA-256 plugin digests.
- **Native playback first**: All 9 active providers resolve direct HLS/MP4 streams and external or embedded subtitles.
- **Cross-platform parity**: Identical QuickJS plugin runtime (`getHome`, `browse`, `search`, `getDetails`, `getEpisodes`, `getStreams`) across Rust, Kotlin, and TypeScript engines.
- **Automated CI verification**: Every commit and pull request is validated for schema compliance, SHA-256 integrity, and sandboxed VM execution.

---

## Quick Install & Updates

Paste the official repository URL into **Resources → Add Source** in any AtrisStream client:

```text
https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/repo.json
```

### How Client Sync & Updates Work

- **Auto-seeded on Desktop**: Starting with **AtrisStream v0.2.14+**, the Desktop client automatically seeds and refreshes this official repository on startup.
- **1-Click Import**: Desktop, Android TV, LG webOS TV, Android Mobile, and iOS all support importing `repo.json` directly from the **Resources** screen.
- **Integrity & Compatibility Checks**: Clients verify each plugin's `sha256` digest before installation and check `minAppVersion` against the running app version.
- **In-App Updates**: Refreshing a repository compares semantic versions, surfaces `vX → vY` update badges, and provides **Update** and **Update All** actions directly inside **Resources**.

---

## Active Provider Catalog

All **9** active providers in [`repo.json`](repo.json) (`v2.0.0`) use `driverType: "JS_PLUGIN"`, `status: "stable"`, and `playbackMode: "native"`:

| Provider | ID | Version | Media Types | Languages | Status | Mode | Min App | Highlights |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Racz** | `racz` | `1.0.3` | `MOVIE`, `TV`, `ANIME` | `tr`, `en` | `stable` | `native` | `0.1.3` | HLS/MP4 playback with external subtitles (`subtitles.vidy.st`) |
| **CNO Anime** | `cno` | `1.0.0` | `ANIME` | `en` | `stable` | `native` | `0.1.3` | HLS (`/hls/.../master.m3u8`) with embedded multi-audio & subtitles |
| **TRAnimeİzle** | `tranimeizle` | `1.1.1` | `ANIME` | `tr` | `stable` | `native` | `0.2.5` | 6 `browsePresets`, `__NUXT_DATA__` parsing, cookie-bound HLS playlists |
| **720pizle** | `hdfull720pizle` | `1.1.0` | `MOVIE`, `TV` | `tr` | `stable` | `native` | `0.2.5` | `browsePresets`, AES-256-CBC (`hotstream.club`) HLS & external SRT subtitles |
| **Movy.sx (TR)** | `movy` | `1.0.3` | `MOVIE`, `TV`, `ANIME` | `tr`, `en` | `stable` | `native` | `0.2.5` | `browsePresets`, `__NEXT_DATA__`, HLS/MP4 & external subtitles (`subtitles.vidy.st`) |
| **ReAnime** | `reanime` | `1.0.1` | `ANIME` | `en`, `ja` | `stable` | `native` | `0.2.5` | `browsePresets`, FlixCloud (`flixcloud.cc`) HLS playback & subtitles |
| **AnimeX** | `animex` | `1.0.2` | `ANIME` | `en`, `ja` | `stable` | `native` | `0.2.5` | `browsePresets`, AniList GraphQL metadata + FlixCloud HLS & subtitles |
| **Vumeto** | `vumeto` | `1.0.1` | `MOVIE`, `TV` | `en` | `stable` | `native` | `0.2.5` | Direct HLS playback via `player.vumeto.live` with external subtitles |
| **Bingr** | `bingr` | `1.0.0` | `MOVIE`, `TV` | `en`, `tr` | `stable` | `native` | `0.2.5` | Direct multi-audio HLS playback extracted from `bingr.st` watch pages |

> Integration review notes and historical entries (such as `basement`, marked `offline` and removed from `repo.json`) are tracked in [`candidates.json`](candidates.json).

---

## Playback Modes

AtrisStream classifies each provider's playback capability using `playbackMode`:

| Mode | Behavior |
| --- | --- |
| **`native`** | The plugin returns direct playable stream URLs (HLS/MP4) and subtitle tracks from `getStreams()`. |
| **`browser`** | The plugin reads public catalog pages and returns `browserPlaybackUrl` in `getDetails()` so supported clients can open the provider's watch page externally. |
| **`hybrid`** | Supports both native stream resolution and a browser watch-page fallback. |

---

## Repository Schema (v2)

The repository index conforms to [`schemas/repo.schema.json`](schemas/repo.schema.json) (JSON Schema Draft 2020-12):

- **Top-level fields**: `name`, `version`, `sources` (required); `schemaVersion` (`2`), `description`, `homepage` (optional).
- **Per-source required fields**: `id`, `name`, `version`, `driverType` (`JS_PLUGIN` or `JSON_MANIFEST`), `manifestUrl` (`https://`), `supportedTypes` (`MOVIE`, `TV`, `ANIME`, `LIVE`), `languages`.
- **Per-source v2 metadata & integrity fields**:
  - `description`: Short catalog summary.
  - `status`: `stable`, `beta`, `preview`, or `broken`.
  - `playbackMode`: `native`, `browser`, or `hybrid`.
  - `minAppVersion`: Minimum compatible AtrisStream semantic version (e.g. `0.1.3`, `0.2.5`).
  - `sha256`: Lowercase 64-character hex SHA-256 digest of the published plugin file.
  - `iconUrl`: Optional `https://` icon URL.

---

## Repository Layout

```text
AtrisStream-Sources/
├── repo.json                     # Installable v2 source index (9 active providers)
├── candidates.json               # Integration review records & historical status
├── plugins/                      # Published QuickJS providers (racz, cno, tranimeizle, hdfull720pizle, movy, reanime, animex, vumeto, bingr)
│   └── README.md
├── scripts/
│   ├── build-plugins.cjs         # Deterministic LF normalizer, SHA-256 hasher & repo.json builder
│   └── catalog-plugin.js         # Legacy shared catalog helper
├── templates/
│   ├── plugin.js                 # QuickJS plugin starter template
│   └── manifest.json             # Declarative JSON_MANIFEST starter template
├── schemas/
│   └── repo.schema.json          # Repository index JSON Schema (draft 2020-12)
├── tests/
│   └── sources.test.cjs          # Offline schema, SHA-256, VM contract & template tests
├── .github/workflows/
│   └── validate.yml              # GitHub Actions CI (Node 22)
├── README.md
├── README-TR.md
└── LICENSE
```

---

## Developing a Provider

Follow the [AtrisStream source engine contracts](https://github.com/merteren97/AtrisStream/blob/main/CONTRIBUTING.md) when creating or updating a provider:

1. **Verify authorization**: Use documented or explicitly authorized APIs and public catalog endpoints. Never include secrets, access-control bypasses, or unauthorized media extraction.
2. **Start from a template**: Copy [`templates/plugin.js`](templates/plugin.js) (`JS_PLUGIN`) or [`templates/manifest.json`](templates/manifest.json) (`JSON_MANIFEST`). Assign a unique `id`, semantic `version`, `supportedTypes`, and `languages`.
3. **Implement the QuickJS sync contract**:
   - Declare a JSON-compatible global `var manifest = { ... };`.
   - Expose synchronous functions: `getHome`, `browse`, `search`, `getDetails`, `getEpisodes`, and `getStreams`.
   - Use host-provided `httpGet` and `httpPost` for networking; browser DOM, Node.js modules, and `fetch` are not available.
4. **Test across clients & offline VM**: Verify on target AtrisStream clients and add a provider-specific mock/VM regression test in [`tests/sources.test.cjs`](tests/sources.test.cjs).
5. **Build & register**: Run `node scripts/build-plugins.cjs` to normalize LF line endings, compute `sha256` digests, and update `repo.json`.

---

## Build & Validation

Requires **Node.js 20+** (CI runs on **Node 22** via [`.github/workflows/validate.yml`](.github/workflows/validate.yml)) with **zero npm dependencies**:

```sh
# Normalize plugins/*.js (LF) and regenerate repo.json with updated SHA-256 digests
node scripts/build-plugins.cjs

# Verify committed plugins/*.js and repo.json have zero build or line-ending drift
node scripts/build-plugins.cjs --check

# Run offline schema, SHA-256 integrity, sandboxed VM contract, candidate & doc tests
node --test tests/sources.test.cjs
```

CI executes both `node scripts/build-plugins.cjs --check` and `node --test tests/sources.test.cjs` on every push to `main`, pull request, and manual `workflow_dispatch`.

---

## License

Source code is licensed under the [MIT License](LICENSE). Third-party services and media remain subject to their respective rights and terms.
