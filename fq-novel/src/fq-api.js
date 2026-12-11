// Fanqie app API: device registration, key registration, chapter fetch/decrypt.

// Device persona cố định (khớp hồ sơ đăng ký của app Fanqie 6.5.1.32 đã kiểm chứng live).
// Không còn cấu hình thủ công: đăng ký và đổi device diễn ra tự động trong luồng đọc.
var FQ_DEVICE_TYPE = "MI 12";
var FQ_DEVICE_BRAND = "Xiaomi";
var FQ_APP_VERSION_CODE = "65132";
var FQ_APP_VERSION_NAME = "6.5.1.32";
var FQ_APP_CHANNEL = "xiaomi_1967_64";
var FQ_DEVICE_UA = "com.dragon.read/65132 (Linux; U; Android 10; zh_CN; MI 12; Build/MMB29M; Cronet/TTNetVersion:9ac8d95c 2024-11-25 QuicVersion:3f326df4 2024-11-14)";

var FQ_READING_BASE = "https://reading.snssdk.com";
var FQ_API_BASE = "https://api5-normal-sinfonlineb.fqnovel.com";
var FQ_DEVICE_REGISTER_URL = "https://log.snssdk.com/service/2/device_register/";
var FQ_APP_ALERT_URL = "https://ichannel.snssdk.com/service/2/app_alert_check/";
var FQ_PRIVILEGE_URL = "https://api5-normal-sinfonlinea.fqnovel.com/reading/user/privilege/add/v/";
var FQ_SHARED_KEY = fqHexDecode("ac25c67ddd8f38c1b37a2348828e222e");
var FQ_FIXED_STRING = fqB64Decode("TdTC5rgxYgkOUrPHpnM7pByyRiuCmrWKGWs521cXdST0m69/COjWjSanLjfBqVovHwWlGJKu8pSXMrYqOKrdWA==");

var FQ_DEVICE_STORE = "fqweb_device_v1";
var FQ_KEY_STORE = "fqweb_key_v1";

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

function fqLoadGeneratedDevice() {
    var data = fqParseJson(fqStorageGet(FQ_DEVICE_STORE));
    if (!data) return null;
    if (!fqIsNumericId(data.device_id) || !fqIsNumericId(data.install_id)) {
        fqStorageRemove(FQ_DEVICE_STORE);
        return null;
    }
    return {
        device_id: String(data.device_id),
        install_id: String(data.install_id),
        device_type: String(data.device_type || FQ_DEVICE_TYPE),
        device_brand: String(data.device_brand || FQ_DEVICE_BRAND),
        source: "registered"
    };
}

function fqSaveGeneratedDevice(device) {
    fqStorageSet(FQ_DEVICE_STORE, JSON.stringify({
        device_id: String(device.device_id),
        install_id: String(device.install_id),
        device_type: String(device.device_type || FQ_DEVICE_TYPE),
        device_brand: String(device.device_brand || FQ_DEVICE_BRAND)
    }));
}

function fqResolveDevice() {
    var generated = fqLoadGeneratedDevice();
    if (generated && generated.device_type === FQ_DEVICE_TYPE) return generated;
    if (generated) fqStorageRemove(FQ_DEVICE_STORE); // persona cũ không còn được server cấp nội dung
    return fqRegisterAndSaveDevice().device;
}

function fqLoadCachedKey() {
    var data = fqParseJson(fqStorageGet(FQ_KEY_STORE));
    if (!data || !data.key || !data.device_id || !data.install_id) return null;
    return data;
}

function fqSaveCachedKey(device, keyInfo) {
    fqStorageSet(FQ_KEY_STORE, JSON.stringify({
        device_id: String(device.device_id),
        install_id: String(device.install_id),
        key: fqB64Encode(keyInfo.key),
        keyver: String(keyInfo.keyver)
    }));
}

