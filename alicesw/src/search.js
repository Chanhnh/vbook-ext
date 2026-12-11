load('config.js');

function rankingFromFilters(f, page) {
    var tab = f.tab || "hot";
    var ids = { hot: 18, new_hot: 19, rising: 20, favorites: 21, words: 22 };
    var defaults = { hot: "week", new_hot: "week", rising: "week", favorites: "total", words: "week" };
    var id = ids[tab] || 18;
    var period = f.period || defaults[tab] || "week";
    var path = "api/v1/operations/blocks/" + id + "/books?page_size=21&zh=hans";
    if (id !== 22) path += "&period=" + period;
    if (f.category) path += "&category_id=" + f.category;
    return listFromRanking(path, page);
}

function execute(key, page, filters) {
    page = page || "1";
    var f = {};
    try { f = JSON.parse(filters || "{}"); } catch (e) { f = {}; }

    if (f.tab) return rankingFromFilters(f, page);

    var path = "/search?q=" + encodeURIComponent(key || "");
    if (f.category) path += "&category=" + f.category;
    if (f.period) path += "&period=" + f.period;
    return listFromPath(path, page);
}
