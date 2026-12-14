// Fanqie app API: device registration, key registration, comic search/detail/directory/chapter.

// Một device duy nhất cho mọi luồng (template 7.3.7.33): đăng ký và đổi device
// diễn ra tự động, không cần cấu hình thủ công.
var FQ_DEVICE_TYPE = "P30";
var FQ_DEVICE_BRAND = "HUAWEI";
var FQ_VERSION_CODE = "73733";
var FQ_VERSION_NAME = "7.3.7.33";
var FQ_CHANNEL = "43536163a";
var FQ_HOST = "https://api5-normal-sinfonlinec.fqnovel.com";
var FQ_SHARED_KEY = fqHexDecode("ac25c67ddd8f38c1b37a2348828e222e");
var FQ_SIGN_KEY = fqHexDecode("ac1adaae95a7af94a5114ab3b3a97dd80050aa0a39314c40528caec95256c28c");
var FQ_DEVICE_STORE = "fqweb_device";
var FQ_KEY_STORE = "fqweb_key";
var FQ_UA_REGISTER = "com.dragon.read/73733 (Linux; U; Android 12; zh_CN; P30; Build/S643.217451.03386707;tt-ok/3.12.13.4-tiktok)";
var FQ_UA_READ = "com.dragon.read.oversea.gp/73733 (Linux; U; Android 12; zh_CN; P30; Build/S643.217451.03386707;tt-ok/3.12.13.4-tiktok)";

function fqError(code, message) {
    var err = new Error(message);
    err.code = code;
    return err;
}

function fqStorageGet(key) {
    try {
        return localStorage.getItem(key);
    } catch (e) {
        return null;
    }
}

function fqStorageSet(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch (e) {
        // Storage is an optimization; the extension still works without it.
    }
}

function fqStorageRemove(key) {
    try {
        localStorage.removeItem(key);
    } catch (e) {
        // ignore
    }
}

function fqParseJson(text) {
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch (e) {
        return null;
    }
}

function fqIsNumericId(value) {
    return /^\d+$/.test(String(value || ""));
}

// Chỉ id và bộ ba định danh máy là khác nhau giữa các lần đăng ký; phần profile
// còn lại là hằng cố định nên dựng lại từ hằng số khi load, không cần lưu trữ.
function fqLoadDevice() {
    var data = fqParseJson(fqStorageGet(FQ_DEVICE_STORE));
    if (!data) return null;
    if (!fqIsNumericId(data.device_id) || !fqIsNumericId(data.install_id)) {
        fqStorageRemove(FQ_DEVICE_STORE);
        return null;
    }
    return {
        device_id: String(data.device_id),
        install_id: String(data.install_id),
        device_type: FQ_DEVICE_TYPE,
        device_brand: FQ_DEVICE_BRAND,
        os_version: "12",
        os_api: "31",
        version_code: FQ_VERSION_CODE,
        version_name: FQ_VERSION_NAME,
        channel: FQ_CHANNEL,
        cdid: data.cdid || "",
        openudid: data.openudid || "",
        clientudid: data.clientudid || "",
        source: "registered"
    };
}

function fqSaveDevice(device) {
    fqStorageSet(FQ_DEVICE_STORE, JSON.stringify({
        device_id: String(device.device_id),
        install_id: String(device.install_id),
        cdid: device.cdid || "",
        openudid: device.openudid || "",
        clientudid: device.clientudid || ""
    }));
}

function fqLoadKey() {
    var data = fqParseJson(fqStorageGet(FQ_KEY_STORE));
    if (!data || !data.key || !data.device_id || !data.install_id) return null;
    return data;
}

function fqSaveKey(device, keyInfo) {
    fqStorageSet(FQ_KEY_STORE, JSON.stringify({
        device_id: device.device_id,
        install_id: device.install_id,
        key: fqB64Encode(keyInfo.key),
        keyver: keyInfo.keyver
    }));
}

function fqClearKey() {
    fqStorageRemove(FQ_KEY_STORE);
}

function fqBuildQuery(pairs) {
    var out = [];
    var i;
    for (i = 0; i < pairs.length; i++) {
        out.push(encodeURIComponent(String(pairs[i][0])) + "=" + encodeURIComponent(String(pairs[i][1])));
    }
    return out.join("&");
}

