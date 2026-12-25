// Media Organizer - ExtendScript host logic
// Runs inside Premiere Pro's ExtendScript engine via CSInterface.evalScript

function moGetOrCreateBin(parentBin, binName) {
    for (var i = 0; i < parentBin.children.numItems; i++) {
        var item = parentBin.children[i];
        if (item.type === ProjectItemType.BIN && item.name === binName) {
            return item;
        }
    }
    return parentBin.createBin(binName);
}

function moGetExtension(path) {
    if (!path) return "";
    var match = path.match(/\.([^.\/\\]+)$/);
    return match ? match[1].toLowerCase() : "";
}

function moIsSequenceItem(item) {
    try {
        for (var i = 0; i < app.project.sequences.numItems; i++) {
            var seqItem = app.project.sequences[i].projectItem;
            if (!seqItem) continue;
            try {
                if (item.nodeId && seqItem.nodeId && item.nodeId === seqItem.nodeId) return true;
            } catch (e1) {}
            try {
                if (item.treePath && seqItem.treePath && item.treePath === seqItem.treePath) return true;
            } catch (e2) {}
        }
        // Last-resort fallback: some Premiere versions don't reliably populate
        // nodeId/treePath on every item, so fall back to matching by name.
        // Reliable as long as sequence names in the project are unique.
        for (var j = 0; j < app.project.sequences.numItems; j++) {
            if (app.project.sequences[j].name === item.name) return true;
        }
    } catch (e) {}
    return false;
}

function moIsOffline(item) {
    // Best-effort only: Premiere's scripting API doesn't reliably expose an
    // "offline" flag across versions, so we try a couple of known property
    // names defensively and fall back to false if none exist.
    try {
        if (typeof item.isOffline === "function" && item.isOffline()) return true;
    } catch (e) {}
    try {
        if (item.hasOwnProperty("footageInterpretation") && item.footageInterpretation === null) {
            // weak signal, not used alone
        }
    } catch (e) {}
    return false;
}

function moMatchGeneratedName(itemName, matchNames) {
    if (!matchNames) return null;
    var lowerName = itemName.toLowerCase();
    for (var i = 0; i < matchNames.length; i++) {
        var pattern = String(matchNames[i]).toLowerCase();
        if (lowerName.indexOf(pattern) === 0) return matchNames[i];
    }
    return null;
}

// Returns "Category" or "Category|SUBBIN" or null (skip) or "Unknown"
function moCategorizeItem(item, config) {
    if (item.type === ProjectItemType.BIN) return null;

    if (moIsSequenceItem(item)) {
        return config.hasOwnProperty("Sequences") ? "Sequences" : "Unknown";
    }

    var path = "";
    try { path = item.getMediaPath(); } catch (e) {}
    var ext = moGetExtension(path);

    // No extension + not a sequence usually means a generated/synthetic item
    // (Color Matte, Black Video, Bars and Tone, Universal Counting Leader,
    // Transparent Video, Adjustment Layer). Project Shortcuts keep their
    // original item's name so they can't be caught by name matching, and
    // will fall through to Unknown.
    if (!ext) {
        if (moIsOffline(item) && config.hasOwnProperty("Offline")) {
            return "Offline";
        }
        if (config.hasOwnProperty("Generated")) {
            var entry = config["Generated"];
            var matched = moMatchGeneratedName(item.name, entry.matchNames);
            if (matched) {
                var nested = entry.nested !== false;
                return nested ? ("Generated|" + matched) : "Generated";
            }
        }
        return "Unknown";
    }

    for (var cat in config) {
        if (!config.hasOwnProperty(cat)) continue;
        if (cat === "Sequences" || cat === "Unknown") continue;
        var entry = config[cat];
        var exts = entry.extensions || [];
        for (var i = 0; i < exts.length; i++) {
            if (String(exts[i]).toLowerCase() === ext) {
                var nested = entry.nested !== false; // default true
                return nested ? (cat + "|" + ext.toUpperCase()) : cat;
            }
        }
    }
    return "Unknown";
}

function moItemAlreadyInBin(item, bin) {
    try {
        for (var i = 0; i < bin.children.numItems; i++) {
            var child = bin.children[i];
            if (item.nodeId && child.nodeId && item.nodeId === child.nodeId) return true;
            if (!item.nodeId && child.name === item.name) return true;
        }
    } catch (e) {}
    return false;
}

