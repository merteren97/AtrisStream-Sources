var manifest = {
  "id": "hdfull720pizle",
  "name": "720pizle",
  "baseUrl": "https://hdfull720pizle.com",
  "supportedTypes": [
    "MOVIE",
    "TV"
  ],
  "languages": [
    "tr"
  ],
  "version": "1.0.0",
  "browsePresets": [
    {
      "id": "recent",
      "label": "Son Eklenenler",
      "mediaTypes": [
        "MOVIE"
      ],
      "isDefault": true
    },
    {
      "id": "imdb",
      "label": "IMDb En İyiler",
      "mediaTypes": [
        "MOVIE"
      ],
      "isDefault": false
    },
    {
      "id": "dub",
      "label": "Türkçe Dublaj",
      "mediaTypes": [
        "MOVIE"
      ],
      "isDefault": false
    },
    {
      "id": "sub",
      "label": "Türkçe Altyazılı",
      "mediaTypes": [
        "MOVIE"
      ],
      "isDefault": false
    },
    {
      "id": "yerli",
      "label": "Yerli Filmler",
      "mediaTypes": [
        "MOVIE"
      ],
      "isDefault": false
    },
    {
      "id": "series",
      "label": "Diziler",
      "mediaTypes": [
        "TV"
      ],
      "isDefault": true
    }
  ]
};

var HDF_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var HDF_HEADERS = JSON.stringify({
  'Referer': 'https://hdfull720pizle.com/',
  'Origin': 'https://hdfull720pizle.com',
  'User-Agent': HDF_USER_AGENT
});
var HOTSTREAM_BASE = 'https://hotstream.club';
var HOTSTREAM_HEADERS = JSON.stringify({
  'Referer': 'https://hdfull720pizle.com/',
  'User-Agent': HDF_USER_AGENT
});

var detailsCache = {};

// --- HTTP & URL Helpers ---

function fetchText(url, headersJson) {
  var body = httpGet(url, headersJson || HDF_HEADERS);
  if (typeof body !== 'string' || !body.trim()) {
    throw new Error('Empty or invalid HTTP response from ' + url);
  }
  return body;
}

function absoluteUrl(value, base) {
  if (typeof value !== 'string') return null;
  var trimmed = value.trim();
  if (!trimmed || trimmed.indexOf('data:') === 0) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.indexOf('//') === 0) return 'https:' + trimmed;
  var origin = base || manifest.baseUrl;
  if (trimmed.charAt(0) === '/') return origin + trimmed;
  return origin + '/' + trimmed;
}

function ratingOf(value) {
  if (value == null || value === '') return null;
  var num = Number(String(value).replace(',', '.').trim());
  return Number.isFinite(num) && num > 0 ? num : null;
}

function yearOf(value) {
  var match = /(?:19|20)\d{2}/.exec(String(value || ''));
  return match ? Number(match[0]) : null;
}

function extractSlug(idOrUrl) {
  var raw = String(idOrUrl || '').trim();
  if (!raw) return '';
  var m = /\/filmlers\/([^\/?#]+)/i.exec(raw);
  if (m && m[1]) return m[1];
  return raw.replace(/^\/+|\/+$/g, '');
}

function slugifyGenre(value) {
  return String(value || '')
    .trim()
    .replace(/[İI]/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/[Şş]/g, 's')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[Üü]/g, 'u')
    .replace(/[Öö]/g, 'o')
    .replace(/[Çç]/g, 'c')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

var HTML_ENTITIES = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  raquo: '\u00bb',
  laquo: '\u00ab',
  rsquo: '\u2019',
  lsquo: '\u2018',
  rdquo: '\u201d',
  ldquo: '\u201c',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
  ouml: '\u00f6',
  Ouml: '\u00d6',
  uuml: '\u00fc',
  Uuml: '\u00dc',
  ccedil: '\u00e7',
  Ccedil: '\u00c7'
};

function decodeHtmlEntities(str) {
  if (typeof str !== 'string' || !str) return '';
  return str.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, function (full, ent) {
    if (ent.charAt(0) === '#') {
      var cp = ent.charAt(1) === 'x' || ent.charAt(1) === 'X'
        ? parseInt(ent.slice(2), 16)
        : parseInt(ent.slice(1), 10);
      if (!Number.isFinite(cp) || cp <= 0) return full;
      if (cp <= 0xffff) return String.fromCharCode(cp);
      var adj = cp - 0x10000;
      return String.fromCharCode(0xd800 + (adj >>> 10), 0xdc00 + (adj & 0x3ff));
    }
    return Object.prototype.hasOwnProperty.call(HTML_ENTITIES, ent) ? HTML_ENTITIES[ent] : full;
  });
}

function cleanText(html) {
  if (typeof html !== 'string' || !html) return '';
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\r]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// --- Pure-JS Encoding, MD5, EVP_BytesToKey & AES-256-CBC (QuickJS-safe) ---

var B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
var B64_LOOKUP = (function () {
  var map = {};
  for (var i = 0; i < B64_CHARS.length; i++) {
    map[B64_CHARS.charAt(i)] = i;
  }
  return map;
})();

