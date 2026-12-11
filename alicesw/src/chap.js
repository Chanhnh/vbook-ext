load('config.js');

function chapterNo(url) {
    var parts = String(url || "").split("/read/");
    if (parts.length < 2) return "";
    var tail = parts[1].split("?")[0].split("#")[0];
    var slash = tail.indexOf("/");
    return slash >= 0 ? tail.substring(0, slash) : tail;
}

function readAuth() {
    try {
        return JSON.parse(localStorage.getItem("alicesw_auth") || "");
    } catch (e) {
        return null;
    }
}

function writeAuth(auth) {
    try {
        localStorage.setItem("alicesw_auth", JSON.stringify(auth));
    } catch (e) {
    }
}

function webviewAuth() {
    try {
        var browser = Engine.newBrowser();
        browser.setUserAgent(UserAgent.chrome());
        browser.launchAsync(BASE_URL + "/");
        browser.html(6000);
        var raw = browser.callJs(
            "JSON.stringify({a:String(localStorage.getItem('access_token')||''),r:String(localStorage.getItem('refresh_token')||'')})",
            6000
        ).text();
        browser.close();
        var auth = JSON.parse(raw);
        if (auth && auth.a && auth.r) {
            writeAuth(auth);
            return auth;
        }
    } catch (e) {
    }
    return null;
}

function refreshAuth(auth) {
    if (!auth || !auth.r) return null;
    try {
        var response = fetch(BASE_URL + "/api/v1/auth/refresh", {
            method: "POST",
            headers: {
                'user-agent': UserAgent.chrome(),
                'content-type': 'application/json; charset=utf-8',
                'accept': 'application/json'
            },
            body: JSON.stringify({ refresh_token: auth.r })
        });
        if (!response.ok) return null;
        var json = response.json();
        var data = json.data || {};
        if (!data.access_token) return null;
        var next = { a: data.access_token, r: data.refresh_token || auth.r };
        writeAuth(next);
        return next;
    } catch (e) {
        return null;
    }
}

function fetchChapter(number, token) {
    var headers = {
        'user-agent': UserAgent.chrome(),
        'accept': 'application/json'
    };
    if (token) headers.Authorization = "Bearer " + token;
    return fetch(BASE_URL + "/api/v1/chapters/" + number + "?zh=hans", { headers: headers });
}

function execute(url) {
    url = normalizeUrl(url);
    var number = chapterNo(url);
    if (!number) return Response.error("Invalid chapter URL");

    var auth = readAuth();
    if (!auth) auth = webviewAuth();

    var response = fetchChapter(number, auth ? auth.a : "");
    if (response.status === 401 && auth) {
        var fresh = refreshAuth(auth);
        if (!fresh) fresh = webviewAuth();
        if (fresh) {
            auth = fresh;
            response = fetchChapter(number, auth.a);
        }
    }
    if (!response.ok) return Response.error("HTTP " + response.status);

    var data = response.json().data || {};
    var content = data.content || "";
    content = content.split('src="/').join('src="' + BASE_URL + "/");
    content = cleanInvisible(content);
    var chapter = data.chapter || {};
    return Response.success(content, chapter.display_title || chapter.title || "");
}
