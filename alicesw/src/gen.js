load('config.js');

function queryParam(url, key) {
    var i = String(url || "").indexOf(key + "=");
    if (i < 0) return "";
    var rest = url.substring(i + key.length + 1);
    var amp = rest.indexOf("&");
    return amp >= 0 ? rest.substring(0, amp) : rest;
}

function rankingPath(url) {
    if (!url || url.indexOf("/rankings?tab=") < 0) return "";
    var tab = queryParam(url, "tab") || "hot";
    var ids = { quality: 8, hot: 18, new_hot: 19, rising: 20, favorites: 21, words: 22 };
    var defaults = { quality: "month", hot: "week", new_hot: "week", rising: "week", favorites: "total", words: "week" };
    var period = queryParam(url, "period") || defaults[tab] || "week";
    var id = ids[tab] || 18;
    var path = "api/v1/operations/blocks/" + id + "/books?page_size=21&zh=hans";
    if (id !== 22) path += "&period=" + period;
    return path;
}

function execute(url, page) {
    if (!page) page = "1";
    var rank = rankingPath(url);
    if (rank) return listFromRanking(rank, page);
    if (url && url.indexOf("operations/blocks/") >= 0) {
        return listFromRanking(url, page);
    }
    return listFromPath(url || "/search", page);
}
