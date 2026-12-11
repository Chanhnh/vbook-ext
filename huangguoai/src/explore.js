load('config.js');

var SECTION_IDS = {
    "黄果原创": "original",
    "精选推荐": "recommend",
    "最近上新": "latest",
    "热播短剧": "hot"
};
var SECTION_SUBTITLES = {
    "精选推荐": "热门短剧推荐",
    "最近上新": "刚刚更新的短剧"
};

function tagItems(section) {
    let items = [];
    section.select("a").forEach(function (el) {
        let href = el.attr("href");
        let name = el.text().replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
        if (!name || href.indexOf("/tag/") !== 0) return;
        items.push({
            name: name,
            action: { type: "list", name: name, script: "search.js", input: href }
        });
    });
    return items;
}

function seeMore(section, title) {
    let href = section.select(".hg-see-more").first().attr("href");
    if (!href) return null;
    return { type: "list", name: title, script: "search.js", input: href };
}

function execute() {
    let response = fetch(BASE_URL + "/");
    if (!response.ok) return Response.error("HTTP " + response.status);
    let doc = response.html();

    let sections = [];

    let banners = [];
    let slidesEl = doc.select("script[data-hero-slides]").first();
    if (slidesEl) {
        try {
            let slides = JSON.parse(slidesEl.html());
            slides.forEach(function (slide) {
                let link = slide.detailHref || slide.href || "";
                if (!link) return;
                banners.push({
                    name: slide.title || "",
                    cover: imgUrl(slide.cover || slide.thumb || ""),
                    link: absUrl(link),
                    description: slide.desc || ""
                });
            });
        } catch (e) {
        }
    }
    if (banners.length > 0) {
        sections.push({ id: "banner", title: "", subtitle: "", type: "banner", items: banners });
    }

    // Mirror the homepage sections in document order. 专题推荐 links to topic
    // pages, not video details, and has no drama cards, so cardItems() is
    // empty there and the section is skipped.
    let order = 0;
    doc.select("section.hg-section").forEach(function (section) {
        order++;
        let title = section.select("h2").first().text().replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
        if (!title) return;

        if (title === "热门标签") {
            let items = tagItems(section);
            if (items.length > 0) {
                sections.push({ id: "tags", title: title, subtitle: "", type: "chip", items: items });
            }
            return;
        }

        let items = cardItems(section);
        if (items.length === 0) return;
        let found = {
            id: SECTION_IDS[title] || "home-" + order,
            title: title,
            subtitle: SECTION_SUBTITLES[title] || "",
            type: "grid",
            items: items
        };
        let more = seeMore(section, title);
        if (more) found.more = more;
        sections.push(found);
    });

    return Response.success(sections);
}
