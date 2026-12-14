// Fanqie app API: device registration, key registration, chapter fetch/decrypt.

// Một device duy nhất cho mọi luồng (template 7.3.7.33, xem khối hằng FQ_* cho luồng reading ở cuối file):
// đăng ký và đổi device diễn ra tự động, không cần cấu hình thủ công.
var FQ_API_BASE = "https://api5-normal-sinfonlineb.fqnovel.com";
var FQ_SHARED_KEY = fqHexDecode("ac25c67ddd8f38c1b37a2348828e222e");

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

function fqApiFetchJson(url, userAgent, device) {
    var headers = fqSignHeaders(url, device || null, Date.now());
    headers = fqMergeHeaders(headers, { "User-Agent": userAgent || "com.dragon.read" });
    var response = fetch(url, { headers: headers, timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "Fanqie HTTP " + response.status);
    var text = response.text();
    if (!text) {
        throw fqError("DEVICE_INVALID", "Device hiện tại không gọi được API (có thể đã bị thu hồi).");
    }
    var json = fqParseJson(text);
    if (!json) throw fqError("API", "Phản hồi Fanqie không phải JSON.");
    if (json.code !== 0) throw fqError("API", "Fanqie báo lỗi: " + (json.message || json.code));
    return json;
}

function fqFetchBookmallTab(device, tabType, offset, sessionId, tabIndex) {
    var idx = String(tabIndex === undefined || tabIndex === null || tabIndex === "" ? "0" : tabIndex);
    // Phân trang của tab này chỉ hoạt động với đúng bộ tham số mẫu của app
    // (server trả cell_data rỗng cho các trang sau nếu gửi thiếu tham số),
    // nên giữ nguyên template này và chỉ thay device_id/iid/offset/session/tab.
    var pairs = [
        ["ClickedContent", ""], ["ac", "wifi"], ["after_genre_preference_popup", "0"], ["aid", "1967"],
        ["app_dark_mode", "0"], ["app_mini_window", "0"], ["app_name", "novelapp"], ["auth_aweme", "false"],
        ["auth_backward", "true"], ["battery_pct", "10"], ["book_id", "0"], ["bottom_tab_type", "0"],
        ["channel", FQ_CHANNEL], ["charging", "0"], ["classic_tab_style", "v3"], ["client_req_type", "1"],
        ["client_template", "0"], ["cold_start_is_double_gd", "false"], ["cold_start_session", "1"],
        ["cold_start_session_cnt_in_day", "2"], ["cold_start_session_cnt_in_life", "2"], ["compliance_status", "0"],
        ["current_name", ""], ["current_volume", "0"], ["device_brand", "Redmi"], ["device_id", device.device_id],
        ["device_level", "3"], ["device_platform", "android"], ["device_type", "25053RT47C"],
        ["disable_digg_stat", "false"], ["down_speed", "51430"], ["dpi", "520"], ["dragon_device_type", "phone"],
        ["ecom_impression_start_time", "0"], ["ecom_refresh_type", "0"], ["enable_search_box_collapse", "false"],
        ["first_use_category_select", "false"], ["font_scale", "100"], ["har_status", "0"], ["host_abi", "arm64-v8a"],
        ["iid", device.install_id], ["is_android_pad_screen", "0"], ["is_power_save_mode", "0"],
        ["landing_bottom_tab_type", "0"], ["language", "zh"], ["last_search_query_from_rec", "false"],
        ["last_session_video_tab_type", "0"], ["last_tab_index", idx], ["last_tab_type", "0"],
        ["lore_tab_style", "v5"], ["manifest_version_code", FQ_VERSION_CODE], ["migration_top_tab_enable", "false"],
        ["need_personal_recommend", "1"], ["network_type", "4"], ["normal_session_cnt_in_day", "6"],
        ["normal_session_cnt_in_life", "6"],
        ["offset", String(offset === undefined || offset === null || offset === "" ? "0" : offset)],
        ["os", "android"], ["os_api", "36"], ["os_version", "16"],
        ["pad_column_cover", "0"], ["pad_column_detail", "0"], ["page_entry_time", "0"],
        ["player_so_load", "1"], ["pv_player", FQ_VERSION_CODE], ["req_rank_algo", "101"], ["req_rank_category_id", "0"],
        ["resolution", "1280*2620"], ["rom_version", "miui_V816_OS3.0.9.0.WOLCNXM"], ["screen_brightness", "36"],
        ["screen_width_px", "1281"], ["ssmix", "a"], ["sys_dark_mode", "0"], ["sys_mini_window", "1"],
        ["tab_index", idx], ["tab_type", String(tabType || "2")], ["top_tab_extra", ""],
        ["unlimited_short_series_change_type", "0"], ["unlimited_short_series_next_offset", "0"],
        ["update_version_code", FQ_VERSION_CODE], ["version_code", FQ_VERSION_CODE], ["version_name", FQ_VERSION_NAME],
        ["video_tab_cold_start", "0"], ["video_type_preferences_str", "[]"]
    ];
    if (sessionId) pairs.push(["session_id", String(sessionId)]);
    var url = FQ_API_BASE + "/reading/bookapi/bookmall/tab/v?" + fqBuildQuery(pairs);
    var json = fqApiFetchJson(url, "com.dragon.read", device);
    if (!json.data) throw fqError("API", "API gợi ý Fanqie không trả về data.");
    return json.data;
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

function fqNormalizeChapterText(text) {
    return String(text || "").replace(/[\s\u200b\u200c\u200d\ufeff]+/g, "");
}

function fqStripAttributes(html) {
    return String(html || "")
        .replace(/\s+(?:p_idx|e_idx|e_order)="[^"]*"/gi, "")
        .replace(/\s+(?:p_idx|e_idx|e_order)='[^']*'/gi, "");
}

function fqExtractBookId(url) {
    var text = String(url || "");
    var match = text.match(/[?&]book_id=(\d+)/);
    if (!match) match = text.match(/\/page\/(\d+)/);
    return match ? match[1] : "";
}

function fqFetchParagraphCommentCounts(device, itemId, itemVersion) {
    try {
        var deviceId = device && device.device_id ? String(device.device_id) : "";
        var query = "aid=1967&device_id=" + encodeURIComponent(deviceId) + "&version_code=" + FQ_VERSION_CODE + "&device_platform=android&version_name=" + FQ_VERSION_NAME;
        var url = "https://api5-normal-sinfonlineb.fqnovel.com/novel/commentapi/idea/list/" + encodeURIComponent(String(itemId)) + "/v1/?" + query;
        var body = {
            "comment_source": 3,
            "compliance_status": 0,
            "item_id": String(itemId),
            "item_version": String(itemVersion || ""),
            "server_channel": 7
        };
        var serialized = JSON.stringify(body);
        var headers = fqSignHeaders(url, device, Date.now());
        headers["User-Agent"] = "com.dragon.read";
        headers["Content-Type"] = "application/json; charset=utf-8";

        var response = fetch(url, {
            method: "POST",
            headers: headers,
            body: serialized,
            timeout: 10000
        });
        if (!response.ok) return { data: {}, item_version: "" };
        var text = response.text();
        if (!text) return { data: {}, item_version: "" };
        var json = fqParseJson(text);
        if (!json || !json.data) return { data: {}, item_version: "" };
        return {
            data: json.data.data || {},
            item_version: json.data.item_version ? String(json.data.item_version) : ""
        };
    } catch (e) {
        return { data: {}, item_version: "" };
    }
}

function fqExtractParagraphIndex(attrs, content) {
    var m = String(attrs || "").match(/[\s]idx=["']?(\d+)["']?/i);
    if (m) return m[1];
    if (content) {
        var blk = String(content || "").match(/<blk\b[^>]*[\s](?:p_idx|idx)=["']?(\d+)["']?/i);
        if (blk) return blk[1];
    }
    var p = String(attrs || "").match(/[\s]p_idx=["']?(\d+)["']?/i);
    if (p && p[1] !== "40000") return p[1];
    return null;
}

function fqDecorateChapterParagraphs(html, bookId, itemId, itemVersion, countMap, deviceId) {
    if (!html) return "";
    var res = String(html);
    if (countMap && typeof countMap === "object") {
        res = res.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, function(match, attrs, content) {
            var idx = fqExtractParagraphIndex(attrs, content);
            var clean = content.replace(/<blk\b[^>]*>/gi, "").replace(/<\/blk>/gi, "");
            if (!idx && idx !== "0") return "<p>" + clean + "</p>";
            var info = countMap[idx];
            var count = info ? (info.count || 0) : 0;
            if (count > 0) {
                var input = "book_id=" + encodeURIComponent(String(bookId || "")) +
                            "&item_id=" + encodeURIComponent(String(itemId || "")) +
                            "&item_version=" + encodeURIComponent(String(itemVersion || "")) +
                            "&para_index=" + encodeURIComponent(String(idx)) +
                            (deviceId ? "&device_id=" + encodeURIComponent(String(deviceId)) : "");
                return '<p idx="' + idx + '">' + clean + '<comment count="' + count + '" input="' + input + '" script="para_comment.js"></comment></p>';
            }
            return '<p idx="' + idx + '">' + clean + '</p>';
        });

        res = res.replace(/<blk\b([^>]*)>([\s\S]*?)<\/blk>/gi, function(match, attrs, content) {
            var idx = fqExtractParagraphIndex(attrs, "");
            if (!idx && idx !== "0") return "<p>" + content + "</p>";
            var info = countMap[idx];
            var count = info ? (info.count || 0) : 0;
            if (count > 0) {
                var input = "book_id=" + encodeURIComponent(String(bookId || "")) +
                            "&item_id=" + encodeURIComponent(String(itemId || "")) +
                            "&item_version=" + encodeURIComponent(String(itemVersion || "")) +
                            "&para_index=" + encodeURIComponent(String(idx)) +
                            (deviceId ? "&device_id=" + encodeURIComponent(String(deviceId)) : "");
                return '<p idx="' + idx + '">' + content + '<comment count="' + count + '" input="' + input + '" script="para_comment.js"></comment></p>';
            }
            return '<p idx="' + idx + '">' + content + '</p>';
        });
    }

    res = fqStripAttributes(res);
    res = res.replace(/<blk\b[^>]*>/gi, "").replace(/<\/blk>/gi, "");
    res = res.replace(/<br\s*\/?>/gi, "\n");
    res = res.replace(/>\s*\n\s*</g, "><");
    res = res.replace(/\n+/g, "<br><br>");
    return res.replace(/^\s+|\s+$/g, "");
}

function fqFallbackChapterHtml(raw, title, bookId, itemId, itemVersion, countMap, deviceId) {
    var html = String(raw || "");
    html = html.replace(/<\?xml[^>]*\?>/gi, "");
    html = html.replace(/<!DOCTYPE[^>]*>/gi, "");
    html = html.replace(/<head[\s\S]*?<\/head>/gi, "");
    html = html.replace(/<style[\s\S]*?<\/style>/gi, "");
    html = html.replace(/<script[\s\S]*?<\/script>/gi, "");
    html = html.replace(/<header[\s\S]*?<\/header>/gi, "");
    var h1 = html.match(/<(?:h1|h2|h3)\b[^>]*>([\s\S]*?)<\/(?:h1|h2|h3)>/i);
    if (!title && h1) title = h1[1].replace(/<[^>]+>/g, "");
    html = html.replace(/<(?:h1|h2|h3)\b[^>]*>[\s\S]*?<\/(?:h1|h2|h3)>/i, "");
    var bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch) html = bodyMatch[1];
    html = fqDecorateChapterParagraphs(html, bookId, itemId, itemVersion, countMap, deviceId);
    return { html: html, title: String(title || "").replace(/<[^>]+>/g, "").replace(/^\s+|\s+$/g, "") };
}

function fqParseChapterHtml(raw, title, bookId, itemId, itemVersion, countMap, deviceId) {
    var html = String(raw || "");
    var sourceTitle = String(title || "");
    if (!html.replace(/\s+/g, "")) throw fqError("EMPTY", "Nội dung chương trống.");
    if (html.replace(/^\s+/, "").charAt(0) !== "<") {
        var asJson = fqParseJson(html);
        if (asJson && typeof asJson.content === "string") html = asJson.content;
    }
    var doc = null;
    try {
        doc = Html.parse(html.replace(/<\?xml[^>]*\?>/gi, "").replace(/<!DOCTYPE[^>]*>/gi, ""));
    } catch (e) {
        doc = null;
    }
    if (!doc) return fqFallbackChapterHtml(html, sourceTitle, bookId, itemId, itemVersion, countMap, deviceId);
    try {
        doc.select("style").remove();
        doc.select("script").remove();
        doc.select("link").remove();
        doc.select("div.pageBg").remove();
    } catch (e) {
        // Older jsoup builds may lack one of these selectors; the fallback still applies.
    }
    var heading = null;
    try {
        heading = doc.select("h1, h2, h3").first();
    } catch (e) {
        heading = null;
    }
    if (heading) {
        var headingText = heading.text();
        var cls = heading.attr("class") || "";
        if (!sourceTitle) sourceTitle = headingText;
        if (cls.indexOf("chapterTitle") >= 0 || fqNormalizeChapterText(headingText) === fqNormalizeChapterText(sourceTitle)) {
            heading.remove();
        }
    }
    var body = null;
    try {
        body = doc.select("body").first();
        if (!body) body = doc.select("html").first();
    } catch (e) {
        body = null;
    }
    if (body) html = body.html();

    html = fqDecorateChapterParagraphs(html, bookId, itemId, itemVersion, countMap, deviceId);
    if (!html) throw fqError("EMPTY", "Nội dung chương trống.");
    return {
        html: html,
        title: String(sourceTitle || "").replace(/<[^>]+>/g, "").replace(/^\s+|\s+$/g, "")
    };
}

function fqGetChapter(device, itemId, url) {
    var bookId = fqExtractBookId(url) || fqResolveBookId(itemId);
    if (!bookId) {
        throw fqError("API", "Không xác định được book_id của chương (trang web không trả bookId).");
    }
    var result;
    try {
        result = fqFetchAndDecryptChapter(device, itemId, bookId);
    } catch (e) {
        if (!(e && e.code === "DEVICE_INVALID")) throw e;
        // Device bị server từ chối cấp nội dung: tự đổi device mới đúng một lần rồi thử lại.
        var fresh = fqRegisterAndSaveDevice();
        try {
            result = fqFetchAndDecryptChapter(fresh.device, itemId, bookId);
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
    device = result.device;

    var novelData = data.novel_data || {};
    bookId = String(novelData.book_id || bookId || "");
    var itemVersion = String(novelData.version !== undefined ? novelData.version : (data.item_version !== undefined ? data.item_version : ""));
    var deviceId = device && device.device_id ? String(device.device_id) : "";

    var countResult = fqFetchParagraphCommentCounts(device, itemId, itemVersion);
    if (!itemVersion && countResult.item_version) {
        itemVersion = countResult.item_version;
    }

    return fqParseChapterHtml(plain, data.title, bookId, itemId, itemVersion, countResult.data, deviceId);
}

// ---------------------------------------------------------------------------
// Luồng app (template app 7.3.7.33): device JSON trần + registerkey +
// batch_full trên api5-normal-sinfonlinec, ký bằng bộ bốn header.
// Device và chữ ký này dùng chung cho mọi luồng (đọc chương, bookmall, comment):
// đã kiểm chứng live cả ba endpoint đều chấp nhận bộ chữ ký này.
// ---------------------------------------------------------------------------

var FQ_HOST = "https://api5-normal-sinfonlinec.fqnovel.com";
var FQ_VERSION_CODE = "73733";
var FQ_VERSION_NAME = "7.3.7.33";
var FQ_DEVICE_TYPE = "P30";
var FQ_DEVICE_BRAND = "HUAWEI";
var FQ_CHANNEL = "43536163a";
var FQ_DEVICE_STORE = "fqweb_device";
var FQ_KEY_STORE = "fqweb_key";
var FQ_UA_REGISTER = "com.dragon.read/73733 (Linux; U; Android 12; zh_CN; P30; Build/S643.217451.03386707;tt-ok/3.12.13.4-tiktok)";
var FQ_UA_READ = "com.dragon.read.oversea.gp/73733 (Linux; U; Android 12; zh_CN; P30; Build/S643.217451.03386707;tt-ok/3.12.13.4-tiktok)";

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

function fqFetchAndDecryptChapter(device, itemId, bookId) {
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

// batch_full bắt buộc book_id thật (book_id=0 bị trả code 101021), nên suy ra từ
// trang web /reader/{item_id}: state chứa chapterData.bookId của chương đó.
function fqResolveBookId(itemId) {
    try {
        var response = fetch("https://fanqienovel.com/reader/" + encodeURIComponent(String(itemId)), {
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
    if (!match) match = text.match(/\/(\d+)(?:[?#]|$)/);
    if (!match) match = text.match(/(\d+)\s*$/);
    return match ? match[1] : "";
}

function fqErrorMessage(error) {
    if (error && error.message) return error.message;
    return String(error || "Lỗi không xác định");
}
