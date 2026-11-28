load('config.js');

function execute() {
    var response = fetch(BASE_URL + "/api/v1/categories?zh=hans", {
        headers: {
            'user-agent': UserAgent.chrome(),
            'accept': 'application/json'
        }
    });
    if (!response.ok) return Response.error("HTTP " + response.status);
    var json = response.json();
    var data = json.data || [];
    var items = [];
    for (var i = 0; i < data.length; i++) {
        var category = data[i];
        if (category.is_active === false) continue;
        items.push({
            title: category.name,
            input: "/search?category=" + category.id,
            script: "gen.js"
        });
    }
    return Response.success(items);
}
