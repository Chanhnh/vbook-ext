load('config.js');

function execute() {
    var categories = [{ title: "全部", value: "" }];
    var response = fetch(BASE_URL + "/api/v1/categories?zh=hans", {
        headers: {
            'user-agent': UserAgent.chrome(),
            'accept': 'application/json'
        }
    });
    if (response.ok) {
        var json = response.json();
        var data = json.data || [];
        for (var i = 0; i < data.length; i++) {
            if (data[i].is_active === false) continue;
            categories.push({ title: data[i].name, value: String(data[i].id) });
        }
    }

    return Response.success([
        {
            key: "tab", title: "榜单", mode: "single", default: "",
            options: [
                { title: "搜索", value: "" },
                { title: "热度榜", value: "hot" },
                { title: "新书榜", value: "new_hot" },
                { title: "飙升榜", value: "rising" },
                { title: "收藏榜", value: "favorites" },
                { title: "字数榜", value: "words" }
            ]
        },
        {
            key: "period", title: "周期", mode: "single", default: "week",
            options: [
                { title: "日榜", value: "day" },
                { title: "周榜", value: "week" },
                { title: "月榜", value: "month" }
            ]
        },
        { key: "category", title: "分类", mode: "single", default: "", options: categories }
    ]);
}
