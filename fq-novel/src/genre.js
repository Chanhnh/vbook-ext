load('config.js');

function execute() {
    try {
        var response = fetch("https://fanqienovel.com/api/author/book/category_list/v0", { timeout: 30000 });
        if (!response.ok) return Response.error("HTTP " + response.status);
        var json = response.json();
        var data = json && json.data ? json.data : [];
        var out = [];
        for (var i = 0; i < data.length; i++) {
            var e = data[i];
            if (!e.category_id || !e.name) continue;
            out.push({ title: e.name, input: String(e.category_id), script: "gen.js" });
        }
        return Response.success(out);
    } catch (e) {
        return Response.error(e && e.message ? e.message : String(e));
    }
}
