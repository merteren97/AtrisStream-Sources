# AtrisStream Sources

[![Validate sources](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml/badge.svg)](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Extensible media source plugins and repository index for AtrisStream Desktop and Android TV.**

[English](README.md) · [Türkçe](README-TR.md) · [AtrisStream](https://github.com/merteren97/AtrisStream)

## Overview

AtrisStream Sources is a standalone repository for external media providers. It separates source integrations from application releases and uses the same source contracts on Desktop (Rust/QuickJS) and Android TV (Kotlin/QuickJS).

- JSON manifests for declarative source configuration.
- QuickJS plugins for authorized media APIs that need custom parsing.
- A central repository index for bulk imports.
- Shared plugin templates, metadata conventions and automated validation.

## Repository URL

```text
https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/repo.json
```

Open **Resources → Add Source** and paste the repository URL. The index installs three preview catalogs: Racz, Basement and CNO.

## Preview playback

| Source | Catalog | Playback |
| --- | --- | --- |
| Racz | Movies, series and anime | Racz watch page |
| Basement | Movies and series | Basement watch page |
| CNO | Movies, series and anime | CNO watch page |

The preview reads the provider's public catalog pages. Search filters the catalog loaded by the plugin. The provider's watch page handles episode selection and playback. These sources have no direct native playback URL. Builds that support the optional browser playback link can open the watch page from title details. [Review records](candidates.json)

## Repository layout

```text
AtrisStream-Sources/
├── repo.json                     # Installable source index
├── candidates.json               # Requested integrations and review status
├── plugins/                      # Published providers
├── templates/
│   ├── plugin.js                 # QuickJS starter
│   └── manifest.json             # JSON manifest starter
├── schemas/
│   └── repo.schema.json          # Index format
├── tests/
│   └── sources.test.cjs          # Offline validation
├── .github/workflows/
│   └── validate.yml              # CI
├── README.md
├── README-TR.md
└── LICENSE
```

## Developing a provider

Follow the [AtrisStream source engine contracts](https://github.com/merteren97/AtrisStream/blob/main/CONTRIBUTING.md).

1. Confirm permission to access the source's catalog and playback interface. Use documented or explicitly authorized APIs.
2. Start with a [JSON manifest](templates/manifest.json) or [QuickJS plugin](templates/plugin.js). Assign a unique ID, semantic version, supported media types and languages.
3. Implement and verify home, browsing, search, details, episodes and playback as applicable.
4. Test on Desktop and Android TV. Add a provider-specific regression test.
5. Publish the provider in `plugins/` and register its absolute raw URL in `repo.json`. Update versions together.

QuickJS plugins declare a JSON-compatible global `var manifest = {...};` and expose synchronous functions `getHome`, `browse`, `search`, `getDetails`, `getEpisodes` and `getStreams`. The application supplies `httpGet` and `httpPost`; browser DOM, Node.js modules and browser fetch are not available. Both drivers accept the expected JSON return shapes.

Do not include secrets, access-control bypasses or unauthorized media extraction.

## Validation

Requires Node.js 20 or newer; no npm dependencies are needed.

```sh
node --test tests/sources.test.cjs
```

CI runs the offline checks on pushes and pull requests. These validate repository metadata, the separation of candidates from published sources, template syntax and the source contracts. Actual QuickJS execution, network behavior and playback still need to be tested in the applications.

## Updates

The current importer downloads and stores plugin configurations locally. Re-import the repository URL after a provider is updated. Automatic client-side updates are not implemented by this repository.

## License

Source code is licensed under the [MIT License](LICENSE). Third-party services and media remain subject to their respective rights and terms.
