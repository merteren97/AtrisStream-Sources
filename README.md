# AtrisStream Sources

Independent source-plugin repository for [AtrisStream](https://github.com/merteren97/AtrisStream). Intended for the Desktop (Rust/QuickJS) and Android TV (Kotlin/QuickJS) source engines.

## Install / Kurulum

1. Open **Kaynaklar / Resources** in AtrisStream.
2. Paste the following repository URL and choose **Kaynak Ekle / Add Source**.

```
https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/repo.json
```

3. Find **AtrisStream Demo (HLS)** in the installed list and run **Test Et / Test**.
4. Open its HLS Playback Test item to check the player. The test video is the same Mux test URL used by the main application's sample plugin. Network playback and actual Desktop/Android execution must be verified in the apps.

## Sources / Kaynaklar

| Source | Status |
| --- | --- |
| AtrisStream Demo (HLS) | Indexed test plugin |
| Racz | Pending; page unavailable during evaluation |
| Basement | Pending; authorized API not verified |
| CNO | Pending; page unavailable during evaluation |

Only the demo is distributed by `repo.json`. Requested sites are recorded in [candidates.json](candidates.json); they are not installable providers. An accessible website is not evidence of playback or distribution permission. Implement integrations only using authorized interfaces and media. No access-control or DRM bypass is included.

## Layout / Dizin yapısı

- `repo.json`: installable source index; absolute raw URLs are required by the current clients.
- `plugins/`: indexed plugins.
- `templates/`: JS and JSON starter files, not indexed.
- `schemas/`: repository index schema.
- `tests/`: offline compatibility checks.
- `candidates.json`: pending source requests, separate from the installable list.

## Development / Geliştirme

Use the same contract as the [AtrisStream source templates](https://github.com/merteren97/AtrisStream/tree/main/docs/source-templates). JS plugins declare a JSON-compatible global `var manifest = {...};` and synchronous global functions `getHome`, `browse`, `search`, `getDetails`, `getEpisodes` and `getStreams`. The application supplies `httpGet` and `httpPost`; do not assume a browser DOM, Node.js modules or browser fetch. Return JSON-compatible values (JSON strings work on both engines).

Before indexing a new provider, verify its metadata, licensing/permission, catalog, search, details, episodes (if applicable), streams and subtitles. Keep failed or incomplete providers outside the index. Update the plugin and index versions together.

Run the offline checks with Node.js 20+:

```sh
node --test tests/sources.test.cjs
```

These tests check index consistency and demo return shapes in a Node VM; they do not replace device, QuickJS or live-stream tests.

## Updates / Güncellemeler

The current AtrisStream importer stores the downloaded plugin configuration locally. Re-import the repository URL to pick up new plugin versions; automatic background updates are not implemented by this repository.

License: see [LICENSE](LICENSE). Third-party media and services retain their own terms.
