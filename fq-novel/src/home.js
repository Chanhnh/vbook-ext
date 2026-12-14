function execute(key) {
    return Response.success([
        { title: "推荐", input: "2", script: "recommend.js" },
        { title: "推荐榜", input: "rank:101", script: "gen.js" },
        { title: "完结榜", input: "rank:100", script: "gen.js" },
        { title: "巅峰榜", input: "rank:200", script: "gen.js" },
        { title: "口碑榜", input: "rank:104", script: "gen.js" },
        { title: "阅读榜", input: "rank:111", script: "gen.js" },
        { title: "高分榜", input: "rank:115", script: "gen.js" },
        { title: "追更榜", input: "rank:109", script: "gen.js" },
        { title: "黑马榜", input: "rank:102", script: "gen.js" },
        { title: "热搜榜", input: "rank:103", script: "gen.js" }
    ]);
}
