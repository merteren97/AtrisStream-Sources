# AtrisStream Sources

[![Kaynak doğrulama](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml/badge.svg)](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml)
[![Lisans: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**AtrisStream Desktop ve Android TV için genişletilebilir medya kaynağı eklentileri ve merkezi kaynak deposu.**

[English](README.md) · [Türkçe](README-TR.md) · [AtrisStream](https://github.com/merteren97/AtrisStream)

## Genel bakış

AtrisStream Sources, harici medya sağlayıcıları için bağımsız bir depodur. Kaynak entegrasyonlarını uygulama sürümlerinden ayırır; Desktop (Rust/QuickJS) ve Android TV (Kotlin/QuickJS) tarafında ortak kaynak sözleşmelerini kullanır.

- Bildirimsel kaynak yapılandırması için JSON manifestleri.
- Özel ayrıştırma gerektiren yetkili medya API'leri için QuickJS eklentileri.
- SHA-256 bütünlük doğrulamalı merkezi v2 kaynak indeksi (`schemaVersion: 2`).
- Ortak eklenti şablonları, metadata kuralları ve otomatik doğrulama.

## Depo adresi

```text
https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/repo.json
```

**Kaynaklar → Kaynak Ekle** alanına depo adresini yapıştırın. Depo aşağıda listelenen aktif yerel akış sağlayıcılarını kurar.

## Oynatma modları (`native` ve `preview`)

| Kaynak | Katalog | Durum | Oynatma Modu |
| --- | --- | --- | --- |
| Racz | Film, dizi ve anime | `stable` | `native` (HLS/MP4 + harici altyazı) |
| CNO Anime | Anime | `stable` | `native` (Gömülü çoklu ses ve altyazılı HLS) |
| TRAnimeİzle | Türkçe altyazılı anime | `stable` | `native` (Çerez korumalı HLS oynatma listeleri) |
| 720pizle | Türkçe dublaj/altyazılı film ve diziler | `stable` | `native` (HLS + harici SRT altyazı) |

- **`native`**: Eklenti, `getStreams()` üzerinden doğrudan oynatılabilir akış bağlantıları döndürür.
- **`browser`**: Eklenti herkese açık katalog sayfalarını okur ve `getDetails()` içinde `browserPlaybackUrl` döndürerek desteklenen AtrisStream sürümlerinin sağlayıcı izleme sayfasını açmasını sağlar.
- **`hybrid`**: Hem yerel akışları hem de tarayıcı izleme sayfası yedeğini destekler.

İnceleme kayıtları için [candidates.json](candidates.json) dosyasına bakın.

## Depo şeması (v2)

Kaynak indeksi [schemas/repo.schema.json](schemas/repo.schema.json) şemasını izler:

- **Üst düzey alanlar**: `schemaVersion` (`2`), `name`, `version`, `description`, `homepage`, `sources`.
- **Kaynak başına zorunlu alanlar**: `id`, `name`, `version`, `driverType` (`JS_PLUGIN` veya `JSON_MANIFEST`), `manifestUrl`, `supportedTypes`, `languages`.
- **Kaynak başına v2 metadata ve bütünlük alanları**:
  - `description`: Kısa katalog açıklaması.
  - `status`: `stable`, `beta`, `preview` veya `broken`.
  - `playbackMode`: `native`, `browser` veya `hybrid`.
  - `minAppVersion`: Uyumlu en düşük AtrisStream sürümü (ör. `0.1.3`).
  - `sha256`: Yayınlanan eklenti dosyasının küçük harfli hex SHA-256 özeti.
  - `iconUrl`: İsteğe bağlı HTTPS simge adresi.

## Depo yapısı

```text
AtrisStream-Sources/
├── repo.json                     # Kurulabilir v2 kaynak listesi
├── candidates.json               # Kaynak talepleri ve inceleme durumu
├── plugins/                      # Yayınlanan sağlayıcılar
├── scripts/
│   ├── build-plugins.cjs         # Deterministik eklenti derleyici ve SHA-256 indeksleyici
│   └── catalog-plugin.js         # Ortak katalog eklenti uygulaması
├── templates/
│   ├── plugin.js                 # QuickJS şablonu
│   └── manifest.json             # JSON manifest şablonu
├── schemas/
│   └── repo.schema.json          # İndeks JSON Şeması
├── tests/
│   └── sources.test.cjs          # Çevrimdışı sözleşme ve bütünlük testleri
├── .github/workflows/
│   └── validate.yml              # CI
├── README.md
├── README-TR.md
└── LICENSE
```

## Kaynak geliştirme

[AtrisStream kaynak motoru sözleşmelerini](https://github.com/merteren97/AtrisStream/blob/main/CONTRIBUTING.md) kullanın.

1. Kaynağın katalog ve oynatma arayüzüne erişim yetkisini doğrulayın. Belgelenmiş veya açıkça izin verilen API'leri kullanın.
2. [templates/manifest.json](templates/manifest.json) veya [templates/plugin.js](templates/plugin.js) şablonuyla başlayın. Benzersiz ID, semantik sürüm, medya türleri ve dilleri tanımlayın.
3. Ana sayfa, kategori, arama, detay, bölüm ve oynatma işlevlerini uygun şekilde uygulayıp doğrulayın.
4. Desktop ve Android TV üzerinde test edin. Sağlayıcıya özel regresyon testi ekleyin.
5. Sağlayıcıyı `plugins/` altında yayınlayın; mutlak raw URL'sini, `sha256`, `status`, `playbackMode` ve `minAppVersion` alanlarını `repo.json` listesine ekleyin.

QuickJS eklentileri JSON uyumlu bir `var manifest = {...};` tanımı ile senkron `getHome`, `browse`, `search`, `getDetails`, `getEpisodes` ve `getStreams` fonksiyonlarını içerir. Uygulama `httpGet` ve `httpPost` sağlar; tarayıcı DOM'u, Node.js modülleri ve tarayıcı `fetch` API'si yoktur.

Gizli anahtarları, erişim kontrolünü aşan kodu veya yetkisiz yayın çıkarma işlemlerini eklemeyin.

## Derleme ve Doğrulama

Node.js 20 veya üstü gereklidir; npm bağımlılığı yoktur.

```sh
# plugins/*.js ve repo.json dosyalarını yeniden üretir (SHA-256 özetlerini günceller)
node scripts/build-plugins.cjs

# Depodaki plugins/*.js ve repo.json dosyalarının üretilen çıktıyla eşleştiğini doğrular
node scripts/build-plugins.cjs --check

# Şema, SHA-256 bütünlük, sandboxed VM sözleşme ve şablon testlerini çalıştırır
node --test tests/sources.test.cjs
```

CI, `main` dalına yapılan push ve pull request işlemlerinde hem `node scripts/build-plugins.cjs --check` hem de `node --test tests/sources.test.cjs` komutlarını çalıştırır.

## Güncellemeler

Mevcut içe aktarıcı, eklenti yapılandırmalarını indirip yerelde saklar. Sağlayıcı güncellendiğinde depo URL'sini yeniden içe aktarın. Bu repo kendiliğinden istemci güncellemesi yapmaz.

## Lisans

Kaynak kod [MIT Lisansı](LICENSE) altında sunulur. Üçüncü taraf hizmetler ve medya kendi haklarına ve koşullarına tabidir.
