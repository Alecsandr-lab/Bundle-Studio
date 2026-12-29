// Trailer Save Edits
const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const { extractTrailerData, getTrailerNameless, getPlayerVehiclesTrailerNameless, readDecryptedSave } = require("../../middleware/saveEditHelpers");
const {constructTailerData} = require('../../middleware/ConstructAndDeploy');
const {notificationSuccess, notificationWarning, notificationError} = require('../../middleware/notifications');

function getTrailerChain(data, startNameless) {
    const chain = [];
    let currentNameless = startNameless;

    const blockRegex = /\b([\w_]+)\s*:\s*(_nameless\.[^\s{]+)\s*\{([\s\S]*?)\}/g;
    const blockMap = new Map();
    let blockMatch;
    while ((blockMatch = blockRegex.exec(data)) !== null) {
        blockMap.set(blockMatch[2], {
            header: blockMatch[1],
            fullText: blockMatch[0],
            content: blockMatch[3]
        });
    }

    while (currentNameless && currentNameless !== "null") {
        const block = blockMap.get(currentNameless);
        if (block && block.header === "trailer") {
            chain.push(currentNameless);
            const slaveMatch = /slave_trailer\s*:\s*(\S+)/.exec(block.content);
            if (slaveMatch) {
                currentNameless = slaveMatch[1].trim();
            } else {
                currentNameless = null;
            }
        } else {
            break;
        }
    }
    return chain;
}

ipcMain.handle("ImportTrailer", async (event, file, value) => {
    readDecryptedSave(file)
    .then(async (data) => {
        const blockMap = new Map();
        const blockRegex = /\b([\w_]+)\s*:\s*(_nameless\.[^\s{]+)\s*\{([\s\S]*?)\}/g;
        let blockMatch;
        while ((blockMatch = blockRegex.exec(data)) !== null) {
            blockMap.set(blockMatch[2], {
                header: blockMatch[1],
                fullText: blockMatch[0],
                content: blockMatch[3]
            });
        }
        
        const playerVehiclesMatch = /player_vehicles\s*:\s*_nameless\.[^\s{]+\s*\{([\s\S]*?)\}/.exec(data);
        if (!playerVehiclesMatch) {
            notificationError("Error", "No player_vehicles block found in the save data");
            return;
        }
        
        const mainTrailerId = getPlayerVehiclesTrailerNameless(data) || /trailer\s*:\s*(_nameless\.[^\s{]+)/.exec(playerVehiclesMatch[0])?.[1];
        if (!mainTrailerId) {
            notificationError("Error", "No trailer nameless found in the player_vehicles block");
            return;
        }
        console.log(mainTrailerId);

        const targetChain = getTrailerChain(data, mainTrailerId);
        if (targetChain.length === 0) {
            notificationError("Error", "Target trailer data structural footprint missing");
            return;
        }

        const blocksToRemove = new Set();
        targetChain.forEach((trailerId, index) => {
            if (index > 0) {
                blocksToRemove.add(trailerId);
            }
            
            const block = blockMap.get(trailerId);
            if (block) {
                const accessoryRegex = /accessories\[\d+\]:\s*([^\s\n]+)/g;
                let accMatch;
                while ((accMatch = accessoryRegex.exec(block.content)) !== null) {
                    if (blockMap.has(accMatch[1])) {
                        blocksToRemove.add(accMatch[1]);
                    }
                }
            }
        });

        const originalMainBlock = blockMap.get(mainTrailerId);
        let TrailerDef = "";
        let Plate = '""';
        let Odometer = "0";

        if (originalMainBlock) {
            const TrailerDefMatch = /trailer_definition:\s*(\S+)/.exec(originalMainBlock.content);
            const PlateMatch = /license_plate:\s*(.*?)(?=\r?\n|$)/.exec(originalMainBlock.content);
            const OdometerMatch = /odometer:\s*(\d+)/.exec(originalMainBlock.content);

            if (TrailerDefMatch) TrailerDef = TrailerDefMatch[1].trim();
            if (PlateMatch) Plate = PlateMatch[1].trim();
            if (OdometerMatch) Odometer = OdometerMatch[1].trim();
        }

        let TrailerToImport = value.replaceAll("poz_bok1.bluebus.addon_hookup", "smalllight1.addon_hookup");

        if (!TrailerToImport.includes("accessories:")) {
            TrailerToImport = await constructTailerData(TrailerToImport, Plate, Odometer);
        }

        TrailerToImport = TrailerToImport.replace(/^trailer\s*:\s*_nameless\S*\s*\{/m, "").trim();

        TrailerToImport = TrailerToImport.replace(/^trailer_definition:.*$/m, "")
                                         .replace(/^oversize:.*$/m, "")
                                         .replace(/^cargo_mass:.*$/m, "")
                                         .replace(/^license_plate:.*$/m, "")
                                         .replace(/^odometer:.*$/m, "")
                                         .trim();

        const separationIdx = TrailerToImport.indexOf("}");
        let importedMainBody = TrailerToImport.substring(0, separationIdx).trim();
        let importedAccessories = TrailerToImport.substring(separationIdx + 1).trim();

        if (!/slave_trailer/m.test(importedMainBody)) {
            importedMainBody = `cargo_damage: 0\r\n virtual_rear_wheels_offset: 0\r\n slave_trailer: null\r\n is_private: false\r\n trailer_body_wear: 0\r\n ${importedMainBody}`;
        } else {
            if (importedMainBody.match(/slave_trailer\s*:\s*\S+/)) {
                if (!importedMainBody.includes("slave_trailer: _nameless")) {
                    importedMainBody = importedMainBody.replace(/slave_trailer\s*:\s*\S+/, "slave_trailer: null");
                }
            }
        }

        const newMainBlockContent = `trailer_definition: ${TrailerDef}\r\n oversize: false\r\n cargo_mass: 0\r\n license_plate: ${Plate}\r\n odometer: ${Odometer}\r\n ${importedMainBody}`;

        let modifiedData = data;

        blocksToRemove.forEach(blockId => {
            const escapedId = blockId.replace(/\./g, "\\.");
            const dynamicBlockRegex = new RegExp(`\\b[\\w_]+\\s*:\\s*${escapedId}\\s*\\{[\\s\\S]*?\\}\\r?\\n?\\s*`, 'g');
            modifiedData = modifiedData.replace(dynamicBlockRegex, "");
        });

        if (originalMainBlock) {
            const escapedMainId = mainTrailerId.replace(/\./g, "\\.");
            const mainTrailerRegex = new RegExp(`\\btrailer\\s*:\\s*${escapedMainId}\\s*\\{[\\s\\S]*?\\}`, 'g');
            
            const fullNewMainBlock = `trailer : ${mainTrailerId} {\r\n ${newMainBlockContent}\r\n}`;
            
            const combinedReplacement = `${fullNewMainBlock}\r\n\r\n${importedAccessories}`;
            
            modifiedData = modifiedData.replace(mainTrailerRegex, combinedReplacement);
        }

        modifiedData = modifiedData.replace(/(\r?\n){3,}/g, "\r\n\r\n");

        fs.writeFile(file, modifiedData, 'utf8', (writeErr) => {
            if (writeErr) {
                notificationError("Error", "An error occurred while saving the imported trailer.");
            } else {
                notificationSuccess("Trailer Imported", "Successfully imported the trailer.");
            }
        });
    })
    .catch(() => {
        notificationError("Error", "An error occurred while importing the Trailer");
    });
});

ipcMain.handle("ExportTrailer", async (event, file) => {
    readDecryptedSave(file)
    .then((data) => {
        const TrailerMatch = extractTrailerData(data);
        if (!TrailerMatch) {
            notificationError("Error", "No Assigned Trailer Found");
            return;
        }
        const TrailerNameless = TrailerMatch.nameless.trim();

        const trailerChain = getTrailerChain(data, TrailerNameless);
        let fullExportedData = "";

        trailerChain.forEach((namelessId) => {
            const escaped = namelessId.replace(/\./g, "\\.");
            const regex = new RegExp(`(trailer\\s*:\\s*${escaped}\\s*\\{[\\s\\S]*?)\\b(trailer_utilization_log\\s*:\\s*_nameless|trailer\\s*:\\s*_nameless|vehicle\\s*:\\s*_nameless|garage\\s*:\\s*|\\})`, "s");
            const match = regex.exec(data);
            
            if (match) {
                fullExportedData += match[1].trim() + "\n\n";
            }
        });

        if (fullExportedData.trim().length === 0) {
            notificationError("Error", "Failed to compile export payloads data profiles.");
            return;
        }

        clipboard.writeText(fullExportedData.trim());
        notificationSuccess("Trailer Exported", `Successfully exported ${trailerChain.length}-part trailer assembly configurations to clipboard!`);
    })
    .catch(() => {
        notificationError("Error", "An error occurred while exporting the Trailer");
    });
});

ipcMain.handle("ImportTrailerParts", async (event, file, value) => {
    try {
        const data = await readDecryptedSave(file);
        const trailerInfo = extractTrailerData(data);

        if (!trailerInfo) {
            notificationError("Error", "No Assigned Trailer Found");
            return;
        }

        const TrailerData = trailerInfo.data;

        if (TrailerData.includes("vehicle_cargo_accessory")) {
            const cargoMatch = TrailerData.match(/vehicle_cargo_accessory\s*:\s*\S+\s*\{[\s\S]*?\}/g);

            if (!cargoMatch || !cargoMatch[0]) {
                notificationError("Error", "An error occurred while importing the Trailer parts");
                return;
            }

            const CurrentCargo = cargoMatch[0]
                   .split("\n")
                   .filter(line => !line.includes("vehicle_cargo_accessory"))
                   .join("\n")
                   .trim();

            const NewCargo = value
                  .split("\n")
                  .filter(line => !line.includes("vehicle_cargo_accessory"))
                  .join("\n")
                  .trim();

            const NewTrailerData = TrailerData.replace(CurrentCargo, NewCargo);
            const result = data.replace(TrailerData, NewTrailerData);

            fs.writeFileSync(file, result);
            notificationSuccess("Trailer Cargo Imported", "The Trailer cargo has been imported successfully");
            return;
        }

        const AccessoryDataFinder = TrailerData.match(/trailer_body_wear: .*? (.*?) odometer:/s);
        if (!AccessoryDataFinder) {
            notificationError("Error", "An error occurred while importing the Trailer parts");
            return;
        }

        const AccessoryData = AccessoryDataFinder[1].trim().split("\n");
        const parts = value.split("\n\n");

        for (const part of parts) {
           const NewPart = part.replaceAll(
             "poz_bok1.bluebus.addon_hookup",
             "smalllight1.addon_hookup"
            );

            const PartNamelessFinder = /_nameless(.*)\s{/;
            const PartNamelessMatch = PartNamelessFinder.exec(NewPart);

            if (!PartNamelessMatch) {
                notificationWarning("Invalid Part", "The part you are trying to import is invalid");
                return;
            }

            const PartNameless = PartNamelessMatch[1];
            const Nameless = '_nameless' + PartNameless;

            if (AccessoryData.some(line => line.includes(Nameless))) {
                notificationWarning("Part Already Exists", "The part you are trying to import already exists in the trailer");
                return;
            }

            const LastAccessory = AccessoryData[AccessoryData.length - 1];
            const LastAccessoryNumber = parseInt(LastAccessory.match(/\[(\d+)\]/)[1]) + 1;
            AccessoryData.push(` accessories[${LastAccessoryNumber}]: ${Nameless}\n`);
            AccessoryData.splice(0, 1);
            AccessoryData.unshift(`accessories: ${LastAccessoryNumber + 1}`);

            const AccessoryString = AccessoryData.join("\n");
            const lines = AccessoryString.split("\n");
            lines.splice(1, 1);
            const updatedAccessoryString = lines.join("\n").replace(/\n{2,}/g, '\n').trim() + "\n";
            const NewAccessoryData = data.replace(AccessoryDataFinder[1], `${updatedAccessoryString}`);

            fs.writeFileSync(file, NewAccessoryData);
            const NewDataRead = fs.readFileSync(file, 'utf8');
            const SecondPart = value;
            const SecondPartModified = SecondPart.trim().slice(0, -1).trimEnd(2);
            const NewAccessoryDataModified = NewDataRead.replace(TrailerData, `${TrailerData}\n}\n\n${SecondPartModified}`);
            fs.writeFileSync(file, NewAccessoryDataModified);
            await new Promise(resolve => setTimeout(resolve));
        }

        notificationSuccess("Trailer Parts Imported", "The Trailer parts have been imported successfully");
    } catch (error) {
        notificationError("Error", "An error occurred while importing the Trailer parts");
        console.error(error);
    }
});

ipcMain.handle("ImportTrailerPlate", async (event, file, value) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Error", "An error occurred while importing the Trailer plate");
                callback(err);
            }
            return;
        }
        const FindTrailerNameless = / trailer: (.*)/g;
        const TrailerMatch = FindTrailerNameless.exec(data);
        const TrailerNameless = TrailerMatch[1];
        const TrailerFinder = new RegExp(`trailer\\s*:\\s*${TrailerNameless.replace(/\./g, "\\.")}\\s*\\{([\\s\\S]*?)\\b(trailer_utilization_log : _nameless|trailer : _nameless|vehicle : _nameless)\\b`, "s");
        const TrailerDataFiner = TrailerFinder.exec(data);
        const TrailerData = TrailerDataFiner[1].trim();
        const PlateFinder = /license_plate: (.*)/g;
        const PlateMatch = PlateFinder.exec(TrailerData);
        const Plate = PlateMatch[1];
        const NewPlate = value;
        const NewData = data.replace(Plate, `"` + NewPlate + `"`);
        fs.writeFileSync(file, NewData);
        notificationSuccess("Trailer Plate Imported", "The Trailer plate has been imported successfully");
    })
    .catch(() => {
        notificationError("Error", "An error occurred while importing the Trailer plate");
    });
});

ipcMain.handle("RemoveTrailerParts", async (event, file, value) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Error", "An error occurred while removing the Trailer part");
                callback(err);
            }
            return;
        }
        const FindTrailerNameless = / trailer: (.*)/g;
        const TrailerMatch = FindTrailerNameless.exec(data);
        const TrailerNameless = TrailerMatch[1];
        const TrailerFinder = new RegExp(`trailer\\s*:\\s*${TrailerNameless.replace(/\./g, "\\.")}\\s*\\{([\\s\\S]*?)\\b(trailer_utilization_log : _nameless|trailer : _nameless|vehicle : _nameless)\\b`, "s");
        const TrailerDataFiner = TrailerFinder.exec(data);
        if (!value) {
            notificationError("Error", "No Code Given");
            return;
        }

        if (value === "removeCargo") {
            const CargoFinder = /vehicle_cargo_accessory\s*:\s*[^}]+\s*{.*?}/gs;
            const CargoMatch = TrailerDataFiner[1].match(CargoFinder);
            if (!CargoMatch) {
                notificationWarning("No Cargo Found", "The Trailer does not have any cargo to remove");
                return;
            } else {
                value = CargoMatch[0];
                console.log("Cargo Match Found", value);
            }
        }

        const DataPathFinder = value.match(/data_path: (.*)/)[0];
        const DataPathMatch = new RegExp(`${DataPathFinder}`, "s");
        const NewDataLines = TrailerDataFiner[1].trim().split("\n");
        let StartIndex = NewDataLines.findIndex(line => line.match(DataPathMatch));
        if (StartIndex === -1) {
            notificationWarning("No Part Found", "The part you are trying to remove was not found");
            return;
        }
        let EndIndex = NewDataLines.findIndex((line, index) => index > StartIndex && line.match("}"));
        if (EndIndex === -1) {
            notificationWarning("Invalid Part", "The part you are trying to remove is invalid");
            return;
        }

        let AddonIndex = NewDataLines.slice(0, StartIndex).findLastIndex(line => line.includes("vehicle_addon_accessory") || line.includes("vehicle_wheel_accessory") || line.includes("vehicle_accessory") || line.includes("vehicle_cargo_accessory"));
        if (AddonIndex === -1) {
            notificationWarning("No Addon Found", "The addon for the part you are trying to remove was not found");
            return;
        }
        const DataBeforeAccessory = NewDataLines.slice(AddonIndex, StartIndex).join("\n");
        const DataBetweenBraces = NewDataLines.slice(StartIndex, EndIndex + 1).join("\n");
        const Accessory = DataBeforeAccessory + "\n" + DataBetweenBraces;
        const VehicleAddonFinder = /(vehicle_addon_accessory|vehicle_wheel_accessory|vehicle_accessory|vehicle_cargo_accessory)\s*:\s*(.*)\s*\{/;
        const VehicleAddonMatch = Accessory.match(VehicleAddonFinder);
        if (!VehicleAddonMatch) {
            notificationWarning("Invalid Part", "The part you are trying to remove is invalid");
            return;
        }
        const AddonType = VehicleAddonMatch[1];
        const AddonContent = VehicleAddonMatch[2].trim();
        const NewAddon = AddonContent;
        const Trailerwear = TrailerDataFiner[0].match(/trailer_body_wear: (.*)/);
        const UserOdometer = TrailerDataFiner[0].match(/odometer: (.*)/);
        const VehicleStartIndex = TrailerDataFiner[0].indexOf(Trailerwear[0]) + Trailerwear[0].length;
        const VehicleEndIndex = TrailerDataFiner[0].indexOf(UserOdometer[0]);
        if (VehicleStartIndex === -1 || VehicleEndIndex === -1 || VehicleStartIndex >= VehicleEndIndex) {
            notificationWarning("Invalid Trailer Data", "The Trailer data is invalid");
            return;
        }
        const DataMatch = TrailerDataFiner[0].slice(VehicleStartIndex, VehicleEndIndex).trim();
        const MatchingLineFinder = new RegExp(`accessories\\[\\d+\\]: ${NewAddon}`);
        const DataLines = DataMatch.split("\n");
        let EditedData = [];
        let RemovedData = false;
        for (let i = 0; i < DataLines.length; i++) {
            if (!MatchingLineFinder.test(DataLines[i]) && !RemovedData) {
                EditedData.push(DataLines[i]);
            } else if (MatchingLineFinder.test(DataLines[i]) && !RemovedData) {
                RemovedData = true;
            } else {
                const LineNumber = DataLines[i].replace(/accessories\[(\d+)\]/g, (match, Number) => `accessories[${parseInt(Number) - 1}]`);
                EditedData.push(LineNumber);
            }
        }
        const NewTrailerDataStart = TrailerDataFiner[0].replace(DataMatch, EditedData.join("\n").trim());
        const NewTrailerDataMid = NewTrailerDataStart.replace(/accessories: (\d+)/g, (match, Number) => `accessories: ${parseInt(Number) - 1}`);
        const NewTrailerData = NewTrailerDataMid.replace(Accessory, "").replace(/\n\s*\n\s*\n/g, "\n\n");
        const NewData = NewTrailerData.replace(/\n\s*\n\s*\n/g, `\n`);
        const replacement = data.replace(TrailerDataFiner[0], NewData);
        fs.writeFileSync(file, replacement);
        notificationSuccess("Trailer Part Removed", "The Trailer part has been removed successfully");
    })
    .catch(() => {
        notificationError("Error", "An error occurred while removing the Trailer part");
    });
});

