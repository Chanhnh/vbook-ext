load('config.js');
load('subtitle.js');
load('danmaku.js');
load('dash.js');
load('crypto.js');
load('history.js');
function execute(data) {
    try {
        let input;
        try {
            input = JSON.parse(data);
        } catch (error) {
            return Response.error("Dữ liệu nguồn phát không hợp lệ.");
        }
        if (!input || !/^BV[0-9A-Za-z]{10}$/.test(String(input.bvid || "")) ||
            !/^[1-9][0-9]*$/.test(String(input.cid || "")) ||
            !/^[1-9][0-9]*$/.test(String(input.part || "")) ||
            !/^[1-9][0-9]*$/.test(String(input.quality || "")) || Number(input.quality) > 127 ||
            (input.mode !== undefined && input.mode !== "mp4" && input.mode !== "dash")) {
            return Response.error("Nguồn phát thiếu BVID, CID, phần, chất lượng hoặc chế độ hợp lệ.");
        }
        let video = getVideo(input.bvid);
        let part = getPart(video, Number(input.part));
        if (String(part.cid) !== String(input.cid)) return Response.error("CID không khớp với phần video đã chọn.");
        let page = videoUrl(input.bvid, input.part);
        let headers = requestHeaders(page);
        // For players that honour a static Range header from the source.
        headers.Range = "bytes=0-";
        let result;
        if (input.mode === "mp4") {
            let playback = getPlaybackMp4(input.bvid, input.cid, input.part);
            let durl = playback.durl || [];
            let url = durl.length === 1 ? dashUrl({ baseUrl: durl[0].url, backupUrl: durl[0].backup_url }) : "";
            if (!url) return Response.error("Luồng MP4 không còn khả dụng. Hãy làm mới và chọn lại nguồn phát.");
            result = {
                type: "native",
                host: page,
                headers: headers,
                data: url,
                mimeType: "video/mp4"
            };
        } else {
            let playback = getPlayback(input.bvid, input.cid, input.quality, input.part);
            let pair = dashPair(playback, input.quality);
            result = {
                type: "native",
                host: page,
                headers: headers,
                data: dashUrl(pair.video),
                mimeType: "video/mp4",
                audios: [{
                    data: dashUrl(pair.audio),
                    type: "audio/mp4",
                    label: "AAC",
                    language: "und",
                    headers: headers
                }]
            };
        }
        result.subtitles = fetchSubtitles(input.bvid, input.cid, input.part);
        result.danmaku = fetchDanmaku(input.bvid, input.cid, input.part);
        reportOpenedHistory(video, part, input);
        return Response.success(result);
    } catch (error) {
        return Response.error(String(error.message || error));
    }
}
