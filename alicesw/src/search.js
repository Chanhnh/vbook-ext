load('config.js');

function execute(key, page) {
    return listFromSearch(key, page || "1");
}
