load('config.js');

function execute(url, page) {
    return listFromPath(url || "/search", page || "1");
}