function utf8Encode(str) {
  var s = String(str || '');
  var bytes = [];
  for (var i = 0; i < s.length; i++) {
    var cp = s.charCodeAt(i);
    if (cp < 0x80) {
      bytes.push(cp);
    } else if (cp < 0x800) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < s.length) {
      var low = s.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        i += 1;
        var full = 0x10000 + (((cp - 0xd800) << 10) | (low - 0xdc00));
        bytes.push(
          0xf0 | (full >> 18),
          0x80 | ((full >> 12) & 0x3f),
          0x80 | ((full >> 6) & 0x3f),
          0x80 | (full & 0x3f)
        );
      } else {
        bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      }
    } else {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
  }
  return bytes;
}

function utf8Decode(bytes) {
  var out = '';
  var i = 0;
  var len = bytes.length;
  while (i < len) {
    var b0 = bytes[i++] & 0xff;
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < len) {
      var b1 = bytes[i++] & 0xff;
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < len) {
      var b1e = bytes[i++] & 0xff;
      var b2e = bytes[i++] & 0xff;
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1e & 0x3f) << 6) | (b2e & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < len) {
      var b1f = bytes[i++] & 0xff;
      var b2f = bytes[i++] & 0xff;
      var b3f = bytes[i++] & 0xff;
      var cp = (((b0 & 0x07) << 18) | ((b1f & 0x3f) << 12) | ((b2f & 0x3f) << 6) | (b3f & 0x3f)) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >>> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

function hexToBytes(hex) {
  var clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
  var out = [];
  for (var i = 0; i + 1 < clean.length; i += 2) {
    out.push(parseInt(clean.slice(i, i + 2), 16) & 0xff);
  }
  return out;
}

function base64ToBytes(str) {
  var clean = String(str || '').replace(/[^A-Za-z0-9+/=]/g, '');
  if (!clean) return [];
  var atobFn = (typeof globalThis !== 'undefined' && typeof globalThis.atob === 'function')
    ? globalThis.atob
    : (typeof atob === 'function' ? atob : null);
  if (atobFn) {
    var bin = atobFn(clean);
    var res = new Array(bin.length);
    for (var k = 0; k < bin.length; k++) {
      res[k] = bin.charCodeAt(k) & 0xff;
    }
    return res;
  }
  var pad = clean.length % 4;
  if (pad === 2) clean += '==';
  else if (pad === 3) clean += '=';
  var out = [];
  for (var i = 0; i < clean.length; i += 4) {
    var c0 = B64_LOOKUP[clean.charAt(i)] || 0;
    var c1 = B64_LOOKUP[clean.charAt(i + 1)] || 0;
    var ch2 = clean.charAt(i + 2);
    var ch3 = clean.charAt(i + 3);
    var c2 = ch2 === '=' ? 0 : (B64_LOOKUP[ch2] || 0);
    var c3 = ch3 === '=' ? 0 : (B64_LOOKUP[ch3] || 0);
    var n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out.push((n >>> 16) & 0xff);
    if (ch2 !== '=') out.push((n >>> 8) & 0xff);
    if (ch3 !== '=') out.push(n & 0xff);
  }
  return out;
}

var MD5_K = [
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee,
  0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be,
  0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa,
  0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed,
  0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c,
  0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05,
  0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039,
  0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1,
  0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391
];

var MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
];

function md5Bytes(inputBytes) {
  var origLen = inputBytes.length;
  var msg = inputBytes.slice();
  msg.push(0x80);
  while (msg.length % 64 !== 56) {
    msg.push(0);
  }
  var bitLow = (origLen * 8) >>> 0;
  var bitHigh = Math.floor(origLen / 0x20000000) >>> 0;
  msg.push(bitLow & 0xff, (bitLow >>> 8) & 0xff, (bitLow >>> 16) & 0xff, (bitLow >>> 24) & 0xff);
  msg.push(bitHigh & 0xff, (bitHigh >>> 8) & 0xff, (bitHigh >>> 16) & 0xff, (bitHigh >>> 24) & 0xff);

  var a0 = 0x67452301;
  var b0 = 0xefcdab89;
  var c0 = 0x98badcfe;
  var d0 = 0x10325476;
  var M = new Array(16);

  for (var offset = 0; offset < msg.length; offset += 64) {
    for (var j = 0; j < 16; j++) {
      var p = offset + j * 4;
      M[j] = (msg[p] | (msg[p + 1] << 8) | (msg[p + 2] << 16) | (msg[p + 3] << 24)) | 0;
    }
    var A = a0;
    var B = b0;
    var C = c0;
    var D = d0;
    for (var i = 0; i < 64; i++) {
      var F, g;
      if (i < 16) {
        F = (B & C) | ((~B) & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | ((~D) & C);
        g = (5 * i + 1) & 15;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) & 15;
      } else {
        F = C ^ (B | (~D));
        g = (7 * i) & 15;
      }
      var tmp = (A + F + MD5_K[i] + M[g]) | 0;
      var s = MD5_S[i];
      var rot = ((tmp << s) | (tmp >>> (32 - s))) | 0;
      A = D;
      D = C;
      C = B;
      B = (B + rot) | 0;
    }
    a0 = (a0 + A) | 0;
    b0 = (b0 + B) | 0;
    c0 = (c0 + C) | 0;
    d0 = (d0 + D) | 0;
  }

  return [
    a0 & 0xff, (a0 >>> 8) & 0xff, (a0 >>> 16) & 0xff, (a0 >>> 24) & 0xff,
    b0 & 0xff, (b0 >>> 8) & 0xff, (b0 >>> 16) & 0xff, (b0 >>> 24) & 0xff,
    c0 & 0xff, (c0 >>> 8) & 0xff, (c0 >>> 16) & 0xff, (c0 >>> 24) & 0xff,
    d0 & 0xff, (d0 >>> 8) & 0xff, (d0 >>> 16) & 0xff, (d0 >>> 24) & 0xff
  ];
}

