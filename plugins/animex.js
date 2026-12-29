var manifest = {
  "id": "animex",
  "name": "AnimeX",
  "baseUrl": "https://animex.one",
  "supportedTypes": [
    "ANIME"
  ],
  "languages": [
    "en",
    "ja"
  ],
  "version": "1.0.2",
  "browsePresets": [
    {
      "id": "trending",
      "label": "Trending",
      "labelKey": "browse.preset.trending",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": true
    },
    {
      "id": "popular",
      "label": "Popular",
      "labelKey": "browse.preset.popular",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    },
    {
      "id": "latest",
      "label": "Latest",
      "labelKey": "browse.preset.latest",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    },
    {
      "id": "top_rated",
      "label": "Top Rated",
      "labelKey": "browse.preset.topRated",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    },
    {
      "id": "airing",
      "label": "Airing",
      "labelKey": "browse.preset.airing",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    },
    {
      "id": "upcoming",
      "label": "Upcoming",
      "labelKey": "browse.preset.upcoming",
      "mediaTypes": [
        "ANIME"
      ],
      "isDefault": false
    }
  ]
};

var SITE_URL = 'https://animex.one';
var ANILIST_GRAPHQL_URL = 'https://graphql.anilist.co';
var FLIXCLOUD_BASE = 'https://flixcloud.cc';
var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var SITE_HEADERS_JSON = JSON.stringify({
  'Referer': SITE_URL + '/',
  'Origin': SITE_URL,
  'User-Agent': USER_AGENT
});

var FLIXCLOUD_HEADERS_JSON = JSON.stringify({
  'Referer': FLIXCLOUD_BASE + '/',
  'Origin': FLIXCLOUD_BASE,
  'User-Agent': USER_AGENT
});

var ANILIST_HEADERS_JSON = JSON.stringify({
  'Content-Type': 'application/json',
  'Accept': 'application/json'
});

var SITE_ORIGIN_COOLDOWN_MS = 5 * 60 * 1000;
var siteOriginDownUntil = 0;

function isSiteOriginCoolingDown() {
  return siteOriginDownUntil > 0 && Date.now() < siteOriginDownUntil;
}

function fetchSiteText(url) {
  if (isSiteOriginCoolingDown()) {
    throw new Error('AnimeX origin recently unreachable (cooldown active)');
  }
  try {
    var body = fetchText(url, SITE_HEADERS_JSON);
    siteOriginDownUntil = 0;
    return body;
  } catch (err) {
    siteOriginDownUntil = Date.now() + SITE_ORIGIN_COOLDOWN_MS;
    throw err;
  }
}

function fetchText(url, headersJson) {
  var body = httpGet(url, headersJson || SITE_HEADERS_JSON);
  if (typeof body !== 'string' || !body.trim()) {
    throw new Error('Empty or invalid HTTP response from ' + url);
  }
  return body;
}

function postJson(url, payload, headersJson) {
  var raw = httpPost(url, JSON.stringify(payload), headersJson || '{}');
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('Empty or invalid HTTP POST response from ' + url);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error('Invalid JSON from ' + url + ': ' + (err && err.message ? err.message : String(err)));
  }
}

function fetchJson(url, headersJson) {
  var raw = fetchText(url, headersJson);
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error('Invalid JSON from ' + url + ': ' + (err && err.message ? err.message : String(err)));
  }
}

// --- Pure-JS Encoding, SHA-256, HMAC-SHA256, PBKDF2-HMAC-SHA256, AES-256-CBC ---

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

function bytesToBase64(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i += 3) {
    var b0 = bytes[i] & 0xff;
    var has1 = i + 1 < bytes.length;
    var has2 = i + 2 < bytes.length;
    var b1 = has1 ? (bytes[i + 1] & 0xff) : 0;
    var b2 = has2 ? (bytes[i + 2] & 0xff) : 0;
    out += B64_CHARS.charAt(b0 >> 2);
    out += B64_CHARS.charAt(((b0 & 3) << 4) | (b1 >> 4));
    out += has1 ? B64_CHARS.charAt(((b1 & 15) << 2) | (b2 >> 6)) : '=';
    out += has2 ? B64_CHARS.charAt(b2 & 63) : '=';
  }
  return out;
}

function decodeB64OrHex(input) {
  var trimmed = String(input || '').trim();
  if (!trimmed) throw new Error('Empty base64/hex payload');
  var b64Clean = trimmed.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/]+=*$/.test(b64Clean) && b64Clean.length % 4 !== 1) {
    var pad = b64Clean.length % 4;
    if (pad === 2) b64Clean += '==';
    else if (pad === 3) b64Clean += '=';
    var out = [];
    for (var i = 0; i < b64Clean.length; i += 4) {
      var c0 = B64_LOOKUP[b64Clean.charAt(i)] || 0;
      var c1 = B64_LOOKUP[b64Clean.charAt(i + 1)] || 0;
      var ch2 = b64Clean.charAt(i + 2);
      var ch3 = b64Clean.charAt(i + 3);
      var c2 = ch2 === '=' ? 0 : (B64_LOOKUP[ch2] || 0);
      var c3 = ch3 === '=' ? 0 : (B64_LOOKUP[ch3] || 0);
      var n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
      out.push((n >>> 16) & 0xff);
      if (ch2 !== '=') out.push((n >>> 8) & 0xff);
      if (ch3 !== '=') out.push(n & 0xff);
    }
    return out;
  }
  if (trimmed.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(trimmed)) {
    var hexOut = [];
    for (var j = 0; j < trimmed.length; j += 2) {
      hexOut.push(parseInt(trimmed.slice(j, j + 2), 16) & 0xff);
    }
    return hexOut;
  }
  throw new Error('Invalid base64/hex payload');
}

var SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