function moProcessItems(items, root, config, results) {
    for (var j = 0; j < items.length; j++) {
        var item = items[j];

        if (item.type === ProjectItemType.BIN) {
            results.skipped++;
            continue;
        }

        var cat = moCategorizeItem(item, config);
        if (!cat) {
            results.skipped++;
            results.details.push(item.name + " -> (no category) [skipped]");
            continue;
        }

        var parts = cat.split("|");
        try {
            var targetBin = moGetOrCreateBin(root, parts[0]);
            if (parts[1]) targetBin = moGetOrCreateBin(targetBin, parts[1]);

            if (moItemAlreadyInBin(item, targetBin)) {
                results.details.push(item.name + " -> " + cat + " [already there]");
                continue;
            }

            item.moveBin(targetBin);
            results.moved++;
            results.categories[cat] = (results.categories[cat] || 0) + 1;
            results.details.push(item.name + " -> " + cat + " [moved]");
        } catch (e) {
            results.skipped++;
            results.details.push(item.name + " -> " + cat + " [error: " + e.toString() + "]");
        }
    }
}

// Organizes top-level items sitting directly in the project root, then does a
// second pass re-checking anything already inside the "Unknown" bin (in case
// it was misfiled by an earlier/older version of the categorizer). It never
// reaches into any other bin, so manual organization elsewhere is untouched.
function moOrganizeProject(configJson) {
    var config;
    try {
        config = JSON.parse(configJson);
    } catch (e) {
        return JSON.stringify({ error: "Invalid config JSON: " + e.toString() });
    }

    var root = app.project.rootItem;
    var results = { moved: 0, skipped: 0, categories: {}, error: null, details: [] };

    var rootItems = [];
    for (var i = 0; i < root.children.numItems; i++) {
        rootItems.push(root.children[i]);
    }
    moProcessItems(rootItems, root, config, results);

    // Re-check items already sitting in Unknown, in case categorization
    // has since improved (e.g. a nested sequence that was previously misfiled).
    for (var b = 0; b < root.children.numItems; b++) {
        var maybeUnknown = root.children[b];
        if (maybeUnknown.type === ProjectItemType.BIN && maybeUnknown.name === "Unknown") {
            var unknownItems = [];
            for (var u = 0; u < maybeUnknown.children.numItems; u++) {
                unknownItems.push(maybeUnknown.children[u]);
            }
            moProcessItems(unknownItems, root, config, results);
            break;
        }
    }

    return JSON.stringify(results);
}

function moUnbinProject(configJson) {
    var config;
    try {
        config = JSON.parse(configJson);
    } catch (e) {
        return JSON.stringify({ error: "Invalid config JSON: " + e.toString() });
    }

    var root = app.project.rootItem;
    var results = { moved: 0, error: null, details: [], emptyBinNames: [] };

    function flattenBin(bin) {
        var children = [];
        for (var i = 0; i < bin.children.numItems; i++) {
            children.push(bin.children[i]);
        }
        for (var j = 0; j < children.length; j++) {
            var child = children[j];
            if (child.type === ProjectItemType.BIN) {
                flattenBin(child); // recurse into sub-bins first
            } else {
                try {
                    child.moveBin(root);
                    results.moved++;
                    results.details.push(child.name + " -> project root [unbinned]");
                } catch (e) {
                    results.details.push(child.name + " -> [error: " + e.toString() + "]");
                }
            }
        }
    }

    for (var cat in config) {
        if (!config.hasOwnProperty(cat)) continue;
        for (var b = 0; b < root.children.numItems; b++) {
            var item = root.children[b];
            if (item.type === ProjectItemType.BIN && item.name === cat) {
                flattenBin(item);
                results.emptyBinNames.push(cat);
                break;
            }
        }
    }

    return JSON.stringify(results);
}

function moReadFile(path) {
    var f = new File(path);
    if (!f.exists) return JSON.stringify({ error: "not_found" });
    f.encoding = "UTF-8";
    f.open("r");
    var content = f.read();
    f.close();
    return content;
}

function moWriteFile(path, content) {
    var f = new File(path);
    f.encoding = "UTF-8";
    f.open("w");
    f.write(content);
    f.close();
    return JSON.stringify({ success: true });
}
