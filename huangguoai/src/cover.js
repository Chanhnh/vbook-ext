load('crypto.js');

// The image CDN serves AES-128-CBC (NoPadding) ciphertext; the site decrypts it
// in a worker using this public protocol key/IV. Return bare base64 to the app.
var COVER_KEY = "f5d965df75336270";
var COVER_IV = "97b60394abc2fbe1";

function byteAt(words, index) {
    return (words[index >>> 2] >>> (24 - (index % 4) * 8)) & 0xff;
}

function looksLikeImage(words, length) {
    if (length < 4) return false;
    var a = byteAt(words, 0);
    var b = byteAt(words, 1);
    var c = byteAt(words, 2);
    var d = byteAt(words, 3);
    if (a === 255 && b === 216 && c === 255) return true; // JPEG
    if (a === 137 && b === 80 && c === 78 && d === 71) return true; // PNG
    if (a === 71 && b === 73 && c === 70 && d === 56) return true; // GIF
    if (a === 82 && b === 73 && c === 70 && d === 70) return true; // WEBP
    if (a === 66 && b === 77) return true; // BMP
    // AVIF: ftyp box at bytes 4-11 ("ftyp" + "avif"/"avis"); plain AVIF must not be decrypted.
    if (length >= 12 && byteAt(words, 4) === 102 && byteAt(words, 5) === 116 && byteAt(words, 6) === 121 && byteAt(words, 7) === 112
        && byteAt(words, 8) === 97 && byteAt(words, 9) === 118 && byteAt(words, 10) === 105
        && (byteAt(words, 11) === 102 || byteAt(words, 11) === 115)) return true;
    return false;
}

function execute(url) {
    var response = fetch(String(url || ""));
    if (!response || !response.ok) return null;

    var encoded = response.base64();
    if (!encoded) return null;

    var cipher = CryptoJS.enc.Base64.parse(encoded);
    if (looksLikeImage(cipher.words, cipher.sigBytes)) return encoded;

    var plain = CryptoJS.AES.decrypt(
        CryptoJS.lib.CipherParams.create({ ciphertext: cipher }),
        CryptoJS.enc.Utf8.parse(COVER_KEY),
        {
            iv: CryptoJS.enc.Utf8.parse(COVER_IV),
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.NoPadding
        }
    );
    return plain.toString(CryptoJS.enc.Base64);
}