function rotr32(x, n) {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(inputBytes) {
  var len = inputBytes.length;
  var msg = inputBytes.slice();
  msg.push(0x80);
  while (msg.length % 64 !== 56) {
    msg.push(0);
  }
  var bitLow = (len * 8) >>> 0;
  var bitHigh = Math.floor(len / 0x20000000) >>> 0;
  msg.push((bitHigh >>> 24) & 0xff, (bitHigh >>> 16) & 0xff, (bitHigh >>> 8) & 0xff, bitHigh & 0xff);
  msg.push((bitLow >>> 24) & 0xff, (bitLow >>> 16) & 0xff, (bitLow >>> 8) & 0xff, bitLow & 0xff);

  var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  var w = new Array(64);

  for (var offset = 0; offset < msg.length; offset += 64) {
    for (var i = 0; i < 16; i++) {
      var p = offset + i * 4;
      w[i] = ((msg[p] << 24) | (msg[p + 1] << 16) | (msg[p + 2] << 8) | msg[p + 3]) | 0;
    }
    for (var j = 16; j < 64; j++) {
      var s0 = rotr32(w[j - 15], 7) ^ rotr32(w[j - 15], 18) ^ (w[j - 15] >>> 3);
      var s1 = rotr32(w[j - 2], 17) ^ rotr32(w[j - 2], 19) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
    }

    var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (var k = 0; k < 64; k++) {
      var S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      var ch = (e & f) ^ ((~e) & g);
      var temp1 = (h + S1 + ch + SHA256_K[k] + w[k]) | 0;
      var S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      var maj = (a & b) ^ (a & c) ^ (b & c);
      var temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }

    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }

  var words = [h0, h1, h2, h3, h4, h5, h6, h7];
  var out = [];
  for (var m = 0; m < 8; m++) {
    var v = words[m];
    out.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  }
  return out;
}

function sha256Hex(str) {
  var digest = sha256Bytes(utf8Encode(str));
  var hex = '';
  for (var i = 0; i < digest.length; i++) {
    var h = digest[i].toString(16);
    hex += h.length < 2 ? '0' + h : h;
  }
  return hex;
}

function hmacSha256(keyBytes, msgBytes) {
  var k = keyBytes.length > 64 ? sha256Bytes(keyBytes) : keyBytes.slice();
  while (k.length < 64) k.push(0);
  var ipad = new Array(64);
  var opad = new Array(64);
  for (var i = 0; i < 64; i++) {
    ipad[i] = k[i] ^ 0x36;
    opad[i] = k[i] ^ 0x5c;
  }
  var inner = sha256Bytes(ipad.concat(msgBytes));
  return sha256Bytes(opad.concat(inner));
}

function pbkdf2HmacSha256(passwordBytes, saltBytes, iterations, keyLen) {
  var dk = [];
  var blockIndex = 1;
  while (dk.length < keyLen) {
    var saltBlock = saltBytes.concat([
      (blockIndex >>> 24) & 0xff,
      (blockIndex >>> 16) & 0xff,
      (blockIndex >>> 8) & 0xff,
      blockIndex & 0xff
    ]);
    var u = hmacSha256(passwordBytes, saltBlock);
    var t = u.slice();
    for (var c = 1; c < iterations; c++) {
      u = hmacSha256(passwordBytes, u);
      for (var i = 0; i < 32; i++) {
        t[i] ^= u[i];
      }
    }
    for (var j = 0; j < t.length && dk.length < keyLen; j++) {
      dk.push(t[j]);
    }
    blockIndex++;
  }
  return dk;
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
  for (var i = 0; i < 256; i++) inv[AES_SBOX[i]] = i;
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
    w[i] = ((keyBytes[4 * i] << 24) | (keyBytes[4 * i + 1] << 16) | (keyBytes[4 * i + 2] << 8) | keyBytes[4 * i + 3]) >>> 0;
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
  var t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
  t = s[2]; s[2] = s[10]; s[10] = t;
  t = s[6]; s[6] = s[14]; s[14] = t;
  t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
}

function aesInvSubBytes(s) {
  for (var i = 0; i < 16; i++) s[i] = AES_INV_SBOX[s[i]];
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
    var a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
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
  var roundWords = aesExpandKey256(keyBytes);
  var out = [];
  var prev = ivBytes.slice(0, 16);
  for (var offset = 0; offset < cipherBytes.length; offset += 16) {
    var block = cipherBytes.slice(offset, offset + 16);
    var dec = aes256DecryptBlock(block, roundWords);
    for (var i = 0; i < 16; i++) {
      out.push((dec[i] ^ prev[i]) & 0xff);
    }
    prev = block;
  }
  var padLen = out[out.length - 1];
  if (padLen < 1 || padLen > 16 || padLen > out.length) {
    throw new Error('Invalid PKCS7 padding');
  }
  for (var p = 0; p < padLen; p++) {
    if (out[out.length - 1 - p] !== padLen) {
      throw new Error('Invalid PKCS7 padding bytes');
    }
  }
  return out.slice(0, out.length - padLen);
}

// --- Pure-JS TinyWasmVm for FlixCloud (_s, _r, _c) ---

function readU32Leb(data, state) {
  var result = 0;
  var shift = 0;
  while (true) {
    if (state.pos >= data.length) throw new Error('Unexpected EOF in WASM LEB128');
    var b = data[state.pos++];
    result = (result | ((b & 0x7f) << shift)) >>> 0;
    if ((b & 0x80) === 0) return result;
    shift += 7;
    if (shift >= 35) throw new Error('WASM LEB128 overflow');
  }
}

function readI32Leb(data, state) {
  var result = 0;
  var shift = 0;
  var b = 0;
  while (true) {
    if (state.pos >= data.length) throw new Error('Unexpected EOF in WASM SLEB128');
    b = data[state.pos++];
    result = (result | ((b & 0x7f) << shift)) | 0;
    shift += 7;
    if ((b & 0x80) === 0) break;
    if (shift >= 35) throw new Error('WASM SLEB128 overflow');
  }
  if (shift < 32 && (b & 0x40) !== 0) {
    result = (result | (~0 << shift)) | 0;
  }
  return result;
}

function findMatchingEnd(code, start) {
  var depth = 1;
  var st = { pos: start };
  while (st.pos < code.length) {
    var op = code[st.pos];
    if (op === 0x02 || op === 0x03 || op === 0x04) {
      depth++;
      st.pos += 2;
    } else if (op === 0x0b) {
      depth--;
      st.pos++;
      if (depth === 0) return st.pos;
    } else if (op === 0x0c || op === 0x0d || op === 0x10 || (op >= 0x20 && op <= 0x24) || op === 0x41) {
      st.pos++;
      readU32Leb(code, st);
    } else if (op >= 0x28 && op <= 0x3a) {
      st.pos++;
      readU32Leb(code, st);
      readU32Leb(code, st);
    } else {
      st.pos++;
    }
  }
  return code.length;
}

function findIfTargets(code, start) {
  var depth = 1;
  var elsePc = -1;
  var st = { pos: start };
  while (st.pos < code.length) {
    var op = code[st.pos];
    if (op === 0x02 || op === 0x03 || op === 0x04) {
      depth++;
      st.pos += 2;
    } else if (op === 0x05 && depth === 1 && elsePc < 0) {
      st.pos++;
      elsePc = st.pos;
    } else if (op === 0x0b) {
      depth--;
      st.pos++;
      if (depth === 0) return { elsePc: elsePc, endPc: st.pos };
    } else if (op === 0x0c || op === 0x0d || op === 0x10 || (op >= 0x20 && op <= 0x24) || op === 0x41) {
      st.pos++;
      readU32Leb(code, st);
    } else if (op >= 0x28 && op <= 0x3a) {
      st.pos++;
      readU32Leb(code, st);
      readU32Leb(code, st);
    } else {
      st.pos++;
    }
  }
  return { elsePc: elsePc, endPc: code.length };
}

function createTinyWasmVm(wasmBytes) {
  if (!wasmBytes || wasmBytes.length < 8 ||
    wasmBytes[0] !== 0x00 || wasmBytes[1] !== 0x61 || wasmBytes[2] !== 0x73 || wasmBytes[3] !== 0x6d) {
    throw new Error('Invalid WASM magic header');
  }

  var pos = 8;
  var types = [];
  var funcTypes = [];
  var exports = {};
  var codes = [];
  var memory = new Array(65536);
  for (var m = 0; m < memory.length; m++) memory[m] = 0;
  var globals = [];

  while (pos < wasmBytes.length) {
    var secId = wasmBytes[pos++];
    var lenSt = { pos: pos };
    var secLen = readU32Leb(wasmBytes, lenSt);
    pos = lenSt.pos;
    var secEnd = Math.min(pos + secLen, wasmBytes.length);
    var s = { pos: pos };

    if (secId === 1) {
      var tCount = readU32Leb(wasmBytes, s);
      for (var ti = 0; ti < tCount; ti++) {
        var form = wasmBytes[s.pos++];
        if (form !== 0x60) throw new Error('Unsupported WASM type form');
        var np = readU32Leb(wasmBytes, s);
        var params = wasmBytes.slice(s.pos, s.pos + np);
        s.pos += np;
        var nr = readU32Leb(wasmBytes, s);
        var results = wasmBytes.slice(s.pos, s.pos + nr);
        s.pos += nr;
        types.push({ params: params, results: results });
      }
    } else if (secId === 3) {
      var fCount = readU32Leb(wasmBytes, s);
      for (var fi = 0; fi < fCount; fi++) {
        funcTypes.push(readU32Leb(wasmBytes, s));
      }
    } else if (secId === 5) {
      var mCount = readU32Leb(wasmBytes, s);
      if (mCount > 0) {
        var flags = wasmBytes[s.pos++];
        var minPages = readU32Leb(wasmBytes, s);
        if (flags & 1) readU32Leb(wasmBytes, s);
        var needed = Math.min(minPages * 65536, 1024 * 1024);
        while (memory.length < needed) memory.push(0);
      }
    } else if (secId === 6) {
      var gCount = readU32Leb(wasmBytes, s);
      for (var gi = 0; gi < gCount; gi++) {
        s.pos += 2;
        var initVal = 0;
        if (wasmBytes[s.pos] === 0x41) {
          s.pos++;
          initVal = readI32Leb(wasmBytes, s);
        }
        while (s.pos < secEnd && wasmBytes[s.pos] !== 0x0b) s.pos++;
        if (s.pos < secEnd) s.pos++;
        globals.push(initVal | 0);
      }
    } else if (secId === 7) {
      var eCount = readU32Leb(wasmBytes, s);
      for (var ei = 0; ei < eCount; ei++) {
        var nameLen = readU32Leb(wasmBytes, s);
        var eName = utf8Decode(wasmBytes.slice(s.pos, s.pos + nameLen));
        s.pos += nameLen;
        var kind = wasmBytes[s.pos++];
        var eIdx = readU32Leb(wasmBytes, s);
        if (kind === 0) exports[eName] = eIdx;
      }
    } else if (secId === 10) {
      var cCount = readU32Leb(wasmBytes, s);
      for (var ci = 0; ci < cCount; ci++) {
        var bodyLen = readU32Leb(wasmBytes, s);
        var bodyEnd = Math.min(s.pos + bodyLen, secEnd);
        var localDeclCount = readU32Leb(wasmBytes, s);
        var localDecls = [];
        for (var li = 0; li < localDeclCount; li++) {
          var lNum = readU32Leb(wasmBytes, s);
          s.pos++;
          localDecls.push(lNum);
        }
        codes.push({ localDecls: localDecls, expr: wasmBytes.slice(s.pos, bodyEnd) });
        s.pos = bodyEnd;
      }
    } else if (secId === 11) {
      var dCount = readU32Leb(wasmBytes, s);
      for (var di = 0; di < dCount; di++) {
        var mode = readU32Leb(wasmBytes, s);
        if (mode === 0) {
          var dOff = 0;
          if (wasmBytes[s.pos] === 0x41) {
            s.pos++;
            dOff = readI32Leb(wasmBytes, s) >>> 0;
          }
          while (s.pos < secEnd && wasmBytes[s.pos] !== 0x0b) s.pos++;
          if (s.pos < secEnd) s.pos++;
          var dataLen = readU32Leb(wasmBytes, s);
          if (dOff + dataLen > memory.length && dOff + dataLen <= 1024 * 1024) {
            while (memory.length < dOff + dataLen) memory.push(0);
          }
          for (var k = 0; k < dataLen && dOff + k < memory.length && s.pos + k < secEnd; k++) {
            memory[dOff + k] = wasmBytes[s.pos + k] & 0xff;
          }
          s.pos += dataLen;
        }
      }
    }
    pos = secEnd;
  }

  function execFunc(funcIdx, args, depth) {
    if (depth > 32) throw new Error('WASM call depth exceeded');
    var fn = codes[funcIdx];
    if (!fn) throw new Error('WASM function body missing');
    var locals = (args || []).map(function (v) { return v | 0; });
    for (var l = 0; l < fn.localDecls.length; l++) {
      for (var c = 0; c < fn.localDecls[l]; c++) locals.push(0);
    }

    var code = fn.expr;
    var stack = [];
    var st = { pos: 0 };
    var steps = 0;
    var blocks = [];

    while (st.pos < code.length) {
      if (++steps > 1000000) throw new Error('WASM step limit exceeded');
      var op = code[st.pos++];
      if (op === 0x00) throw new Error('WASM unreachable');
      if (op === 0x01) continue;
      if (op === 0x02 || op === 0x03) {
        st.pos++;
        blocks.push({ isLoop: op === 0x03, startPc: st.pos, endPc: findMatchingEnd(code, st.pos) });
      } else if (op === 0x04) {
        st.pos++;
        var cond = stack.pop() | 0;
        var tgt = findIfTargets(code, st.pos);
        if (cond !== 0) {
          blocks.push({ isLoop: false, startPc: st.pos, endPc: tgt.endPc });
        } else if (tgt.elsePc >= 0) {
          st.pos = tgt.elsePc;
          blocks.push({ isLoop: false, startPc: tgt.elsePc, endPc: tgt.endPc });
        } else {
          st.pos = tgt.endPc;
        }
      } else if (op === 0x05) {
        var blk = blocks.pop();
        if (blk) st.pos = blk.endPc;
      } else if (op === 0x0b) {
        if (blocks.length === 0) break;
        blocks.pop();
      } else if (op === 0x0c || op === 0x0d) {
        var label = readU32Leb(code, st);
        var doBr = op === 0x0c || ((stack.pop() | 0) !== 0);
        if (doBr) {
          var targetIdx = blocks.length - 1 - label;
          if (targetIdx < 0) break;
          var tb = blocks[targetIdx];
          if (tb.isLoop) {
            blocks.length = targetIdx + 1;
            st.pos = tb.startPc;
          } else {
            blocks.length = targetIdx;
            st.pos = tb.endPc;
          }
        }
      } else if (op === 0x0f) {
        break;
      } else if (op === 0x10) {
        var callTarget = readU32Leb(code, st);
        var tIdx = funcTypes[callTarget] || 0;
        var tp = types[tIdx] || { params: [], results: [] };
        var nParams = tp.params.length;
        var callArgs = nParams > 0 ? stack.splice(stack.length - nParams, nParams) : [];
        var callRes = execFunc(callTarget, callArgs, depth + 1);
        if (tp.results.length > 0) stack.push(callRes | 0);
      } else if (op === 0x1a) {
        stack.pop();
      } else if (op === 0x1b) {
        var sc = stack.pop() | 0;
        var sv2 = stack.pop() | 0;
        var sv1 = stack.pop() | 0;
        stack.push(sc !== 0 ? sv1 : sv2);
      } else if (op === 0x20) {
        stack.push(locals[readU32Leb(code, st)] | 0);
      } else if (op === 0x21) {
        locals[readU32Leb(code, st)] = stack.pop() | 0;
      } else if (op === 0x22) {
        locals[readU32Leb(code, st)] = stack[stack.length - 1] | 0;
      } else if (op === 0x23) {
        stack.push(globals[readU32Leb(code, st)] | 0);
      } else if (op === 0x24) {
        globals[readU32Leb(code, st)] = stack.pop() | 0;
      } else if (op >= 0x28 && op <= 0x2d) {
        readU32Leb(code, st);
        var lOff = readU32Leb(code, st);
        var lAddr = ((stack.pop() >>> 0) + lOff) >>> 0;
        var lVal = 0;
        if (op === 0x28 && lAddr + 4 <= memory.length) {
          lVal = (memory[lAddr] | (memory[lAddr + 1] << 8) | (memory[lAddr + 2] << 16) | (memory[lAddr + 3] << 24)) | 0;
        } else if (op === 0x2c && lAddr < memory.length) {
          lVal = (memory[lAddr] << 24) >> 24;
        } else if (op === 0x2d && lAddr < memory.length) {
          lVal = memory[lAddr] & 0xff;
        }
        stack.push(lVal);
      } else if (op === 0x36 || op === 0x3a) {
        readU32Leb(code, st);
        var sOff = readU32Leb(code, st);
        var sVal = stack.pop() | 0;
        var sAddr = ((stack.pop() >>> 0) + sOff) >>> 0;
        if (op === 0x36 && sAddr + 4 <= memory.length) {
          memory[sAddr] = sVal & 0xff;
          memory[sAddr + 1] = (sVal >>> 8) & 0xff;
          memory[sAddr + 2] = (sVal >>> 16) & 0xff;
          memory[sAddr + 3] = (sVal >>> 24) & 0xff;
        } else if (op === 0x3a && sAddr < memory.length) {
          memory[sAddr] = sVal & 0xff;
        }
      } else if (op === 0x41) {
        stack.push(readI32Leb(code, st));
      } else if (op === 0x45) {
        stack.push((stack.pop() | 0) === 0 ? 1 : 0);
      } else if (op >= 0x46 && op <= 0x4f) {
        var cb = stack.pop() | 0;
        var ca = stack.pop() | 0;
        var cres = false;
        if (op === 0x46) cres = ca === cb;
        else if (op === 0x47) cres = ca !== cb;
        else if (op === 0x48) cres = ca < cb;
        else if (op === 0x49) cres = (ca >>> 0) < (cb >>> 0);
        else if (op === 0x4a) cres = ca > cb;
        else if (op === 0x4b) cres = (ca >>> 0) > (cb >>> 0);
        else if (op === 0x4c) cres = ca <= cb;
        else if (op === 0x4d) cres = (ca >>> 0) <= (cb >>> 0);
        else if (op === 0x4e) cres = ca >= cb;
        else if (op === 0x4f) cres = (ca >>> 0) >= (cb >>> 0);
        stack.push(cres ? 1 : 0);
      } else if (op === 0x67) {
        stack.push(Math.clz32(stack.pop() >>> 0));
      } else if (op === 0x68) {
        var ctzA = stack.pop() >>> 0;
        if (ctzA === 0) stack.push(32);
        else {
          var tz = 0;
          while ((ctzA & 1) === 0) { tz++; ctzA >>>= 1; }
          stack.push(tz);
        }
      } else if (op === 0x69) {
        var popA = stack.pop() >>> 0;
        var pc = 0;
        while (popA !== 0) { popA &= popA - 1; pc++; }
        stack.push(pc);
      } else if (op >= 0x6a && op <= 0x78) {
        var b = stack.pop() | 0;
        var a = stack.pop() | 0;
        var res = 0;
        if (op === 0x6a) res = (a + b) | 0;
        else if (op === 0x6b) res = (a - b) | 0;
        else if (op === 0x6c) res = Math.imul(a, b) | 0;
        else if (op === 0x6d) res = b === 0 ? 0 : ((a / b) | 0);
        else if (op === 0x6e) res = (b >>> 0) === 0 ? 0 : (((a >>> 0) / (b >>> 0)) | 0);
        else if (op === 0x6f) res = b === 0 ? 0 : ((a % b) | 0);
        else if (op === 0x70) res = (b >>> 0) === 0 ? 0 : (((a >>> 0) % (b >>> 0)) | 0);
        else if (op === 0x71) res = a & b;
        else if (op === 0x72) res = a | b;
        else if (op === 0x73) res = a ^ b;
        else if (op === 0x74) res = a << (b & 31);
        else if (op === 0x75) res = a >> (b & 31);
        else if (op === 0x76) res = (a >>> (b & 31)) | 0;
        else if (op === 0x77) {
          var rl = b & 31;
          res = rl === 0 ? a : ((a << rl) | (a >>> (32 - rl))) | 0;
        } else if (op === 0x78) {
          var rr = b & 31;
          res = rr === 0 ? a : ((a >>> rr) | (a << (32 - rr))) | 0;
        }
        stack.push(res);
      } else {
        throw new Error('Unsupported WASM opcode 0x' + op.toString(16));
      }
    }
    return stack.length > 0 ? (stack[stack.length - 1] | 0) : 0;
  }

  return {
    exports: exports,
    writeBytes: function (offset, data) {
      if (offset + data.length > memory.length && offset + data.length <= 1024 * 1024) {
        while (memory.length < offset + data.length) memory.push(0);
      }
      for (var i = 0; i < data.length && offset + i < memory.length; i++) {
        memory[offset + i] = data[i] & 0xff;
      }
    },
    readBytes: function (offset, len) {
      var end = Math.min(offset + len, memory.length);
      return memory.slice(Math.min(offset, end), end);
    },
    call: function (exportName, args) {
      if (!Object.prototype.hasOwnProperty.call(exports, exportName)) {
        throw new Error("WASM export '" + exportName + "' not found");
      }
      return execFunc(exports[exportName], args || [], 0);
    }
  };
}

// --- SvelteKit devalue unflattener (merged + NDJSON) ---

function unflattenDevalue(pool, index, depth) {
  if (depth > 64 || index < 0 || index >= pool.length) return null;
  var val = pool[index];
  if (Array.isArray(val)) {
    if (typeof val[0] === 'string') {
      var tag = val[0];
      if (tag === 'Date' || tag === 'BigInt' || tag === 'URL' || tag === 'RegExp') {
        return val.length > 1 ? val[1] : null;
      }
      if (tag === 'Set') {
        var setOut = [];
        for (var si = 1; si < val.length; si++) {
          if (typeof val[si] === 'number') setOut.push(unflattenDevalue(pool, val[si], depth + 1));
        }
        return setOut;
      }
      if (tag === 'Map') {
        var mapOut = {};
        for (var mi = 1; mi + 1 < val.length; mi += 2) {
          if (typeof val[mi] === 'number' && typeof val[mi + 1] === 'number') {
            var kVal = unflattenDevalue(pool, val[mi], depth + 1);
            var vVal = unflattenDevalue(pool, val[mi + 1], depth + 1);
            if (typeof kVal === 'string') mapOut[kVal] = vVal;
          }
        }
        return mapOut;
      }
    }
    return val.map(function (elem) {
      return typeof elem === 'number' ? unflattenDevalue(pool, elem, depth + 1) : elem;
    });
  }
  if (val && typeof val === 'object') {
    var objOut = {};
    var keys = Object.keys(val);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var rv = val[k];
      objOut[k] = typeof rv === 'number' ? unflattenDevalue(pool, rv, depth + 1) : rv;
    }
    return objOut;
  }
  return val;
}

