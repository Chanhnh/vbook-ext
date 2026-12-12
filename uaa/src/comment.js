load('config.js');

function descOf(timeText, awesome) {
    let s = timeText || "";
    if (Number(awesome || 0) > 0) s += "    •   " + awesome + "❤️";
    return s;
}

function execute(url, page) {
    if (!page) page = 1
    url = url.replace(/^(?:https?:\/\/)?(?:[^@\n]+@)?(?:www\.)?([^:\/\n?]+)/img, BASE_URL);
    let response = fetch(BASE_URL + url + "&page=" + page + "&rows=10", {
        headers: {
            "user-agent": UserAgent.system()
        },
    });

    if (response.ok) {
        let json = response.json();
        let cmtList = json.data;
        let comments = [];
        cmtList.forEach(cmt => {
            let scoreCount = Math.round(cmt.score / 2);
            let score = "⭐".repeat(scoreCount) + '☆'.repeat(5 - scoreCount);

            let replies = [];

            // Chỉ load replies khi lave khác 0
            if (Number(cmt.lave || 0) > 0) {
                let replyUrl =
                    BASE_URL + "/api/novel/web/novel/subcomments?parentId=" + cmt.id + "&lave=" + cmt.lave;

                let replyResponse = fetch(replyUrl, {
                    headers: {
                        "user-agent": UserAgent.system()
                    }
                });

                if (replyResponse.ok) {
                    let replyJson = replyResponse.json();
                    let replyList = Array.isArray(replyJson.data)
                        ? replyJson.data
                        : [];

                    replies = replyList.map(function (r) {
                        return {
                            name: r.nickName + " ► " + r.replyNickName,
                            avatar: r.avatar,
                            content: r.content,
                            description: descOf(r.createTimeFormat, r.awesome),
                            replies: []
                        };
                    });
                }
            }

            comments.push({
                name: cmt.nickName,
                avatar: cmt.avatar,
                content: score + "<br>" + cmt.content,
                description: descOf(cmt.createTimeFormat, cmt.awesome),
                replies: replies
            });
        });
        let next = parseInt(page, 10) + 1
        return Response.success(comments, next.toString());
    }
    return null
}
