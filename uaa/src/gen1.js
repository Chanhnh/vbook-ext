load('config.js');

function execute(url) {
    url = url.replace(/^(?:https?:\/\/)?(?:[^@\n]+@)?(?:www\.)?([^:\/\n?]+)/img, BASE_URL);
    let response = fetch(BASE_URL + url, {
        headers: {
            "user-agent": UserAgent.system()
        },
    });

    if (response.ok) {
        let doc = response.html();
        const data = [];
        doc.select(".cn-section .cn-lcard").forEach(e => {
            let href = e.attr('href');
            if (href && href.indexOf("http") !== 0) {
                href = href.indexOf("//") === 0 ? "https:" + href : BASE_URL + (href.charAt(0) === "/" ? href : "/" + href);
            }
            data.push({
                name: e.select(".cn-lcard__t").attr('title'),
                link: href,
                cover: e.select(".cn-lcard__cv img").attr('src'),
                description: e.select(".cn-lcard__by").text(),
                tag: e.select(".cn-lcard__rate").first().text().trim()
            });
        });
        ;
        return Response.success(data);
    }
    return null;
}
