load('config.js');


function execute(url) {

    const regex = /(?:\/page\/|[?&]book_id=)(\d+)/;
    let book_id = url.match(regex)[1]
    let newurl = `https://fanqienovel.com/page/${book_id}`
    console.log(newurl)
    
	let response = fetch(newurl, {
        headers: {
            'user-agent': UserAgent.chrome()
        }
    });

    if (response.ok) {
        let doc = response.html();
        
        return Response.success(doc.select(".page-directory-content a.chapter-item-title").map(function (e) {
            return {
                name: e.text(),
                url: config_host + e.attr("href"),
                host: config_host
            };
        }));
    }
    return null;
}
