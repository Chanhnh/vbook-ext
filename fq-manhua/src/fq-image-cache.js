// Fixed slots bound the cache even when reader image scripts run concurrently.
var FQ_PLAIN_IMAGE_CACHE_PREFIX = "fqweb_comic_plain_v1_";
var FQ_PLAIN_IMAGE_CACHE_SLOTS = 12;
var FQ_PLAIN_IMAGE_CACHE_MAX_CHARS = 1048576;

function fqComicImageCacheIdentity(info) {
    var url = String(info.url || "");
    var queryAt = url.indexOf("?");
    if (queryAt >= 0) {
        var parts = url.substring(queryAt + 1).split("&");
        var keep = [];
        for (var i = 0; i < parts.length; i++) {
            // Signed-URL expiry changes without changing the image or its key.
            if (!/^(x-expires|x-signature)=/i.test(parts[i])) keep.push(parts[i]);
        }
        url = url.substring(0, queryAt) + (keep.length ? "?" + keep.join("&") : "");
    }
    return fqMd5Hex(url + "|" + info.key + "|" + info.md5);
}

function fqComicImageCacheSlot(id) {
    return FQ_PLAIN_IMAGE_CACHE_PREFIX + (parseInt(id.substring(0, 8), 16) % FQ_PLAIN_IMAGE_CACHE_SLOTS);
}

function fqComicImageCacheGet(id) {
    try {
        var text = cacheStorage.getItem(fqComicImageCacheSlot(id));
        if (!text) return "";
        var entry = JSON.parse(String(text));
        if (entry.id === id && typeof entry.image === "string" &&
            entry.image.length > 0 && entry.image.length <= FQ_PLAIN_IMAGE_CACHE_MAX_CHARS) {
            return entry.image;
        }
    } catch (e) {
        // Cache availability must not prevent reading an image.
    }
    return "";
}

function fqComicImageCachePut(id, image) {
    if (!image || image.length > FQ_PLAIN_IMAGE_CACHE_MAX_CHARS) return;
    try {
        cacheStorage.setItem(fqComicImageCacheSlot(id), JSON.stringify({ id: id, image: image }));
    } catch (e) {
        // The reader can still use the freshly decoded image.
    }
}
