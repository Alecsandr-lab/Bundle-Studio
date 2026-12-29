const fs = require('fs');
const path = require('path');
const decryptAndReadFile = require("../middleware/decryptAndRead");
const { app, ipcMain } = require('electron');

function getDocumentsPath() {
    return app.getPath('documents');
}

function decryptFilePromise(filePath) {
    return new Promise((resolve, reject) => {
        decryptAndReadFile(filePath, (err, data) => {
            if (err) return reject(err);
            resolve(data);
        });
    });
}

function isExcludedSave(folderName) {
    const ignoredPatterns = [
        /^autosave_drive/i,
        /^autosave_job/i,
        /^multiplayer_backup/i
    ];
    return ignoredPatterns.some(pattern => pattern.test(folderName));
}

async function getSaveNameFromInfoSii(infoSiiPath) {
    if (!fs.existsSync(infoSiiPath)) return null;

    try {
        const decryptedContent = await decryptFilePromise(infoSiiPath);
        if (!decryptedContent) return null;

        if (decryptedContent.match(/name:\s*"?([^"\r\n]+)"?/)) {
            return decryptedContent.match(/name:\s*"?([^"\r\n]+)"?/)[1].trim();
        }
        return null;
    } catch (err) {
        return null;
    }
}

async function getProfilesWithSaves() {
    function resolveProfilesPath(customPath, defaultPath) {
        if (!customPath) {
            return defaultPath;
        }

        const normalizedPath = path.normalize(customPath);
        const profilesPath = path.join(normalizedPath, 'profiles');

        if (fs.existsSync(profilesPath) && fs.statSync(profilesPath).isDirectory()) {
            return profilesPath;
        }

        if (fs.existsSync(normalizedPath) && fs.statSync(normalizedPath).isDirectory()) {
            return normalizedPath;
        }

        return defaultPath;
    }

    const games = [
        {
            type: 'ETS2',
            defaultPath: path.join(getDocumentsPath(), 'Euro Truck Simulator 2', 'profiles'),
            customPath: path.join(getDocumentsPath(), 'Euro Truck Simulator 2', 'profiles')
        },
        {
            type: 'ATS',
            defaultPath: path.join(getDocumentsPath(), 'American Truck Simulator', 'profiles'),
            customPath: path.join(getDocumentsPath(), 'American Truck Simulator', 'profiles')
        }
    ];

    const settings = require('../settingsStore');

    games[0].customPath = resolveProfilesPath(
        settings.getStringSetting('ets2ProfilePath', ''),
        games[0].defaultPath
    );
    games[1].customPath = resolveProfilesPath(
        settings.getStringSetting('atsProfilePath', ''),
        games[1].defaultPath
    );

    const profilesList = [];

    for (const game of games) {
        if (!fs.existsSync(game.customPath)) continue;

        const profileFolders = fs.readdirSync(game.customPath, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);

        for (const hexName of profileFolders) {
            const savesDirPath = path.join(path.join(game.customPath, hexName), 'save');

            let readableName = hexName;
            try {
                readableName = Buffer.from(hexName, 'hex').toString('utf8');
            } catch (e) {}

            const saves = [];

            if (fs.existsSync(savesDirPath)) {
                const saveFolders = fs.readdirSync(savesDirPath, { withFileTypes: true })
                    .filter(dirent => dirent.isDirectory())
                    .map(dirent => dirent.name)
                    .filter(saveFolder => !isExcludedSave(saveFolder));

                for (const saveNum of saveFolders) {
                    const saveName = await getSaveNameFromInfoSii(path.join(savesDirPath, saveNum, 'info.sii')) || `Save ${saveNum}`;

                    saves.push({
                        "save name": saveName,
                        "save number": saveNum,
                        "path": path.join(savesDirPath, saveNum, 'game.sii')
                    });
                }
            }

            profilesList.push({
                profile: {
                    name: readableName,
                    hex: hexName,
                    game: game.type,
                    saves: saves
                }
            });
        }
    }

    return profilesList;
}

ipcMain.handle('RetrieveSaves', async () => {
    return await getProfilesWithSaves();
});