load('config.js');

function chapterNo(url) {
    var parts = String(url || "").split("/read/");
    if (parts.length < 2) return "";
    var tail = parts[1].split("?")[0].split("#")[0];
    var slash = tail.indexOf("/");
    return slash >= 0 ? tail.substring(0, slash) : tail;
}

function execute(url) {
    url = normalizeUrl(url);
    var number = chapterNo(url);
    if (!number) return Response.error("Invalid chapter URL");

    var response = fetch(BASE_URL + "/api/v1/chapters/" + number + "?zh=hans", {
        headers: {
            'user-agent': UserAgent.chrome(),
            'accept': 'application/json'
        }
    });
    if (!response.ok) return Response.error("HTTP " + response.status);

    var data = response.json().data || {};
    var content = data.content || "";
    content = content.split('src="/').join('src="' + BASE_URL + "/");
    content = cleanInvisible(content);
    var chapter = data.chapter || {};
    return Response.success(content, chapter.display_title || chapter.title || "");
}
