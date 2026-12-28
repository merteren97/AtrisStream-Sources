<div align="center">

# AtrisStream Sources

**AtrisStream için resmi genişletilebilir medya kaynağı eklentileri ve v2 depo indeksi.**

[![Kaynak doğrulama](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml/badge.svg)](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml)
[![Lisans: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Şema v2](https://img.shields.io/badge/Schema-v2-7c3aed.svg)](schemas/repo.schema.json)
[![Sağlayıcılar: 9 Aktif Yerel](https://img.shields.io/badge/Providers-9%20Active%20Native-10b981.svg)](repo.json)
[![İstemciler: Desktop | Android TV | webOS TV | Mobil | iOS](https://img.shields.io/badge/Clients-Desktop%20%7C%20Android%20TV%20%7C%20webOS%20TV%20%7C%20Mobile%20%7C%20iOS-0ea5e9.svg)](https://github.com/merteren97/AtrisStream)

[English](README.md) · [Türkçe](README-TR.md) · [AtrisStream](https://github.com/merteren97/AtrisStream) · [Depo İndeksi](repo.json)

</div>

---

## Genel Bakış

**AtrisStream Sources**, [AtrisStream](https://github.com/merteren97/AtrisStream) için bağımsız ve kriptografik olarak doğrulanan resmi sağlayıcı deposudur. Medya kaynağı entegrasyonlarını uygulama sürümlerinden ayırır ve **Desktop**, **Android TV**, **LG webOS TV**, **Android Mobil** ve **iOS** istemcilerinde aynı izole QuickJS ve JSON manifest sözleşmelerini çalıştırır.

- **Kurulumsuz dağıtım**: SHA-256 eklenti özetlerine sahip v2 JSON depo indeksi (`schemaVersion: 2`) üzerinden doğrudan sunulur.
- **Önce yerel oynatma**: Aktif 9 sağlayıcının tamamı doğrudan HLS/MP4 akışları ve harici veya gömülü altyazılar döndürür.
- **Platformlar arası eşlik**: Rust, Kotlin ve TypeScript motorlarında birebir aynı QuickJS eklenti çalışma zamanı (`getHome`, `browse`, `search`, `getDetails`, `getEpisodes`, `getStreams`).
- **Otomatik CI doğrulaması**: Her commit ve pull request; şema uyumluluğu, SHA-256 bütünlüğü ve izole VM sözleşme testlerinden geçirilir.

---

## Hızlı Kurulum ve Güncellemeler

Herhangi bir AtrisStream istemcisinde **Kaynaklar → Kaynak Ekle** bölümüne resmi depo adresini yapıştırın:

```text
https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/repo.json
```

### İstemci Eşitleme ve Güncellemeler Nasıl Çalışır?

- **Desktop üzerinde otomatik başlangıç**: **AtrisStream v0.2.14+** ile birlikte Desktop istemcisi açılışta bu resmi depoyu otomatik olarak ekler ve yeniler.
- **Tek Tıkla İçe Aktarma**: Desktop, Android TV, LG webOS TV, Android Mobil ve iOS istemcilerinin tümü **Kaynaklar** ekranından `repo.json` içe aktarmayı destekler.
- **Bütünlük ve Uyumluluk Kontrolleri**: İstemciler kurulumdan önce her eklentinin `sha256` özetini doğrular ve `minAppVersion` değerini çalışan uygulama sürümüyle karşılaştırır.
- **Uygulama İçi Güncellemeler**: Depo yenilendiğinde semantik sürümler karşılaştırılır, `vX → vY` güncelleme rozetleri gösterilir ve **Kaynaklar** ekranında **Güncelle** / **Tümünü Güncelle** seçenekleri sunulur.

---

## Aktif Sağlayıcı Kataloğu

[`repo.json`](repo.json) (`v2.0.0`) içindeki **9** aktif sağlayıcının tamamı `driverType: "JS_PLUGIN"`, `status: "stable"` ve `playbackMode: "native"` olarak yayınlanır:

| Sağlayıcı | ID | Sürüm | Medya Türleri | Diller | Durum | Mod | Min Uygulama | Öne Çıkanlar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Racz** | `racz` | `1.0.3` | `MOVIE`, `TV`, `ANIME` | `tr`, `en` | `stable` | `native` | `0.1.3` | Harici altyazılı (`subtitles.vidy.st`) HLS/MP4 oynatma |
| **CNO Anime** | `cno` | `1.0.0` | `ANIME` | `en` | `stable` | `native` | `0.1.3` | Gömülü çoklu ses ve altyazılı HLS (`/hls/.../master.m3u8`) |
| **TRAnimeİzle** | `tranimeizle` | `1.1.1` | `ANIME` | `tr` | `stable` | `native` | `0.2.5` | 6 `browsePresets`, `__NUXT_DATA__` ayrıştırma, çerez bağlı HLS |
| **720pizle** | `hdfull720pizle` | `1.1.0` | `MOVIE`, `TV` | `tr` | `stable` | `native` | `0.2.5` | `browsePresets`, AES-256-CBC (`hotstream.club`) HLS ve harici SRT |
| **Movy.sx (TR)** | `movy` | `1.0.3` | `MOVIE`, `TV`, `ANIME` | `tr`, `en` | `stable` | `native` | `0.2.5` | `browsePresets`, `__NEXT_DATA__`, HLS/MP4 ve harici altyazı (`subtitles.vidy.st`) |
| **ReAnime** | `reanime` | `1.0.1` | `ANIME` | `en`, `ja` | `stable` | `native` | `0.2.5` | `browsePresets`, FlixCloud (`flixcloud.cc`) HLS oynatma ve altyazı |
| **AnimeX** | `animex` | `1.0.2` | `ANIME` | `en`, `ja` | `stable` | `native` | `0.2.5` | `browsePresets`, AniList GraphQL verisi + FlixCloud HLS ve altyazı |
| **Vumeto** | `vumeto` | `1.0.1` | `MOVIE`, `TV` | `en` | `stable` | `native` | `0.2.5` | `player.vumeto.live` üzerinden doğrudan HLS oynatma ve harici altyazı |
| **Bingr** | `bingr` | `1.0.0` | `MOVIE`, `TV` | `en`, `tr` | `stable` | `native` | `0.2.5` | `bingr.st` izleme sayfalarından doğrudan çoklu ses HLS oynatma |

> Entegrasyon inceleme kayıtları ve geçmiş durumlar (örneğin `offline` olarak işaretlenip `repo.json` dışına alınan `basement`) [`candidates.json`](candidates.json) dosyasında tutulur.

---

## Oynatma Modları

AtrisStream her sağlayıcının oynatma yeteneğini `playbackMode` alanı ile sınıflandırır:

| Mod | Davranış |
| --- | --- |
| **`native`** | Eklenti, `getStreams()` üzerinden doğrudan oynatılabilir akış adreslerini (HLS/MP4) ve altyazı izlerini döndürür. |
| **`browser`** | Eklenti herkese açık katalog sayfalarını okur ve `getDetails()` içinde `browserPlaybackUrl` döndürerek desteklenen istemcilerin izleme sayfasını dışarıda açmasını sağlar. |
| **`hybrid`** | Hem yerel akış çözümlemesini hem de tarayıcı izleme sayfası yedeğini destekler. |

---

## Depo Şeması (v2)

Depo indeksi [`schemas/repo.schema.json`](schemas/repo.schema.json) (JSON Schema Draft 2020-12) şemasına uyar:

- **Üst düzey alanlar**: `name`, `version`, `sources` (zorunlu); `schemaVersion` (`2`), `description`, `homepage` (isteğe bağlı).
- **Kaynak başına zorunlu alanlar**: `id`, `name`, `version`, `driverType` (`JS_PLUGIN` veya `JSON_MANIFEST`), `manifestUrl` (`https://`), `supportedTypes` (`MOVIE`, `TV`, `ANIME`, `LIVE`), `languages`.
- **Kaynak başına v2 metadata ve bütünlük alanları**:
  - `description`: Kısa katalog özeti.
  - `status`: `stable`, `beta`, `preview` veya `broken`.
  - `playbackMode`: `native`, `browser` veya `hybrid`.
  - `minAppVersion`: Uyumlu en düşük AtrisStream semantik sürümü (ör. `0.1.3`, `0.2.5`).
  - `sha256`: Yayınlanan eklenti dosyasının 64 karakterli küçük harf hex SHA-256 özeti.
  - `iconUrl`: İsteğe bağlı `https://` simge adresi.

---

## Depo Yapısı

```text
AtrisStream-Sources/
├── repo.json                     # Kurulabilir v2 kaynak indeksi (9 aktif sağlayıcı)
├── candidates.json               # Entegrasyon inceleme kayıtları ve geçmiş durumlar
├── plugins/                      # Yayınlanan QuickJS sağlayıcıları (racz, cno, tranimeizle, hdfull720pizle, movy, reanime, animex, vumeto, bingr)
│   └── README.md
├── scripts/
│   ├── build-plugins.cjs         # Deterministik LF normalleştirici, SHA-256 hesaplayıcı ve repo.json derleyici
│   └── catalog-plugin.js         # Eski ortak katalog yardımcısı
├── templates/
│   ├── plugin.js                 # QuickJS eklenti başlangıç şablonu
│   └── manifest.json             # Bildirimsel JSON_MANIFEST başlangıç şablonu
├── schemas/
│   └── repo.schema.json          # Depo indeksi JSON Şeması (draft 2020-12)
├── tests/
│   └── sources.test.cjs          # Çevrimdışı şema, SHA-256, VM sözleşme ve şablon testleri
├── .github/workflows/
│   └── validate.yml              # GitHub Actions CI (Node 22)
├── README.md
├── README-TR.md
└── LICENSE
```

---

## Sağlayıcı Geliştirme

Yeni bir sağlayıcı eklerken veya güncellerken [AtrisStream kaynak motoru sözleşmelerini](https://github.com/merteren97/AtrisStream/blob/main/CONTRIBUTING.md) izleyin:

1. **Yetkilendirmeyi doğrulayın**: Belgelenmiş veya açıkça izin verilen API'leri ve herkese açık katalog uç noktalarını kullanın. Gizli anahtarlar, erişim kontrolü aşma kodları veya yetkisiz yayın çıkarma işlemleri eklemeyin.
2. **Şablonla başlayın**: [`templates/plugin.js`](templates/plugin.js) (`JS_PLUGIN`) veya [`templates/manifest.json`](templates/manifest.json) (`JSON_MANIFEST`) dosyasını temel alın. Benzersiz `id`, semantik `version`, `supportedTypes` ve `languages` alanlarını tanımlayın.
3. **QuickJS senkron sözleşmesini uygulayın**:
   - JSON uyumlu global `var manifest = { ... };` nesnesi tanımlayın.
   - Senkron fonksiyonları dışa aktarın: `getHome`, `browse`, `search`, `getDetails`, `getEpisodes` ve `getStreams`.
   - Ağ istekleri için istemcinin sağladığı `httpGet` ve `httpPost` işlevlerini kullanın; tarayıcı DOM'u, Node.js modülleri ve `fetch` kullanılamaz.
4. **İstemcilerde ve çevrimdışı VM'de test edin**: Hedef AtrisStream istemcilerinde doğrulayın ve [`tests/sources.test.cjs`](tests/sources.test.cjs) içine sağlayıcıya özel bir mock/VM regresyon testi ekleyin.
5. **Derleyin ve kaydedin**: LF satır sonlarını normalleştirmek, `sha256` özetlerini hesaplamak ve `repo.json` dosyasını güncellemek için `node scripts/build-plugins.cjs` komutunu çalıştırın.

---

## Derleme ve Doğrulama

**Node.js 20+** gerektirir (CI, [`.github/workflows/validate.yml`](.github/workflows/validate.yml) üzerinden **Node 22** ile çalışır) ve **sıfır npm bağımlılığı** vardır:

```sh
# plugins/*.js dosyalarını (LF) normalleştirir ve güncel SHA-256 özetleriyle repo.json üretir
node scripts/build-plugins.cjs

# Depodaki plugins/*.js ve repo.json dosyalarında derleme veya satır sonu sapması olmadığını doğrular
node scripts/build-plugins.cjs --check

# Çevrimdışı şema, SHA-256 bütünlük, izole VM sözleşme, aday ve doküman testlerini çalıştırır
node --test tests/sources.test.cjs
```

CI; `main` dalına yapılan her push, pull request ve manuel `workflow_dispatch` tetiklemesinde hem `node scripts/build-plugins.cjs --check` hem de `node --test tests/sources.test.cjs` komutlarını çalıştırır.

---

## Lisans

Kaynak kod [MIT Lisansı](LICENSE) altında sunulur. Üçüncü taraf hizmetler ve medya kendi haklarına ve koşullarına tabidir.