function evpBytesToKey(passwordBytes, saltBytes, keyLen, ivLen) {
  var total = keyLen + ivLen;
  var derived = [];
  var prev = [];
  var salt = saltBytes || [];
  while (derived.length < total) {
    var blockInput = prev.concat(passwordBytes, salt);
    prev = md5Bytes(blockInput);
    for (var i = 0; i < prev.length; i++) {
      derived.push(prev[i]);
    }
  }
  return {
    key: derived.slice(0, keyLen),
    iv: derived.slice(keyLen, keyLen + ivLen)
  };
}

var AES_SBOX = [
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16
];

var AES_INV_SBOX = (function () {
  var inv = new Array(256);
  for (var i = 0; i < 256; i++) {
    inv[AES_SBOX[i]] = i;
  }
  return inv;
})();

var AES_RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function aesSubWord(w) {
  return (
    (AES_SBOX[(w >>> 24) & 0xff] << 24) |
    (AES_SBOX[(w >>> 16) & 0xff] << 16) |
    (AES_SBOX[(w >>> 8) & 0xff] << 8) |
    AES_SBOX[w & 0xff]
  ) >>> 0;
}

function aesExpandKey256(keyBytes) {
  var w = new Array(60);
  for (var i = 0; i < 8; i++) {
    w[i] = (
      (keyBytes[4 * i] << 24) |
      (keyBytes[4 * i + 1] << 16) |
      (keyBytes[4 * i + 2] << 8) |
      keyBytes[4 * i + 3]
    ) >>> 0;
  }
  for (var j = 8; j < 60; j++) {
    var temp = w[j - 1];
    if (j % 8 === 0) {
      var rot = ((temp << 8) | (temp >>> 24)) >>> 0;
      temp = (aesSubWord(rot) ^ (AES_RCON[j / 8] << 24)) >>> 0;
    } else if (j % 8 === 4) {
      temp = aesSubWord(temp);
    }
    w[j] = (w[j - 8] ^ temp) >>> 0;
  }
  return w;
}

function aesAddRoundKey(state, w, offset) {
  for (var c = 0; c < 4; c++) {
    var word = w[offset + c];
    var idx = c * 4;
    state[idx] ^= (word >>> 24) & 0xff;
    state[idx + 1] ^= (word >>> 16) & 0xff;
    state[idx + 2] ^= (word >>> 8) & 0xff;
    state[idx + 3] ^= word & 0xff;
  }
}

function aesInvShiftRows(s) {
  var t = s[13];
  s[13] = s[9];
  s[9] = s[5];
  s[5] = s[1];
  s[1] = t;

  t = s[2];
  s[2] = s[10];
  s[10] = t;
  t = s[6];
  s[6] = s[14];
  s[14] = t;

  t = s[3];
  s[3] = s[7];
  s[7] = s[11];
  s[11] = s[15];
  s[15] = t;
}

function aesInvSubBytes(s) {
  for (var i = 0; i < 16; i++) {
    s[i] = AES_INV_SBOX[s[i]];
  }
}

function gfMul(a, b) {
  var p = 0;
  var x = a & 0xff;
  var y = b & 0xff;
  for (var i = 0; i < 8; i++) {
    if (y & 1) p ^= x;
    var hi = x & 0x80;
    x = (x << 1) & 0xff;
    if (hi) x ^= 0x1b;
    y >>>= 1;
  }
  return p;
}

function aesInvMixColumns(s) {
  for (var c = 0; c < 4; c++) {
    var i = c * 4;
    var a0 = s[i];
    var a1 = s[i + 1];
    var a2 = s[i + 2];
    var a3 = s[i + 3];
    s[i] = gfMul(a0, 14) ^ gfMul(a1, 11) ^ gfMul(a2, 13) ^ gfMul(a3, 9);
    s[i + 1] = gfMul(a0, 9) ^ gfMul(a1, 14) ^ gfMul(a2, 11) ^ gfMul(a3, 13);
    s[i + 2] = gfMul(a0, 13) ^ gfMul(a1, 9) ^ gfMul(a2, 14) ^ gfMul(a3, 11);
    s[i + 3] = gfMul(a0, 11) ^ gfMul(a1, 13) ^ gfMul(a2, 9) ^ gfMul(a3, 14);
  }
}

function aes256DecryptBlock(block, roundWords) {
  var state = block.slice();
  aesAddRoundKey(state, roundWords, 14 * 4);
  for (var round = 13; round >= 1; round--) {
    aesInvShiftRows(state);
    aesInvSubBytes(state);
    aesAddRoundKey(state, roundWords, round * 4);
    aesInvMixColumns(state);
  }
  aesInvShiftRows(state);
  aesInvSubBytes(state);
  aesAddRoundKey(state, roundWords, 0);
  return state;
}

