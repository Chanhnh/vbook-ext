load('config.js');
load('crypto.js');
load('fq-crypto.js');
load('fq-api.js');

function execute(input) {
    try {
        var device = fqResolveDevice();
        var tsMs = Date.now();
        var response = fetch(input, { headers: fqAppHeaders(input, device, tsMs), timeout: 30000 });
        if (!response.ok) return Response.error("HTTP " + response.status);
        var json = fqParseJson(response.text());
        if (!json || !json.data || !json.data.author_book_info) {
            return Response.error("Fanqie báo lỗi: " + ((json && json.message) || "không có dữ liệu tác giả"));
        }
        var booksList = json.data.author_book_info;
        var books = [];
        for (var i = 0; i < booksList.length; i++) {
            var book = booksList[i];
            books.push({
                name: book.book_name,
                link: config_host + "/page/" + book.book_id,
                cover: book.thumb_url || "",
                author: book.author,
                description: book.abstract,
                host: config_host
            });
        }
        return Response.success(books);
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
