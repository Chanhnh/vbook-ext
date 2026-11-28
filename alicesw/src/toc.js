load('config.js');

function formatCount(value) {
    var digits = String(value || 0);
    var out = "";
    while (digits.length > 3) {
        out = "," + digits.substring(digits.length - 3) + out;
        digits = digits.substring(0, digits.length - 3);
    }
    return digits + out;
}

function chapterDescription(chapter) {
    var description = "";
    if (chapter.word_count) description = formatCount(chapter.word_count) + " 字";
    var published = chapter.published_at || "";
    if (published.length >= 10) {
        var date = published.substring(0, 10).split("-").join(".");
        var time = published.length >= 16 ? " " + published.substring(11, 16) : "";
        description += (description ? " · " : "") + date + time;
    }
    return description;
}

function execute(url) {
    url = normalizeUrl(url);
    var response = fetch(url, {
        headers: {
            'user-agent': UserAgent.chrome()
        }
    });
    if (!response.ok) return Response.error("HTTP " + response.status);

    var doc = response.html();
    var bookId = extractBookId(doc.html());
    if (bookId) {
        var api = fetch(BASE_URL + "/api/v1/books/" + bookId + "/chapters?zh=hans", {
            headers: {
                'user-agent': UserAgent.chrome(),
                'accept': 'application/json'
            }
        });
        if (api.ok) {
            var json = api.json();
            var arr = json.data || [];
            var chapters = [];
            for (var i = 0; i < arr.length; i++) {
                var name = arr[i].display_title || arr[i].title || "";
                var illustrated = arr[i].has_illustration === true || arr[i].has_illustration === "true";
                if (illustrated) name = name + " 🖼️";
                chapters.push({
                    name: name,
                    url: BASE_URL + "/read/" + arr[i].chapter_no,
                    description: chapterDescription(arr[i]),
                    host: BASE_URL
                });
            }
            if (chapters.length > 0) return Response.success(chapters);
        }
    }

    var fallback = [];
    doc.select("a[data-chapter-row]").forEach(function (e) {
        var name = e.select("[class*=ChapterList_title]").text();
        if (!name) name = e.text();
        fallback.push({
            name: name,
            url: absUrl(e.attr("href")),
            description: e.select("[class*=ChapterList_meta]").text(),
            host: BASE_URL
        });
    });
    return Response.success(fallback);
}
