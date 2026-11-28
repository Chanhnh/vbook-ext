load('config.js');

function execute(input, next) {
    if (!next) next = "1";
    var url = BASE_URL + "/api/v1/comments?" + input + "&page=" + next + "&zh=hans";
    var response = fetch(url, {
        headers: {
            'user-agent': UserAgent.chrome(),
            'accept': 'application/json'
        }
    });
    if (!response.ok) return Response.error("HTTP " + response.status);

    var json = response.json();
    var data = json.data || {};
    var arr = data.comments || [];
    var items = [];
    for (var i = 0; i < arr.length; i++) {
        items.push(mapComment(arr[i]));
    }
    var hasMore = data.has_more === true || parseInt(next, 10) < parseInt(data.total_pages || 0, 10);
    return Response.success(items, hasMore ? String(parseInt(next, 10) + 1) : "");
}
