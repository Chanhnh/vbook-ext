// Manga catalog from the public Fanqie app API: home feed, genres and landing pages.

function fqCatalogParam(input, key) {
    var match = String(input || "").match(new RegExp("[?&]" + key + "=([^&#]+)"));
    return match ? decodeURIComponent(match[1]) : "";
}

function fqCatalogWalk(node, visit, depth) {
    if (!node || typeof node !== "object" || depth > 12) return;
    visit(node);
    var keys = Object.keys(node);
    var i;
    for (i = 0; i < keys.length; i++) fqCatalogWalk(node[keys[i]], visit, depth + 1);
}

function fqComicRequest(device, path, extra) {
    var pairs = [];
    var key;
    for (key in extra || {}) pairs.push([key, extra[key]]);
    var tsMs = Date.now();
    var url = FQ_HOST + path + "?" + fqBuildQuery(pairs) + "&" + fqCommonQuery(device, tsMs, null);
    var response = fetch(url, { headers: fqAppHeaders(url, device, tsMs), timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "Fanqie HTTP " + response.status);
    var json = fqParseJson(response.text());
    if (!json || json.code !== 0 || !json.data) {
        throw fqError("API", "Fanqie báo lỗi: " + ((json && json.message) || "API manga không trả dữ liệu hợp lệ."));
    }
    return json.data;
}

function fqComicMenu(category, gender, title, sub) {
    return {
        title: String(title || ""),
        input: JSON.stringify({
            mode: "comic",
            category: String(category),
            gender: String(gender || "2"),
            sub: String(sub || "")
        }),
        script: "gen.js"
    };
}

function fqComicBookItem(book) {
    var bookId = String(book.book_id || "");
    if (!/^\d{15,20}$/.test(bookId) || !book.book_name) return null;
    var description = [];
    if (book.author) description.push(String(book.author));
    if (book.category) description.push(String(book.category));
    if (book.creation_status !== undefined && book.creation_status !== null && String(book.creation_status) !== "") {
        description.push(String(book.creation_status) === "1" ? "连载中" : "已完结");
    }
    return {
        name: String(book.book_name),
        link: fqWebBase() + "/page/" + bookId,
        cover: String(book.thumb_url || book.detail_page_thumb_url || ""),
        description: description.join(" • "),
        host: fqWebBase()
    };
}

function fqComicItems(data, gender, genre) {
    var out = [];
    var seen = {};
    fqCatalogWalk(data, function (info) {
        var bookId = String(info.book_id || "");
        if (!/^\d{15,20}$/.test(bookId) || !info.book_name || seen[bookId]) return;
        var type = info.genre_type;
        if (type !== undefined && type !== null && String(type) !== "" && String(type) !== genre) return;
        if (gender && gender !== "2" && ["", String(gender), "2"].indexOf(String(info.gender || "")) < 0) return;
        var item = fqComicBookItem(info);
        if (!item) return;
        seen[bookId] = true;
        out.push(item);
    }, 0);
    return out;
}

function fqComicCursor(page, identity) {
    var text = String(page || "");
    if (!text || text === "1") return "0";
    var state = fqParseJson(text);
    if (!state || state.identity !== identity || !/^\d+$/.test(String(state.offset || ""))) {
        throw fqError("PAGE", "Danh sách đã đổi; hãy tải lại từ đầu.");
    }
    return String(state.offset);
}

function fqComicNext(data, offset, identity) {
    var end = data.next_offset === undefined ? data.offset : data.next_offset;
    var more = data.has_more === true || String(data.has_more) === "1";
    if (!more || !(Number(end) > Number(offset))) return "";
    return JSON.stringify({ identity: identity, offset: String(end) });
}

function fqComicTags(info) {
    var tags = info && info.category_schema;
    try {
        if (typeof tags === "string") tags = JSON.parse(tags);
    } catch (e) {
        tags = [];
    }
    if (!Array.isArray(tags)) return [];
    var out = [];
    var i;
    for (i = 0; i < tags.length; i++) {
        var tag = tags[i];
        if (!tag || !tag.name || !/^\d+$/.test(String(tag.category_id || ""))) continue;
        out.push(fqComicMenu(String(tag.category_id), fqCatalogParam(tag.schema, "gender") || "2", tag.name));
    }
    return out;
}
