load('config.js');
load('crypto.js');
load('fq-crypto.js');
load('fq-api.js');

function fqTocChapterUrl(itemId, bookId) {
    return fqWebBase() + "/reader/" + String(itemId) + "?book_id=" + String(bookId);
}

function fqTocFromApi(list, bookId) {
    // Quyển đầu là mặc định thì coi như sách không phân quyển.
    var firstVolume = "";
    var k;
    for (k = 0; k < list.length; k++) {
        if (list[k] && list[k].volume_name) { firstVolume = String(list[k].volume_name); break; }
    }
    var addSections = firstVolume !== "" && firstVolume !== "第一卷：默认";
    var out = [];
    var lastVolume = null;
    var i;
    for (i = 0; i < list.length; i++) {
        var chapter = list[i] || {};
        var itemId = String(chapter.item_id || "");
        if (!itemId) continue;
        var volume = String(chapter.volume_name || "");
        if (addSections && volume && volume !== lastVolume) {
            out.push({
                name: volume,
                url: fqWebBase() + "/page/" + String(bookId),
                type: "section"
            });
            lastVolume = volume;
        }
        var descParts = [];
        if (chapter.chapter_word_number) descParts.push(String(chapter.chapter_word_number) + " từ");
        if (chapter.first_pass_time) descParts.push(fqFormatDate(chapter.first_pass_time));
        out.push({
            name: String(chapter.title || ""),
            url: fqTocChapterUrl(itemId, bookId),
            description: descParts.join(" • "),
            lock: false,
            pay: false,
            host: fqWebBase()
        });
    }
    return out;
}

function execute(url) {
    try {
        var bookId = fqComicBookId(url);
        if (!bookId) return Response.error("Không tìm thấy book_id trong liên kết Fanqie.");
        var list = fqBookDirectory(fqResolveDevice(), bookId);
        var chapters = fqTocFromApi(list, bookId);
        if (!chapters.length) return Response.error("Fanqie không trả về danh sách chương.");
        return Response.success(chapters);
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
