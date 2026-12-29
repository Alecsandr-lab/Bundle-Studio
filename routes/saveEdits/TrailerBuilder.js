const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron");
const path = require('path');
const fs = require('fs');
const util = require('util');
const decryptAndReadFile = require("../../middleware/decryptAndRead");
const { notificationSuccess, notificationError } = require('../../middleware/notifications');

function generateUniqueNameless() {
    const segment1 = Math.floor(Math.random() * 0x1000).toString(16).padStart(3, '0');
    const segment2 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
    const segment3 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
    return `_nameless.${segment1}.${segment2}.${segment3}`;
}

function hexToNormalizedFloat(hexString) {
    let cleanHex = hexString.replace('#', '').trim();
    if (cleanHex.length !== 6) return "(1.0000, 1.0000, 1.0000)";

    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);

    const convertComponent = (val) => {
        let normalized = val / 255;
        let gammaCorrected = Math.pow(normalized, 2.4);
        return gammaCorrected.toFixed(4);
    };

    return `(${convertComponent(r)}, ${convertComponent(g)}, ${convertComponent(b)})`;
}

const TRAILER_DEF_MAP = [
    { key: "box hook", file: "Box Hook.txt" },
    { key: "dryvan hook", file: "Dryvan Hook.txt" },
    { key: "brick hook", file: "Brick Hook.txt" },
    { key: "flatbed hook", file: "Flatbed Hook.txt" },
    { key: "log hook", file: "Log Hook.txt" },
    { key: "front log", file: "Front Log.txt" },
    { key: "front box", file: "Front Box.txt" },
    { key: "front dumper", file: "Front Dumper.txt" },
    { key: "front flatbed", file: "Front Flatbed.txt" },
    { key: "front brick", file: "Front Brick.txt" },
    { key: "krone profiliner double", file: "Profiliner Double.txt" },
    { key: "schmitz scs curtain", file: "SCS Curtain.txt" },
    { key: "front container", file: "Front Container.txt" },
    { key: "container hook", file: "Container Hook.txt" }
];

const EXCLUDED_PAINT_TRAILERS = [
    "SCS Glass Transporter",
    "SCS Panel Transporter",
    "Krone E-Coolliner",
    "Krone E-Dryliner",
    "SCS Dolly",
    "Schmitz Dolly"
];

