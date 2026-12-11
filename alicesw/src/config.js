let BASE_URL = 'https://www.alicesw.com';
try {
    if (CONFIG_URL) {
        BASE_URL = CONFIG_URL;
    }
} catch (error) {
}

function absUrl(path) {
    if (!path) return "";
    path = String(path);
    if (path.indexOf("http://") === 0 || path.indexOf("https://") === 0) return path;
    if (path.indexOf("//") === 0) return "https:" + path;
    if (path.charAt(0) !== "/") path = "/" + path;
    return BASE_URL + path;
}

function normalizeUrl(url) {
    url = String(url || "");
    if (url.charAt(0) === "/") return absUrl(url);
    var scheme = url.indexOf("://") >= 0 ? url.substring(url.indexOf("://") + 3) : url;
    var slash = scheme.indexOf("/");
    return absUrl(slash >= 0 ? scheme.substring(slash) : "/");
}

function imageUrl(src) {
    src = String(src || "");
    var i = src.indexOf("url=");
    if (i >= 0) {
        var end = src.indexOf("&", i);
        var encoded = end >= 0 ? src.substring(i + 4, end) : src.substring(i + 4);
        src = encoded.split("%2F").join("/").split("%2f").join("/");
    }
    var media = src.match(/\/api\/v1\/media\/(?:t\/\d+\/)?([A-Za-z0-9]+)/);
    if (media) return absUrl("/api/v1/media/" + media[1]);
    return absUrl(src);
}

function parseBookList(doc) {
    var items = [];
    doc.select("article.book-feature").forEach(function (el) {
        var link = el.select("a.book-feature__link").first();
        var href = link ? link.attr("href") : "";
        if (!href) return;
        var name = el.select("h3.book-feature__title").text();
        if (!name) return;
        var images = el.select("img");
        var cover = images.size() > 0 ? imageUrl(images.first().attr("src")) : "";
        var author = el.select("p.book-feature__author span[data-zh-skip]").text();
        var meta = el.select("p.book-feature__meta").text();
        var tags = [];
        el.select("span.tag-label__name").forEach(function (t) {
            if (tags.length < 4) tags.push(t.text());
        });
        var desc = [];
        if (author) desc.push(author);
        if (meta) desc.push(meta);
        if (tags.length) desc.push(tags.join(" / "));
        items.push({
            name: name,
            cover: cover,
            link: absUrl(href),
            description: desc.join(" · "),
            host: BASE_URL
        });
    });
    return items;
}

function listFromPath(path, page) {
    if (!page) page = "1";
    var url = absUrl(path) + (path.indexOf("?") >= 0 ? "&" : "?") + "page=" + page;
    var response = fetch(url, {
        headers: {
            'user-agent': UserAgent.chrome(),
            'accept': 'text/html,application/xhtml+xml'
        }
    });
    if (!response.ok) return Response.error("HTTP " + response.status);
    var doc = response.html();
    var next = doc.select("a[rel=next]").size() > 0 ? String(parseInt(page, 10) + 1) : "";
    return Response.success(parseBookList(doc), next);
}

function listFromSearch(query, page) {
    return listFromPath("/search?q=" + encodeURIComponent(query || ""), page);
}

function listFromRanking(path, page) {
    if (!page) page = "1";
    var url = absUrl(path) + "&page=" + page;
    var response = fetch(url, {
        headers: {
            'user-agent': UserAgent.chrome(),
            'accept': 'application/json'
        }
    });
    if (!response.ok) return Response.error("HTTP " + response.status);
    var json = response.json();
    var data = json.data || {};
    var books = data.books || [];
    var items = [];
    for (var i = 0; i < books.length; i++) {
        var book = books[i];
        var author = book.author && book.author.pen_name ? book.author.pen_name : "";
        items.push({
            name: book.title || "",
            link: absUrl("/books/" + book.book_no),
            cover: absUrl(book.cover_url || ""),
            description: author + " · " + (book.word_count || 0) + "字",
            host: BASE_URL
        });
    }
    var current = parseInt(page, 10);
    var total = parseInt(data.total_pages || 0, 10);
    return Response.success(items, current < total ? String(current + 1) : "");
}

function isDigit(ch) {
    return ch >= "0" && ch <= "9";
}

function extractBookId(raw) {
    raw = String(raw || "");
    var i = raw.indexOf("bookId");
    if (i < 0) return "";
    var j = i + 6;
    while (j < raw.length && !isDigit(raw.charAt(j))) j++;
    var start = j;
    while (j < raw.length && isDigit(raw.charAt(j))) j++;
    return raw.substring(start, j);
}

function cleanInvisible(text) {
    var out = "";
    for (var i = 0; i < text.length; i++) {
        var code = text.charCodeAt(i);
        if ((code >= 0x200B && code <= 0x200F) || (code >= 0x2060 && code <= 0x206F) || code === 0xFEFF) continue;
        out += text.charAt(i);
    }
    return out;
}

function mapComment(c) {
    var user = c.user || {};
    var avatar = user.avatar_url || "";
    if (avatar && avatar.indexOf("http") !== 0) avatar = absUrl(avatar);
    var description = c.created_at || "";
    if (c.like_count) description += " · " + c.like_count + " 赞";
    var item = {
        name: user.nickname || (c.is_anonymous ? "匿名" : ""),
        avatar: avatar,
        content: c.content || "",
        description: description,
        reply_count: parseInt(c.reply_count || 0, 10)
    };
    if (item.reply_count > 0) {
        item.reply = { input: String(c.comment_no), script: "replies.js" };
    }
    return item;
}
