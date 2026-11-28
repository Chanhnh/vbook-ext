load('config.js');
load('crypto.js');
load('fq-crypto.js');
load('fq-api.js');
load('fq-catalog.js');

function fqExploreGenres(device) {
    var genres = fqComicGenres(device);
    var items = [];
    var i;
    for (i = 0; i < genres.length; i++) {
        items.push({
            name: genres[i].title,
            action: {
                type: "list",
                name: genres[i].title,
                script: genres[i].script,
                input: genres[i].input
            }
        });
    }
    return items;
}

function execute() {
    try {
        var device = fqResolveDevice();
        var feedInput = JSON.stringify({ feed: true });
        return Response.success([
            {
                id: "comic_recommend",
                title: "漫画精选",
                type: "grid",
                shape: "book",
                script: "gen.js",
                input: feedInput,
                more: { type: "list", name: "漫画精选", script: "gen.js", input: feedInput }
            },
            {
                id: "comic_genres",
                title: "漫画分类",
                type: "chip",
                items: fqExploreGenres(device)
            }
        ]);
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