ipcMain.handle("GenerateTrailer", async (event, file, trailerType, trailerColor, ...trailerSlots) => {
    try {
        const data = await new Promise((resolve, reject) => {
            decryptAndReadFile(file, (err, data) => {
                if (err) {
                    notificationError("Error", "An error occurred while reading the save file.");
                    reject(err);
                } else {
                    resolve(data);
                }
            });
        });

        const formattedColor = hexToNormalizedFloat(trailerColor);
        const trailerNames = trailerSlots.map(slot => slot.trim()).filter(name => name !== "");
        const processedTrailers = [];

        const firstTrailerName = trailerNames[0] ? trailerNames[0].toLowerCase() : "";
        let defFileName = "Front Box.txt";

        const matchedDef = TRAILER_DEF_MAP.find(item => firstTrailerName.includes(item.key));
        if (matchedDef) {
            defFileName = matchedDef.file;
            console.log(`Matched trailer type: ${matchedDef.key}, using def file: ${defFileName}`);
        }

        const defFilePath = path.join(__dirname, "../../Trailers/Defs", defFileName);
        let finalizedDefText = "";
        let finalNewDefId = null;

        if (fs.existsSync(defFilePath)) {
            let originalDefText = fs.readFileSync(defFilePath, 'utf8');
            const defIdMatch = originalDefText.match(/trailer_def\s*:\s*(_nameless\.[0-9a-fA-F.]+)/);

            if (defIdMatch) {
                const oldDefId = defIdMatch[1];
                finalNewDefId = generateUniqueNameless();
                finalizedDefText = originalDefText.split(oldDefId).join(finalNewDefId);
            } else {
                finalizedDefText = originalDefText;
            }
        }

        const { getCustomDir } = require("./CustomTrailers");
        const customDir = getCustomDir();

        trailerNames.forEach((name, index) => {
            const customCandidate = path.join(customDir, `${name}.txt`);
            const firstWord = name.split(" ")[0] || "";
            const subFolder = firstWord;
            const stockCandidate = path.join(__dirname, "../../Trailers", subFolder, `${name}.txt`);

            const trailerFilePath = fs.existsSync(customCandidate) ? customCandidate : stockCandidate;
            const isCustomTxt = trailerFilePath === customCandidate;

            if (!fs.existsSync(trailerFilePath)) {
                notificationError("Error", `Trailer file not found: ${name}.txt`);
                throw new Error(`Trailer file not found: ${trailerFilePath}`);
            }

            let trailerText = fs.readFileSync(trailerFilePath, 'utf-8');
            // If custom .txt has multiple linked trailers, take the first trailer + its accessories for this slot
            if (isCustomTxt) {
                const { indexSiiUnits } = require("../../alm/siiChainParser");
                const cIdx = indexSiiUnits(trailerText);
                const cTrailers = cIdx.byType.get('trailer') || [];
                if (cTrailers.length > 0) {
                    const t0 = cTrailers[0];
                    const singleBlocks = [t0.fullText.replace(/slave_trailer\s*:\s*\S+/, 'slave_trailer: null')];
                    for (const aid of (t0.arrays.accessories || [])) {
                        const au = cIdx.units.get(aid);
                        if (au) singleBlocks.push(au.fullText);
                    }
                    trailerText = singleBlocks.join('\r\n\r\n');
                }
            }

            const isExcludedFromPaint = EXCLUDED_PAINT_TRAILERS.some(excludedName =>
                excludedName.toLowerCase().trim() === name.toLowerCase().trim()
            );

            if (!isExcludedFromPaint) {
                const paintJobBlockRegex = /(vehicle_paint_job_accessory\s*:\s*_nameless\.[0-9a-fA-F_.]+\s*\{[\s\S]*?\})/g;
                trailerText = trailerText.replace(paintJobBlockRegex, (match) => {
                    let updatedBlock = match.replace(/base_color\s*:\s*\([^)]+\)/g, `base_color: ${formattedColor}`);
                    if (!isCustomTxt) {
                        updatedBlock = updatedBlock.replace(/data_path\s*:\s*"[^"]+"/g, `data_path: "/def/vehicle/trailer_owned/scs.box/paint_job/color_custom.sii"`);
                    }
                    return updatedBlock;
                });
            }

            // Always remap _nameless IDs for every slot so repeated or custom trailers never collide in game.sii
            {
                const namelessRegex = /_nameless\.[0-9a-fA-F_.]+/g;
                const matches = trailerText.match(namelessRegex) || [];
                const uniqueMatches = [...new Set(matches)];

                uniqueMatches.forEach(oldId => {
                    const newId = generateUniqueNameless();
                    trailerText = trailerText.split(oldId).join(newId);
                });
            }

            if (index === 0 && finalNewDefId) {
                trailerText = trailerText.replace(/trailer_definition\s*:\s*_nameless\.[0-9a-fA-F.]+/g, `trailer_definition: ${finalNewDefId}`);
            } else {
                trailerText = trailerText.replace(/trailer_definition\s*:\s*_nameless\.[0-9a-fA-F.]+/g, `trailer_definition: null`);
            }

            const trailerIdMatch = trailerText.match(/trailer\s*:\s*(_nameless\.[0-9a-fA-F.]+)/);
            const trailerId = trailerIdMatch ? trailerIdMatch[1] : null;

            processedTrailers.push({
                text: trailerText,
                id: trailerId
            });
        });

        if (processedTrailers.length === 0 || !processedTrailers[0].id) {
            throw new Error("No trailers could be generated from slots.");
        }

        for (let i = 0; i < processedTrailers.length - 1; i++) {
            const currentTrailer = processedTrailers[i];
            const nextTrailer = processedTrailers[i + 1];

            if (currentTrailer.id && nextTrailer.id) {
                currentTrailer.text = currentTrailer.text.replace(
                    /slave_trailer\s*:\s*null/,
                    `slave_trailer: ${nextTrailer.id}`
                );
            }
        }

        const finalTrailerSaveData = processedTrailers.map(t => t.text).join("\n\n");
        const primaryTrailerId = processedTrailers[0].id;

        // clipboard.writeText(finalTrailerSaveData);
        // console.log("Trailer:", finalTrailerSaveData);

        let modifiedData = data;

        const utilizationLogRegex = /(\r?\n)([ \t]*trailer_utilization_log[s]?\s*:\s*_nameless)/;
        if (modifiedData.match(utilizationLogRegex)) {
            modifiedData = modifiedData.replace(utilizationLogRegex, `\r\n\r\n${finalTrailerSaveData}\r\n\r\n$2`);
        } else {
            modifiedData = modifiedData.trimEnd() + "\r\n\r\n" + finalTrailerSaveData + "\r\n";
        }

        if (finalizedDefText) {
            const vehicleRegex = /(\bvehicle\s*:\s*_nameless\.[0-9a-fA-F.]+\s*\{)/;

            if (modifiedData.match(vehicleRegex)) {
                modifiedData = modifiedData.replace(vehicleRegex, `${finalizedDefText}\r\n\r\n$1`);
            }
        }

        if (finalNewDefId) {
            const trailerDefsRegex = /(\btrailer_defs:\s*(\d+))([\s\S]*?)(?=\r?\n[ \t]*\w+\s*:|\r?\n\r?\n)/;
            const trailerDefsMatch = modifiedData.match(trailerDefsRegex);

            if (trailerDefsMatch) {
                const currentDefsCount = parseInt(trailerDefsMatch[2], 10);
                const defsListBody = trailerDefsMatch[3];
                let updatedDefsListBody = defsListBody.trimEnd();
                updatedDefsListBody += `\r\n trailer_defs[${currentDefsCount}]: ${finalNewDefId}\r\n`;

                const defsReplacement = `trailer_defs: ${currentDefsCount + 1}${updatedDefsListBody}`;
                modifiedData = modifiedData.replace(trailerDefsRegex, defsReplacement);
            } else {
                throw new Error("Could not find the global 'trailer_defs:' array structure in the save file.");
            }
        }

        const globalTrailersRegex = /(\btrailers:\s*(\d+))([\s\S]*?)(?=\b\w+:\s*_nameless|\b\w+_utilization_logs:|\r?\n\r?\n)/;
        const globalTrailersMatch = modifiedData.match(globalTrailersRegex);

        if (globalTrailersMatch) {
            const currentCount = parseInt(globalTrailersMatch[2], 10);
            const listBody = globalTrailersMatch[3];
            let updatedListBody = listBody.trimEnd();
            updatedListBody += `\r\n trailers[${currentCount}]: ${primaryTrailerId}\r\n`;

            const replacement = `trailers: ${currentCount + 1}${updatedListBody}`;
            modifiedData = modifiedData.replace(globalTrailersRegex, replacement);
        } else {
            throw new Error("Could not find the global 'trailers:' array structure in the save file.");
        }

        const hqCityMatch = modifiedData.match(/\bhq_city\s*:\s*([\w_]+)/);
        if (!hqCityMatch) {
            throw new Error("Could not parse 'hq_city' from the save file.");
        }

        const hqCityName = hqCityMatch[1];
        const targetGarageRegex = new RegExp(`(garage\\s*:\\s*garage\\.${hqCityName}\\s*\\{[\\s\\S]*?\\})`, 'g');

        modifiedData = modifiedData.replace(targetGarageRegex, (garageBlock) => {
            const trailersCountRegex = /trailers:\s*(\d+)/;
            const countMatch = garageBlock.match(trailersCountRegex);

            if (countMatch) {
                const currentGarageTrailersCount = parseInt(countMatch[1], 10);
                let updatedBlock = garageBlock.replace(trailersCountRegex, `trailers: ${currentGarageTrailersCount + 1}`);
                const lastTrailerIndexRegex = new RegExp(`(trailers\\[${currentGarageTrailersCount - 1}\\]\\s*:\\s*[^\\r\\n]+)`);

                if (updatedBlock.match(lastTrailerIndexRegex)) {
                    updatedBlock = updatedBlock.replace(
                        lastTrailerIndexRegex,
                        `$1\r\n trailers[${currentGarageTrailersCount}]: ${primaryTrailerId}`
                    );
                } else {
                    const zeroTrailersRegex = /trailers:\s*\d+/;
                    updatedBlock = updatedBlock.replace(
                        zeroTrailersRegex,
                        `trailers: 1\r\n trailers[0]: ${primaryTrailerId}`
                    );
                }

                return updatedBlock;
            }
            return garageBlock;
        });

        await new Promise((resolve, reject) => {
            fs.writeFile(file, modifiedData, 'utf8', (writeErr) => {
                if (writeErr) reject(writeErr);
                else resolve();
            });
        });

        notificationSuccess("Success", "Trailer successfully generated and assigned to your home garage!");
        return true;

    } catch (error) {
        notificationError("Error", "An error occurred while adding the trailer to the save file.");
        console.error(error);
        return false;
    }
});