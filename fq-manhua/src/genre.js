load('config.js');
load('crypto.js');
load('fq-crypto.js');
load('fq-api.js');
load('fq-catalog.js');

function execute() {
    try {
        return Response.success(fqComicGenres(fqResolveDevice()));
    } catch (e) {
        return Response.error(fqErrorMessage(e));
    }
}
