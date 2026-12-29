const decryptAndReadFile = require("./decryptAndRead");

function readDecryptedSave(file) {
    return new Promise((resolve, reject) => {
        decryptAndReadFile(file, (err, data) => {
            if (err) {
                reject(err);
                return;
            }

            resolve(data);
        });
    });
}

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getFirstMatch(data, pattern) {
    const match = data.match(pattern);
    return match ? match[1] : null;
}

function getTruckNameless(data) {
    return getFirstMatch(data, /\bvehicle\s*:\s*(.*)/);
}

function getPlayerVehiclesTrailerNameless(data) {
    const playerVehiclesMatch = /\bplayer_vehicles\s*:\s*_nameless\.[^\s{]+\s*\{([\s\S]*?)\}/.exec(data);

    if (!playerVehiclesMatch) {
        return null;
    }

    return getFirstMatch(playerVehiclesMatch[1], /\b(?:assigned_trailer|trailer)\s*:\s*(_nameless\.\S+)/);
}

function getTrailerNameless(data) {
    return getPlayerVehiclesTrailerNameless(data) || getFirstMatch(data, /\b(?:assigned_trailer|trailer)\s*:\s*(_nameless\.\S+)/);
}

function extractTruckData(data, targetNameless) {
    const nameless = targetNameless || getTruckNameless(data);

    if (!nameless) {
        return null;
    }

    const blockPattern = new RegExp(
        `\\bvehicle\\s*:\\s*${escapeRegExp(nameless)}\\s*\\{([\\s\\S]*?)\\b(profit_log\\s*:\\s*_nameless|vehicle\\s*:\\s*_nameless)\\b`,
        "s"
    );
    const blockMatch = blockPattern.exec(data);

    if (!blockMatch) {
        return null;
    }

    return {
        nameless,
        data: blockMatch[1].trim(),
        raw: blockMatch[0]
    };
}

function extractTrailerData(data) {
    const nameless = getTrailerNameless(data);

    if (!nameless) {
        return null;
    }

    const blockPattern = new RegExp(
        `\\btrailer\\s*:\\s*${escapeRegExp(nameless)}\\s*\\{([\\s\\S]*?)\\b(trailer_utilization_log\\s*:\\s*_nameless|trailer\\s*:\\s*_nameless|vehicle\\s*:\\s*_nameless)\\b`,
        "s"
    );
    const blockMatch = blockPattern.exec(data);

    if (!blockMatch) {
        return null;
    }

    return {
        nameless,
        data: blockMatch[1].trim(),
        raw: blockMatch[0]
    };
}

module.exports = {
    escapeRegExp,
    extractTrailerData,
    extractTruckData,
    getPlayerVehiclesTrailerNameless,
    getTrailerNameless,
    getTruckNameless,
    readDecryptedSave
};