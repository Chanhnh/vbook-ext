load('config.js');

function homeSection(doc, title, itemSelector) {
    var sections = doc.select("section.section-band");
    var fallback = null;
    for (var i = 0; i < sections.size(); i++) {
        var section = sections.get(i);
        var heading = section.select("h2").first();
        if (!heading || heading.text().trim() !== title) continue;
        if (!fallback) fallback = section;
        if (section.select(itemSelector).size() > 0) return section;
    }
    return fallback;
}

function cardItems(section) {
    var items = [];
    if (!section) return items;
    var cards = section.select("a.book-card");
    for (var i = 0; i < cards.size(); i++) {
        var card = cards.get(i);
        var name = card.select("h3.book-title").text();
        var href = card.attr("href");
        if (!name || !href) continue;
        var images = card.select("img");
        items.push({
            name: name,
            cover: images.size() > 0 ? imageUrl(images.first().attr("src")) : "",
            link: absUrl(href),
            description: card.select("p").text(),
            host: BASE_URL
        });
    }
    return items;
}

function rankItems(section) {
    var items = [];
    if (!section) return items;
    var links = section.select(".rank-preview a");
    for (var i = 0; i < links.size(); i++) {
        var link = links.get(i);
        var href = link.attr("href");
        if (!href) continue;
        var inner = link.select("div.min-w-0 div");
        var name = inner.size() > 0 ? inner.first().text() : link.text();
        var description = inner.size() > 1 ? inner.last().text() : "";
        if (!name) continue;
        items.push({ name: name, link: absUrl(href), description: description, host: BASE_URL });
    }
    return items;
}

function moreAction(name, input) {
    return { type: "list", name: name, script: "gen.js", input: input };
}

function execute() {
    var response = fetch(BASE_URL + "/", {
        headers: {
            'user-agent': UserAgent.chrome()
        }
    });
    if (!response.ok) return Response.error("HTTP " + response.status);
    var doc = response.html();

    var sections = [];
    var quality = homeSection(doc, "不可错过的口碑作品", "a.book-card");
    sections.push({
        id: "quality",
        title: "不可错过的口碑作品",
        type: "horizontal_list",
        items: cardItems(quality)
    });

    var shuffle = homeSection(doc, "随机好书", "a.book-card");
    sections.push({
        id: "shuffle",
        title: "随机好书",
        type: "horizontal_list",
        items: cardItems(shuffle),
        more: moreAction("随机好书", "api/v1/operations/blocks/11/books?page_size=21&period=total&zh=hans")
    });

    var hot = homeSection(doc, "热门作品", "article.book-feature");
    sections.push({
        id: "hot",
        title: "热门作品",
        type: "grid",
        items: parseBookList(hot),
        more: moreAction("热门作品", "/search")
    });

    var latest = homeSection(doc, "最新作品", "article.book-feature");
    sections.push({
        id: "latest",
        title: "最新作品",
        type: "grid",
        items: parseBookList(latest),
        more: moreAction("最新作品", "/search?sort=latest")
    });

    var completed = homeSection(doc, "完结佳作", "a.book-card");
    sections.push({
        id: "completed",
        title: "完结佳作",
        type: "horizontal_list",
        items: cardItems(completed),
        more: moreAction("完结佳作", "api/v1/operations/blocks/14/books?page_size=21&period=total&zh=hans")
    });

    var ranking = homeSection(doc, "热门排行", ".rank-preview a");
    sections.push({
        id: "ranking",
        title: "热门排行",
        type: "ranking",
        items: rankItems(ranking),
        more: moreAction("热门排行", "api/v1/operations/blocks/15/books?page_size=21&period=week&zh=hans")
    });

    return Response.success(sections);
}
