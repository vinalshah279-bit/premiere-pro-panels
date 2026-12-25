var csInterface = new CSInterface();
var extensionRoot = csInterface.getSystemPath(SystemPath.EXTENSION);
var configPath = extensionRoot + "/config/categories.json";

var DEFAULT_CONFIG = {
    "Video": { "extensions": ["mp4", "mov", "mxf", "avi", "mkv", "m4v", "wmv", "prores"], "nested": true },
    "Audio": { "extensions": ["wav", "mp3", "aac", "m4a", "aif", "aiff", "flac"], "nested": true },
    "Images": { "extensions": ["jpg", "jpeg", "png", "tif", "tiff", "gif", "bmp", "webp"], "nested": true },
    "Graphics": { "extensions": ["psd", "ai", "eps", "svg"], "nested": true },
    "Generated": {
        "nested": true,
        "matchNames": ["Color Matte", "Black Video", "Bars and Tone", "Universal Counting Leader", "Transparent Video", "Adjustment Layer"]
    },
    "Offline": {},
    "Sequences": {},
    "Unknown": {}
};

function el(id) { return document.getElementById(id); }

function escapeJsString(str) {
    return str.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n");
}

function loadConfig(callback) {
    var script = 'moReadFile("' + escapeJsString(configPath) + '")';
    csInterface.evalScript(script, function (result) {
        var parsed = null;
        try { parsed = JSON.parse(result); } catch (e) {}
        if (!parsed || parsed.error) {
            callback(DEFAULT_CONFIG, true);
        } else {
            callback(parsed, false);
        }
    });
}

function saveConfig(configObj, callback) {
    var jsonStr = JSON.stringify(configObj, null, 2);
    var script = 'moWriteFile("' + escapeJsString(configPath) + '", "' + escapeJsString(jsonStr) + '")';
    csInterface.evalScript(script, function (result) {
        callback(true);
    });
}

function setStatus(text, isError) {
    var s = el("status");
    s.textContent = text;
    s.className = isError ? "status error" : "status";
}

function setConfigStatus(text, isError) {
    var s = el("configStatus");
    s.textContent = text;
    s.className = isError ? "status error" : "status";
}

function renderResults(results) {
    var section = el("resultsSection");
    var body = el("resultsBody");
    body.innerHTML = "";

    if (results.error) {
        section.style.display = "block";
        body.innerHTML = '<div class="results-line"><span>Error</span><span>' + results.error + "</span></div>";
        return;
    }

    section.style.display = "block";
    var line = document.createElement("div");
    line.className = "results-line";
    line.innerHTML = "<span>Moved</span><span>" + results.moved + "</span>";
    body.appendChild(line);

    var skippedLine = document.createElement("div");
    skippedLine.className = "results-line";
    skippedLine.innerHTML = "<span>Skipped (bins / unmatched)</span><span>" + results.skipped + "</span>";
    body.appendChild(skippedLine);

    for (var cat in results.categories) {
        if (!results.categories.hasOwnProperty(cat)) continue;
        var catLine = document.createElement("div");
        catLine.className = "results-line";
        catLine.innerHTML = "<span>" + cat.replace("|", " \u2192 ") + "</span><span>" + results.categories[cat] + "</span>";
        body.appendChild(catLine);
    }

    if (results.details && results.details.length) {
        var detailsHeader = document.createElement("div");
        detailsHeader.className = "results-line";
        detailsHeader.innerHTML = "<span style=\"padding-top:8px; color:#7c7c7c;\">Per-item detail</span><span></span>";
        body.appendChild(detailsHeader);

        for (var d = 0; d < results.details.length; d++) {
            var detailLine = document.createElement("div");
            detailLine.className = "results-line";
            detailLine.style.fontSize = "10px";
            detailLine.style.color = "#9a9a9a";
            detailLine.textContent = results.details[d];
            body.appendChild(detailLine);
        }
    }
}

