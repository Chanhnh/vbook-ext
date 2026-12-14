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
        var reqUrl = FQ_HOST + "/reading/bookapi/directory/all_items/v?" + fqCommonQuery(device, tsMs, [["book_id", bookId], ["need_version", "true"]]);
        var response = fetch(reqUrl, { headers: fqAppHeaders(reqUrl, device, tsMs), timeout: 30000 });
        if (!response.ok) return Response.error("HTTP " + response.status);
        var json = fqParseJson(response.text());
        if (!json || json.code !== 0 || !json.data || !json.data.item_data_list) {
            return Response.error("Fanqie báo lỗi: " + ((json && json.message) || "không có mục lục"));
        }
        var items = json.data.item_data_list;
        // Quyển đầu là mặc định thì coi như sách không phân quyển.
        var firstVolume = "";
        for (var k = 0; k < items.length; k++) {
            if (items[k].volume_name) { firstVolume = String(items[k].volume_name); break; }
        }
        var addSections = firstVolume !== "" && firstVolume !== "第一卷：默认";
        var out = [];
        var lastVolume = null;
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            if (!item.item_id || !item.title) continue;
            var volume = String(item.volume_name || "");
            if (addSections && volume && volume !== lastVolume) {
                out.push({
                    name: volume,
                    url: config_host + "/page/" + bookId,
                    type: "section"
                });
                lastVolume = volume;
            }
            var descParts = [];
            if (item.chapter_word_number) descParts.push(String(item.chapter_word_number) + " từ");
            if (item.first_pass_time) descParts.push(formatChineseDate(item.first_pass_time));
            var chapterItem = {
                name: item.title,
                url: config_host + "/reader/" + item.item_id + "?book_id=" + bookId,
                host: config_host
            };
            if (descParts.length) chapterItem.description = descParts.join(" • ");
            out.push(chapterItem);
        }
        return Response.success(out);
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
