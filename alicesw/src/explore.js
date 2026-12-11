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
        var titles = link.select("div.min-w-0 h3");
        var name = titles.size() > 0 ? titles.text() : "";
        if (!name) name = link.select("h3").text();
        if (!name) name = link.select("div.min-w-0").text();
        var description = link.select("div.min-w-0 p").text();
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

    var original = homeSection(doc, "本站原创", "a.book-card");
    sections.push({
        id: "original",
        title: "本站原创",
        type: "horizontal_list",
        items: cardItems(original),
        more: moreAction("本站原创", "api/v1/operations/blocks/23/books?page_size=21&period=month&zh=hans")
    });

    var quality = homeSection(doc, "不可错过的口碑作品", ".rank-preview a");
    sections.push({
        id: "quality",
        title: "不可错过的口碑作品",
        type: "ranking",
        items: rankItems(quality),
        more: moreAction("不可错过的口碑作品", "/rankings?tab=quality")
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
        more: moreAction("热门作品", "/rankings?tab=hot&period=day")
    });

    var latest = homeSection(doc, "最新作品", "article.book-feature");
    sections.push({
        id: "latest",
        title: "最新作品",
        type: "grid",
        items: parseBookList(latest),
        more: moreAction("最新作品", "/search?sort=latest")
    });

    var ranking = homeSection(doc, "热门排行", ".rank-preview a");
    sections.push({
        id: "ranking",
        title: "热门排行",
        type: "ranking",
        items: rankItems(ranking),
        more: moreAction("热门排行", "/rankings?tab=hot")
    });

    return Response.success(sections);
}