function fqMergeHeaders(base, extra) {
    var out = {};
    var key;
    for (key in base) {
        if (Object.prototype.hasOwnProperty.call(base, key)) out[key] = base[key];
    }
    for (key in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, key)) out[key] = extra[key];
    }
    return out;
}

function fqDeviceIdBytesLE(deviceId) {
    var digits = String(deviceId || "").replace(/\D/g, "");
    if (!digits) digits = "0";
    var out = new Uint8Array(8);
    var i;
    for (i = 0; i < 8; i++) {
        var rem = 0;
        var quotient = [];
        var j;
        for (j = 0; j < digits.length; j++) {
            var cur = rem * 10 + (digits.charCodeAt(j) - 48);
            var q = Math.floor(cur / 256);
            rem = cur % 256;
            if (quotient.length || q) quotient.push(q);
        }
        out[i] = rem;
        if (!quotient.length) {
            digits = "0";
        } else {
            var next = "";
            for (j = 0; j < quotient.length; j++) next += String(quotient[j]);
            digits = next;
        }
    }
    return out;
}

function fqRegisterDevice() {
    var now = Date.now();
    var cdid = fqUuid();
    var openudid = fqRandomHex(16);
    var clientudid = fqUuid();
    var query = fqBuildQuery([
        ["ac", "wifi"], ["channel", FQ_CHANNEL], ["aid", "1967"], ["app_name", "novelapp"],
        ["version_code", FQ_VERSION_CODE], ["version_name", FQ_VERSION_NAME],
        ["device_platform", "android"], ["ssmix", "a"], ["device_type", FQ_DEVICE_TYPE],
        ["device_brand", FQ_DEVICE_BRAND], ["language", "zh"], ["os_api", "31"],
        ["os_version", "12"], ["openudid", openudid], ["manifest_version_code", FQ_VERSION_CODE],
        ["resolution", "1280*720"], ["dpi", "240"], ["update_version_code", FQ_VERSION_CODE],
        ["_rticket", String(now)], ["cdid", cdid]
    ]);
    var body = JSON.stringify({
        magic_tag: "ss_app_log",
        header: {
            display_name: "番茄小说",
            update_version_code: 73733,
            manifest_version_code: 73733,
            aid: 1967,
            channel: FQ_CHANNEL,
            package: "com.dragon.read",
            app_version: FQ_VERSION_NAME,
            version_code: 73733,
            sdk_version: "3.7.2.cn",
            os: "Android",
            os_version: "12",
            os_api: 31,
            device_model: FQ_DEVICE_TYPE,
            device_brand: FQ_DEVICE_BRAND,
            device_manufacturer: FQ_DEVICE_BRAND,
            cpu_abi: "arm64-v8a",
            density_dpi: 240,
            resolution: "1280x720",
            language: "zh",
            timezone: 8,
            access: "wifi",
            not_request_sender: 0,
            rom_version: "S643.217451.03386707",
            cdid: cdid,
            openudid: openudid,
            clientudid: clientudid,
            region: "CN",
            tz_name: "Asia/Shanghai",
            tz_offset: 28800,
            sim_region: "cn",
            req_id: fqUuid(),
            apk_first_install_time: now - 86400000,
            is_system_app: 0,
            sdk_flavor: "china"
        },
        _gen_time: now
    });
    var response = fetch("https://log.snssdk.com/service/2/device_register/?" + query, {
        method: "POST",
        headers: {
            "User-Agent": FQ_UA_REGISTER,
            "Content-Type": "application/json; charset=utf-8",
            "Accept-Encoding": "identity"
        },
        body: body,
        timeout: 30000
    });
    if (!response.ok) throw fqError("HTTP", "device_register HTTP " + response.status);
    var text = response.text();
    var json = fqParseJson(text);
    var deviceId = json ? (json.device_id_str || json.device_id) : null;
    var installId = json ? (json.install_id_str || json.install_id) : null;
    if (!deviceId || !installId) {
        throw fqError("REGISTER", "device_register không trả về device_id/install_id: " + String(text).substring(0, 200));
    }
    return {
        device_id: String(deviceId),
        install_id: String(installId),
        device_type: FQ_DEVICE_TYPE,
        device_brand: FQ_DEVICE_BRAND,
        os_version: "12",
        os_api: "31",
        version_code: FQ_VERSION_CODE,
        version_name: FQ_VERSION_NAME,
        channel: FQ_CHANNEL,
        cdid: cdid,
        openudid: openudid,
        clientudid: clientudid,
        source: "registered"
    };
}

