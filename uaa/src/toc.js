load('config.js');

let vpCache = {};
function vp(text) {
    if (!text) return "";
    if (vpCache[text] !== undefined) return vpCache[text];
    let result = text;
    try {
        let r = Qt.translate(text, "vp");
        if (r && r.translateText) result = r.translateText;
    } catch (e) {
    }
    vpCache[text] = result;
    return result;
}

function wordCountText(wc) {
    // Keep the numeric part out of Qt: vp drops a leading zero after a decimal point (1.07万字 -> 1.7).
    let m = wc.match(/^([\d.]+)(.*)$/);
    if (!m) return vp(wc);
    let unit = vp(m[2]);
    return unit ? m[1] + " " + unit : m[1];
}

function chapterOf(row) {
    let acc = row.select('.ndc-acc').text().trim();
    let wc = row.select('.ndc-wc').text().trim();
    let meat = row.select('.ch-meat').text().trim();

    let parts = [];
    if (wc) parts.push(wordCountText(wc));
    if (meat) parts.push(vp(meat));
    if (acc) parts.push(vp(acc));
    let description = parts.join(" · ");

    return {
        name: row.select('.ndc-name').text().trim(),
        url: BASE_URL + row.attr('href'),
        description: description,
        pay: acc.includes("U币"),
        lock: acc.includes("注册会员"),
        host: BASE_URL
    };
}

function execute(url) {
    url = url.replace(
        /^(?:https?:\/\/)?(?:[^@\n]+@)?(?:www\.)?([^:\/\n?]+)/img,
        BASE_URL
    );

    let response = fetch(url, {
        headers: {
            "user-agent": UserAgent.system()
        }
    });

    if (!response.ok) {
        return Response.error("HTTP " + response.status);
    }

    let doc = response.html();
    let chapters = [];

    // Có volume
    let volumes = doc.select('#ndcBody .ndc-vol');

    if (volumes.size() > 0) {
        volumes.forEach(function (vol) {
            let volumeName = vol.select('.ndc-vol__t').text().trim();

            chapters.push({
                name: volumeName,
                type: "section"
            });

            vol.select('.ndc-row').forEach(function (row) {
                chapters.push(chapterOf(row));
            });
        });
    }

    // Không có volume
    else {
        doc.select('#ndcBody > .ndc-row').forEach(function (row) {
            chapters.push(chapterOf(row));
        });
    }

    return Response.success(chapters);
}
