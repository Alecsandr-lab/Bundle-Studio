const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const fsExtra = require('fs-extra');
const { extractTruckData, readDecryptedSave } = require("../../middleware/saveEditHelpers");
const {constructTruckData, constructBusJobLogData} = require('../../middleware/ConstructAndDeploy');
const {notificationSuccess, notificationError} = require('../../middleware/notifications');

ipcMain.handle("ImportTruckMod", async (event, file, modfolder) => {
    console.log("Starting ImportTruckMod with file:", file, "modfolder:", modfolder);
    
    readDecryptedSave(file).then(async (data) => {
        console.log("File decrypted and read successfully");

        const modFolder = path.resolve(modfolder);
        console.log("Resolved mod folder path:", modFolder);

        const copyToDocsPath = path.join(modFolder, "copy_to_docs");
        const modifiesPath = path.join(modFolder, "modfiles");
        console.log("copyToDocsPath:", copyToDocsPath);
        console.log("modifiesPath:", modifiesPath);
        
        let copyToDocsFolder;
        
        if (fs.existsSync(copyToDocsPath)) {
            copyToDocsFolder = copyToDocsPath;
            console.log("Using copy_to_docs folder");
        } else {
            copyToDocsFolder = modifiesPath;
            console.log("Using modfiles folder");
        }

        if (!fs.existsSync(copyToDocsFolder)) {
            console.log("Error: copy_to_docs or modfiles folder not found");
            notificationError("Error", "copy_to_docs or modfiles folder could not be found");
            return;
        } else {
            console.log("Found folder:", copyToDocsFolder);
            const copyToDocsContents = fs.readdirSync(copyToDocsFolder);
            console.log("Folder contents:", copyToDocsContents);

            if (copyToDocsContents.length > 0) {
             const firstFolder = copyToDocsContents[0];
             const firstFolderPath = path.join(copyToDocsFolder, firstFolder);
             console.log("First folder path:", firstFolderPath);

             const folderName = path.basename(firstFolderPath);
             const documentsPath = app.getPath("documents");
             const destinationPath = path.join(documentsPath, "Euro Truck Simulator 2", folderName);
             console.log("Destination path:", destinationPath);

             try {
               if (fs.existsSync(destinationPath)) {
                 console.log("Destination already exists");
               } else {
                 console.log("Creating destination directory");
                 fsExtra.ensureDirSync(destinationPath);
               }

               console.log("Copying files from", firstFolderPath, "to", destinationPath);
               await fsExtra.copy(firstFolderPath, destinationPath);
               console.log("Files copied successfully");
             } catch (copyError) {
                console.log("Error copying files:", copyError);
                notificationError("Error", "An error occurred while copying the mod files to the Euro Truck Simulator 2 folder");
                return;
             }
           }
         }


        const files = fs.readdirSync(modFolder);
        console.log("Files in mod folder:", files);

        let newBusJobLog = "";
        let newAccessories = "";
        
        files.forEach(file => {
            if (file.endsWith(".txt")) {
                console.log("Processing .txt file:", file);
                const filePath = path.join(modFolder, file);
                const data = fs.readFileSync(filePath, 'utf8');
        
                const accessoryHookupIntDataRegex = /(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\s*:\s*\w[\w.]*\s*{[^}]*}/g;
                const vehicleAddonAccessoryRegex = /vehicle_(?:accessory|addon_accessory|wheel_accessory|paint_job_accessory|drv_plate_accessory)\s*:\s*_nameless\.[^\s]+\s*\{[^}]*\}|\s*:/g;
        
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
        console.log("Extracted bus job log entries:", newBusJobLog.length, "characters");
        console.log("Extracted accessories:", newAccessories.length, "characters");

        const busJobLogPattern = /bus_job_log\s*:\s*[^}]*\s*{[^}]*}/gs;

        const match = busJobLogPattern.exec(data);
        console.log("Found bus_job_log section:", match ? "Yes" : "No");
            
        const busJobLogSection = match[0];
               
        const startIndex = data.indexOf(busJobLogSection);
        console.log("bus_job_log section starts at index:", startIndex);

        const remainingData = data.substring(startIndex).trim();

        const bus_job_log = /bus_job_log : (.*?) \{/g;
        const busJobLogMatch = bus_job_log.exec(busJobLogSection);
        const busJobLogName = busJobLogMatch[1].trim();
        console.log("bus_job_log name:", busJobLogName);

        const entriesData = remainingData.substring(remainingData.indexOf("}") + 1).trim();
        console.log("Entries data length:", entriesData.length);

        const newbusJobLogName = /(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\s*:\s*(.*?)\s*\{/g;
        const newBusJobLogMatch = newbusJobLogName.exec(newBusJobLog);

        if (!newBusJobLogMatch) {
            console.log("Error: No bus_job_log items found to import");
            notificationError("Error", "No bus_job_log items to import");
            return;
        }
        console.log("New bus_job_log match found:", newBusJobLogMatch[1]);

        let busJobLogToImport;

        if (entriesData.includes(newBusJobLogMatch[1].toLowerCase())) {
            console.log("Entries data already includes new bus_job_log item");
            const lines = remainingData.split('\n');
            if (lines.length > 1) {
                lines.shift();
            }
            const modifiedRemainingData = lines.join('\n').trim();
        
            busJobLogToImport = modifiedRemainingData;
        } else {
           console.log("Constructing new bus_job_log data");
           const entriesDataToImport = `${newBusJobLog}\n${entriesData}`;
           busJobLogToImport = await constructBusJobLogData(entriesDataToImport);
        }
        console.log("bus_job_log to import length:", busJobLogToImport.length);

        let newBusJobLogData = `\n${busJobLogToImport}`;

        if (!newBusJobLogData.includes("bus_job_log")) {
            console.log("Adding bus_job_log header");
            newBusJobLogData = `bus_job_log : ${busJobLogName} {\n${busJobLogToImport}`;
        }

        console.log("Extracting truck data...");
        const TruckDataFinder = extractTruckData(data);
        if (!TruckDataFinder) {
            notificationError("Error", "An error occurred while importing the truck");
            return;
        }
        const TruckNameless = TruckDataFinder.nameless;
        console.log("Truck nameless:", TruckNameless);

        const PlateFinder = /license_plate: (.*)/;
        const PlateMatch = PlateFinder.exec(TruckDataFinder.data);
        console.log("License plate:", PlateMatch[1]);

        const OdemeterFinder = /odometer: (.*)/;
        const OdometerMatch = OdemeterFinder.exec(TruckDataFinder.data);
        console.log("Odometer:", OdometerMatch[1]);

        const TruckData = TruckDataFinder.data;

        const AccessoryData = TruckData.substring(TruckData.indexOf("}") + 1).trim();
        console.log("Accessory data length:", AccessoryData.length);

        const AccessoryDataToImpport = `${newAccessories}\n${AccessoryData}`;

        console.log("Constructing truck data...");
        TruckToImport = await constructTruckData(AccessoryDataToImpport, PlateMatch[1], OdometerMatch[1]);
        console.log("Truck data constructed, length:", TruckToImport.length);

        const userMouse = /^ user_mouse_up_down_default:/m;
        const hasUserMouse = userMouse.test(TruckToImport);
        console.log("Has user_mouse_up_down_default:", hasUserMouse);
        
        if (!hasUserMouse) {
            console.log("Adding default user settings");
            TruckToImport = ` fuel_relative: 1\n rheostat_factor: &3f400000\n user_mirror_rot: 7\n user_mirror_rot[0]: (1; 0, 0, 0)\n user_mirror_rot[1]: (1; 0, 0, 0)\n user_mirror_rot[2]: (1; 0, 0, 0)\n user_mirror_rot[3]: (1; 0, 0, 0)\n user_mirror_rot[4]: (1; 0, 0, 0)\n user_mirror_rot[5]: (1; 0, 0, 0)\n user_mirror_rot[6]: (1; 0, 0, 0)\n user_head_offset: (0, 0, 0)\n user_fov: 0\n user_wheel_up_down: 0\n user_wheel_front_back: 0\n user_mouse_left_right_default: 0\n user_mouse_up_down_default: 0\n${TruckToImport}`;
        }
        
        if (TruckDataFinder){
            console.log("Filtering truck data...");
            const TruckData = TruckDataFinder[1].trim();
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
            console.log("Removed data items:", RemovedData);
            
            let TruckDataFiltered = TruckData
            VehiclePatterns.forEach((pattern) => {
                if (pattern.test(TruckData)){
                    TruckDataFiltered = TruckDataFiltered.replace(pattern, "");
                }
            })
            TruckDataFiltered = TruckDataFilteredBeforePattern.replace(/^\s{4}/, "");
            const NewTruckData = `engine_wear: 0 \n transmission_wear: 0 \n cabin_wear: 0 \n${TruckDataFiltered}`;
            console.log("Creating final result...");
            let result = data.replace(TruckData, NewTruckData).replace(remainingData, newBusJobLogData);

            const removeEmptyLines = /:\s*\n/g;
            result = result.replace(removeEmptyLines, "");

            console.log("Writing result to file:", file);
            fs.writeFile(file, result, (err) => {
                if (err) {
                    console.log("Error writing file:", err);
                    notificationError("Error", "An error occurred while importing the truck");
                    return;
                } else {
                    console.log("File written successfully");
                    notificationSuccess("Mod Added", "The Local Mod has been added to the truck");
                }
            });
        }
    }).catch((err) => {
        console.log("Error reading/decrypting file:", err);
        notificationError("Error", "An error occurred while importing the truck");
    });
})