function fqResolveDevice() {
    var saved = fqLoadDevice();
    if (saved && saved.device_type === FQ_DEVICE_TYPE) return saved;
    if (saved) fqStorageRemove(FQ_DEVICE_STORE);
    return fqRegisterDevice();
}

function fqRegisterAndSaveDevice() {
    var device = fqRegisterDevice();
    fqSaveDevice(device);
    fqClearKey();
    var keyInfo = fqRegisterKey(device);
    fqSaveKey(device, keyInfo);
    return { device: device, key: keyInfo };
}

function fqCommonQuery(device, tsMs, extraPairs) {
    var pairs = [
        ["iid", device.install_id],
        ["device_id", device.device_id],
        ["ac", "wifi"],
        ["channel", device.channel || FQ_CHANNEL],
        ["aid", "1967"],
        ["app_name", "novelapp"],
        ["version_code", device.version_code || FQ_VERSION_CODE],
        ["version_name", device.version_name || FQ_VERSION_NAME],
        ["device_platform", "android"],
        ["os", "android"],
        ["ssmix", "a"],
        ["device_type", device.device_type || FQ_DEVICE_TYPE],
        ["device_brand", device.device_brand || FQ_DEVICE_BRAND],
        ["language", "zh"],
        ["os_api", device.os_api || "31"],
        ["os_version", device.os_version || "12"],
        ["manifest_version_code", device.version_code || FQ_VERSION_CODE],
        ["resolution", "1280*720"],
        ["dpi", "240"],
        ["update_version_code", device.version_code || FQ_VERSION_CODE],
        ["_rticket", String(tsMs)],
        ["host_abi", "arm64-v8a"],
        ["cdid", device.cdid || ""],
        ["openudid", device.openudid || ""]
    ];
    if (extraPairs) pairs = pairs.concat(extraPairs);
    return fqBuildQuery(pairs);
}

function fqAppHeaders(url, device, tsMs) {
    var headers = {
        "User-Agent": FQ_UA_READ,
        "Accept": "application/json; charset=utf-8,application/x-protobuf",
        "Accept-Encoding": "identity",
        "sdk-version": "2",
        "passport-sdk-version": "50564",
        "lc": "101",
        "x-tt-store-region": "cn-zj",
        "x-tt-store-region-src": "did",
        "x-vc-bdturing-sdk-version": "3.7.2.cn",
        "x-xs-from-web": "0",
        "x-reading-request": String(tsMs) + "-" + fqRandomHex(8),
        "Cookie": "store-region=cn-zj; store-region-src=did; install_id=" + device.install_id
    };
    return fqMergeHeaders(headers, fqSignHeaders(url, device, tsMs));
}

