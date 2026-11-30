# AtrisStream Sources

[![Kaynak doğrulama](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml/badge.svg)](https://github.com/merteren97/AtrisStream-Sources/actions/workflows/validate.yml)
[![Lisans: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**AtrisStream Desktop ve Android TV için genişletilebilir medya kaynağı eklentileri ve merkezi kaynak deposu.**

[English](README.md) · [Türkçe](README-TR.md) · [AtrisStream](https://github.com/merteren97/AtrisStream)

## Genel bakış

AtrisStream Sources, harici medya sağlayıcıları için bağımsız bir depodur. Kaynak entegrasyonlarını uygulama sürümlerinden ayırır; Desktop (Rust/QuickJS) ve Android TV (Kotlin/QuickJS) tarafında ortak kaynak sözleşmelerini kullanır.

- Bildirimsel kaynak yapılandırması için JSON manifestleri.
- Özel ayrıştırma gerektiren yetkili medya API'leri için QuickJS eklentileri.
- Toplu içe aktarma için merkezi kaynak listesi.
- Ortak eklenti şablonları, metadata kuralları ve otomatik doğrulama.

## Depo adresi

```text
https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/repo.json
```

Uyumlu bir sağlayıcı yayınlandığında AtrisStream'de **Kaynaklar → Kaynak Ekle** alanını açıp bu adresi yapıştırın. Şu anda kaynak listesi boştur; henüz kurulabilir bir kaynak yoktur ve mevcut istemciler boş depoları kabul etmez. Depoda demo sağlayıcı bulunmaz.

## Kaynak entegrasyonlarının durumu

Son inceleme 30 Kasım 2026’da Chrome’da yapıldı. AtrisStream içinde oynatma henüz doğrulanmadı.

| Talep edilen kaynak | Gözlemlenen katalog | Durum |
| --- | --- | --- |
| Racz | Film, dizi, anime | Chrome’da bir film oynadı. Vidy, iframe oynatıcısını belgeliyor. |
| Basement | Film, dizi | Katalog açıldı. Oynatma sayfası incelenirken bağlantı zaman aşımına uğradı. |
| CNO | Film, dizi, anime | Chrome’da bir anime bölümü oynadı. Uyumlu oynatma API’si henüz doğrulanmadı. |

İnceleme notları [candidates.json](candidates.json) dosyasındadır. Bunlar kaynak talepleridir, çalışır veya kurulabilir sağlayıcılar değildir. Kataloğun herkese açık olması, yayınları alma veya dağıtma iznini kanıtlamaz. [repo.json](repo.json) yalnızca doğrulanmış ve yetkili entegrasyonları içerir.

## Depo yapısı

```text
AtrisStream-Sources/
├── repo.json                     # Kurulabilir kaynak listesi
├── candidates.json               # Kaynak talepleri ve inceleme durumu
├── plugins/                      # Yayınlanan sağlayıcılar
├── templates/
│   ├── plugin.js                 # QuickJS şablonu
│   └── manifest.json             # JSON manifest şablonu
├── schemas/
│   └── repo.schema.json          # Depo formatı
├── tests/
│   └── sources.test.cjs          # Çevrimdışı doğrulama
├── .github/workflows/
│   └── validate.yml              # CI
├── README.md
├── README-TR.md
└── LICENSE
```

## Kaynak geliştirme

[AtrisStream kaynak motoru sözleşmelerini](https://github.com/merteren97/AtrisStream/blob/main/CONTRIBUTING.md) kullanın.

1. Kaynağın katalog ve oynatma arayüzüne erişim yetkisini doğrulayın. Belgelenmiş veya açıkça izin verilen API'leri kullanın.
2. [JSON manifest](templates/manifest.json) veya [QuickJS eklenti](templates/plugin.js) şablonuyla başlayın. Benzersiz ID, semantik sürüm, medya türleri ve dilleri tanımlayın.
3. Ana sayfa, kategori, arama, detay, bölüm ve oynatma işlevlerini uygun şekilde uygulayıp doğrulayın.
4. Desktop ve Android TV üzerinde test edin. Sağlayıcıya özel regresyon testi ekleyin.
5. Sağlayıcıyı `plugins/` altında yayınlayın, mutlak raw URL'sini `repo.json` listesine ekleyin ve sürümleri birlikte güncelleyin.

QuickJS eklentileri JSON uyumlu bir `var manifest = {...};` tanımı ile senkron `getHome`, `browse`, `search`, `getDetails`, `getEpisodes` ve `getStreams` fonksiyonlarını içerir. Uygulama `httpGet` ve `httpPost` sağlar; tarayıcı DOM'u, Node.js modülleri ve tarayıcı fetch API'si yoktur. İki sürücü de beklenen JSON dönüş yapılarını kabul eder.

Gizli anahtarları, erişim kontrolünü aşan kodu veya yetkisiz yayın çıkarma işlemlerini eklemeyin.

## Doğrulama

Node.js 20 veya üstü gereklidir; npm bağımlılığı yoktur.

```sh
node --test tests/sources.test.cjs
```

CI, push ve pull request işlemlerinde çevrimdışı kontrolleri çalıştırır. Depo metadata'sı, aday ve yayınlanmış kaynakların ayrımı, şablon sözdizimi ve kaynak sözleşmeleri doğrulanır. Gerçek QuickJS çalışması, ağ davranışı ve oynatma ayrıca uygulamalarda test edilmelidir.

## Güncellemeler

Mevcut içe aktarıcı, eklenti yapılandırmalarını indirip yerelde saklar. Sağlayıcı güncellendiğinde depo URL'sini yeniden içe aktarın. Bu repo kendiliğinden istemci güncellemesi yapmaz.

## Lisans

Kaynak kod [MIT Lisansı](LICENSE) altında sunulur. Üçüncü taraf hizmetler ve medya kendi haklarına ve koşullarına tabidir.
