// Truck Save Edits
const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const { extractTruckData, getTruckNameless, readDecryptedSave } = require("../../middleware/saveEditHelpers");
const {notificationSuccess, notificationWarning, notificationError} = require('../../middleware/notifications');
const {constructTruckData} = require('../../middleware/ConstructAndDeploy');

ipcMain.handle("ImportTruck", async (event, file, value, targetNameless) => {
    readDecryptedSave(file)
        .then(async (data) => {
        const TruckDataFinder = extractTruckData(data, targetNameless || undefined);
        if (!TruckDataFinder) {
            notificationError("Error", "An error occurred while importing the truck");
            return;
        }
        const PlateFinder = /license_plate: (.*)/;
        const PlateMatch = PlateFinder.exec(TruckDataFinder.data);
        const OdemeterFinder = /odometer: (.*)/;
        const OdometerMatch = OdemeterFinder.exec(TruckDataFinder.data);

        const FindScaniaChassis =/\/def\/vehicle\/truck\/scania\.[^/]+_2016\/chassis\/([^"]+)/;
        const scaniaMatch = value.match(FindScaniaChassis);

        const tankByChassis = {
          "6x2l": "6x2l_1000.sii",
          "6x2":  "6x2_600.sii",
          "4x2":  "4x2_1290.sii",
          "8x4":  "8x4_1000.sii"
        };
        
        if (scaniaMatch) {
           const rawChassis = scaniaMatch[1].replace(/\.sii$/, "");
           let chassis;
           if (rawChassis.startsWith("6x2_long")) {
             chassis = "6x2l";
           } else {
             chassis = rawChassis.split("_")[0];
           }
           const tankFile = tankByChassis[chassis];

           const tankRegex = /tank/;
           const hasTank = tankRegex.test(value);

           if (tankFile && !hasTank) {
             value += `
vehicle_addon_accessory : _nameless.251.4777.6bc0 {
 slot_name: 0
 slot_hookup: 0
 paint_color: (1, 1, 1)
 data_path: "/def/vehicle/truck/scania.s_2016/accessory/tank/${tankFile}"
 refund: 1320
}
         `;
           }

           const rearAccessoryRegex =/(r_bumper\/stock_p\.sii|r_bumper\/stock_blk\.sii|r_bumper\/duty_blk\.sii|r_bumper\/duty_p\.sii|r_bumper\/rearbumper_mg_04\.sii)/;
           const rLightRegex = /r_light/;

           const hasRearAccessory = rearAccessoryRegex.test(value);

           if (hasRearAccessory) {
             const hasRLight = rLightRegex.test(value);
           
             if (!hasRLight) {
                            value += `
vehicle_addon_accessory : _nameless.205.aa70.1ea0 {
 slot_name: 0
 slot_hookup: 0
 paint_color: (1, 1, 1)
 data_path: "/def/vehicle/truck/scania.s_2016/accessory/r_light/stock.sii"
 refund: 600
}
         `;
             }
           }

         }

        let TruckToImport = value.replaceAll(
            "poz_bok1.bluebus.addon_hookup",
            "smalllight1.addon_hookup"
        )

        if (!TruckToImport.includes("accessories:")) {
            TruckToImport = await constructTruckData(value, PlateMatch[1], OdometerMatch[1]);
        }
        const userMouse = /^ user_mouse_up_down_default:/m;
        const hasUserMouse = userMouse.test(TruckToImport);
        if (!hasUserMouse) {
            TruckToImport = ` fuel_relative: 1\n rheostat_factor: &3f400000\n user_mirror_rot: 7\n user_mirror_rot[0]: (1; 0, 0, 0)\n user_mirror_rot[1]: (1; 0, 0, 0)\n user_mirror_rot[2]: (1; 0, 0, 0)\n user_mirror_rot[3]: (1; 0, 0, 0)\n user_mirror_rot[4]: (1; 0, 0, 0)\n user_mirror_rot[5]: (1; 0, 0, 0)\n user_mirror_rot[6]: (1; 0, 0, 0)\n user_head_offset: (0, 0, 0)\n user_fov: 0\n user_wheel_up_down: 0\n user_wheel_front_back: 0\n user_mouse_left_right_default: 0\n user_mouse_up_down_default: 0\n${TruckToImport}`;
        }
        if (TruckDataFinder){
            const TruckData = TruckDataFinder.data;
            const VehiclePatterns = [
                /vehicle :[^]*?\n/,
                /engine_wear:.*\n/,
                /transmission_wear:.*\n/,
                /cabin_wear:.*\n/,
            ];
            let TruckDataFilteredBeforePattern = TruckToImport;
            let RemovedData = [];
            VehiclePatterns.forEach((pattern) => {
                if (pattern.test(TruckToImport)){
                    TruckDataFilteredBeforePattern = TruckDataFilteredBeforePattern.replace(pattern, "");
                    const RemovedDataMatch = pattern.exec(TruckToImport);
                    const RemovedLine = RemovedDataMatch[0].replace(/vehicle :/, "").trim();
                    if (!RemovedLine.includes("_nameless")){
                        RemovedData.push(RemovedLine);
                    }
                }
            });
            let TruckDataFiltered = TruckData
            VehiclePatterns.forEach((pattern) => {
                if (pattern.test(TruckData)){
                    TruckDataFiltered = TruckDataFiltered.replace(pattern, "");
                }
            })
            TruckDataFiltered = TruckDataFilteredBeforePattern.replace(/^\s{4}/, "");
            const NewTruckData = `engine_wear: 0 \n transmission_wear: 0 \n cabin_wear: 0 \n${TruckDataFiltered}`;
            let result = data.replace(TruckData, NewTruckData);
            fs.writeFile(file, result, (err) => {
                if (err) {
                    notificationError("Error", "An error occurred while importing the truck");
                    return;
                } else {
                    notificationSuccess("Truck Imported", "The truck has been imported successfully");
                }
            });
        }
    })
    .catch(() => {
        notificationError("Error", "An error occurred while importing the truck");
    });
})

ipcMain.handle("ExportTruck", async (event, file) => {
    readDecryptedSave(file)
        .then((data) => {
            const TruckDataFiner = extractTruckData(data);

            if (!TruckDataFiner) {
                notificationError("Error", "An error occurred while exporting the truck");
                return;
            }

            clipboard.writeText(TruckDataFiner.data);
            notificationSuccess("Truck Exported", "The truck has been exported successfully");
        })
        .catch(() => {
            notificationError("Error", "An error occurred while exporting the truck");
        });
})

ipcMain.handle("ImportTruckParts", async (event, file, value) => {
    try {
        const data = await readDecryptedSave(file);
        const TruckData = extractTruckData(data);
        const AccessoryDataFinder = TruckData.data.match(/user_mouse_left_right_default: .*? (.*?) odometer:/s);

        const AccessoryData = AccessoryDataFinder[1].trim().split("\n");
        const parts = value.split("\n\n");

        for (const part of parts) {

            const NewPart = part.replaceAll(
             "poz_bok1.bluebus.addon_hookup",
             "smalllight1.addon_hookup"
            )

            const PartNamelessFinder = /_nameless(.*)\s{/;
            const PartNamelessMatch = PartNamelessFinder.exec(NewPart);
            const PartNameless = PartNamelessMatch[1];
            const Nameless = '_nameless' + PartNameless;
            if (!Nameless) {
                notificationWarning("Invalid Part", "The part you are trying to import is invalid");
                return;
            }
            if (AccessoryData.some(line => line.includes(Nameless))) {
                notificationWarning("Part Already Exists", "The part you are trying to import already exists in the truck");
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
            const NewData = NewDataRead.match(new RegExp(`vehicle\\s*:\\s*${TruckData.nameless.replace(/\./g, "\\.")}\\s*\\{([^}]*)\\}`))[1].trimEnd();
            const SecondPart = value;
            const SecondPartModified = SecondPart.trim().slice(0, -1).trimEnd(2);
            const SecondAccessoryString = NewData.toString();
            const NewAccessoryDataModified = NewDataRead.replace(NewData, `${SecondAccessoryString}\n}\n\n${SecondPartModified}`)
            fs.writeFileSync(file, NewAccessoryDataModified);
            await new Promise(resolve => setTimeout(resolve));
        }
        notificationSuccess("Truck Parts Imported", "The truck parts have been imported successfully");
    } catch (error) {
        notificationError("Error", "An error occurred while importing the truck parts");
    }
});

ipcMain.handle("ImportTruckPlate", async (event, file, value) => {
    readDecryptedSave(file)
        .then((data) => {
        const TruckDataFiner = extractTruckData(data);
        if (!TruckDataFiner) {
            notificationError("Error", "An error occurred while importing the truck plate");
            return;
        }
        const PlateFinder = /license_plate: (.*)/;
        const PlateMatch = PlateFinder.exec(TruckDataFiner.data);
        const Plate = PlateMatch[1];
        const NewPlate = value;
        const NewTruckData = TruckDataFiner.data.replace(Plate, `"` + NewPlate + `"`);
        const result = data.replace(TruckDataFiner.data, NewTruckData);
        fs.writeFileSync(file, result);
        notificationSuccess("Truck Plate Imported", "The truck plate has been imported successfully");
    })
    .catch(() => {
        notificationError("Error", "An error occurred while importing the truck plate");
    });
})

ipcMain.handle("SwapTruck", async (event, file, value) => {
    readDecryptedSave(file)
        .then((data) => {
        const currentAssigned = getTruckNameless(data);
        const currentTruckNumberFind = new RegExp(`vehicles\\[(.*)\\]: ${currentAssigned}`, "g");
        const currentTruckNumberMatches = data.match(currentTruckNumberFind);
        const currentTruckNumber = currentTruckNumberMatches[0];
        const currentTruckNumberMatch = currentTruckNumberFind.exec(data);
        const currentTruckNumber2 = currentTruckNumberMatch[1];
        const number = value - 1;
        const newTruckNumberFind = new RegExp(`trucks\\[${number}\\]: (.*)`, "g");
        const newTruckNumberMatch = newTruckNumberFind.exec(data);
        if (!newTruckNumberMatch) {
            notificationError("Error", "The truck you are trying to swap to does not exist");
            return;
        }
        const newTruckNumber = newTruckNumberMatch[1];
        const newTruckNumberFind2 = new RegExp(`vehicles\\[(.*)\\]: ${newTruckNumber}`, "g");
        const newTruckNumberMatches2 = data.match(newTruckNumberFind2);
        const newTruckString2 = newTruckNumberMatches2[0];
        const newTruckNumberMatch2 = newTruckNumberFind2.exec(data);
        const newTruckNumber2 = newTruckNumberMatch2[1];
        const result = data
            .replace(currentTruckNumber, `vehicles[${currentTruckNumber2}]: ${newTruckNumber}`)
            .replace(newTruckString2, `vehicles[${newTruckNumber2}]: ${currentAssigned}`)
            .replace(/ vehicle: (.*)/g, ` vehicle: ${newTruckNumber}`);
        fs.writeFileSync(file, result);
        notificationSuccess("Truck Swapped", "The truck has been swapped successfully");
    })
    .catch(() => {
        notificationError("Error", "An error occurred while swapping the truck");
    });
})