function aes256CbcDecrypt(cipherBytes, keyBytes, ivBytes) {
  if (!cipherBytes || cipherBytes.length === 0 || cipherBytes.length % 16 !== 0) {
    throw new Error('Invalid AES-256-CBC ciphertext length');
  }
  if (!keyBytes || keyBytes.length !== 32) {
    throw new Error('Invalid AES-256 key length');
  }
  if (!ivBytes || ivBytes.length !== 16) {
    throw new Error('Invalid AES-256 IV length');
  }
  var roundWords = aesExpandKey256(keyBytes);
  var out = new Array(cipherBytes.length);
  var prev = ivBytes;
  for (var offset = 0; offset < cipherBytes.length; offset += 16) {
    var block = cipherBytes.slice(offset, offset + 16);
    var dec = aes256DecryptBlock(block, roundWords);
    for (var j = 0; j < 16; j++) {
      out[offset + j] = dec[j] ^ prev[j];
    }
    prev = block;
  }
  var pad = out[out.length - 1];
  if (pad < 1 || pad > 16 || pad > out.length) {
    throw new Error('Invalid PKCS#7 padding');
  }
  for (var k = out.length - pad; k < out.length; k++) {
    if (out[k] !== pad) {
      throw new Error('Corrupt PKCS#7 padding');
    }
  }
  return out.slice(0, out.length - pad);
}

function decryptHotstreamConfig(videoId, settingsValue) {
  var settings = typeof settingsValue === 'string' ? JSON.parse(settingsValue) : settingsValue;
  if (!settings || !settings.ct) {
    throw new Error('Missing Hotstream ciphertext');
  }
  var passwordBytes = utf8Encode(String(videoId || ''));
  var saltBytes = settings.s ? hexToBytes(settings.s) : [];
  var derived = evpBytesToKey(passwordBytes, saltBytes, 32, 16);
  var ivBytes = settings.iv ? hexToBytes(settings.iv) : derived.iv;
  if (ivBytes.length !== 16) ivBytes = derived.iv;
  var cipherBytes = base64ToBytes(settings.ct);
  var plainBytes = aes256CbcDecrypt(cipherBytes, derived.key, ivBytes);
  return JSON.parse(utf8Decode(plainBytes));
}

// --- HTML Parsing Helpers ---

function isLikelySeriesText(title, slug) {
  var combined = String(title || '') + ' ' + String(slug || '');
  return /(?:\d+\s*\.?\s*sezon|\bsezon\b|\bdizisi\b|(?:^|[\s-])dizi(?=$|[\s-])|-sezon(?:-|$)|\b\d+\s*\.?\s*b[oö]l[uü]m\b)/i.test(combined);
}

function dedupeCards(cards) {
  var seen = {};
  var out = [];
  for (var i = 0; i < cards.length; i++) {
    var c = cards[i];
    if (!c || !c.id || seen[c.id]) continue;
    seen[c.id] = true;
    out.push(c);
  }
  return out;
}