ipcMain.handle("SwapTrailer", async (event, file, value) => {
    readDecryptedSave(file)
    .then((data) => {
        const currentAssigned = getTrailerNameless(data);
        const currentTrailerNumberFind = new RegExp(`trailers\\[(.*)\\]: ${currentAssigned}`, "g");
        const currentTrailerNumberMatches = data.match(currentTrailerNumberFind);
        if (!currentTrailerNumberMatches) {
            notificationError("Error", "No Assigned Trailer Found");
            return;
        }
        const currentTrailerNumber = currentTrailerNumberMatches[0];
        const currentTrailerNumberMatch = currentTrailerNumberFind.exec(data);
        const currentTrailerNumber2 = currentTrailerNumberMatch[1];
        const number = value - 1;
        const newTrailerNumberFind = new RegExp(`trailers\\[${number}\\]: (.*)`, "g");
        const newTrailerNumberMatch = newTrailerNumberFind.exec(data);
        if (!newTrailerNumberMatch) {
            notificationError("Error", "The Trailer you are trying to swap to does not exist");
            return;
        }
        const newTrailerNumber = newTrailerNumberMatch[1];
        const newTrailerNumberFind2 = new RegExp(`trailers\\[(.*)\\]: ${newTrailerNumber}`, "g");
        const newTrailerNumberMatches2 = data.match(newTrailerNumberFind2);
        const newTrailerString2 = newTrailerNumberMatches2[0];
        const newTrailerNumberMatch2 = newTrailerNumberFind2.exec(data);
        const newTrailerNumber2 = newTrailerNumberMatch2[1];
        const result = data
            .replace(currentTrailerNumber, `trailers[${currentTrailerNumber2}]: ${newTrailerNumber}`)
            .replace(newTrailerString2, `trailers[${newTrailerNumber2}]: ${currentAssigned}`)
            .replace(/ trailer: (.*)/g, ` trailer: ${newTrailerNumber}`)
        fs.writeFileSync(file, result);
        notificationSuccess("Trailer Swapped", "The Trailer has been swapped successfully");
    })
    .catch(() => {
        notificationError("Error", "An error occurred while swapping the Trailer");
    });
})