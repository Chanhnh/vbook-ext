load('config.js');

function summaryWithBreaks(raw, doc) {
    var match = raw.match(/<p[^>]*class="[^"]*page_summary[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    if (match && match[1]) return match[1].replace(/\r?\n/g, "<br>");
    return doc.select("p[class*=page_summary]").text();
}

function execute(url) {
    url = normalizeUrl(url);
    var response = fetch(url, {
        headers: {
            'user-agent': UserAgent.chrome()
        }
    });
    if (!response.ok) return Response.error("HTTP " + response.status);

    var rawPage = response.text();
    var doc = response.html();
    var bookId = extractBookId(doc.html());

    var authorLink = doc.select("a[href*='scope=author'], a[href*='/search?author=']").first();
    var author = authorLink ? authorLink.select("span[data-zh-skip]").text() : "";
    if (!author && authorLink) author = authorLink.text();
    var categoryLink = doc.select("a[href^='/search?category=']").first();

    var coverImages = doc.select("[class*=page_cover] img");
    var cover = coverImages.size() > 0 ? imageUrl(coverImages.first().attr("src")) : "";
    if (!cover) cover = doc.select("meta[property=og:image]").attr("content");

    var statParts = [];
    var statElements = doc.select("[class*=page_stats] span");
    for (var i = 0; i < statElements.size(); i++) {
        var stat = statElements.get(i);
        var value = stat.text();
        if (!value) continue;
        var title = stat.attr("title");
        var icon = "📖";
        if (title === "加入书架人数") icon = "❤️";
        else if (title === "阅读") icon = "👁️";
        else if (title === "评论") icon = "💬";
        statParts.push(icon + " " + value);
    }

    var badgeParts = [];
    var badgeElements = doc.select("[class*=page_badges] span");
    for (var j = 0; j < badgeElements.size(); j++) {
        badgeParts.push(badgeElements.get(j).text());
    }
    if (categoryLink && categoryLink.text()) badgeParts.push(categoryLink.text());

    var detailLines = [];
    if (statParts.length) detailLines.push(statParts.join(" · "));
    if (badgeParts.length) detailLines.push(badgeParts.join(" · "));

    var genres = [];
    if (categoryLink && categoryLink.text() && categoryLink.attr("href")) {
        genres.push({ title: categoryLink.text(), input: categoryLink.attr("href"), script: "gen.js" });
    }
    doc.select("a[data-tag=true]").forEach(function (e) {
        var tag = e.text();
        if (tag && e.attr("href")) {
            genres.push({ title: tag, input: e.attr("href"), script: "gen.js" });
        }
    });

    var suggests = [];
    if (author && authorLink && authorLink.attr("href")) {
        suggests.push({ title: "作者: " + author, input: authorLink.attr("href"), script: "up.js" });
    }

    var comments = [];
    if (bookId) {
        comments.push({
            title: "评论",
            input: "target_id=" + bookId + "&target_type=book",
            script: "comments.js"
        });
    }

    return Response.success({
        name: doc.select("h1[class*=page_title]").text(),
        cover: cover,
        author: author,
        description: summaryWithBreaks(rawPage, doc),
        detail: detailLines.join("<br>"),
        url: url,
        type: "novel",
        format: "novel",
        ongoing: doc.select("[data-tone=serializing]").size() > 0,
        nsfw: true,
        locale: "zh-CN",
        genres: genres,
        suggests: suggests,
        comments: comments,
        host: BASE_URL
    });
}
