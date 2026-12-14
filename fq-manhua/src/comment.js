load('config.js');
load('crypto.js');
load('fq-crypto.js');
load('fq-api.js');

function fqCommentStars(score) {
    var n = Math.max(0, Math.min(5, Math.round((parseFloat(score) || 0) / 2)));
    return "⭐".repeat(n) + "☆".repeat(5 - n);
}

function fqCommentUser(user) {
    var info = user || {};
    return {
        name: String(info.user_name || "匿名"),
        avatar: String(info.user_avatar || "")
    };
}

function fqCommentReply(reply) {
    var item = reply || {};
    var user = fqCommentUser(item.user_info);
    return {
        name: user.name,
        avatar: user.avatar,
        content: String(item.text || ""),
        description: fqFormatDate(item.create_timestamp) +
            (item.digg_count ? "    •    " + item.digg_count + "❤️" : ""),
        replies: []
    };
}

function execute(url, page) {
    try {
        var bookMatch = String(url || "").match(/[?&]book_id=(\d+)/);
        if (!bookMatch) return Response.error("Không tìm thấy book_id trong URL bình luận.");
        var bookId = bookMatch[1];
        var current = parseInt(page, 10);
        if (!(current > 0)) current = 1;
        var offset = (current - 1) * 10;

        var extra = [["book_id", bookId], ["offset", String(offset)], ["count", "10"]];
        if (typeof cmt_sort !== "undefined" && cmt_sort === "Mới nhất") extra.push(["sort", "time"]);
        else if (typeof cmt_sort !== "undefined" && cmt_sort === "Nóng nhất") extra.push(["sort", "1"]);

        var device = fqResolveDevice();
        var tsMs = Date.now();
        var reqUrl = FQ_HOST + "/reading/ugc/novel_comment/book/v?" + fqCommonQuery(device, tsMs, extra);
        var response = fetch(reqUrl, { headers: fqAppHeaders(reqUrl, device, tsMs), timeout: 30000 });
        if (!response.ok) return Response.error("Không tải được bình luận (HTTP " + response.status + ").");
        var json = fqParseJson(response.text());
        if (!json || json.code !== 0 || !json.data || !json.data.comment) {
            return Response.error("Dữ liệu bình luận không hợp lệ");
        }

        var list = json.data.comment || [];
        var comments = [];
        var i;
        for (i = 0; i < list.length; i++) {
            var cmt = list[i] || {};
            var user = fqCommentUser(cmt.user_info);
            var replies = [];
            var rawReplies = cmt.detail_reply_list || [];
            var j;
            for (j = 0; j < rawReplies.length; j++) replies.push(fqCommentReply(rawReplies[j]));
            var marks = [];
            if (cmt.digg_count) marks.push(cmt.digg_count + "❤️");
            if (cmt.reply_count) marks.push(cmt.reply_count + "🗨️");
            var desc = fqFormatDate(cmt.create_timestamp);
            if (marks.length) desc += (desc ? "    •    " : "") + marks.join("    •    ");
            comments.push({
                name: user.name,
                avatar: user.avatar,
                content: fqCommentStars(cmt.score) + "<br>" + String(cmt.text || ""),
                description: desc,
                replies: replies
            });
        }

        var next = json.data.has_more ? String(current + 1) : "";
        return Response.success(comments, next);
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