function parseCardBlock(chunk, forcedType) {
  var hrefMatch = /<a[^>]+href=["']([^"']*\/filmlers\/[^"']+)["']/i.exec(chunk);
  if (!hrefMatch || !hrefMatch[1]) return null;
  var slug = extractSlug(hrefMatch[1]);
  if (!slug) return null;

  var title = '';
  var titleMatch = /<div[^>]*class=["'][^"']*film-ismi[^"']*["'][^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/i.exec(chunk);
  if (titleMatch && titleMatch[1]) {
    title = cleanText(titleMatch[1]);
  }
  if (!title) {
    var altMatch = /<img[^>]+alt=["']([^"']+)["']/i.exec(chunk);
    if (altMatch && altMatch[1]) title = decodeHtmlEntities(altMatch[1]).trim();
  }
  if (!title) return null;

  var posterUrl = null;
  var posterSection = chunk;
  var posterIdx = chunk.indexOf('class="poster"');
  if (posterIdx < 0) posterIdx = chunk.indexOf("class='poster'");
  if (posterIdx >= 0) posterSection = chunk.slice(posterIdx, posterIdx + 800);
  var dataSrcMatch = /<img[^>]+data-src=["']([^"']+)["']/i.exec(posterSection);
  var srcMatch = /<img[^>]+src=["']([^"']+)["']/i.exec(posterSection);
  var rawPoster = (dataSrcMatch && dataSrcMatch[1]) || (srcMatch && srcMatch[1]) || '';
  if (rawPoster) posterUrl = absoluteUrl(rawPoster);

  var year = null;
  var yearMatch = /<div[^>]*class=["'][^"']*film-yil[^"']*["'][^>]*>[\s\S]*?((?:19|20)\d{2})/i.exec(chunk);
  if (yearMatch && yearMatch[1]) {
    year = Number(yearMatch[1]);
  } else {
    var titleYearMatch = /\(((?:19|20)\d{2})\)|\b((?:19|20)\d{2})\s*$/.exec(title);
    if (titleYearMatch) year = Number(titleYearMatch[1] || titleYearMatch[2]);
  }

  var rating = null;
  var ratingMatch = /<div[^>]*class=["'][^"']*bolum-ust[^"']*["'][^>]*>[\s\S]*?(\d+(?:[.,]\d+)?)/i.exec(chunk);
  if (ratingMatch && ratingMatch[1]) {
    rating = ratingOf(ratingMatch[1]);
  }

  var cardType = forcedType || (isLikelySeriesText(title, slug) ? 'TV' : 'MOVIE');

  return {
    id: slug,
    sourceId: manifest.id,
    type: cardType,
    title: title,
    year: year,
    posterUrl: posterUrl,
    rating: rating
  };
}

function parseCardsInHtml(htmlSlice, forcedType) {
  if (!htmlSlice) return [];
  var parts = htmlSlice.split(/<div[^>]*class=["'][^"']*\blistmovie\b[^"']*["'][^>]*>/i);
  var out = [];
  for (var i = 1; i < parts.length; i++) {
    var card = parseCardBlock(parts[i], forcedType);
    if (card) out.push(card);
  }
  return dedupeCards(out);
}

function sliceListehizala(html) {
  var startIdx = html.indexOf('id="listehizala"');
  if (startIdx < 0) startIdx = html.indexOf("id='listehizala'");
  if (startIdx < 0) return '';
  var rest = html.slice(startIdx);
  var endIdx = -1;
  var markers = ['<div class="sayfalama"', "<div class='sayfalama'", 'id="contentx"', "id='contentx'"];
  for (var i = 0; i < markers.length; i++) {
    var idx = rest.indexOf(markers[i]);
    if (idx >= 0 && (endIdx < 0 || idx < endIdx)) {
      endIdx = idx;
    }
  }
  return endIdx >= 0 ? rest.slice(0, endIdx) : rest;
}

function detectHasNextPage(html, page) {
  var sayIdx = html.indexOf('class="sayfalama"');
  if (sayIdx < 0) sayIdx = html.indexOf("class='sayfalama'");
  if (sayIdx < 0) return false;
  var after = html.slice(sayIdx);
  var closeIdx = after.indexOf('</div>');
  var block = closeIdx >= 0 ? after.slice(0, closeIdx) : after.slice(0, 1500);
  if (block.indexOf('/page/' + (page + 1) + '/') >= 0) return true;
  if (/&raquo;|»/.test(block)) return true;
  return false;
}

// --- Plugin API Methods ---

function getHome() {
  var homeHtml = fetchText(manifest.baseUrl + '/');
  var diziHtml = fetchText(manifest.baseUrl + '/kategori/dizi/');

  var sections = [];

  var listStart = homeHtml.indexOf('id="listehizala"');
  if (listStart < 0) listStart = homeHtml.indexOf("id='listehizala'");
  if (listStart > 0) {
    var beforeList = homeHtml.slice(0, listStart);
    var featured = parseCardsInHtml(beforeList, null).slice(0, 15);
    if (featured.length > 0) {
      sections.push({
        title: 'Öne Çıkanlar',
        items: featured
      });
    }
  }

  var homeListHtml = sliceListehizala(homeHtml);
  var allHomeCards = parseCardsInHtml(homeListHtml, 'MOVIE');
  var recentMovies = allHomeCards.filter(function (c) {
    return !isLikelySeriesText(c.title, c.id);
  }).slice(0, 24);
  if (recentMovies.length === 0) {
    recentMovies = allHomeCards.slice(0, 24);
  }
  if (recentMovies.length > 0) {
    sections.push({
      title: 'Son Eklenen Filmler',
      items: recentMovies
    });
  }

  var diziListHtml = sliceListehizala(diziHtml);
  var seriesItems = parseCardsInHtml(diziListHtml, 'TV').slice(0, 24);
  if (seriesItems.length > 0) {
    sections.push({
      title: 'Diziler',
      items: seriesItems
    });
  }

  return sections;
}

function browse(type, page, filterJson) {
  page = Math.max(1, Number(page) || 1);
  var filter = {};
  if (typeof filterJson === 'string' && filterJson.trim()) {
    try {
      filter = JSON.parse(filterJson) || {};
    } catch (_) {
      filter = {};
    }
  } else if (filterJson && typeof filterJson === 'object') {
    filter = filterJson;
  }

  var presetId = filter.presetId ? String(filter.presetId) : '';
  var basePath = type === 'TV' ? '/kategori/dizi/' : '/';

  if (filter.year) {
    basePath = '/yil/' + encodeURIComponent(String(filter.year).trim()) + '/';
  } else if (filter.genre) {
    var genreSlug = slugifyGenre(filter.genre);
    if (genreSlug) {
      basePath = '/kategori/' + genreSlug + '/';
    }
  } else if (presetId === 'imdb') {
    basePath = '/imdb-en-iyiler/';
  } else if (presetId === 'dub') {
    basePath = '/turkce-dublaj-filmler/';
  } else if (presetId === 'sub') {
    basePath = '/turkce-altyazili-filmler/';
  } else if (presetId === 'yerli') {
    basePath = '/yerli-filmler/';
  } else if (presetId === 'series') {
    basePath = '/kategori/dizi/';
  }

  var url = manifest.baseUrl + basePath + (page > 1 ? 'page/' + page + '/' : '');
  var html = fetchText(url);
  var forcedType = (type === 'TV' || presetId === 'series') ? 'TV' : 'MOVIE';
  var items = parseCardsInHtml(sliceListehizala(html), forcedType);

  return {
    items: items,
    page: page,
    hasNextPage: detectHasNextPage(html, page)
  };
}

function search(query, page) {
  page = Math.max(1, Number(page) || 1);
  var term = String(query || '').trim();
  if (!term) {
    return { items: [], page: page, hasNextPage: false };
  }

  var enc = encodeURIComponent(term);
  var url = page > 1
    ? manifest.baseUrl + '/page/' + page + '/?s=' + enc
    : manifest.baseUrl + '/?s=' + enc;

  var html = fetchText(url);
  var listHtml = sliceListehizala(html);
  var items = parseCardsInHtml(listHtml, null);

  return {
    items: items,
    page: page,
    hasNextPage: items.length > 0 && detectHasNextPage(html, page)
  };
}

function parseSourcesParts(html, slug) {
  var baseUrl = manifest.baseUrl + '/filmlers/' + slug + '/';
  var parts = [];
  var srcIdx = html.indexOf('filmplus_sources');
  if (srcIdx < 0) {
    return [{ partNumber: 1, label: 'Kaynak 1', url: baseUrl }];
  }

  var tail = html.slice(srcIdx);
  var endMarkers = ['<style', 'class="butonlar"', "class='butonlar'", 'class="filmalani"', "class='filmalani'"];
  var endIdx = 4000;
  for (var i = 0; i < endMarkers.length; i++) {
    var mIdx = tail.indexOf(endMarkers[i]);
    if (mIdx >= 0 && mIdx < endIdx) endIdx = mIdx;
  }
  var block = tail.slice(0, endIdx);

  var currentMatch = /<span[^>]*class=["'][^"']*current_dil[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(block);
  var firstLabel = currentMatch && currentMatch[1] ? cleanText(currentMatch[1]) : 'Kaynak 1';
  parts.push({
    partNumber: 1,
    label: firstLabel || 'Kaynak 1',
    url: baseUrl
  });

  var linkRe = /<a\b([^>]+)>([\s\S]*?)<\/a>/gi;
  var m;
  var nextNum = 2;
  while ((m = linkRe.exec(block)) !== null) {
    var attrs = m[1] || '';
    if (!/post-page-numbers/i.test(attrs)) continue;
    var hrefM = /href=["']([^"']+)["']/i.exec(attrs);
    if (!hrefM || !hrefM[1]) continue;
    var partUrl = absoluteUrl(hrefM[1]);
    if (!partUrl) continue;
    var numM = /\/(\d+)\/?$/.exec(partUrl);
    var partNum = numM ? Number(numM[1]) : nextNum;
    nextNum = Math.max(nextNum + 1, partNum + 1);
    var label = cleanText(m[2]) || ('Kaynak ' + partNum);
    parts.push({
      partNumber: partNum,
      label: label,
      url: partUrl
    });
  }

  return parts;
}

function loadPageDetails(id, hintType) {
  var slug = extractSlug(id);
  if (!slug) throw new Error('Missing media slug');
  if (detailsCache[slug]) return detailsCache[slug];

  var pageUrl = manifest.baseUrl + '/filmlers/' + slug + '/';
  var html = fetchText(pageUrl);

  var title = '';
  var h1Match = /<h1[^>]*class=["'][^"']*title-border[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (h1Match && h1Match[1]) title = cleanText(h1Match[1]);
  if (!title) {
    var h1Fallback = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (h1Fallback && h1Fallback[1]) title = cleanText(h1Fallback[1]);
  }
  if (!title) throw new Error('Media details missing title for ' + slug);

  var altTitles = [];
  var altMatch = /<div[^>]*class=["'][^"']*bolum-ismi[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(html);
  if (altMatch && altMatch[1]) {
    var altText = cleanText(altMatch[1]);
    if (altText && altText !== title) altTitles.push(altText);
  }

  var posterUrl = null;
  var afisIdx = html.indexOf('class="film-afis"');
  if (afisIdx < 0) afisIdx = html.indexOf("class='film-afis'");
  if (afisIdx >= 0) {
    var afisSlice = html.slice(afisIdx, afisIdx + 900);
    var imgMatch = /<img[^>]+(?:src|data-src)=["']([^"']+)["']/i.exec(afisSlice);
    if (imgMatch && imgMatch[1]) posterUrl = absoluteUrl(imgMatch[1]);
  }

  var backdropUrl = null;
  var galMatch = /<div[^>]*class=["'][^"']*gallery-item[^"']*["'][^>]*>\s*<a[^>]+href=["']([^"']+)["']/i.exec(html);
  if (galMatch && galMatch[1]) {
    backdropUrl = absoluteUrl(galMatch[1]);
  }
  if (!backdropUrl) backdropUrl = posterUrl;

  var description = null;
  var descMatch = /<div[^>]*id=["']film-aciklama["'][^>]*>([\s\S]*?)<\/div>/i.exec(html);
  if (descMatch && descMatch[1]) {
    var descText = cleanText(descMatch[1]);
    if (descText) description = descText;
  }

  var genres = [];
  var rating = null;
  var listElIdx = html.indexOf('id="listelements"');
  if (listElIdx < 0) listElIdx = html.indexOf("id='listelements'");
  if (listElIdx >= 0) {
    var listElEnd = html.indexOf('film-aciklama', listElIdx);
    var listElBlock = html.slice(listElIdx, listElEnd > listElIdx ? listElEnd : listElIdx + 1500);
    var imdbMatch = /IMDb:\s*(\d+(?:[.,]\d+)?)/i.exec(listElBlock);
    if (imdbMatch && imdbMatch[1]) rating = ratingOf(imdbMatch[1]);

    var genreRe = /<a[^>]*>([\s\S]*?)<\/a>/gi;
    var gm;
    while ((gm = genreRe.exec(listElBlock)) !== null) {
      var gText = cleanText(gm[1]);
      if (gText && genres.indexOf(gText) < 0) genres.push(gText);
    }
  }
  if (rating === null) {
    var globalImdb = /IMDb:\s*(\d+(?:[.,]\d+)?)/i.exec(html);
    if (globalImdb && globalImdb[1]) rating = ratingOf(globalImdb[1]);
  }

  var year = null;
  var yearItemMatch = /Yap[ıi]m\s*Y[ıi]l[ıi]\s*:\s*<\/span>[\s\S]{0,120}?((?:19|20)\d{2})/i.exec(html);
  if (yearItemMatch && yearItemMatch[1]) {
    year = Number(yearItemMatch[1]);
  } else {
    year = yearOf(title);
  }

  var cast = [];
  var castMatch = /Oyuncular\s*:\s*<\/span>([\s\S]*?)<\/div>/i.exec(html);
  if (castMatch && castMatch[1]) {
    var castRe = /<a[^>]*>([\s\S]*?)<\/a>/gi;
    var cm;
    while ((cm = castRe.exec(castMatch[1])) !== null) {
      var actor = cleanText(cm[1]);
      if (actor && cast.indexOf(actor) < 0) cast.push(actor);
    }
  }

  var parts = parseSourcesParts(html, slug);
  var hasDiziGenre = genres.some(function (g) {
    return /^dizi$/i.test(g.trim());
  });
  var hasEpisodePart = parts.some(function (p) {
    return /\b\d+\s*\.?\s*b[oö]l[uü]m\b/i.test(p.label);
  });
  var hasBaslikEpisode = /<!--\s*baslik:[^>]*\b\d+\s*\.?\s*b[oö]l[uü]m/i.test(html);
  var hasSeriesTitleOrSlug = isLikelySeriesText(title, slug);

  var isSeries = hasDiziGenre || hasEpisodePart || hasBaslikEpisode || hasSeriesTitleOrSlug || hintType === 'TV';
  var resolvedType = isSeries ? 'TV' : 'MOVIE';

  var seasonNumber = 1;
  var seasonMatch = /(\d+)\s*\.?\s*sezon\b|-(\d+)-sezon\b/i.exec(title + ' ' + slug);
  if (seasonMatch) {
    var parsedSeason = Number(seasonMatch[1] || seasonMatch[2]);
    if (Number.isFinite(parsedSeason) && parsedSeason > 0) seasonNumber = parsedSeason;
  }

  var seasons = resolvedType === 'TV'
    ? [
        {
          seasonNumber: seasonNumber,
          name: seasonNumber + '. Sezon',
          episodeCount: parts.length,
          episodes: []
        }
      ]
    : [];

  var entry = {
    slug: slug,
    part1Html: html,
    parts: parts,
    seasonNumber: seasonNumber,
    details: {
      id: slug,
      sourceId: manifest.id,
      type: resolvedType,
      title: title,
      altTitles: altTitles,
      description: description,
      posterUrl: posterUrl,
      backdropUrl: backdropUrl,
      year: year,
      rating: rating,
      genres: genres,
      cast: cast,
      runtimeMinutes: null,
      seasons: seasons
    }
  };

  detailsCache[slug] = entry;
  return entry;
}

function getDetails(id, type) {
  return loadPageDetails(id, type).details;
}

function getEpisodes(id, season) {
  var entry = loadPageDetails(id, 'TV');
  var seasonNum = (Number(season) > 0 && Number(season) === entry.seasonNumber)
    ? Number(season)
    : (entry.seasonNumber || 1);
  var parts = entry.parts || [];
  var posterUrl = entry.details.posterUrl || null;

  var episodes = [];
  for (var i = 0; i < parts.length; i++) {
    var part = parts[i];
    episodes.push({
      id: String(part.partNumber),
      seasonNumber: seasonNum,
      episodeNumber: i + 1,
      title: part.label || ((i + 1) + '. Bölüm'),
      overview: null,
      thumbnailUrl: posterUrl,
      runtimeMinutes: null,
      isReleased: true
    });
  }
  return episodes;
}

function extractVideoContainerIframe(html) {
  var vcMatch = /<div[^>]*class=["'][^"']*video-container[^"']*["'][^>]*>/i.exec(html);
  if (!vcMatch) return null;
  var after = html.slice(vcMatch.index);
  var endIdx = after.indexOf('</div>');
  if (endIdx < 0) endIdx = after.indexOf('id="alt"');
  var containerHtml = endIdx >= 0 ? after.slice(0, endIdx) : after.slice(0, 1500);
  var iframeMatch = /<iframe[^>]+src=["']([^"']+)["']/i.exec(containerHtml);
  if (!iframeMatch || !iframeMatch[1]) return null;
  return absoluteUrl(iframeMatch[1], manifest.baseUrl);
}

function extractBePlayerConfig(embedHtml) {
  var idIdx = embedHtml.indexOf('be-player-config');
  var searchSlice = idIdx >= 0 ? embedHtml.slice(idIdx, idIdx + 12000) : embedHtml;
  var attrMatch = /data-config=(?:"([^"]+)"|'([^']+)')/i.exec(searchSlice);
  if (!attrMatch) {
    throw new Error('Missing be-player-config data-config attribute');
  }
  var rawAttr = attrMatch[1] || attrMatch[2] || '';
  var decodedAttr = decodeHtmlEntities(rawAttr);
  var cfg = JSON.parse(decodedAttr);
  if (!cfg || !cfg.videoId || !cfg.settings) {
    throw new Error('Incomplete be-player-config payload');
  }
  return cfg;
}

function getOrigin(url, fallback) {
  var m = /^(https?:\/\/[^\/?#]+)/i.exec(String(url || ''));
  return m && m[1] ? m[1] : (fallback || HOTSTREAM_BASE);
}

function inferAudioLang(label) {
  var s = String(label || '');
  if (/dublaj|yerli/i.test(s) && !/altyaz/i.test(s)) return 'tr';
  return null;
}

function mapHotstreamSubtitles(rawTracks, embedOrigin) {
  var origin = embedOrigin || HOTSTREAM_BASE;
  var list = rawTracks;
  if (typeof list === 'string' && list.trim()) {
    try {
      list = JSON.parse(list);
    } catch (_) {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  var out = [];
  var seen = {};
  for (var i = 0; i < list.length; i++) {
    var t = list[i];
    if (!t || typeof t !== 'object') continue;
    var rawUrl = t.file || t.url || t.src;
    var resolved = absoluteUrl(rawUrl, origin);
    if (!resolved || seen[resolved]) continue;
    seen[resolved] = true;
    var label = cleanText(String(t.label || t.display || t.language || t.lang || 'Türkçe'));
    var lang = String(t.language || t.lang || '');
    if (!lang) {
      if (/t[uü]rk/i.test(label)) lang = 'tr';
      else if (/eng|ing/i.test(label)) lang = 'en';
      else lang = 'tr';
    }
    var fmt = String(t.format || '').toUpperCase();
    if (fmt !== 'VTT' && fmt !== 'SRT') {
      fmt = /\.vtt(\?|$)/i.test(resolved) ? 'VTT' : 'SRT';
    }
    out.push({
      url: resolved,
      language: lang,
      label: label || lang,
      format: fmt,
      headers: {
        'Referer': origin + '/',
        'User-Agent': HDF_USER_AGENT
      },
      isExternal: true
    });
  }
  return out;
}

function resolvePartStreams(partHtml, partLabel, streams, subtitles, seenStreamUrls, seenSubUrls) {
  var embedUrl = extractVideoContainerIframe(partHtml);
  if (!embedUrl) return;

  var embedOrigin = getOrigin(embedUrl, HOTSTREAM_BASE);
  var streamHeaders = {
    'Referer': embedOrigin + '/',
    'Origin': embedOrigin,
    'Accept': '*/*',
    'User-Agent': HDF_USER_AGENT
  };

  var embedHtml = fetchText(embedUrl, HOTSTREAM_HEADERS);
  var cfg = extractBePlayerConfig(embedHtml);
  var decrypted = decryptHotstreamConfig(cfg.videoId, cfg.settings);

  var streamCandidates = [];
  if (decrypted.video_location) {
    streamCandidates.push({
      url: decrypted.video_location,
      quality: 'Auto'
    });
  }
  if (Array.isArray(decrypted.sources)) {
    for (var i = 0; i < decrypted.sources.length; i++) {
      var src = decrypted.sources[i];
      if (src && (src.file || src.url)) {
        streamCandidates.push({
          url: src.file || src.url,
          quality: src.label || src.quality || 'Auto'
        });
      }
    }
  }

  for (var j = 0; j < streamCandidates.length; j++) {
    var cand = streamCandidates[j];
    var streamUrl = absoluteUrl(cand.url, embedOrigin);
    if (!streamUrl || seenStreamUrls[streamUrl]) continue;
    seenStreamUrls[streamUrl] = true;
    var serverLabel = partLabel && !/^kaynak\s*1$/i.test(partLabel)
      ? 'Hotstream (' + partLabel + ')'
      : 'Hotstream';
    var audioLang = inferAudioLang(partLabel);
    var streamObj = {
      url: streamUrl,
      quality: cand.quality || 'Auto',
      format: /\.mp4(\?|$)/i.test(streamUrl) ? 'MP4' : 'HLS',
      serverName: serverLabel,
      headers: streamHeaders
    };
    if (audioLang) streamObj.audioLang = audioLang;
    streams.push(streamObj);
  }

  var subs = mapHotstreamSubtitles(decrypted.strSubtitles, embedOrigin);
  for (var k = 0; k < subs.length; k++) {
    if (!seenSubUrls[subs[k].url]) {
      seenSubUrls[subs[k].url] = true;
      subtitles.push(subs[k]);
    }
  }
}

function getStreams(mediaId, type, season, episode) {
  var entry = loadPageDetails(mediaId, type);
  var parts = entry.parts || [];
  var isTv = entry.details.type === 'TV' || type === 'TV';

  var targetParts = [];
  if (isTv) {
    var epNum = Math.max(1, Number(episode) || 1);
    var matched = null;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].partNumber === epNum || (i + 1) === epNum) {
        matched = parts[i];
        break;
      }
    }
    if (!matched && parts.length > 0) matched = parts[0];
    if (matched) targetParts.push(matched);
  } else {
    for (var j = 0; j < parts.length && targetParts.length < 3; j++) {
      var p = parts[j];
      if (j > 0 && /(fragman|trailer)/i.test(p.label)) continue;
      targetParts.push(p);
    }
  }

  var streams = [];
  var subtitles = [];
  var seenStreamUrls = {};
  var seenSubUrls = {};

  var lastErr = null;
  for (var k = 0; k < targetParts.length; k++) {
    var target = targetParts[k];
    try {
      var partHtml = target.partNumber === 1 ? entry.part1Html : fetchText(target.url);
      resolvePartStreams(partHtml, target.label, streams, subtitles, seenStreamUrls, seenSubUrls);
    } catch (err) {
      lastErr = err;
    }
  }

  if (streams.length === 0 && lastErr) {
    throw lastErr;
  }

  return {
    streams: streams,
    subtitles: subtitles
  };
}
