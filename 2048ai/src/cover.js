load('crypto.js');

// The site XORs the first 100 bytes of its images with this key; its own JS
// undoes that transform before display. Reproduce it here and return bare base64.
var IMAGE_KEY = "2020-zq3-888";
var SCRAMBLE_LENGTH = 100;

function byteAt(words, index) {
    return (words[index >>> 2] >>> (24 - (index % 4) * 8)) & 0xff;
}

function looksLikeImage(words, length) {
    if (length < 4) return false;
    var a = byteAt(words, 0);
    var b = byteAt(words, 1);
    var c = byteAt(words, 2);
    var d = byteAt(words, 3);
    if (a === 255 && b === 216 && c === 255) return true;      // JPEG
    if (a === 137 && b === 80 && c === 78 && d === 71) return true;  // PNG
    if (a === 71 && b === 73 && c === 70 && d === 56) return true;   // GIF
    if (a === 82 && b === 73 && c === 70 && d === 70) return true;   // WEBP
    if (a === 66 && b === 77) return true;                     // BMP
    if (a === 0 && b === 0 && c === 1 && d === 0) return true; // ICO
    return false;
}

function execute(url) {
    var response = fetch(String(url || ""));
    if (!response || !response.ok) return null;

    var encoded = response.base64();
    if (!encoded) return null;

    var image = CryptoJS.enc.Base64.parse(encoded);
    var words = image.words;
    var length = image.sigBytes;
    if (!length || looksLikeImage(words, length)) return encoded;

    var count = Math.min(SCRAMBLE_LENGTH, length);
    var fixed = [];
    for (var i = 0; i < words.length; i++) fixed[i] = words[i];

    for (var j = 0; j < count; j++) {
        var wordIndex = j >>> 2;
        var shift = 24 - (j % 4) * 8;
        var mask = 0xff << shift;
        var value = (fixed[wordIndex] >>> shift) & 0xff;
        value ^= IMAGE_KEY.charCodeAt(j % IMAGE_KEY.length) & 0xff;
        fixed[wordIndex] = (fixed[wordIndex] & ~mask) | ((value << shift) & mask);
    }

    return CryptoJS.enc.Base64.stringify(CryptoJS.lib.WordArray.create(fixed, length));
}
