load('config.js');

function execute(url, page) {
    if (!page) page = "1";
    if (url && url.indexOf("operations/blocks/") >= 0) {
        return listFromRanking(url, page);
    }
    return listFromPath(url || "/search", page);
}
