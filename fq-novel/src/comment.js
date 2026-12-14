load('config.js');
load('crypto.js');
load('fq-crypto.js');
load('fq-api.js');

function fqStars(score) {
    var n = Math.max(0, Math.min(5, Math.round((parseInt(score, 10) || 0) / 2)));
    return "⭐".repeat(n) + "☆".repeat(5 - n);
}

function execute(url, page) {
    try {
        var bookMatch = String(url || "").match(/[?&]book_id=(\d+)/);
        if (!bookMatch) return Response.error("Không tìm thấy book_id trong URL bình luận.");
        var bookId = bookMatch[1];
        if (!page) page = "1";
        var pageNum = parseInt(page, 10) || 1;
        var offset = (pageNum - 1) * 10;

        var extra = [["book_id", bookId], ["offset", String(offset)]];
        if (cmt_sort === "Mới nhất") extra.push(["sort", "time"]);
        else if (cmt_sort === "Nóng nhất") extra.push(["sort", "1"]);

        var device = fqResolveDevice();
        var tsMs = Date.now();
        var reqUrl = FQ_HOST + "/reading/ugc/novel_comment/book/v?" + fqCommonQuery(device, tsMs, extra);
        var response = fetch(reqUrl, { headers: fqAppHeaders(reqUrl, device, tsMs), timeout: 30000 });
        if (!response.ok) return Response.error("HTTP " + response.status);
        var json = fqParseJson(response.text());
        if (!json || !json.data || !json.data.comment) {
            return Response.error("Dữ liệu bình luận không hợp lệ");
        }
        var cmtList = json.data.comment;
        var comments = [];
        for (var i = 0; i < cmtList.length; i++) {
            var cmt = cmtList[i];
            var user = cmt.user_info || {};
            var replies = [];
            var replyList = cmt.detail_reply_list || [];
            for (var j = 0; j < replyList.length; j++) {
                var r = replyList[j];
                var rUser = r.user_info || {};
                var rDesc = formatChineseDate(r.create_timestamp);
                if (r.digg_count) rDesc += "    •   " + r.digg_count + "❤️";
                replies.push({
                    name: rUser.user_name,
                    avatar: rUser.user_avatar,
                    content: r.text,
                    description: rDesc,
                    replies: []
                });
            }
            var desc = formatChineseDate(cmt.create_timestamp);
            var marks = [];
            if (cmt.digg_count) marks.push(cmt.digg_count + "❤️");
            if (cmt.reply_count) marks.push(cmt.reply_count + "🗨️");
            if (marks.length) desc += (desc ? "    •    " : "") + marks.join("    •    ");
            comments.push({
                name: user.user_name,
                avatar: user.user_avatar,
                content: fqStars(cmt.score) + "<br>" + cmt.text,
                description: desc,
                replies: replies
            });
        }
        return Response.success(comments, String(pageNum + 1));
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
