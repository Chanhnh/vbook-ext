load('config.js');
load('dash.js');

let CDN_HOSTS = [
    ["ali", "upos-sz-mirrorali.bilivideo.com"],
    ["cos", "upos-sz-mirrorcos.bilivideo.com"],
    ["hw", "upos-sz-mirrorhw.bilivideo.com"],
    ["akamai", "upos-hz-mirrorakam.akamaized.net"],
    ["aliov", "upos-sz-mirroraliov.bilivideo.com"],
    ["cosov", "upos-sz-mirrorcosov.bilivideo.com"],
    ["tf_hw", "upos-tf-all-hw.bilivideo.com"],
    ["tf_tx", "upos-tf-all-tx.bilivideo.com"]
];
let SAMPLE_SIZE = 1024 * 1024;
let TIMEOUT_MS = 30000;

function sampleInput() {
    try {
        let info = localBook.getInfo();
        let path = info && info.path ? String(info.path) : "";
        if (path) {
            try {
                return videoInput(path);
            } catch (error) {
            }
        }
    } catch (error) {
    }
    let video = getVideo("BV1b44y1q7Cb");
    let part = getPart(video, 1);
    return { bvid: "BV1b44y1q7Cb", cid: part.cid, part: 1 };
}

function probeHost(name, host, baseUrl, headers) {
    let url = baseUrl.replace(/^(https?:\/\/)[^\/]+/i, "$1" + host);
    let head = fetch(url, { method: "HEAD", headers: headers, timeout: TIMEOUT_MS });
    let headStatus = head ? Number(head.status) : 0;
    if (headStatus === 504) {
        Log.log(name + ": timeout");
        return null;
    }
    let rangeHeaders = Object.assign({}, headers);
    rangeHeaders.Range = "bytes=0-" + (SAMPLE_SIZE - 1);
    let t0 = Date.now();
    let ranged = fetch(url, { headers: rangeHeaders, timeout: TIMEOUT_MS });
    let status = ranged ? Number(ranged.status) : 0;
    let speed = 0;
    if (ranged && ranged.ok) {
        let elapsed = (Date.now() - t0) / 1000;
        if (elapsed > 0) speed = ranged.blob().size / elapsed / 1048576;
    }
    let verdict = headStatus === 200 ? "không Range" : "cần Range (HEAD " + headStatus + ")";
    Log.log(name + ": " + verdict + " · " + speed.toFixed(2) + " MiB/s (bounded " + status + ")");
    return speed > 0 ? { name: name, host: host, speed: speed, noRange: headStatus === 200 } : null;
}

function execute() {
    try {
        requireLogin();
        let input = sampleInput();
        let playback = getPlayback(input.bvid, input.cid, 127, input.part);
        let streams = dashStreams(playback);
        let stream = streams.videos[0];
        let baseUrl = String(stream.baseUrl || stream.base_url || "");
        if (!/^https?:\/\//i.test(baseUrl)) return Response.error("Không lấy được URL DASH mẫu.");
        let headers = requestHeaders(videoUrl(input.bvid, input.part));
        Log.log("Mẫu " + input.bvid);
        let best = null;
        let bestNoRange = null;
        for (let i = 0; i < CDN_HOSTS.length; i++) {
            let result = null;
            try {
                result = probeHost(CDN_HOSTS[i][0], CDN_HOSTS[i][1], baseUrl, headers);
            } catch (error) {
                Log.log(CDN_HOSTS[i][0] + ": lỗi " + String(error.message || error));
            }
            if (result && (!best || result.speed > best.speed)) best = result;
            if (result && result.noRange && (!bestNoRange || result.speed > bestNoRange.speed)) bestNoRange = result;
        }
        if (best) {
            let message = "Xong. Nhanh nhất chung: " + best.name + " " + best.speed.toFixed(2) + " MiB/s";
            if (bestNoRange) message += " · không Range: " + bestNoRange.name + " " + bestNoRange.speed.toFixed(2) + " MiB/s";
            return Response.success(message);
        }
        return Response.success("Xong. Không đo được tốc độ host nào.");
    } catch (error) {
        return Response.error(String(error.message || error));
    }
}
