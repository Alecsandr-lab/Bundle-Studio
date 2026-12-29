const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const fsExtra = require('fs-extra');
const { extractTrailerData, readDecryptedSave } = require("../../middleware/saveEditHelpers");
const {constructTailerData, constructBusJobLogData} = require('../../middleware/ConstructAndDeploy');
const {notificationSuccess, notificationError} = require('../../middleware/notifications');

ipcMain.handle("ImportTrailerMod", async (event, file, modfolder) => {
    readDecryptedSave(file).then(async (data) => {

        const modFolder = path.resolve(modfolder);
        console.log("Resolved mod folder path:", modFolder);

        const copyToDocsPath = path.join(modFolder, "copy_to_docs");
        const modifiesPath = path.join(modFolder, "modfiles");
        console.log("copyToDocsPath:", copyToDocsPath);
        console.log("modifiesPath:", modifiesPath);
        
        let copyToDocsFolder;
        
        if (fs.existsSync(copyToDocsPath)) {
            copyToDocsFolder = copyToDocsPath;
        } else {
            copyToDocsFolder = modifiesPath;
        }


        if (!fs.existsSync(copyToDocsFolder)) {
            notificationError("Error", "copy_to_docs or modfiles folder could not be found");
            return;
        } else {
            const copyToDocsContents = fs.readdirSync(copyToDocsFolder);

            if (copyToDocsContents.length > 0) {
             const firstFolder = copyToDocsContents[0];
             const firstFolderPath = path.join(copyToDocsFolder, firstFolder);

             const folderName = path.basename(firstFolderPath);
             const documentsPath = app.getPath("documents");
             const destinationPath = path.join(documentsPath, "Euro Truck Simulator 2", folderName);

             try {
               if (fs.existsSync(destinationPath)) {
               } else {
                 fsExtra.ensureDirSync(destinationPath);
               }

               await fsExtra.copy(firstFolderPath, destinationPath);
             } catch (copyError) {
                notificationError("Error", "An error occurred while copying the mod files to the Euro Truck Simulator 2 folder");
                return;
             }
           }
         }


        const files = fs.readdirSync(modFolder);

        let newBusJobLog = "";
        let newAccessories = "";
        
        files.forEach(file => {
            if (file.endsWith(".txt")) {
                const filePath = path.join(modFolder, file);
                const data = fs.readFileSync(filePath, 'utf8');
        
                const accessoryHookupIntDataRegex = /(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\s*:\s*\w[\w.]*\s*{[^}]*}/g;
                const vehicleAddonAccessoryRegex = /vehicle_(?:accessory|addon_accessory|wheel_accessory|paint_job_accessory|cargo_accessory)\s*:\s*_nameless\.[^\s]+\s*\{[^}]*\}|\s*:/g;
        
                let match;
        
                while ((match = accessoryHookupIntDataRegex.exec(data)) !== null) {
                    if (!newBusJobLog.includes(match[0])) {
                        newBusJobLog += match[0] + '\n\n';
                    }
                }
        
                while ((match = vehicleAddonAccessoryRegex.exec(data)) !== null) {
                    if (!newAccessories.includes(match[0])) {
                        newAccessories += match[0] + '\n\n';
                    }
                }
            }
        });

        const busJobLogPattern = /bus_job_log\s*:\s*[^}]*\s*{[^}]*}/gs;

        const match = busJobLogPattern.exec(data);
            
        const busJobLogSection = match[0];
               
        const startIndex = data.indexOf(busJobLogSection);

        const remainingData = data.substring(startIndex).trim();

        const bus_job_log = /bus_job_log : (.*?) \{/g;
        const busJobLogMatch = bus_job_log.exec(busJobLogSection);
        const busJobLogName = busJobLogMatch[1].trim();

        const entriesData = remainingData.substring(remainingData.indexOf("}") + 1).trim();

        const newbusJobLogName = /(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\s*:\s*(.*?)\s*\{/g;
        const newBusJobLogMatch = newbusJobLogName.exec(newBusJobLog);

        if (!newBusJobLogMatch) {
            notificationError("Error", "No new bus_job_log items to import");
            return;
        }

        let busJobLogToImport;

        if (entriesData.includes(newBusJobLogMatch[1].toLocaleLowerCase())) {
            const lines = remainingData.split("\n");
            if (lines.lenth > 1) {
                lines.shift();
            }
            const modifiedRemainingData = lines.join("\n").trim();

            busJobLogToImport = modifiedRemainingData;
        } else {
            const entriesDataToImport = `${newBusJobLog}\n${entriesData}`;
            busJobLogToImport = await constructBusJobLogData(entriesDataToImport);
        }

        let newBusJobLogData = `\n${busJobLogToImport}`;

        if (!newBusJobLogData.includes("bus_job_log")) {
            newBusJobLogData = `bus_job_log : ${busJobLogName} {\n${busJobLogToImport}`;
        }

        const TrailerDataFiner = extractTrailerData(data);
        if (!TrailerDataFiner) {
            notificationError("Error", "An error occurred while importing the Trailer");
            return;
        }
        const TrailerNameless = TrailerDataFiner.nameless;
        const PlateFinder = /license_plate: (.*)/g;
        const PlateMatch = PlateFinder.exec(TrailerDataFiner.data);

        const OdemeterFinder = /odometer: (.*)/g;
        const OdometerMatch = OdemeterFinder.exec(TrailerDataFiner.data);

        const TrailerData = TrailerDataFiner.data;

        const AccessoryData = TrailerData.substring(TrailerData.indexOf("}") + 1).trim();

        const AccessoryDataToImpport = `${newAccessories}\n${AccessoryData}`;

        let TrailerToImport = await constructTailerData(AccessoryDataToImpport, PlateMatch[1], OdometerMatch[1]);

        const TrailerDefFinder = /trailer_definition: (.*)/g;
        const TrailerDefMatch = TrailerDefFinder.exec(TrailerData);
        const TrailerDef = TrailerDefMatch[1];

        const TrailerwearFinder = /^ trailer_body_wear:/m;
        const TrailerwearMatch = TrailerwearFinder.test(TrailerToImport.split('\n').slice(0, 20).join('\n'));
        let SlaveTrailer = "null"
        const FindSlaveTrailer = /trailer : (.*){/g;

        const TrailerToImportSplit = TrailerToImport.split('\n');
        const TrailerToImportIndex = TrailerToImportSplit.findIndex((line, index) => index > 20 && line.match(FindSlaveTrailer));
        if (TrailerToImportIndex !== -1) {
            const SlaveTrailerMatch = FindSlaveTrailer.exec(TrailerToImportSplit[TrailerToImportIndex]);
            if (SlaveTrailerMatch) {
            SlaveTrailer = SlaveTrailerMatch[1];
            }
        }
        if (!TrailerwearMatch) {
            TrailerToImport = `cargo_damage: 0\n virtual_rear_wheels_offset: 0\n slave_trailer: ${SlaveTrailer}\n is_private: false\n trailer_body_wear: 0\n${TrailerToImport}`;
        } else {
            const TrailerToImportSplit = TrailerToImport.split('\n');
            const TrailerToImportIndex = TrailerToImportSplit.findIndex((line) => line.includes("trailer_body_wear:"));
            TrailerToImportSplit.splice(0, TrailerToImportIndex);
            const TrailerToImportReady = TrailerToImportSplit.join('\n');
            TrailerToImport = `cargo_damage: 0\n virtual_rear_wheels_offset: 0\n slave_trailer: ${SlaveTrailer}\n is_private: false\n trailer_body_wear: 0\n${TrailerToImportReady}`;
        }
        const NewTrailer = `trailer_definition: ${TrailerDef} \n oversize: false \n cargo_mass: 0 \n${TrailerToImport}`;
            let result = data.replace(TrailerData, NewTrailer).replace(remainingData, newBusJobLogData);

            const removeEmptyLines = /:\s*\n/g;
            result = result.replace(removeEmptyLines, "");
            
            fs.writeFile(file, result, (err) => {
                if (err) {
                    notificationError("Error", "An error occurred while importing the Trailer");
                    return;
                } else {
                    notificationSuccess("Trailer Imported", "The Trailer has been imported successfully");
                }
        });
    }).catch((err) => {
        console.log("Error reading/decrypting file:", err);
        notificationError("Error", "An error occurred while importing the Trailer");
    });
});