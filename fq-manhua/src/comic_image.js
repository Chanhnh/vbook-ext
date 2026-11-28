load('crypto.js');
load('fq-crypto.js');
load('fq-image.js');
load('fq-image-cache.js');

function fqComicLooksLikeImage(data) {
    if (data.length < 4) return false;
    if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return true;
    if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return true;
    if (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46) return true;
    return data.length >= 12 && data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46 &&
        data[8] === 0x57 && data[9] === 0x45 && data[10] === 0x42 && data[11] === 0x50;
}

function fqComicDecryptImageBase64(base64, key, expectedMd5) {
    var data = CryptoJS.enc.Base64.parse(base64);
    var length = Number(data.sigBytes);
    if (length < 28) throw new Error("Ảnh mã hóa quá ngắn.");

    // Fanqie sends 12 bytes of IV, ciphertext, then a 16-byte GCM tag.
    var tagAt = length - 16;
    var wordArray = CryptoJS.lib.WordArray;
    var iv = wordArray.create(data.words.slice(0, 3), 12);
    var ciphertext = wordArray.create(data.words.slice(3, Math.ceil(tagAt / 4)), tagAt - 12);
    var tag = fqBytesToWordArray(fqWordArrayToBytes(data, tagAt));
    var image;
    try {
        image = CryptoJS.AES.decryptGcm({ ciphertext: ciphertext, tag: tag }, key, { iv: iv });
    } catch (e) {
        throw new Error("Ảnh không vượt qua kiểm tra GCM.");
    }
    if (!image || !(image.sigBytes > 0) || !fqComicLooksLikeImage(fqWordArrayToBytes(image, 0, Math.min(12, image.sigBytes)))) {
        throw new Error("Ảnh giải mã không hợp lệ.");
    }
    if (expectedMd5 && image.sigBytes <= 65536 &&
        CryptoJS.MD5(image).toString(CryptoJS.enc.Hex) !== String(expectedMd5).toLowerCase()) {
        throw new Error("Ảnh giải mã không hợp lệ.");
    }
    return String(image.toString(CryptoJS.enc.Base64));
}

function execute(link) {
    var info = fqComicImageInfo(link);
    if (!info.key) throw new Error("Ảnh thiếu khóa giải mã.");
    if (!/^[a-f0-9]{64}$/i.test(info.key)) throw new Error("Khóa ảnh không phải AES-256.");
    var cacheId = fqComicImageCacheIdentity(info);
    var cached = fqComicImageCacheGet(cacheId);
    if (cached) return cached;

    var response = fetch(info.url, {
        headers: { "User-Agent": UserAgent.chrome(), "Referer": "https://fanqienovel.com/" },
        timeout: 60000
    });
    if (!response.ok) throw new Error("Không tải được ảnh (HTTP " + response.status + ").");
    var image = fqComicDecryptImageBase64(String(response.base64() || ""), info.key, info.md5);
    fqComicImageCachePut(cacheId, image);
    return image;
}