function decodeSveltekitMerged(rawJson) {
  var trimmed = String(rawJson || '').trim();
  if (!trimmed) return {};
  var lines = (trimmed.indexOf('\n') >= 0 && trimmed.indexOf('{\n') !== 0 && trimmed.indexOf('{\r\n') !== 0)
    ? trimmed.split('\n').map(function (l) { return l.trim(); }).filter(Boolean)
    : [trimmed];
  var merged = {};
  var hadNode = false;
  for (var i = 0; i < lines.length; i++) {
    var root;
    try { root = JSON.parse(lines[i]); } catch (_) { continue; }
    if (root && Array.isArray(root.nodes)) {
      for (var n = 0; n < root.nodes.length; n++) {
        var node = root.nodes[n];
        if (node && Array.isArray(node.data) && node.data.length > 0) {
          hadNode = true;
          var unflat = unflattenDevalue(node.data, 0, 0);
          if (unflat && typeof unflat === 'object' && !Array.isArray(unflat)) {
            Object.assign(merged, unflat);
          }
        }
      }
    } else if (root && Array.isArray(root.data) && root.data.length > 0) {
      hadNode = true;
      var unflatD = unflattenDevalue(root.data, 0, 0);
      if (unflatD && typeof unflatD === 'object' && !Array.isArray(unflatD)) {
        Object.assign(merged, unflatD);
      }
    } else if (root && typeof root === 'object' && !Array.isArray(root)) {
      hadNode = true;
      Object.assign(merged, root);
    }
  }
  if (!hadNode) {
    var fallback = JSON.parse(trimmed);
    if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)) return fallback;
  }
  return merged;
}

