/* Minimal CSInterface-compatible bridge for CEP panels.
   Provides just what this panel needs: evalScript + extension path lookup. */

function CSInterface() {}

CSInterface.prototype.evalScript = function (script, callback) {
    if (typeof window.__adobe_cep__ === "undefined") {
        console.error("CEP bridge (__adobe_cep__) not found. Are you running inside Premiere Pro?");
        if (callback) callback("");
        return;
    }
    window.__adobe_cep__.evalScript(script, function (result) {
        if (callback) callback(result);
    });
};

CSInterface.prototype.getSystemPath = function (pathType) {
    if (typeof window.__adobe_cep__ === "undefined") return "";
    var path = window.__adobe_cep__.getSystemPath(pathType);
    try {
        return decodeURI(path);
    } catch (e) {
        return path;
    }
};

var SystemPath = {
    EXTENSION: "extension",
    USER_DATA: "userData"
};
