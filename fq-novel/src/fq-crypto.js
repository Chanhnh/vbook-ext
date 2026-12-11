// Fanqie-specific primitives and adapters for vBook's bundled CryptoJS.

function fqToBytes(data) {
    if (data instanceof Uint8Array) return data;
    if (Object.prototype.toString.call(data) === "[object Array]") return new Uint8Array(data);
    if (typeof data === "string") return fqUtf8Encode(data);
    throw new Error("Unsupported byte input");
}

function fqConcat() {
    var total = 0;
    var i;
    for (i = 0; i < arguments.length; i++) total += arguments[i].length;
    var out = new Uint8Array(total);
    var off = 0;
    for (i = 0; i < arguments.length; i++) {
        out.set(arguments[i], off);
        off += arguments[i].length;
    }
    return out;
}

function fqBytesToWordArray(data) {
    return CryptoJS.lib.WordArray.create(fqToBytes(data));
}

function fqWordArrayToBytes(value) {
    var bytes = new Uint8Array(value.sigBytes);
    var words = value.words;
    for (var i = 0; i < bytes.length; i++) {
        bytes[i] = (words[i >>> 2] >>> (24 - (i & 3) * 8)) & 255;
    }
    return bytes;
}

function fqB64Encode(data) {
    return fqBytesToWordArray(data).toString(CryptoJS.enc.Base64);
}

function fqB64Decode(text) {
    var base64 = String(text || "").replace(/[^A-Za-z0-9+/=]/g, "");
    return fqWordArrayToBytes(CryptoJS.enc.Base64.parse(base64));
}

function fqHexEncode(data) {
    var bytes = fqToBytes(data);
    var out = "";
    var i;
    for (i = 0; i < bytes.length; i++) {
        var h = bytes[i].toString(16);
        out += h.length === 1 ? "0" + h : h;
    }
    return out;
}

function fqHexDecode(text) {
    var str = String(text || "").replace(/[^0-9a-fA-F]/g, "");
    if (str.length % 2 === 1) str = "0" + str;
    var out = new Uint8Array(str.length / 2);
    var i;
    for (i = 0; i < out.length; i++) out[i] = parseInt(str.substring(i * 2, i * 2 + 2), 16);
    return out;
}

function fqUtf8Encode(text) {
    var str = String(text || "");
    var out = [];
    var i;
    for (i = 0; i < str.length; i++) {
        var c = str.charCodeAt(i);
        if (c < 0x80) {
            out.push(c);
        } else if (c < 0x800) {
            out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
            var d = str.charCodeAt(i + 1);
            if (d >= 0xdc00 && d <= 0xdfff) {
                var cp = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
                out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
                i++;
            } else {
                out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
            }
        } else {
            out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        }
    }
    return new Uint8Array(out);
}