function fqRegisterKey(device) {
    var tsMs = Date.now();
    var url = FQ_HOST + "/reading/crypt/registerkey?" + fqCommonQuery(device, tsMs, null);
    var iv = fqUtf8Encode(fqRandomHex(16));
    var plain16 = fqConcat(fqDeviceIdBytesLE(device.device_id), new Uint8Array(8));
    var encrypted = fqAesEncrypt(FQ_SHARED_KEY, iv, plain16);
    var body = JSON.stringify({ content: fqB64Encode(fqConcat(iv, encrypted)), keyver: 1 });
    var headers = fqAppHeaders(url, device, tsMs);
    headers["Content-Type"] = "application/json";
    var response = fetch(url, { method: "POST", headers: headers, body: body, timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "registerkey HTTP " + response.status);
    var text = response.text();
    var json = fqParseJson(text);
    if (!json || !json.data || !json.data.key) {
        throw fqError("KEY", "registerkey không trả về key: " + String(text).substring(0, 200));
    }
    var buf = fqB64Decode(json.data.key);
    if (buf.length < 17) throw fqError("KEY", "registerkey trả về key không hợp lệ.");
    var key = fqAesDecrypt(FQ_SHARED_KEY, buf.subarray(0, 16), buf.subarray(16));
    return { key: key, keyver: String(json.data.keyver || "") };
}

function fqGetKey(device) {
    var cached = fqLoadKey();
    if (cached && cached.device_id === device.device_id && cached.install_id === device.install_id) {
        try {
            return { key: fqB64Decode(cached.key), keyver: cached.keyver || "" };
        } catch (e) {
            fqClearKey();
        }
    }
    var keyInfo = fqRegisterKey(device);
    fqSaveKey(device, keyInfo);
    return keyInfo;
}

function fqFetchChapterData(device, itemId, bookId) {
    var tsMs = Date.now();
    var query = fqCommonQuery(device, tsMs, [
        ["item_ids", String(itemId)],
        ["key_register_ts", "0"],
        ["book_id", String(bookId || "0")],
        ["req_type", "1"]
    ]);
    var url = FQ_HOST + "/reading/reader/batch_full/v?" + query;
    var response = fetch(url, { headers: fqAppHeaders(url, device, tsMs), timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "chapter HTTP " + response.status);
    var text = response.text();
    if (!text) {
        throw fqError("DEVICE_INVALID", "Device hiện tại không đọc được nội dung (có thể đã bị thu hồi).");
    }
    var json = fqParseJson(text);
    if (!json) throw fqError("API", "Phản hồi chapter không phải JSON.");
    if (json.code !== 0) {
        throw fqError("DEVICE_INVALID", "Fanqie báo lỗi: " + (json.message || json.code) + " (code=" + json.code + ")");
    }
    var item = json.data ? json.data[String(itemId)] : null;
    if (!item || !item.content || item.content === "Invalid") {
        throw fqError("DEVICE_INVALID", "Device hiện tại không đọc được nội dung (có thể đã bị thu hồi).");
    }
    return item;
}

function fqDecryptChapterData(data, key) {
    if (data.crypt_status !== undefined && String(data.crypt_status) !== "0") {
        return String(data.content || "");
    }
    var encrypted = fqB64Decode(data.content);
    if (encrypted.length < 17) throw fqError("DECRYPT", "Nội dung chapter quá ngắn.");
    var plain = fqAesDecrypt(key, encrypted.subarray(0, 16), encrypted.subarray(16));
    // fqGunzip returns the input unchanged when the payload is not a gzip stream.
    plain = fqGunzip(plain);
    return fqUtf8Decode(plain);
}

function fqWebBase() {
    if (typeof BASE_URL !== "undefined" && BASE_URL) return String(BASE_URL);
    return "https://fanqienovel.com";
}

function fqComicBookId(url) {
    var text = String(url || "");
    var match = text.match(/\/page\/(\d+)/);
    if (!match) match = text.match(/[?&]book_id=(\d+)/);
    return match ? match[1] : "";
}

function fqIsComicBook(book) {
    if (!book) return false;
    var hasSignal = false;
    var genre = book.genre;
    var genreType = book.genre_type;
    var comicType = book.comic_book_type;
    var platform = book.platform;
    if (genre !== undefined && genre !== null && genre !== "") {
        hasSignal = true;
        if (String(genre) === "1") return true;
    }
    if (genreType !== undefined && genreType !== null && genreType !== "") {
        hasSignal = true;
        if (String(genreType) === "110") return true;
    }
    if (comicType !== undefined && comicType !== null && comicType !== "") {
        hasSignal = true;
        if (String(comicType) === "1") return true;
    }
    if (platform !== undefined && platform !== null && platform !== "") {
        hasSignal = true;
        if (String(platform) === "1") return true;
    }
    return !hasSignal;
}

function fqBookDetail(device, bookId) {
    var tsMs = Date.now();
    var url = FQ_HOST + "/reading/bookapi/detail/v?" + fqCommonQuery(device, tsMs, [["book_id", String(bookId)]]);
    var response = fetch(url, { headers: fqAppHeaders(url, device, tsMs), timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "Fanqie HTTP " + response.status);
    var json = fqParseJson(response.text());
    if (!json || json.code !== 0 || !json.data) {
        throw fqError("API", "Fanqie báo lỗi: " + ((json && json.message) || "không trả về thông tin truyện"));
    }
    return json.data;
}

function fqBookDirectory(device, bookId) {
    var tsMs = Date.now();
    var url = FQ_HOST + "/reading/bookapi/directory/all_items/v?" + fqCommonQuery(device, tsMs, [
        ["book_id", String(bookId)],
        ["need_version", "true"]
    ]);
    var response = fetch(url, { headers: fqAppHeaders(url, device, tsMs), timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "Fanqie HTTP " + response.status);
    var json = fqParseJson(response.text());
    if (!json || json.code !== 0 || !json.data) {
        throw fqError("API", "Fanqie báo lỗi: " + ((json && json.message) || "không trả về danh sách chương"));
    }
    var list = json.data.item_data_list || json.data.item_list || [];
    if (!list || !list.length) throw fqError("EMPTY", "Fanqie không trả về danh sách chương.");
    return list;
}

function fqSearchComics(device, query, offset, passback, count) {
    var pairs = [
        ["bookshelf_search_plan", "4"],
        ["offset", String(offset === undefined || offset === null ? 0 : offset)],
        ["user_is_login", "1"],
        ["bookstore_tab", "2"],
        ["passback", String(passback === undefined || passback === null ? "0" : passback)],
        ["query", String(query || "")],
        ["count", String(count || 10)],
        ["search_source", "1"],
        ["clicked_content", "search_history"],
        ["use_lynx", "false"],
        ["use_correct", "true"],
        ["tab_type", "8"],
        ["tab_name", "store"],
        ["pad_column_cover", "0"],
        ["is_first_enter_search", "false"],
        ["gender", "2"],
        ["need_personal_recommend", "1"],
        ["player_so_load", "1"],
        ["is_android_pad_screen", "0"]
    ];
    var tsMs = Date.now();
    var url = FQ_HOST + "/reading/bookapi/search/tab/v?" + fqBuildQuery(pairs) + "&" + fqCommonQuery(device, tsMs, null);
    var response = fetch(url, { headers: fqAppHeaders(url, device, tsMs), timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "Fanqie HTTP " + response.status);
    var json = fqParseJson(response.text());
    if (!json || json.code !== 0) {
        throw fqError("API", "Fanqie báo lỗi: " + ((json && json.message) || "tìm kiếm thất bại"));
    }
    var tabs = json.search_tabs || [];
    var i;
    for (i = 0; i < tabs.length; i++) {
        if (String(tabs[i].tab_type) === "8") return tabs[i];
    }
    throw fqError("API", "Fanqie không trả về tab truyện tranh.");
}

function fqSearchComicItems(tab) {
    var out = [];
    var seen = {};
    var cells = tab && tab.data ? tab.data : [];
    var i;
    var j;
    for (i = 0; i < cells.length; i++) {
        var books = cells[i].book_data || [];
        for (j = 0; j < books.length; j++) {
            var book = books[j];
            var bookId = String(book.book_id || "");
            if (!bookId || !book.book_name || seen[bookId]) continue;
            seen[bookId] = true;
            var description = [];
            if (book.author) description.push("作者: " + book.author);
            if (book.category) description.push(String(book.category));
            if (book.creation_status !== undefined && book.creation_status !== null && String(book.creation_status) !== "") {
                description.push(String(book.creation_status) === "1" ? "连载中" : "已完结");
            }
            out.push({
                name: String(book.book_name),
                link: fqWebBase() + "/page/" + bookId,
                cover: String(book.thumb_url || book.detail_page_thumb_url || ""),
                description: description.join(" • "),
                host: fqWebBase()
            });
        }
    }
    return out;
}

function fqParseComicPayload(text) {
    var raw = String(text || "").replace(/^\uFEFF/, "").replace(/^\s+|\s+$/g, "");
    var json = fqParseJson(raw);
    if (!json) {
        var start = raw.indexOf("{");
        var end = raw.lastIndexOf("}");
        if (start >= 0 && end > start) json = fqParseJson(raw.substring(start, end + 1));
    }
    return json;
}

function fqComicImageUrl(value) {
    var url = String(value || "");
    if (!url) return "";
    if (url.indexOf("//") === 0) return "https:" + url;
    if (/^https?:\/\//i.test(url)) return url;
    return "https://p3-novel.byteimg.com/origin/" + url.replace(/^\/+/, "");
}

function fqFetchAndDecryptComic(device, itemId, bookId) {
    var keyInfo = fqGetKey(device);
    var data;
    try {
        data = fqFetchChapterData(device, itemId, bookId);
    } catch (e) {
        if (e && e.code === "DEVICE_INVALID") {
            fqClearKey();
            keyInfo = fqRegisterKey(device);
            fqSaveKey(device, keyInfo);
            data = fqFetchChapterData(device, itemId, bookId);
        } else {
            throw e;
        }
    }
    if (data.key_version && String(data.key_version) !== String(keyInfo.keyver)) {
        keyInfo = fqRegisterKey(device);
        fqSaveKey(device, keyInfo);
        data = fqFetchChapterData(device, itemId, bookId);
    }
    var plain;
    try {
        plain = fqDecryptChapterData(data, keyInfo.key);
    } catch (e) {
        keyInfo = fqRegisterKey(device);
        fqSaveKey(device, keyInfo);
        data = fqFetchChapterData(device, itemId, bookId);
        plain = fqDecryptChapterData(data, keyInfo.key);
    }
    return { device: device, data: data, plain: plain };
}

function fqGetComicChapter(device, itemId, bookId) {
    var result;
    try {
        result = fqFetchAndDecryptComic(device, itemId, bookId);
    } catch (e) {
        if (!(e && e.code === "DEVICE_INVALID")) throw e;
        // Device bị server từ chối cấp nội dung: tự đổi device mới đúng một lần rồi thử lại.
        var fresh = fqRegisterAndSaveDevice();
        try {
            result = fqFetchAndDecryptComic(fresh.device, itemId, bookId);
        } catch (e2) {
            if (e2 && e2.code === "DEVICE_INVALID") {
                throw fqError("DEVICE_INVALID", "Device mới vẫn không đọc được nội dung (có thể đã bị thu hồi hoặc máy chủ từ chối).");
            }
            throw e2;
        }
        device = fresh.device;
    }
    var data = result.data;
    var plain = result.plain;

    var payload = fqParseComicPayload(plain);
    if (!payload) throw fqError("API", "Không đọc được dữ liệu ảnh của chương.");
    var pics = payload.picInfos && payload.picInfos.length ? payload.picInfos : payload.lowPicInfos;
    if (!pics || !pics.length) throw fqError("EMPTY", "Chương này không có ảnh.");

    var encryptKey = String(payload.encrypt_key || payload.key || "");
    var encrypted = encryptKey.length === 64;
    if (String(payload.encrypt) === "true" && !encryptKey) {
        throw fqError("DECRYPT", "Chương thiếu khóa giải mã ảnh.");
    }
    if (encryptKey && !encrypted) {
        throw fqError("DECRYPT", "Khóa giải mã ảnh không hợp lệ.");
    }

    var images = [];
    var keyEntries = [];
    var i;
    for (i = 0; i < pics.length; i++) {
        var pic = pics[i] || {};
        var picUrl = fqComicImageUrl(pic.picUrl || pic.pic_url || "");
        if (!picUrl) continue;
        var md5 = String(pic.md5 || "");
        var image = { link: picUrl };
        var width = parseInt(pic.width, 10);
        var height = parseInt(pic.height, 10);
        if (width > 0) image.width = width;
        if (height > 0) image.height = height;
        if (encrypted) {
            image.link = fqComicImageLink(picUrl, encryptKey, md5);
            image.script = "comic_image.js";
            keyEntries.push({ url: picUrl, key: encryptKey, md5: md5 });
        }
        images.push(image);
    }
    if (!images.length) throw fqError("EMPTY", "Chương này không có ảnh.");
    if (keyEntries.length) fqComicSaveImageKeys(keyEntries);
    return { title: data.title || "", images: images };
}

// batch_full bắt buộc book_id thật (book_id=0 bị trả code 101021), nên suy ra từ
// trang web /reader/{item_id}: state chứa chapterData.bookId của chương đó.
// Chỉ dùng cho các link chương cũ không mang book_id trong URL.
function fqResolveBookId(itemId) {
    try {
        var response = fetch(fqWebBase() + "/reader/" + encodeURIComponent(String(itemId)), {
            headers: { "user-agent": UserAgent.chrome() },
            timeout: 30000
        });
        if (!response.ok) return "";
        var text = response.text() || "";
        var match = text.match(/"chapterData"\s*:\s*\{[\s\S]*?"bookId"\s*:\s*"?(\d+)"/);
        if (!match) match = text.match(/"bookId"\s*:\s*"?(\d+)"/);
        return match ? match[1] : "";
    } catch (e) {
        return "";
    }
}

function fqExtractItemId(url) {
    var text = String(url || "");
    var match = text.match(/[?&]item_id=(\d+)/);
    if (!match) match = text.match(/\/reader\/(\d+)/);
    if (!match) match = text.match(/\/(\d+)(?:[\/?#]|$)/);
    if (!match) match = text.match(/(\d+)\s*$/);
    return match ? match[1] : "";
}

function fqErrorMessage(error) {
    if (error && error.message) return error.message;
    return String(error || "Lỗi không xác định");
}