function fqClearCachedKey() {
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

function fqRegisterKey(device) {
    // Khớp template của app: plaintext là device_id dạng u128le (8 byte giá trị + 8 byte 0),
    // query dùng version 6.1.5.32. Response data.key = IV || AES-CBC(shared, IV, khóa chương 16 byte).
    var query = fqBuildQuery([
        ["aid", "1967"],
        ["app_name", "novelapp"],
        ["channel", "0"],
        ["device_id", device.device_id],
        ["device_platform", "android"],
        ["iid", device.install_id],
        ["os_version", "0"],
        ["version_code", "6.1.5.32"],
        ["version_name", "6.1.5.32"]
    ]);
    var url = FQ_READING_BASE + "/reading/crypt/registerkey?" + query;
    var iv = fqRandomBytes(16);
    var plain16 = fqConcat(fqDeviceIdBytesLE(device.device_id), new Uint8Array(8));
    var encrypted = fqAesEncrypt(FQ_SHARED_KEY, iv, plain16);
    var body = JSON.stringify({ content: fqB64Encode(fqConcat(iv, encrypted)) });
    var headers = fqSignHeaders(url, body);
    headers = fqMergeHeaders(headers, {
        "User-Agent": "com.dragon.read",
        "Content-Type": "application/json; charset=utf-8"
    });
    var response = fetch(url, {
        method: "POST",
        headers: headers,
        body: body,
        timeout: 30000
    });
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
    var cached = fqLoadCachedKey();
    if (cached && String(cached.device_id) === String(device.device_id) && String(cached.install_id) === String(device.install_id)) {
        try {
            return { key: fqB64Decode(cached.key), keyver: String(cached.keyver || "") };
        } catch (e) {
            fqClearCachedKey();
        }
    }
    var keyInfo = fqRegisterKey(device);
    fqSaveCachedKey(device, keyInfo);
    return keyInfo;
}

function fqRandomAlnum(n) {
    var chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    var bytes = fqRandomBytes(n);
    var out = "";
    for (var i = 0; i < n; i++) out += chars.charAt(bytes[i] % chars.length);
    return out;
}

function fqRandomMac() {
    var parts = [];
    var bytes = fqRandomBytes(6);
    for (var i = 0; i < 6; i++) {
        var h = bytes[i].toString(16).toUpperCase();
        parts.push(h.length === 1 ? "0" + h : h);
    }
    return parts.join(":");
}

// Body đăng ký device khớp template app 6.5.1.32 (đã giải mã từ luồng đăng ký thật của core).
function fqDeviceRegisterBody(device, cdid, openudid, now) {
    return {
        magic_tag: "ss_app_log",
        header: {
            display_name: "番茄小说",
            aid: 1967,
            app_version: FQ_APP_VERSION_NAME,
            carrier: "CHINA MOBILE",
            channel: FQ_APP_CHANNEL,
            clientudid: fqUuid(),
            cpu_abi: "arm64-v8a",
            density_dpi: "560",
            device_brand: device.device_brand,
            device_category: "phone",
            device_manufacturer: "Google",
            device_model: device.device_type,
            display_density: "mdpi",
            language: "zh",
            mac: fqRandomMac(),
            manifest_version_code: FQ_APP_VERSION_CODE,
            mcc_mnc: "46007",
            not_request_sender: 0,
            openudid: openudid,
            os: "Android",
            os_api: "29",
            os_version: "10",
            package: "com.dragon.read",
            region: "CN",
            release_build: fqUuid(),
            resolution: "1440x2392",
            rom: "EMUI-" + fqRandomAlnum(13),
            rom_version: "BQ",
            sdk_target_version: 29,
            sdk_version: "v04.04.05-ov-android",
            sig_hash: "688d37e87cba69e752a4af0c252093fa",
            sim_region: "cn",
            sim_serial_number: [],
            timezone: 8,
            tz_name: "Asia/Shanghai",
            tz_offset: 28800,
            update_version_code: FQ_APP_VERSION_CODE,
            version_code: FQ_APP_VERSION_CODE,
            access: "wifi",
            device_platform: "android",
            cdid: cdid
        },
        _gen_time: now
    };
}

function fqRegisterDevice() {
    var device = {
        device_id: "",
        install_id: "",
        device_type: FQ_DEVICE_TYPE,
        device_brand: FQ_DEVICE_BRAND
    };
    var now = Date.now();
    var ts = String(Math.floor(now / 1000));
    var cdid = fqUuid();
    var openudid = fqRandomHex(16);
    var body = fqDeviceRegisterBody(device, cdid, openudid, now);
    var encrypted = fqEncryptTT(fqUtf8Encode(JSON.stringify(body)));
    var query = fqBuildQuery([
        ["_rticket", String(now)],
        ["ac", "wifi"],
        ["aid", "1967"],
        ["appTheme", "light"],
        ["app_name", "novel"],
        ["app_type", "normal"],
        ["cdid", cdid],
        ["channel", FQ_APP_CHANNEL],
        ["cpu_support64", "true"],
        ["device_brand", device.device_brand],
        ["device_platform", "android"],
        ["device_type", device.device_type],
        ["dpi", "560"],
        ["host_abi", "arm64-v8a"],
        ["is_android_pad", "0"],
        ["language", "zh"],
        ["manifest_version_code", FQ_APP_VERSION_CODE],
        ["mcc_mnc", "46007"],
        ["minor_status", "0"],
        ["need_personal_recommend", "1"],
        ["openudid", openudid],
        ["os", "android"],
        ["os_api", "29"],
        ["os_version", "10"],
        ["package", "com.dragon.read"],
        ["resolution", "1440*2392"],
        ["ssmix", "a"],
        ["ts", ts],
        ["tt_data", "a"],
        ["update_version_code", FQ_APP_VERSION_CODE],
        ["version_code", FQ_APP_VERSION_CODE],
        ["version_name", FQ_APP_VERSION_NAME]
    ]);
    var url = FQ_DEVICE_REGISTER_URL + "?" + query;
    var blob;
    try {
        blob = Blob.fromBase64(fqB64Encode(encrypted), "application/octet-stream;tt-data=a");
    } catch (e) {
        throw fqError("REGISTER", "Không tạo được Blob nhị phân: " + (e && e.message ? e.message : e));
    }
    var response = fetch(url, {
        method: "POST",
        headers: {
            "User-Agent": FQ_DEVICE_UA,
            "Content-Type": "application/octet-stream;tt-data=a",
            "Accept-Encoding": "gzip"
        },
        body: blob,
        timeout: 30000
    });
    if (!response.ok) throw fqError("HTTP", "device_register HTTP " + response.status);
    var text = response.text();
    var json = fqParseJson(text);
    if (!json || !json.device_id_str || !json.install_id_str) {
        throw fqError("REGISTER", "device_register không trả về device_id/install_id: " + String(text).substring(0, 200));
    }
    return {
        device_id: String(json.device_id_str),
        install_id: String(json.install_id_str),
        device_type: device.device_type,
        device_brand: device.device_brand,
        source: "registered",
        _cdid: cdid,
        _openudid: openudid
    };
}

// Hai bước warm-up của app sau khi đăng ký device. Không bắt buộc: lỗi ở đây không làm hỏng đăng ký.
function fqAppAlertCheck(device) {
    try {
        if (!device._cdid) return false;
        var now = Date.now();
        var query = fqBuildQuery([
            ["_rticket", String(now)], ["ac", "wifi"], ["aid", "1967"], ["appTheme", "light"],
            ["app_name", "novel"], ["app_type", "normal"], ["cdid", device._cdid], ["channel", FQ_APP_CHANNEL],
            ["cpu_support64", "true"], ["device_brand", device.device_brand], ["device_id", device.device_id],
            ["device_platform", "android"], ["device_type", device.device_type], ["dpi", "560"],
            ["host_abi", "arm64-v8a"], ["iid", device.install_id], ["is_android_pad", "0"],
            ["language", "zh"], ["manifest_version_code", FQ_APP_VERSION_CODE], ["mcc_mnc", "46007"],
            ["minor_status", "0"], ["need_personal_recommend", "1"], ["openudid", device._openudid],
            ["os", "android"], ["os_api", "29"], ["os_version", "10"], ["package", "com.dragon.read"],
            ["resolution", "1440*2392"], ["ssmix", "a"], ["ts", String(Math.floor(now / 1000))], ["tt_data", "a"],
            ["update_version_code", FQ_APP_VERSION_CODE], ["version_code", FQ_APP_VERSION_CODE], ["version_name", FQ_APP_VERSION_NAME]
        ]);
        var url = FQ_APP_ALERT_URL + "?" + query;
        var headers = fqSignHeaders(url);
        headers = fqMergeHeaders(headers, {
            "User-Agent": FQ_DEVICE_UA,
            "Content-Type": "application/octet-stream;tt-data=a",
            "log-encode-type": "gzip",
            "x-tt-request-tag": "t=0;n=1",
            "sdk-version": "2",
            "passport-sdk-version": FQ_APP_VERSION_CODE,
            "x-vc-bdturing-sdk-version": "3.7.4.cn"
        });
        var response = fetch(url, { headers: headers, timeout: 10000 });
        return !!response.ok;
    } catch (e) {
        return false;
    }
}

function fqPrivilegeAdd(device) {
    try {
        var query = fqBuildQuery([
            ["aid", "1967"], ["app_name", "novelapp"], ["channel", "0"],
            ["device_id", device.device_id], ["device_platform", "android"],
            ["device_type", device.device_type], ["iid", device.install_id],
            ["manifest_version_code", "61532"], ["os_version", "0"],
            ["update_version_code", "61532"], ["version_code", "61532"], ["version_name", "6.1.5.32"]
        ]);
        var body = JSON.stringify({
            add_count_daily: 0, amount: 2592000, from: 8,
            privilege_id: 7210376203117531962, unique_key: String(Date.now())
        });
        var response = fetch(FQ_PRIVILEGE_URL + "?" + query, {
            method: "POST",
            headers: { "User-Agent": "com.dragon.read", "Content-Type": "application/json" },
            body: body,
            timeout: 10000
        });
        return !!response.ok;
    } catch (e) {
        return false;
    }
}

function fqRegisterAndSaveDevice() {
    var device = fqRegisterDevice();
    fqAppAlertCheck(device);
    fqPrivilegeAdd(device);
    fqSaveGeneratedDevice(device);
    fqClearCachedKey();
    var keyInfo = fqRegisterKey(device);
    fqSaveCachedKey(device, keyInfo);
    return { device: device, key: keyInfo };
}

function fqAppPairs(device) {
    return [
        ["iid", device.install_id],
        ["device_id", device.device_id],
        ["ac", "wifi"],
        ["channel", FQ_APP_CHANNEL],
        ["aid", "1967"],
        ["app_name", "novelapp"],
        ["version_code", FQ_APP_VERSION_CODE],
        ["version_name", FQ_APP_VERSION_NAME],
        ["device_platform", "android"],
        ["os", "android"],
        ["ssmix", "a"],
        ["os_version", "10"],
        ["device_type", device.device_type],
        ["device_brand", device.device_brand],
        ["update_version_code", FQ_APP_VERSION_CODE],
        ["manifest_version_code", FQ_APP_VERSION_CODE],
        ["pv_player", FQ_APP_VERSION_CODE]
    ];
}

// Template reader/full của app: không iid, version_code 66.9. Nội dung trả về đã gồm sẵn
// thẻ đoạn <p idx="…"> nên fqParseChapterHtml xử lý trực tiếp được.
function fqContentQuery(device, itemId) {
    return fqBuildQuery([
        ["aid", "1967"],
        ["app_name", "novelapp"],
        ["channel", "0"],
        ["device_platform", "android"],
        ["device_id", device.device_id],
        ["device_type", "Honor10"],
        ["item_id", itemId],
        ["os_version", "0"],
        ["version_code", "66.9"]
    ]);
}

function fqApiFetchJson(url, userAgent) {
    var headers = fqSignHeaders(url);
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
        ["channel", FQ_APP_CHANNEL], ["charging", "0"], ["classic_tab_style", "v3"], ["client_req_type", "1"],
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
        ["lore_tab_style", "v5"], ["manifest_version_code", "72432"], ["migration_top_tab_enable", "false"],
        ["need_personal_recommend", "1"], ["network_type", "4"], ["normal_session_cnt_in_day", "6"],
        ["normal_session_cnt_in_life", "6"],
        ["offset", String(offset === undefined || offset === null || offset === "" ? "0" : offset)],
        ["os", "android"], ["os_api", "36"], ["os_version", "16"],
        ["pad_column_cover", "0"], ["pad_column_detail", "0"], ["page_entry_time", "0"],
        ["player_so_load", "1"], ["pv_player", "72432"], ["req_rank_algo", "101"], ["req_rank_category_id", "0"],
        ["resolution", "1280*2620"], ["rom_version", "miui_V816_OS3.0.9.0.WOLCNXM"], ["screen_brightness", "36"],
        ["screen_width_px", "1281"], ["ssmix", "a"], ["sys_dark_mode", "0"], ["sys_mini_window", "1"],
        ["tab_index", idx], ["tab_type", String(tabType || "2")], ["top_tab_extra", ""],
        ["unlimited_short_series_change_type", "0"], ["unlimited_short_series_next_offset", "0"],
        ["update_version_code", "72432"], ["version_code", "72432"], ["version_name", "7.2.4.32"],
        ["video_tab_cold_start", "0"], ["video_type_preferences_str", "[]"]
    ];
    if (sessionId) pairs.push(["session_id", String(sessionId)]);
    var url = FQ_API_BASE + "/reading/bookapi/bookmall/tab/v?" + fqBuildQuery(pairs);
    var json = fqApiFetchJson(url, "com.dragon.read");
    if (!json.data) throw fqError("API", "API gợi ý Fanqie không trả về data.");
    return json.data;
}