function fqUtf8Decode(data) {
    var bytes = fqToBytes(data);
    var out = [];
    var i = 0;
    while (i < bytes.length) {
        var b0 = bytes[i++];
        if (b0 < 0x80) {
            out.push(b0);
        } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
            out.push(((b0 & 31) << 6) | (bytes[i++] & 63));
        } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
            out.push(((b0 & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
        } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
            var cp = ((b0 & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
            if (cp > 0xffff) {
                cp -= 0x10000;
                out.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
            } else {
                out.push(cp);
            }
        } else {
            out.push(0xfffd);
        }
    }
    var chunks = [];
    for (i = 0; i < out.length; i += 8192) {
        chunks.push(String.fromCharCode.apply(null, out.slice(i, i + 8192)));
    }
    return chunks.join("");
}

function fqRandomBytes(n) {
    var out = new Uint8Array(n);
    var i;
    for (i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
    return out;
}

function fqRandomHex(n) {
    var bytes = fqRandomBytes(Math.ceil(n / 2));
    return fqHexEncode(bytes).substring(0, n);
}

function fqUuid() {
    var b = fqRandomBytes(16);
    b[6] = (b[6] & 15) | 0x40;
    b[8] = (b[8] & 63) | 0x80;
    var h = fqHexEncode(b);
    return h.substring(0, 8) + "-" + h.substring(8, 12) + "-" + h.substring(12, 16) + "-" + h.substring(16, 20) + "-" + h.substring(20);
}

function fqCrc32(data) {
    var bytes = fqToBytes(data);
    var c = 0xffffffff;
    var i;
    var k;
    for (i = 0; i < bytes.length; i++) {
        c ^= bytes[i];
        for (k = 0; k < 8; k++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
}

// Valid gzip stream with stored (uncompressed) deflate blocks.
function fqGzipStore(data) {
    var bytes = fqToBytes(data);
    var out = [0x1f, 0x8b, 0x08, 0x00, 0, 0, 0, 0, 0, 0x03];
    var off = 0;
    do {
        var len = Math.min(65535, bytes.length - off);
        var final = off + len >= bytes.length ? 1 : 0;
        out.push(final, len & 255, (len >>> 8) & 255, (~len) & 255, ((~len) >>> 8) & 255);
        var i;
        for (i = 0; i < len; i++) out.push(bytes[off + i]);
        off += len;
    } while (off < bytes.length);
    var crc = fqCrc32(bytes);
    var size = bytes.length;
    out.push(crc & 255, (crc >>> 8) & 255, (crc >>> 16) & 255, (crc >>> 24) & 255);
    out.push(size & 255, (size >>> 8) & 255, (size >>> 16) & 255, (size >>> 24) & 255);
    return new Uint8Array(out);
}

function fqGunzip(data) {
    var bytes = fqToBytes(data);
    if (bytes.length < 18 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
    return fqFflate.gunzipSync(bytes);
}

function fqRotl32(x, n) {
    return ((x << n) | (x >>> (32 - n))) | 0;
}

function fqMd5(data) {
    return fqWordArrayToBytes(CryptoJS.MD5(fqBytesToWordArray(data)));
}

function fqMd5Hex(data) {
    return CryptoJS.MD5(fqBytesToWordArray(data)).toString(CryptoJS.enc.Hex);
}

function fqReadU32BE(bytes, off) {
    return ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
}

function fqWriteU32BE(bytes, off, value) {
    bytes[off] = (value >>> 24) & 255;
    bytes[off + 1] = (value >>> 16) & 255;
    bytes[off + 2] = (value >>> 8) & 255;
    bytes[off + 3] = value & 255;
}

function fqSm3P0(x) {
    return (x ^ fqRotl32(x, 9) ^ fqRotl32(x, 17)) >>> 0;
}

function fqSm3P1(x) {
    return (x ^ fqRotl32(x, 15) ^ fqRotl32(x, 23)) >>> 0;
}

function fqSm3(data) {
    var bytes = fqToBytes(data);
    var len = bytes.length;
    var paddedLen = Math.ceil((len + 9) / 64) * 64;
    var msg = new Uint8Array(paddedLen);
    msg.set(bytes);
    msg[len] = 0x80;
    var bitLo = (len * 8) >>> 0;
    var bitHi = Math.floor(len / 536870912) >>> 0;
    var i;
    for (i = 0; i < 4; i++) {
        msg[paddedLen - 8 + i] = (bitHi >>> (24 - i * 8)) & 255;
        msg[paddedLen - 4 + i] = (bitLo >>> (24 - i * 8)) & 255;
    }
    var state = [0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600, 0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e];
    var off;
    for (off = 0; off < msg.length; off += 64) {
        var w = new Array(68);
        var w1 = new Array(64);
        for (i = 0; i < 16; i++) w[i] = fqReadU32BE(msg, off + i * 4);
        for (i = 16; i < 68; i++) {
            w[i] = (fqSm3P1((w[i - 16] ^ w[i - 9] ^ fqRotl32(w[i - 3], 15)) >>> 0) ^ fqRotl32(w[i - 13], 7) ^ w[i - 6]) >>> 0;
        }
        for (i = 0; i < 64; i++) w1[i] = (w[i] ^ w[i + 4]) >>> 0;
        var a = state[0];
        var b = state[1];
        var c = state[2];
        var d = state[3];
        var e = state[4];
        var f = state[5];
        var g = state[6];
        var h = state[7];
        for (i = 0; i < 64; i++) {
            var t = i <= 15 ? 0x79cc4519 : 0x7a879d8a;
            var ss1 = fqRotl32((fqRotl32(a, 12) + e + fqRotl32(t, i)) >>> 0, 7);
            var ss2 = (ss1 ^ fqRotl32(a, 12)) >>> 0;
            var ff = i <= 15 ? (a ^ b ^ c) : ((a & b) | (a & c) | (b & c));
            var gg = i <= 15 ? (e ^ f ^ g) : ((e & f) | (~e & g));
            var tt1 = (ff + d + ss2 + w1[i]) >>> 0;
            var tt2 = (gg + h + ss1 + w[i]) >>> 0;
            d = c;
            c = fqRotl32(b, 9);
            b = a;
            a = tt1;
            h = g;
            g = fqRotl32(f, 19);
            f = e;
            e = fqSm3P0(tt2);
        }
        state[0] = (state[0] ^ a) >>> 0;
        state[1] = (state[1] ^ b) >>> 0;
        state[2] = (state[2] ^ c) >>> 0;
        state[3] = (state[3] ^ d) >>> 0;
        state[4] = (state[4] ^ e) >>> 0;
        state[5] = (state[5] ^ f) >>> 0;
        state[6] = (state[6] ^ g) >>> 0;
        state[7] = (state[7] ^ h) >>> 0;
    }
    var out = new Uint8Array(32);
    for (i = 0; i < 8; i++) fqWriteU32BE(out, i * 4, state[i]);
    return out;
}

function fqPkcs7Pad(data, blockSize) {
    var bytes = fqToBytes(data);
    var pad = blockSize - (bytes.length % blockSize);
    var out = new Uint8Array(bytes.length + pad);
    out.set(bytes);
    var i;
    for (i = 0; i < pad; i++) out[bytes.length + i] = pad;
    return out;
}

function fqPkcs7Unpad(data) {
    var bytes = fqToBytes(data);
    if (!bytes.length) return bytes;
    var pad = bytes[bytes.length - 1];
    if (pad < 1 || pad > 16 || pad > bytes.length) return bytes;
    var i;
    for (i = 0; i < pad; i++) {
        if (bytes[bytes.length - 1 - i] !== pad) return bytes;
    }
    return bytes.subarray(0, bytes.length - pad);
}

function fqAesKey(key) {
    // Chapter keys from registerkey may be 16/24/32 bytes depending on the server key version;
    // Argus/TTEncrypt/registerkey callers always pass 16-byte keys.
    if (key.length !== 16 && key.length !== 24 && key.length !== 32) throw new Error("AES key must be 16, 24 or 32 bytes");
    return fqBytesToWordArray(key);
}

function fqAesOptions(iv, padding) {
    if (iv.length !== 16) throw new Error("AES IV must be 16 bytes");
    return { iv: fqBytesToWordArray(iv), mode: CryptoJS.mode.CBC, padding: padding };
}

function fqAesEncrypt(keyBytes, ivBytes, dataBytes) {
    var key = fqToBytes(keyBytes);
    var iv = fqToBytes(ivBytes);
    var data = fqBytesToWordArray(dataBytes);
    var options = fqAesOptions(iv, CryptoJS.pad.Pkcs7);
    return fqWordArrayToBytes(CryptoJS.AES.encrypt(data, fqAesKey(key), options).ciphertext);
}

function fqAesDecrypt(keyBytes, ivBytes, dataBytes) {
    var key = fqToBytes(keyBytes);
    var iv = fqToBytes(ivBytes);
    var data = fqToBytes(dataBytes);
    var options = fqAesOptions(iv, CryptoJS.pad.NoPadding);
    if (data.length % 16 !== 0) throw new Error("AES ciphertext is not block aligned");
    var rawKey = fqAesKey(key);
    if (!data.length) return data;
    var plain = CryptoJS.AES.decrypt({ ciphertext: fqBytesToWordArray(data) }, rawKey, options);
    // Preserve plaintext that does not end with valid PKCS#7 padding.
    return fqPkcs7Unpad(fqWordArrayToBytes(plain));
}

function fqU64(hi, lo) {
    return [hi >>> 0, lo >>> 0];
}

function fqXor64(a, b) {
    return [(a[0] ^ b[0]) >>> 0, (a[1] ^ b[1]) >>> 0];
}

function fqAnd64(a, b) {
    return [(a[0] & b[0]) >>> 0, (a[1] & b[1]) >>> 0];
}

function fqNot64(a) {
    return [(~a[0]) >>> 0, (~a[1]) >>> 0];
}

function fqShl64(a, n) {
    n = n & 63;
    if (n === 0) return [a[0], a[1]];
    if (n < 32) return [((a[0] << n) | (a[1] >>> (32 - n))) >>> 0, (a[1] << n) >>> 0];
    if (n === 32) return [a[1], 0];
    return [(a[1] << (n - 32)) >>> 0, 0];
}

function fqShr64(a, n) {
    n = n & 63;
    if (n === 0) return [a[0], a[1]];
    if (n < 32) return [(a[0] >>> n) >>> 0, ((a[1] >>> n) | (a[0] << (32 - n))) >>> 0];
    if (n === 32) return [0, a[0]];
    return [0, (a[0] >>> (n - 32)) >>> 0];
}

function fqRotl64(a, n) {
    n = n & 63;
    if (n === 0) return [a[0], a[1]];
    var l = fqShl64(a, n);
    var r = fqShr64(a, 64 - n);
    return [(l[0] | r[0]) >>> 0, (l[1] | r[1]) >>> 0];
}

function fqRotr64(a, n) {
    return fqRotl64(a, (64 - (n & 63)) & 63);
}

function fqAdd64(a, b) {
    var loSum = a[1] + b[1];
    var lo = loSum >>> 0;
    var carry = loSum >= 4294967296 ? 1 : 0;
    var hi = (a[0] + b[0] + carry) >>> 0;
    return [hi, lo];
}

function fqReadLE64(bytes, off) {
    var lo = (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
    var hi = (bytes[off + 4] | (bytes[off + 5] << 8) | (bytes[off + 6] << 16) | (bytes[off + 7] << 24)) >>> 0;
    return [hi, lo];
}

function fqWriteLE64(bytes, off, v) {
    bytes[off] = v[1] & 255;
    bytes[off + 1] = (v[1] >>> 8) & 255;
    bytes[off + 2] = (v[1] >>> 16) & 255;
    bytes[off + 3] = (v[1] >>> 24) & 255;
    bytes[off + 4] = v[0] & 255;
    bytes[off + 5] = (v[0] >>> 8) & 255;
    bytes[off + 6] = (v[0] >>> 16) & 255;
    bytes[off + 7] = (v[0] >>> 24) & 255;
}

var FQ_Z4_HI = 0x3dc94c3a;
var FQ_Z4_LO = 0x046d678b;

function fqSimonKeySchedule(keyBytes) {
    var key = fqToBytes(keyBytes);
    if (key.length !== 32) throw new Error("Simon key must be 32 bytes");
    var k = [];
    var i;
    for (i = 0; i < 4; i++) k.push(fqReadLE64(key, i * 8));
    for (i = 4; i < 72; i++) {
        var t = fqRotr64(k[i - 1], 3);
        t = fqXor64(t, k[i - 3]);
        t = fqXor64(t, fqRotr64(t, 1));
        var bitIndex = (i - 4) % 62;
        var zbit = bitIndex < 32 ? ((FQ_Z4_LO >>> bitIndex) & 1) : ((FQ_Z4_HI >>> (bitIndex - 32)) & 1);
        var c = fqU64(0, zbit ^ 3);
        k.push(fqXor64(fqXor64(fqNot64(k[i - 4]), t), c));
    }
    return k;
}

function fqSimonEncryptBlock(block, keys) {
    var x = block[0];
    var y = block[1];
    var i;
    for (i = 0; i < 72; i++) {
        var oldY = y;
        var f = fqAnd64(fqRotl64(y, 1), fqRotl64(y, 8));
        y = fqXor64(fqXor64(x, f), fqXor64(fqRotl64(y, 2), keys[i]));
        x = oldY;
    }
    return [x, y];
}

function fqSpeckKeySchedule(keyBytes) {
    var key = fqToBytes(keyBytes);
    if (key.length !== 32) throw new Error("Speck key must be 32 bytes");
    var ks = [fqReadLE64(key, 0)];
    var ls = [];
    var i;
    for (i = 1; i < 4; i++) ls.push(fqReadLE64(key, i * 8));
    for (i = 0; i < 33; i++) {
        var rs = fqAdd64(fqRotr64(ls[i], 8), ks[i]);
        var newL = fqXor64(fqU64(0, i), rs);
        var newK = fqXor64(newL, fqRotl64(ks[i], 3));
        ls.push(newL);
        ks.push(newK);
    }
    return ks;
}

function fqSpeckEncrypt(keyBytes, plaintextBytes) {
    var padded = fqPkcs7Pad(plaintextBytes, 16);
    var keys = fqSpeckKeySchedule(keyBytes);
    var out = new Uint8Array(padded.length);
    var off;
    for (off = 0; off < padded.length; off += 16) {
        var y = fqReadLE64(padded, off);
        var x = fqReadLE64(padded, off + 8);
        var i;
        for (i = 0; i < keys.length; i++) {
            var rs = fqAdd64(fqRotl64(x, 56), y);
            x = fqXor64(keys[i], rs);
            y = fqXor64(x, fqRotl64(y, 3));
        }
        fqWriteLE64(out, off, y);
        fqWriteLE64(out, off + 8, x);
    }
    return out;
}

function FqPbWriter() {
    this.b = [];
}

FqPbWriter.prototype.varint = function (value) {
    var x = value >>> 0;
    while (x >= 128) {
        this.b.push((x & 127) | 128);
        x = x >>> 7;
    }
    this.b.push(x & 127);
    return this;
};

FqPbWriter.prototype.key = function (field, wire) {
    return this.varint((field << 3) | wire);
};

FqPbWriter.prototype.number = function (field, value) {
    return this.key(field, 0).varint(value);
};

FqPbWriter.prototype.bytes = function (field, data) {
    var bytes = fqToBytes(data);
    this.key(field, 2).varint(bytes.length);
    var i;
    for (i = 0; i < bytes.length; i++) this.b.push(bytes[i] & 255);
    return this;
};

FqPbWriter.prototype.string = function (field, value) {
    return this.bytes(field, fqUtf8Encode(value));
};

FqPbWriter.prototype.message = function (field, cb) {
    var sub = new FqPbWriter();
    cb(sub);
    return this.bytes(field, sub.out());
};

FqPbWriter.prototype.out = function () {
    return new Uint8Array(this.b);
};

function fqQueryParam(query, key) {
    var match = new RegExp("(?:^|&)" + key + "=([^&]*)").exec(query || "");
    return match ? match[1] : "";
}

function fqSha512Bytes(data) {
    return fqWordArrayToBytes(CryptoJS.SHA512(fqBytesToWordArray(data)));
}

var FQ_SIGN_KEY = fqHexDecode("ac1adaae95a7af94a5114ab3b3a97dd80050aa0a39314c40528caec95256c28c");

function fqArgus(query, stubHex, ts) {
    var deviceId = fqQueryParam(query, "device_id");
    var versionName = fqQueryParam(query, "version_name") || "";
    var bodyHash = fqSm3(stubHex ? fqHexDecode(stubHex) : new Uint8Array(16));
    var queryHash = fqSm3(fqUtf8Encode(query || ""));
    var randomBytes = fqRandomBytes(4);
    var randomInt = (randomBytes[0] | (randomBytes[1] << 8) | (randomBytes[2] << 16) | (randomBytes[3] << 24)) >>> 0;
    var pb = new FqPbWriter();
    pb.number(1, 0x20200929 * 2);
    pb.number(2, 2);
    pb.number(3, randomInt);
    pb.string(4, "1967");
    pb.string(5, deviceId);
    pb.string(6, "1611921764");
    pb.string(7, versionName);
    pb.string(8, "v04.04.05-ov-android");
    pb.number(9, 134744640);
    pb.bytes(10, new Uint8Array(8));
    pb.number(11, 0);
    pb.number(12, ts * 2);
    pb.bytes(13, bodyHash.subarray(0, 6));
    pb.bytes(14, queryHash.subarray(0, 6));
    pb.message(15, function (s) {
        s.number(1, 1).number(2, 1).number(3, 1).number(7, 3348294860);
    });
    pb.string(16, "");
    pb.string(20, "none");
    pb.number(21, 738);
    pb.message(23, function (s) {
        s.string(1, "NX551J").number(2, 8196).number(4, 2162219008);
    });
    pb.number(25, 2);
    var raw = pb.out();
    var padded = fqPkcs7Pad(raw, 16);
    var signHash = fqSm3(fqConcat(FQ_SIGN_KEY, new Uint8Array([0xf2, 0x81]), new Uint8Array([0x61, 0x6f]), FQ_SIGN_KEY));
    var keys = fqSimonKeySchedule(signHash);
    var enc = new Uint8Array(padded.length);
    var off;
    for (off = 0; off < padded.length; off += 16) {
        var pair = fqSimonEncryptBlock([fqReadLE64(padded, off), fqReadLE64(padded, off + 8)], keys);
        fqWriteLE64(enc, off, pair[0]);
        fqWriteLE64(enc, off + 8, pair[1]);
    }
    var data = fqConcat(new Uint8Array([0xf2, 0xf7, 0xfc, 0xff, 0xf2, 0xf7, 0xfc, 0xff]), enc);
    var i;
    for (i = 8; i < data.length; i++) data[i] ^= data[i % 8];
    var reversed = new Uint8Array(data.length);
    for (i = 0; i < data.length; i++) reversed[i] = data[data.length - 1 - i];
    var payload = fqConcat(new Uint8Array([0xa6, 0x6e, 0xad, 0x9f, 0x77, 0x01, 0xd0, 0x0c, 0x18]), reversed, new Uint8Array([0x61, 0x6f]));
    var ct = fqAesEncrypt(fqMd5(FQ_SIGN_KEY.subarray(0, 16)), fqMd5(FQ_SIGN_KEY.subarray(16, 32)), payload);
    return fqB64Encode(fqConcat(new Uint8Array([0xf2, 0x81]), ct));
}

function fqLadon(ts) {
    var random = fqRandomBytes(4);
    var plain = fqUtf8Encode(String(ts) + "-1611921764-1967");
    var key = fqUtf8Encode(fqHexEncode(fqMd5(fqConcat(random, fqUtf8Encode("1967")))));
    var enc = fqSpeckEncrypt(key, plain);
    return fqB64Encode(fqConcat(random, enc));
}

function fqSignHeaders(url, body) {
    var q = url.indexOf("?") >= 0 ? url.substring(url.indexOf("?") + 1) : "";
    var bodyBytes = null;
    if (body !== null && body !== undefined) bodyBytes = typeof body === "string" ? fqUtf8Encode(body) : fqToBytes(body);
    var stub = bodyBytes ? fqMd5Hex(bodyBytes) : "";
    var now = Date.now();
    var ts = Math.floor(now / 1000);
    var headers = {
        "x-argus": fqArgus(q, stub, ts),
        "x-ladon": fqLadon(ts),
        "x-khronos": String(ts),
        "x-ss-req-ticket": String(now)
    };
    if (bodyBytes) headers["X-SS-STUB"] = stub;
    return headers;
}

function fqEncryptTT(data) {
    var random = fqRandomBytes(32);
    var h1 = fqSha512Bytes(random);
    var h2 = fqSha512Bytes(fqConcat(h1, FQ_FIXED_STRING));
    var key = h2.subarray(0, 16);
    var iv = h2.subarray(16, 32);
    var compressed = fqGzipStore(data);
    var hashed = fqConcat(fqSha512Bytes(compressed), compressed);
    var encrypted = fqAesEncrypt(key, iv, hashed);
    return fqConcat(new Uint8Array([0x74, 0x63, 0x05, 0x10, 0x00, 0x00]), random, encrypted);
}
