load('config.js');
load('crypto.js');
load('fq-crypto.js');
load('fq-api.js');

// Suffix cố định của cell xếp hạng trong bookmall (đối chiếu book source chaogei):
// category_ids/category_names là 16 mục đầu của bộ lọc cell xếp hạng (id 0 = 全部).
var FQ_RANK_QS = "&category_id=0" +
    "&category_ids=" + encodeURIComponent("0,37,19,1,3,7,5,36,452,511,522,259,262,8,257,1079") +
    "&category_names=" + encodeURIComponent("全部,穿越,系统,都市,现代言情,玄幻,古代言情,重生,架空,东方玄幻,打脸,奇幻仙侠,都市脑洞,科幻末世,玄幻脑洞,衍生") +
    "&cell_gender=2&cell_id=7098235271900037133&genre_type=0";

function fqGenIsBook(obj) {
    return obj && typeof obj === "object" && fqIsNumericId(obj.book_id) && obj.book_name;
}

function fqGenCollect(node, out, seen) {
    if (!node || typeof node !== "object") return;
    var isArr = Object.prototype.toString.call(node) === "[object Array]";
    if (isArr) {
        for (var i = 0; i < node.length; i++) fqGenCollect(node[i], out, seen);
        return;
    }
    if (fqGenIsBook(node)) {
        var id = String(node.book_id);
        if (!seen[id]) {
            seen[id] = true;
            out.push(node);
        }
    }
    for (var k in node) {
        if (Object.prototype.hasOwnProperty.call(node, k)) fqGenCollect(node[k], out, seen);
    }
}

function fqGenMap(book) {
    var parts = [];
    if (book.category) parts.push(String(book.category));
    if (book.score !== undefined && book.score !== null && book.score !== "" && Number(book.score) > 0) parts.push(String(book.score) + "分");
    var cover = String(book.thumb_url || "").trim();
    if (cover.indexOf("//") === 0) cover = "https:" + cover;
    return {
        name: book.book_name,
        link: config_host + "/page/" + String(book.book_id),
        cover: cover,
        description: book.abstract || book.author || "",
        tag: parts.join(" · "),
        host: config_host
    };
}

function fqGenFetch(reqUrl, device, tsMs) {
    var response = fetch(reqUrl, { headers: fqAppHeaders(reqUrl, device, tsMs), timeout: 30000 });
    if (!response.ok) throw fqError("HTTP", "HTTP " + response.status);
    var json = fqParseJson(response.text());
    if (!json || json.code !== 0) {
        throw fqError("API", "Fanqie báo lỗi: " + ((json && json.message) || "không có dữ liệu"));
    }
    return json;
}

function fqGenParseToken(page) {
    if (!page || page === "1") return { pageNum: 1, seen: [] };
    var token = fqParseJson(page);
    if (token && token.p) {
        return { pageNum: parseInt(token.p, 10) || 1, seen: token.seen || [] };
    }
    var n = parseInt(page, 10);
    return { pageNum: isNaN(n) ? 1 : n, seen: [] };
}

function fqGenFetchPage(device, input, pageNum) {
    var tsMs = Date.now();
    var reqUrl;
    var all = [];
    var seen = {};
    if (String(input || "").indexOf("rank:") === 0) {
        var algo = String(input).substring(5);
        reqUrl = FQ_HOST + "/reading/bookapi/bookmall/cell/change/v1/?algo_type=" + encodeURIComponent(algo) + FQ_RANK_QS +
            "&offset=" + ((pageNum - 1) * 15) + "&limit=15&book_type=0&" + fqCommonQuery(device, tsMs, null);
        var rankJson = fqGenFetch(reqUrl, device, tsMs);
        fqGenCollect(rankJson.data, all, seen);
        // has_more/next_offset của rank không đáng tin (has_more=false ngay từ trang 2
        // dù vẫn còn sách — đã kiểm chứng live) nên chỉ dựa vào việc trang có sách hay không.
        return { books: all, hasMore: all.length > 0 };
    }
    reqUrl = FQ_HOST + "/reading/bookapi/new_category/landing/v?" + fqCommonQuery(device, tsMs, [
        ["category_id", String(input || "1")],
        ["offset", String((pageNum - 1) * 20)],
        ["limit", "20"]
    ]);
    var landJson = fqGenFetch(reqUrl, device, tsMs);
    var rawCount = 0;
    if (landJson.data && landJson.data.book_info && landJson.data.book_info.length) {
        rawCount = landJson.data.book_info.length;
        fqGenCollect(landJson.data.book_info, all, seen);
    } else {
        fqGenCollect(landJson.data, all, seen);
        rawCount = all.length;
    }
    var hasMore;
    if (landJson.data && landJson.data.has_more === true) hasMore = true;
    else if (landJson.data && landJson.data.has_more === false) hasMore = false;
    else hasMore = rawCount >= 20;
    return { books: all, hasMore: hasMore };
}

function execute(input, page) {
    try {
        var device = fqResolveDevice();
        // Landing/rank là feed khuyến nghị xáo trộn theo request nên các trang
        // trùng nhau nhiều (đã kiểm chứng live): mang theo danh sách đã hiển thị
        // trong token để lọc trùng, và tự lấy trang kế nếu trang hiện tại bị lọc hết.
        var state = fqGenParseToken(page);
        var pageNum = state.pageNum;
        if (pageNum < 1) pageNum = 1;
        var seenMap = {};
        var seenList = [];
        var i;
        for (i = 0; i < state.seen.length; i++) {
            seenMap[String(state.seen[i])] = true;
            seenList.push(String(state.seen[i]));
        }
        var books = [];
        var hasMore = false;
        for (var attempt = 0; attempt < 3; attempt++) {
            var fetched = fqGenFetchPage(device, input, pageNum);
            hasMore = fetched.hasMore;
            for (i = 0; i < fetched.books.length; i++) {
                var fid = String(fetched.books[i].book_id);
                if (seenMap[fid]) continue;
                seenMap[fid] = true;
                seenList.push(fid);
                books.push(fetched.books[i]);
            }
            if (books.length >= 10 || !hasMore) break;
            pageNum++;
        }
        var next = "";
        if (hasMore) {
            next = JSON.stringify({ p: pageNum + 1, seen: seenList.slice(-120) });
        }
        var out = [];
        for (i = 0; i < books.length; i++) out.push(fqGenMap(books[i]));
        return Response.success(out, next);
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