function fqFetchChapterData(device, itemId) {
    var url = FQ_READING_BASE + "/reading/reader/full/v?" + fqContentQuery(device, itemId);
    var headers = fqSignHeaders(url);
    headers = fqMergeHeaders(headers, { "User-Agent": "com.dragon.read" });
    var response = fetch(url, { headers: headers, timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "chapter HTTP " + response.status);
    var text = response.text();
    if (!text) {
        throw fqError("DEVICE_INVALID", "Device hiện tại không đọc được nội dung (có thể đã bị thu hồi).");
    }
    var json = fqParseJson(text);
    if (!json) throw fqError("API", "Phản hồi chapter không phải JSON.");
    if (json.code !== 0) {
        throw fqError("API", "Fanqie báo lỗi: " + (json.message || json.code));
    }
    var data = json.data;
    if (!data || !data.content) {
        throw fqError("DEVICE_INVALID", "Device hiện tại không đọc được nội dung (có thể đã bị thu hồi).");
    }
    return data;
}

function fqDecryptChapterData(data, key) {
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
        var query = "aid=1967&device_id=" + encodeURIComponent(deviceId) + "&version_code=" + FQ_APP_VERSION_CODE + "&device_platform=android&version_name=" + FQ_APP_VERSION_NAME;
        var url = "https://api5-normal-sinfonlineb.fqnovel.com/novel/commentapi/idea/list/" + encodeURIComponent(String(itemId)) + "/v1/?" + query;
        var body = {
            "comment_source": 3,
            "compliance_status": 0,
            "item_id": String(itemId),
            "item_version": String(itemVersion || ""),
            "server_channel": 7
        };
        var serialized = JSON.stringify(body);
        var headers = fqSignHeaders(url, serialized);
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

function fqFetchAndDecryptChapter(device, itemId) {
    var keyInfo = fqGetKey(device);
    var data;
    try {
        data = fqFetchChapterData(device, itemId);
    } catch (e) {
        if (e && e.code === "DEVICE_INVALID") {
            fqClearCachedKey();
            keyInfo = fqRegisterKey(device);
            fqSaveCachedKey(device, keyInfo);
            data = fqFetchChapterData(device, itemId);
        } else {
            throw e;
        }
    }
    if (data.key_version && String(data.key_version) !== String(keyInfo.keyver)) {
        keyInfo = fqRegisterKey(device);
        fqSaveCachedKey(device, keyInfo);
        data = fqFetchChapterData(device, itemId);
    }
    var plain;
    try {
        plain = fqDecryptChapterData(data, keyInfo.key);
    } catch (e) {
        keyInfo = fqRegisterKey(device);
        fqSaveCachedKey(device, keyInfo);
        data = fqFetchChapterData(device, itemId);
        plain = fqDecryptChapterData(data, keyInfo.key);
    }
    return { device: device, data: data, plain: plain };
}

function fqGetChapter(device, itemId, url) {
    var result;
    try {
        result = fqFetchAndDecryptChapter(device, itemId);
    } catch (e) {
        if (!(e && e.code === "DEVICE_INVALID")) throw e;
        // Device bị server từ chối cấp nội dung: tự đổi device mới đúng một lần rồi thử lại.
        var fresh = fqRegisterAndSaveDevice();
        try {
            result = fqFetchAndDecryptChapter(fresh.device, itemId);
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
    var bookId = String(novelData.book_id || fqExtractBookId(url) || "");
    var itemVersion = String(novelData.version !== undefined ? novelData.version : (data.item_version !== undefined ? data.item_version : ""));
    var deviceId = device && device.device_id ? String(device.device_id) : "";

    var countResult = fqFetchParagraphCommentCounts(device, itemId, itemVersion);
    if (!itemVersion && countResult.item_version) {
        itemVersion = countResult.item_version;
    }

    return fqParseChapterHtml(plain, data.title, bookId, itemId, itemVersion, countResult.data, deviceId);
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