el("organizeBtn").addEventListener("click", function () {
    setStatus("Organizing...");
    loadConfig(function (config) {
        var configStr = JSON.stringify(config);
        var script = 'moOrganizeProject(' + JSON.stringify(configStr) + ')';
        csInterface.evalScript(script, function (result) {
            var parsed;
            try { parsed = JSON.parse(result); } catch (e) {
                setStatus("Something went wrong reading Premiere's response.", true);
                return;
            }
            if (parsed.error) {
                setStatus("Error: " + parsed.error, true);
            } else {
                setStatus("Done \u2014 " + parsed.moved + " item(s) sorted.");
            }
            renderResults(parsed);
        });
    });
});

el("unbinBtn").addEventListener("click", function () {
    setStatus("Unbinning...");
    loadConfig(function (config) {
        var configStr = JSON.stringify(config);
        var script = 'moUnbinProject(' + JSON.stringify(configStr) + ')';
        csInterface.evalScript(script, function (result) {
            var parsed;
            try { parsed = JSON.parse(result); } catch (e) {
                setStatus("Something went wrong reading Premiere's response.", true);
                return;
            }
            if (parsed.error) {
                setStatus("Error: " + parsed.error, true);
                return;
            }
            setStatus("Done \u2014 " + parsed.moved + " item(s) moved back to root.");

            var section = el("resultsSection");
            var body = el("resultsBody");
            body.innerHTML = "";
            section.style.display = "block";

            var movedLine = document.createElement("div");
            movedLine.className = "results-line";
            movedLine.innerHTML = "<span>Moved to root</span><span>" + parsed.moved + "</span>";
            body.appendChild(movedLine);

            if (parsed.emptyBinNames && parsed.emptyBinNames.length) {
                var noteLine = document.createElement("div");
                noteLine.className = "results-line";
                noteLine.style.fontSize = "10px";
                noteLine.style.color = "#9a9a9a";
                noteLine.textContent = "Now-empty bins (delete manually in Premiere): " + parsed.emptyBinNames.join(", ");
                body.appendChild(noteLine);
            }

            if (parsed.details && parsed.details.length) {
                var detailsHeader = document.createElement("div");
                detailsHeader.className = "results-line";
                detailsHeader.innerHTML = "<span style=\"padding-top:8px; color:#7c7c7c;\">Per-item detail</span><span></span>";
                body.appendChild(detailsHeader);
                for (var d = 0; d < parsed.details.length; d++) {
                    var detailLine = document.createElement("div");
                    detailLine.className = "results-line";
                    detailLine.style.fontSize = "10px";
                    detailLine.style.color = "#9a9a9a";
                    detailLine.textContent = parsed.details[d];
                    body.appendChild(detailLine);
                }
            }
        });
    });
});

el("toggleConfigBtn").addEventListener("click", function () {
    var editor = el("configEditor");
    var actions = el("configActions");
    var visible = editor.style.display !== "none";
    if (visible) {
        editor.style.display = "none";
        actions.style.display = "none";
        el("toggleConfigBtn").textContent = "Edit";
    } else {
        loadConfig(function (config) {
            editor.value = JSON.stringify(config, null, 2);
            editor.style.display = "block";
            actions.style.display = "flex";
            el("toggleConfigBtn").textContent = "Hide";
        });
    }
});

el("saveConfigBtn").addEventListener("click", function () {
    var raw = el("configEditor").value;
    var parsed;
    try {
        parsed = JSON.parse(raw);
    } catch (e) {
        setConfigStatus("Invalid JSON \u2014 not saved.", true);
        return;
    }
    saveConfig(parsed, function () {
        setConfigStatus("Saved.");
    });
});

el("resetConfigBtn").addEventListener("click", function () {
    el("configEditor").value = JSON.stringify(DEFAULT_CONFIG, null, 2);
    setConfigStatus("Reset in editor \u2014 click Save to apply.");
});
