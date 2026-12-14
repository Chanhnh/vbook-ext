load('config.js');
load('crypto.js');
load('fq-crypto.js');
load('fq-api.js');

function execute(url) {
    try {
        var bookId = fqExtractBookId(url);
        if (!bookId) return Response.error("Không tìm thấy book_id trong URL.");
        var device = fqResolveDevice();
        var tsMs = Date.now();
        // Thông tin sách nằm trong data.book_info của chính response directory
        // (cùng một lần gọi phục vụ cả toc), không cần endpoint detail riêng.
        var reqUrl = FQ_HOST + "/reading/bookapi/directory/all_items/v?" + fqCommonQuery(device, tsMs, [["book_id", bookId], ["need_version", "true"]]);
        var response = fetch(reqUrl, { headers: fqAppHeaders(reqUrl, device, tsMs), timeout: 30000 });
        if (!response.ok) return Response.error("HTTP " + response.status);
        var json = fqParseJson(response.text());
        if (!json || json.code !== 0 || !json.data || !json.data.book_info) {
            return Response.error("Fanqie báo lỗi: " + ((json && json.message) || "không có dữ liệu sách"));
        }
        var b = json.data.book_info;

        var genres = [];
        try {
            var cats = JSON.parse(b.category_v2 || "[]");
            for (var i = 0; i < cats.length; i++) {
                if (!cats[i].ObjectId) continue;
                genres.push({
                    title: cats[i].Name,
                    input: String(cats[i].ObjectId),
                    script: "gen.js"
                });
            }
        } catch (e) {}

        var score = (b.score !== undefined && b.score !== null && b.score !== "") ? b.score : "0";
        var authorId = String(b.author_id || "");
        return Response.success({
            name: b.original_book_name || b.book_name,
            cover: b.thumb_url || "",
            author: b.author,
            description: String(b.abstract || "").replace(/\n/g, "<br>"),
            genres: genres,
            detail: "评分: " + score + "分<br>" +
                        "章节数: " + (b.serial_count || "") + "<br>" +
                        "字数: " + (b.word_number || "") + "<br>" +
                        "查看次数: " + (b.read_count || "") + "<br>" +
                        "更新: " + formatChineseDate(b.last_publish_time) + "<br>" +
                        "最后更新: " + (b.last_chapter_title || ""),
            suggests: [
                {
                    title: Qt.translate(b.author, "hv").translateText,
                    input: "https://api5-normal-sinfonlinec.fqnovel.com/reading/user/basic_info/get/v?user_id=" + authorId + "&aid=1967&version_code=73733",
                    script: "suggest.js"
                }
            ],
            comment: {
                input: "https://api5-normal-sinfonlinec.fqnovel.com/reading/ugc/novel_comment/book/v/?&book_id=" + bookId + "&aid=1967&offset={{page}}",
                script: "comment.js"
            },
            ongoing: String(b.creation_status) === "1"
        });
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