function decodeSveltekitNdjson(raw) {
  var lines = String(raw || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  var merged = {};
  var chunks = [];
  for (var i = 0; i < lines.length; i++) {
    var val;
    try { val = JSON.parse(lines[i]); } catch (_) { continue; }
    if (val && Array.isArray(val.nodes)) {
      for (var n = 0; n < val.nodes.length; n++) {
        var node = val.nodes[n];
        if (node && Array.isArray(node.data) && node.data.length > 0) {
          var unflat = unflattenDevalue(node.data, 0, 0);
          if (unflat && typeof unflat === 'object' && !Array.isArray(unflat)) {
            Object.assign(merged, unflat);
          }
        }
      }
    } else if (val && Array.isArray(val.data) && val.data.length > 0) {
      var decoded = unflattenDevalue(val.data, 0, 0);
      if (typeof val.id === 'number') {
        chunks.push({ id: val.id, data: decoded });
      }
      if (decoded && typeof decoded === 'object' && !Array.isArray(decoded)) {
        Object.assign(merged, decoded);
      }
    } else if (val && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(merged, val);
    }
  }
  if (chunks.length > 0) {
    chunks.sort(function (a, b) { return a.id - b.id; });
    for (var c = 0; c < chunks.length; c++) {
      var d = chunks[c].data;
      if (d && typeof d === 'object' && !Array.isArray(d)) {
        Object.assign(merged, d);
      }
    }
  }
  return merged;
}

// --- FlixCloud Extractor (with decrypted M + top-level subtitles/tracks extraction) ---

function deriveFlixFieldNames(seed) {
  var e = String(seed);
  for (var r = 0; r < 3; r++) e = sha256Hex(e + String(r));
  var a = e;
  for (var r2 = 0; r2 < 3; r2++) a = sha256Hex(a + String(r2));
  return {
    keyField: 'kf_' + e.slice(8, 16),
    ivField: 'ivf_' + e.slice(16, 24),
    cd: 'cd_' + e.slice(24, 32),
    ad: 'ad_' + e.slice(32, 40),
    od: 'od_' + e.slice(40, 48),
    tokenField: e.slice(48, 64) + '_' + e.slice(56, 64),
    keyFrag2Field: a.slice(0, 16) + '_' + a.slice(16, 24)
  };
}

function resolveFlixcloudSubUrl(rawUrl) {
  var s = String(rawUrl || '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.indexOf('//') === 0) return 'https:' + s;
  if (s.charAt(0) === '/') return FLIXCLOUD_BASE + s;
  return FLIXCLOUD_BASE + '/' + s;
}

function normalizeFlixHost(rawHost) {
  var h = String(rawHost || '').trim();
  if (!h) return null;
  h = h.replace(/^https?:\/\//i, '').replace(/^\/\//, '');
  var slashIdx = h.indexOf('/');
  if (slashIdx >= 0) h = h.slice(0, slashIdx);
  var qIdx = h.indexOf('?');
  if (qIdx >= 0) h = h.slice(0, qIdx);
  var hashIdx = h.indexOf('#');
  if (hashIdx >= 0) h = h.slice(0, hashIdx);
  h = h.trim().toLowerCase();
  return h || null;
}

function isDeadFlixSubHost(host) {
  var h = String(host || '').toLowerCase().split(':')[0];
  return h === 'lostdreamland.cc' || (h.length > 17 && h.slice(-17) === '.lostdreamland.cc');
}

function applyFlixSubFallbackHost(resolvedUrl, fallbackHost) {
  var normHost = normalizeFlixHost(fallbackHost);
  if (!normHost) return { url: resolvedUrl, fallbackUrls: [] };
  var m = String(resolvedUrl).match(/^(https?:)\/\/([^\/?#]+)(.*)$/i);
  if (!m) return { url: resolvedUrl, fallbackUrls: [] };
  var currentHost = m[2].toLowerCase();
  if (currentHost === normHost) return { url: resolvedUrl, fallbackUrls: [] };
  var pathAndQuery = m[3] || '';
  var mirrorUrl = 'https://' + normHost + pathAndQuery;
  if (isDeadFlixSubHost(currentHost)) {
    return { url: mirrorUrl, fallbackUrls: [resolvedUrl] };
  }
  return { url: resolvedUrl, fallbackUrls: [mirrorUrl] };
}

function collectFlixSubtitles(arr, out, seenUrls, fallbackHost) {
  if (!Array.isArray(arr)) return;
  for (var i = 0; i < arr.length; i++) {
    var sub = arr[i];
    if (!sub || typeof sub !== 'object') continue;
    var rawUrl = sub.url || sub.file || sub.src;
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) continue;
    var resolved = resolveFlixcloudSubUrl(rawUrl);
    if (!resolved) continue;
    var applied = applyFlixSubFallbackHost(resolved, fallbackHost);
    var primaryUrl = applied.url;
    if (seenUrls[primaryUrl] || seenUrls[resolved]) continue;
    seenUrls[primaryUrl] = true;
    seenUrls[resolved] = true;
    var lang = String(sub.lang || sub.language || sub.srclang || 'en').trim() || 'en';
    var label = String(sub.label || sub.display || sub.name || lang.toUpperCase()).trim() || lang.toUpperCase();
    var lower = primaryUrl.toLowerCase();
    var format = 'VTT';
    if (lower.indexOf('.srt') >= 0) format = 'SRT';
    else if (lower.indexOf('.ass') >= 0) format = 'ASS';
    var track = {
      url: primaryUrl,
      language: lang,
      label: label,
      format: format,
      headers: { 'Referer': FLIXCLOUD_BASE + '/' },
      isExternal: false
    };
    if (applied.fallbackUrls.length > 0) {
      track.fallbackUrls = applied.fallbackUrls;
    }
    out.push(track);
  }
}

function parseFlixcloudEmbedId(embedUrlOrId) {
  var trimmed = String(embedUrlOrId || '').trim();
  var qIdx = trimmed.indexOf('?');
  var vParam = null;
  if (qIdx >= 0) {
    var qs = trimmed.slice(qIdx + 1).split('&');
    for (var i = 0; i < qs.length; i++) {
      if (qs[i].indexOf('v=') === 0) {
        vParam = qs[i].slice(2);
        break;
      }
    }
  }
  var pathOnly = qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed;
  var eIdx = pathOnly.indexOf('/e/');
  var id = eIdx >= 0
    ? pathOnly.slice(eIdx + 3).replace(/^\/+|\/+$/g, '')
    : pathOnly.split('/').pop();
  return { id: id || '', vParam: vParam };
}

function extractFlixcloudStreams(embedUrlOrId, serverName) {
  var parsed = parseFlixcloudEmbedId(embedUrlOrId);
  if (!parsed.id) throw new Error('Empty FlixCloud embed ID');

  var dataUrl = FLIXCLOUD_BASE + '/e/' + encodeURIComponent(parsed.id) + '/__data.json' +
    (parsed.vParam ? '?v=' + encodeURIComponent(parsed.vParam) : '');
  var rawData = fetchText(dataUrl, FLIXCLOUD_HEADERS_JSON);
  var obj = decodeSveltekitMerged(rawData);
  if (!obj || typeof obj !== 'object') throw new Error('FlixCloud __data.json is not an object');

  var seed = obj.obfuscation_seed;
  if (typeof seed !== 'string' || seed.length < 8) throw new Error('Missing or short obfuscation_seed');
  var fields = deriveFlixFieldNames(seed);

  var cryptoVal = obj.obfuscated_crypto_data;
  var cryptoObj = null;
  if (cryptoVal && typeof cryptoVal === 'object') {
    cryptoObj = cryptoVal;
  } else if (typeof cryptoVal === 'string') {
    try {
      cryptoObj = JSON.parse(cryptoVal);
    } catch (_) {
      cryptoObj = JSON.parse(utf8Decode(decodeB64OrHex(cryptoVal)));
    }
  }
  if (!cryptoObj || typeof cryptoObj !== 'object') throw new Error('Missing obfuscated_crypto_data');

  var cdObj = cryptoObj[fields.cd];
  var adArr = cdObj && cdObj[fields.ad];
  var nested = Array.isArray(adArr) && adArr[0] && adArr[0][fields.od];
  if (!nested || typeof nested !== 'object') throw new Error('Missing nested obfuscated_crypto_data path');

  var frag1 = decodeB64OrHex(nested[fields.keyField]);
  var ivBytes = decodeB64OrHex(nested[fields.ivField]);
  if (ivBytes.length !== 16) throw new Error('Invalid AES-CBC IV length: ' + ivBytes.length);

  var frag2 = decodeB64OrHex(obj[fields.keyFrag2Field]);
  var mToken = obj[fields.tokenField];
  if (typeof mToken !== 'string' || !mToken) throw new Error('Missing FlixCloud m token');

  var apiJson = fetchJson(FLIXCLOUD_BASE + '/api/m3u8/' + encodeURIComponent(mToken), FLIXCLOUD_HEADERS_JSON);
  var vidKey = sha256Hex(mToken + 'vid').slice(0, 10);
  var keyKey = sha256Hex(mToken + 'key').slice(0, 10);

  var encryptedM = decodeB64OrHex(apiJson[vidKey]);
  var frag3 = decodeB64OrHex(apiJson[keyKey]);
  var wasmBytes = decodeB64OrHex(obj.w_payload);

  var len = frag1.length;
  var vm = createTinyWasmVm(wasmBytes);
  vm.writeBytes(1000, frag1);
  vm.writeBytes(1000 + len, frag2);
  vm.writeBytes(1000 + 2 * len, frag3);

  var seedI32 = parseInt(seed.slice(0, 8), 16) | 0;
  vm.call('_s', [seedI32]);
  vm.call('_r', [1000, 1000 + len, 1000 + 2 * len, 1000 + 3 * len, len]);
  var oBytes = vm.readBytes(1000 + 3 * len, len);

  var playlistXorKeyB64 = null;
  if (Object.prototype.hasOwnProperty.call(vm.exports, '_c')) {
    var ptr = vm.call('_c', []);
    if (ptr > 0) {
      var keyBytes = vm.readBytes(ptr, 32);
      if (keyBytes.length === 32) {
        playlistXorKeyB64 = bytesToBase64(keyBytes);
      }
    }
  }

  var seedBytes = utf8Encode(seed);
  var h = pbkdf2HmacSha256(oBytes, seedBytes, 1000, 32);
  var q = new Array(32);
  for (var qi = 0; qi < 32; qi++) {
    q[qi] = (h[qi] ^ seedBytes[qi % seedBytes.length]) & 0xff;
  }
  var pe = sha256Bytes(q);

  var plainBytes = aes256CbcDecrypt(encryptedM, pe, ivBytes);
  var plaintext = utf8Decode(plainBytes).trim();

  var streamUrl = plaintext;
  var subtitles = [];
  var seenSubs = {};
  var subtitleFallbackHost = null;
  if (typeof obj.subtitle_fallback_host === 'string' && obj.subtitle_fallback_host.trim()) {
    subtitleFallbackHost = obj.subtitle_fallback_host.trim();
  } else if (obj.w_obj && typeof obj.w_obj.subtitle_fallback_host === 'string' && obj.w_obj.subtitle_fallback_host.trim()) {
    subtitleFallbackHost = obj.w_obj.subtitle_fallback_host.trim();
  } else if (apiJson && typeof apiJson.subtitle_fallback_host === 'string' && apiJson.subtitle_fallback_host.trim()) {
    subtitleFallbackHost = apiJson.subtitle_fallback_host.trim();
  }

  if (plaintext.charAt(0) === '{') {
    try {
      var mObj = JSON.parse(plaintext);
      if (mObj && typeof mObj === 'object') {
        streamUrl = mObj.url || mObj.m3u8 || mObj.source || streamUrl;
        var mSubFallback = (typeof mObj.subtitle_fallback_host === 'string' && mObj.subtitle_fallback_host.trim())
          ? mObj.subtitle_fallback_host.trim()
          : subtitleFallbackHost;
        collectFlixSubtitles(mObj.subtitles, subtitles, seenSubs, mSubFallback);
        collectFlixSubtitles(mObj.tracks, subtitles, seenSubs, mSubFallback);
      }
    } catch (_) {}
  }

  collectFlixSubtitles(obj.subtitles, subtitles, seenSubs, subtitleFallbackHost);
  collectFlixSubtitles(obj.tracks, subtitles, seenSubs, subtitleFallbackHost);
  collectFlixSubtitles(apiJson.subtitles, subtitles, seenSubs, subtitleFallbackHost);
  collectFlixSubtitles(apiJson.tracks, subtitles, seenSubs, subtitleFallbackHost);

  var headers = {
    'Referer': FLIXCLOUD_BASE + '/',
    'Origin': FLIXCLOUD_BASE
  };
  if (playlistXorKeyB64) {
    headers['X-Atris-Playlist-Xor-Key'] = playlistXorKeyB64;
  }

  return {
    streams: [{
      url: streamUrl,
      quality: 'Auto',
      format: 'HLS',
      serverName: serverName,
      headers: headers
    }],
    subtitles: subtitles
  };
}

// --- AnimeX Helpers & Plugin API ---

function strField(val, keys) {
  if (!val || typeof val !== 'object') return null;
  for (var i = 0; i < keys.length; i++) {
    var v = val[keys[i]];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

function intField(val, keys) {
  if (!val || typeof val !== 'object') return null;
  for (var i = 0; i < keys.length; i++) {
    var v = val[keys[i]];
    if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v);
  }
  return null;
}

function extractTitle(val) {
  if (val && val.title) {
    if (typeof val.title === 'string' && val.title.trim()) return val.title.trim();
    if (typeof val.title === 'object') {
      var keys = ['english', 'userPreferred', 'user_preferred', 'romaji', 'native'];
      for (var i = 0; i < keys.length; i++) {
        var s = val.title[keys[i]];
        if (typeof s === 'string' && s.trim()) return s.trim();
      }
    }
  }
  return strField(val, ['titleEnglish', 'titleRomaji', 'name']);
}

function extractAltTitles(val, primary) {
  var out = [];
  var seen = {};
  if (primary) seen[primary.trim().toLowerCase()] = true;
  function push(s) {
    if (typeof s !== 'string') return;
    var t = s.trim();
    if (t && !seen[t.toLowerCase()]) {
      seen[t.toLowerCase()] = true;
      out.push(t);
    }
  }
  if (val && val.title && typeof val.title === 'object') {
    var tKeys = ['english', 'romaji', 'native', 'userPreferred', 'user_preferred'];
    for (var i = 0; i < tKeys.length; i++) push(val.title[tKeys[i]]);
  }
  var fKeys = ['titleEnglish', 'titleRomaji', 'titleNative'];
  for (var j = 0; j < fKeys.length; j++) push(val && val[fKeys[j]]);
  if (val && Array.isArray(val.synonyms)) {
    for (var k = 0; k < val.synonyms.length; k++) push(val.synonyms[k]);
  }
  return out;
}

function extractImageUrl(val, keys) {
  if (!val || typeof val !== 'object') return null;
  for (var i = 0; i < keys.length; i++) {
    var field = val[keys[i]];
    if (typeof field === 'string' && field.trim()) return field.trim();
    if (field && typeof field === 'object') {
      var subKeys = ['extraLarge', 'extra_large', 'large', 'medium', 'url'];
      for (var j = 0; j < subKeys.length; j++) {
        var s = field[subKeys[j]];
        if (typeof s === 'string' && s.trim()) return s.trim();
      }
    }
  }
  return null;
}

function extractRating(val) {
  if (!val || typeof val !== 'object') return null;
  if (typeof val.averageScore === 'number' && Number.isFinite(val.averageScore)) {
    return val.averageScore > 10.0 ? val.averageScore / 10.0 : val.averageScore;
  }
  var keys = ['rating', 'score'];
  for (var i = 0; i < keys.length; i++) {
    var n = val[keys[i]];
    if (typeof n === 'number' && Number.isFinite(n)) return n;
  }
  return null;
}

function parseAnimexCard(val) {
  if (!val || typeof val !== 'object') return null;
  var numAnilist = intField(val, ['anilistId']);
  var id = numAnilist != null
    ? String(numAnilist)
    : (strField(val, ['anilistId', 'id']) ||
       (intField(val, ['id']) != null ? String(intField(val, ['id'])) : null) ||
       strField(val, ['slug']));
  var title = extractTitle(val);
  if (!id || !title) return null;
  return {
    id: id,
    sourceId: manifest.id,
    type: 'ANIME',
    title: title,
    posterUrl: extractImageUrl(val, ['poster', 'coverImage', 'cover_image', 'image']),
    backdropUrl: extractImageUrl(val, ['bannerImage', 'banner_image', 'banner', 'backdrop']),
    year: intField(val, ['year', 'seasonYear', 'season_year']),
    rating: extractRating(val),
    subtitle: strField(val, ['episodeLabel', 'latestEpisode'])
  };
}

function parseAnilistPage(root, page) {
  var pageObj = root && root.data && root.data.Page;
  var hasNextPage = Boolean(pageObj && pageObj.pageInfo && pageObj.pageInfo.hasNextPage);
  var media = (pageObj && Array.isArray(pageObj.media)) ? pageObj.media : [];
  return {
    items: media.map(parseAnimexCard).filter(Boolean),
    page: page,
    hasNextPage: hasNextPage
  };
}

function fetchAnilistHomeSections() {
  var gqlQuery = 'query {' +
    ' trending: Page(page: 1, perPage: 16) {' +
    ' media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {' +
    ' id title { english romaji native userPreferred } coverImage { extraLarge large medium } bannerImage seasonYear averageScore' +
    ' } }' +
    ' popular: Page(page: 1, perPage: 16) {' +
    ' media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {' +
    ' id title { english romaji native userPreferred } coverImage { extraLarge large medium } bannerImage seasonYear averageScore' +
    ' } } }';

  var root = postJson(ANILIST_GRAPHQL_URL, { query: gqlQuery }, ANILIST_HEADERS_JSON);
  var data = (root && root.data) || {};
  var sections = [];
  var defs = [
    ['trending', 'Trending Anime'],
    ['popular', 'All Time Popular']
  ];
  for (var i = 0; i < defs.length; i++) {
    var pageObj = data[defs[i][0]];
    var mediaArr = (pageObj && Array.isArray(pageObj.media)) ? pageObj.media : [];
    var items = mediaArr.map(parseAnimexCard).filter(Boolean);
    if (items.length > 0) sections.push({ title: defs[i][1], items: items });
  }
  return sections;
}

function getHome() {
  var sections = [];
  try {
    var raw = fetchSiteText(SITE_URL + '/home/__data.json');
    var merged = decodeSveltekitMerged(raw);

    if (merged.sectionsData && typeof merged.sectionsData === 'object') {
      var secDefs = [
        ['trendingAnime', 'Trending Anime'],
        ['seasonalAnime', 'Seasonal Anime'],
        ['popularMovies', 'Popular Movies'],
        ['allTimePopular', 'All Time Popular'],
        ['upcomingAnime', 'Upcoming Anime']
      ];
      for (var i = 0; i < secDefs.length; i++) {
        var arr = merged.sectionsData[secDefs[i][0]];
        if (Array.isArray(arr)) {
          var items = arr.map(parseAnimexCard).filter(Boolean);
          if (items.length > 0) sections.push({ title: secDefs[i][1], items: items });
        }
      }
    }

    if (sections.length === 0) {
      var fbDefs = [
        ['heroData', 'Featured'],
        ['trending', 'Trending'],
        ['popular', 'Popular'],
        ['recent', 'Recent Episodes'],
        ['latest', 'Latest'],
        ['airing', 'Airing']
      ];
      for (var j = 0; j < fbDefs.length; j++) {
        var fbArr = merged[fbDefs[j][0]];
        if (Array.isArray(fbArr)) {
          var fbItems = fbArr.map(parseAnimexCard).filter(Boolean);
          if (fbItems.length > 0) sections.push({ title: fbDefs[j][1], items: fbItems });
        }
      }
    }
  } catch (_) {
    sections = [];
  }

  if (sections.length === 0) {
    return fetchAnilistHomeSections();
  }
  return sections;
}

function browse(type, page, filterJson) {
  page = Math.max(1, Number(page) || 1);
  var filter = {};
  if (typeof filterJson === 'string' && filterJson.trim()) {
    try { filter = JSON.parse(filterJson) || {}; } catch (_) { filter = {}; }
  } else if (filterJson && typeof filterJson === 'object') {
    filter = filterJson;
  }

  var preset = filter.presetId ? String(filter.presetId) : 'trending';
  var sort = 'TRENDING_DESC';
  var statusOverride = null;
  if (preset === 'popular') sort = 'POPULARITY_DESC';
  else if (preset === 'latest') sort = 'START_DATE_DESC';
  else if (preset === 'top_rated') sort = 'SCORE_DESC';
  else if (preset === 'airing') { sort = 'POPULARITY_DESC'; statusOverride = 'RELEASING'; }
  else if (preset === 'upcoming') { sort = 'POPULARITY_DESC'; statusOverride = 'NOT_YET_RELEASED'; }

  var vars = { page: page, perPage: 24, sort: [sort] };
  var st = statusOverride || (typeof filter.status === 'string' && filter.status.trim() ? filter.status.trim() : null);
  if (st) vars.status = st;
  if (typeof filter.genre === 'string' && filter.genre.trim()) vars.genre = filter.genre.trim();
  if (filter.year) vars.seasonYear = Number(filter.year);

  var gqlQuery = 'query ($page: Int, $perPage: Int, $sort: [MediaSort], $status: MediaStatus, $genre: String, $seasonYear: Int) {' +
    ' Page(page: $page, perPage: $perPage) {' +
    ' pageInfo { hasNextPage }' +
    ' media(type: ANIME, sort: $sort, status: $status, genre: $genre, seasonYear: $seasonYear, isAdult: false) {' +
    ' id title { english romaji native userPreferred } coverImage { extraLarge large medium } bannerImage seasonYear averageScore' +
    ' } } }';

  var root = postJson(ANILIST_GRAPHQL_URL, { query: gqlQuery, variables: vars }, ANILIST_HEADERS_JSON);
  return parseAnilistPage(root, page);
}

function search(query, page) {
  page = Math.max(1, Number(page) || 1);
  var term = String(query || '').trim();
  if (!term) return { items: [], page: page, hasNextPage: false };

  var gqlQuery = 'query ($search: String, $page: Int, $perPage: Int) {' +
    ' Page(page: $page, perPage: $perPage) {' +
    ' pageInfo { hasNextPage }' +
    ' media(type: ANIME, search: $search, sort: POPULARITY_DESC, isAdult: false) {' +
    ' id title { english romaji native userPreferred } coverImage { extraLarge large medium } bannerImage seasonYear averageScore' +
    ' } } }';

  var root = postJson(ANILIST_GRAPHQL_URL, {
    query: gqlQuery,
    variables: { search: term, page: page, perPage: 24 }
  }, ANILIST_HEADERS_JSON);
  return parseAnilistPage(root, page);
}

function parseAnimexEpisodes(merged, mediaId) {
  var info = (merged && (merged.animeInfo || merged.anime || merged.media)) || merged || {};
  var nextAiring = (info.nextAiringEpisode && info.nextAiringEpisode.episode) ||
    (merged.nextAiringEpisode && merged.nextAiringEpisode.episode) || null;

  var epsVal = merged.episodes !== undefined ? merged.episodes : info.episodes;
  if (Array.isArray(epsVal)) {
    return epsVal.map(function (el, idx) {
      var epNum = intField(el, ['number', 'episode', 'episodeNumber', 'ep']) || (idx + 1);
      var title = extractTitle(el) || ('Episode ' + epNum);
      var isReleased = typeof el.isReleased === 'boolean'
        ? el.isReleased
        : (typeof el.playable === 'boolean' ? el.playable : (nextAiring != null ? epNum < nextAiring : true));
      return {
        id: strField(el, ['id', 'slug']) || (mediaId + '_e' + epNum),
        seasonNumber: 1,
        episodeNumber: epNum,
        title: title,
        overview: strField(el, ['overview', 'description']),
        thumbnailUrl: extractImageUrl(el, ['thumbnail', 'image', 'still']),
        runtimeMinutes: intField(el, ['duration', 'runtime']),
        isReleased: isReleased
      };
    });
  }

  var count = typeof epsVal === 'number'
    ? epsVal
    : (intField(info, ['totalEpisodes']) || intField(merged, ['totalEpisodes']) || 0);
  count = Math.max(0, Math.trunc(count));
  var out = [];
  for (var epNum = 1; epNum <= count; epNum++) {
    out.push({
      id: mediaId + '_e' + epNum,
      seasonNumber: 1,
      episodeNumber: epNum,
      title: 'Episode ' + epNum,
      overview: null,
      thumbnailUrl: null,
      runtimeMinutes: null,
      isReleased: nextAiring != null ? epNum < nextAiring : true
    });
  }
  return out;
}

function fetchAnilistMedia(mediaId) {
  if (!/^\d+$/.test(mediaId)) {
    throw new Error('AnimeX origin unreachable and non-numeric ID cannot fallback to AniList: ' + mediaId);
  }
  var gqlQuery = 'query ($id: Int) {' +
    ' Media(id: $id, type: ANIME) {' +
    ' id idMal title { english romaji native userPreferred } synonyms description(asHtml: false)' +
    ' coverImage { extraLarge large medium } bannerImage seasonYear averageScore genres episodes duration' +
    ' nextAiringEpisode { episode }' +
    ' } }';
  var root = postJson(ANILIST_GRAPHQL_URL, {
    query: gqlQuery,
    variables: { id: Number(mediaId) }
  }, ANILIST_HEADERS_JSON);
  var media = root && root.data && root.data.Media;
  if (!media || typeof media !== 'object') {
    throw new Error('AniList Media not found for id: ' + mediaId);
  }
  return media;
}

function buildAnimexDetails(info, merged, mediaId) {
  var title = extractTitle(info) || mediaId;
  var genres = Array.isArray(info.genres) ? info.genres.filter(function (g) { return typeof g === 'string'; }) : [];
  var episodes = parseAnimexEpisodes(merged, mediaId);
  var seasons = episodes.length > 0 ? [{
    seasonNumber: 1,
    name: 'Episodes',
    episodeCount: episodes.length,
    posterUrl: null,
    episodes: episodes
  }] : [];

  var anilistId = intField(info, ['anilistId', 'id']);
  if (anilistId == null) anilistId = intField(merged, ['anilistId', 'id']);
  if (anilistId == null && /^\d+$/.test(mediaId)) anilistId = Number(mediaId);
  var malId = intField(info, ['malId', 'idMal', 'mal_id']);

  var desc = strField(info, ['description', 'synopsis', 'overview']);
  if (desc) {
    desc = desc.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
  }

  return {
    id: mediaId,
    sourceId: manifest.id,
    type: 'ANIME',
    title: title,
    description: desc || null,
    posterUrl: extractImageUrl(info, ['poster', 'coverImage', 'cover_image', 'image']),
    backdropUrl: extractImageUrl(info, ['bannerImage', 'banner_image', 'banner', 'backdrop']),
    year: intField(info, ['year', 'seasonYear', 'season_year']),
    rating: extractRating(info),
    genres: genres,
    cast: [],
    runtimeMinutes: intField(info, ['duration']),
    seasons: seasons,
    externalIds: (anilistId != null || malId != null) ? {
      anilistId: anilistId != null ? anilistId : undefined,
      malId: malId != null ? malId : undefined
    } : undefined,
    altTitles: extractAltTitles(info, title)
  };
}

function getDetails(id, type) {
  var mediaId = String(id || '').trim();
  try {
    var raw = fetchSiteText(SITE_URL + '/anime/' + encodeURIComponent(mediaId) + '/__data.json');
    var merged = decodeSveltekitMerged(raw);
    var info = (merged && (merged.animeInfo || merged.anime || merged.media)) || merged || {};
    return buildAnimexDetails(info, merged, mediaId);
  } catch (_) {
    var media = fetchAnilistMedia(mediaId);
    return buildAnimexDetails(media, { media: media }, mediaId);
  }
}

function getEpisodes(id, season) {
  var mediaId = String(id || '').trim();
  try {
    var raw = fetchSiteText(SITE_URL + '/anime/' + encodeURIComponent(mediaId) + '/__data.json');
    var merged = decodeSveltekitMerged(raw);
    return parseAnimexEpisodes(merged, mediaId);
  } catch (_) {
    var media = fetchAnilistMedia(mediaId);
    return parseAnimexEpisodes({ media: media }, mediaId);
  }
}

function buildAnimexWatchSlug(merged, fallbackId) {
  var info = (merged && (merged.animeInfo || merged.anime || merged.media)) || merged || {};
  var anilistInt = intField(info, ['anilistId', 'id']);
  if (anilistInt == null) anilistInt = intField(merged, ['anilistId', 'id']);
  var anilistId = anilistInt != null
    ? String(anilistInt)
    : (strField(info, ['anilistId', 'id']) || strField(merged, ['anilistId']) || fallbackId);

  var rawTitle = strField(info, ['titleEnglish', 'titleRomaji']) || extractTitle(info) || fallbackId;
  var kebab = String(rawTitle).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return kebab ? (kebab + '-' + anilistId) : anilistId;
}

function extractAnimexPlayerUrl(merged) {
  if (!merged || typeof merged !== 'object') return null;
  var nested = (merged.zen && Array.isArray(merged.zen.data) && merged.zen.data[0] && merged.zen.data[0].player_url) ||
    (Array.isArray(merged.data) && merged.data[0] && merged.data[0].player_url) ||
    (merged.zen && merged.zen.player_url);
  if (typeof nested === 'string' && nested.trim()) return nested.trim();

  var top = strField(merged, ['player_url', 'embedUrl', 'flixcloudUrl', 'url', 'streamUrl']);
  if (top) return top;

  var arr = merged.sources || merged.servers;
  if (Array.isArray(arr) && arr.length > 0) {
    return strField(arr[0], ['player_url', 'url', 'embedUrl', 'src', 'id']);
  }
  return null;
}

function getStreams(id, type, season, episode) {
  var mediaId = String(id || '').trim();
  var epNum = Math.max(1, Number(episode) || 1);
  var merged;
  try {
    var detailsRaw = fetchSiteText(SITE_URL + '/anime/' + encodeURIComponent(mediaId) + '/__data.json');
    var detailsMerged = decodeSveltekitMerged(detailsRaw);
    var watchSlug = buildAnimexWatchSlug(detailsMerged, mediaId);

    var watchUrl = SITE_URL + '/watch/' + encodeURIComponent(watchSlug) + '-episode-' + epNum + '/__data.json?x-sveltekit-invalidated=01';
    var raw = fetchSiteText(watchUrl);
    merged = decodeSveltekitNdjson(raw);
  } catch (_) {
    throw new Error('AnimeX origin (animex.one) is currently unreachable — use Switch Source (ReAnime / CNO / TRAnimeİzle) to watch.');
  }
  var embedUrl = extractAnimexPlayerUrl(merged);
  if (!embedUrl) throw new Error('Missing AnimeX FlixCloud embed URL');

  return extractFlixcloudStreams(embedUrl, 'AnimeX');
}
