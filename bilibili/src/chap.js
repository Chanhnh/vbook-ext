load('config.js');
load('dash.js');
function execute(url) {
    try {
        let input = videoInput(url);
        url = normalizeUrl(url);
        let video = getVideo(input.bvid);
        let part = getPart(video, input.part);
        let playback = getPlayback(input.bvid, part.cid, 127, input.part);
        let streams = dashStreams(playback);
        let tracks = [];
        let qualities = [];
        let titles = {};
        for (let i = 0; i < streams.videos.length; i++) {
            let quality = Number(streams.videos[i].id);
            let title = dashTitle(playback, quality);
            if (titles[title]) title += " (Q" + quality + ")";
            titles[title] = true;
            qualities.push(quality);
            tracks.push({
                title: title,
                data: JSON.stringify({ bvid: input.bvid, cid: String(part.cid), part: input.part, quality: quality, mode: "dash" })
            });
        }
        try {
            let mp4 = getPlaybackMp4(input.bvid, part.cid, input.part);
            let durl = mp4.durl || [];
            let mp4Quality = Number(mp4.quality);
            if (durl.length === 1 && /^https?:\/\//i.test(String(durl[0].url || "")) &&
                isFinite(mp4Quality) && mp4Quality > 0 && mp4Quality <= 127 && Math.floor(mp4Quality) === mp4Quality) {
                let fmt = String(mp4.format || "").match(/^mp4(\d+)$/i);
                let title = fmt ? fmt[1] + "P MP4" : "Q" + mp4Quality + " MP4";
                if (titles[title]) title += " (Q" + mp4Quality + ")";
                let insertAt = tracks.length;
                for (let i = 0; i < qualities.length; i++) {
                    if (mp4Quality > qualities[i]) { insertAt = i; break; }
                }
                tracks.splice(insertAt, 0, {
                    title: title,
                    data: JSON.stringify({ bvid: input.bvid, cid: String(part.cid), part: input.part, quality: mp4Quality, mode: "mp4" })
                });
            }
        } catch (error) {
            console.log("Không lấy được luồng MP4; giữ các luồng DASH.");
        }
        return Response.success(tracks);
    } catch (error) {
        return Response.error(String(error.message || error));
    }
}
