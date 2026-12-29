const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const fsExtra = require('fs-extra');
const { extractTruckData, readDecryptedSave } = require("../../middleware/saveEditHelpers");
const {constructTailerData, constructBusJobLogData} = require('../../middleware/ConstructAndDeploy');
const {notificationSuccess, notificationError} = require('../../middleware/notifications');


ipcMain.handle("AddonAccessoriesRetrieve", async (event, file) => {
    return new Promise((resolve, reject) => {
        readDecryptedSave(file).then((data) => {
            const truckData = extractTruckData(data);
            if (!truckData) {
                reject(new Error('Truck not found in the data'));
                return;
            }

            const TruckData = truckData.data;
            const AddonAccessoryRegex = /vehicle_addon_accessory\s*:\s*(_nameless\.[\w.]+)\s*\{([\s\S]*?)\}/g;
            let match;
            let accessories = [];

            while ((match = AddonAccessoryRegex.exec(TruckData)) !== null) {
                const fullAccessory = match[0];
                const accessoryData = match[2];

                const slotMatch = accessoryData.match(/slot_name\s*:\s*(\d+)/);
                if (slotMatch && parseInt(slotMatch[1], 10) > 0){
                    accessories.push(fullAccessory);
                }
            }


            console.log(accessories);
            resolve(accessories);
        }).catch((err) => {
            notificationError("Error", "An error occurred while exporting the truck");
            reject(err);
            return;
        })
    });
})

ipcMain.handle("ImportAddonMod", async (event, file, modfolder, selectedHookup, nameless, hookupIndex) => {
    readDecryptedSave(file).then(async (data) => {

               const modFolder = path.resolve(modfolder);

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

  files.forEach(file => {
    if (file.endsWith(".txt")){
        const filepath = path.join(modFolder, file)
        const data = fs.readFileSync(filepath, "utf8");

        const accessoryHookupIntDataRegex = /(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\s*:\s*\w[\w.]*\s*{[^}]*}/g;

        let match;

        while ((match = accessoryHookupIntDataRegex.exec(data)) !== null) {
            if (!newBusJobLog.includes(match[0])){
                newBusJobLog += match[0] + "\n";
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
    notificationError("Error", "No bus_job_log items to import");
    return;
}

let busJobLogToImport;

if (entriesData.includes(newBusJobLogMatch[1].toLowerCase())) {
    const lines = remainingData.split('\n');
    if (lines.length > 1) {
        lines.shift();
    }
    const modifiedRemainingData = lines.join('\n').trim();

    busJobLogToImport = modifiedRemainingData;
} else {
   const entriesDataToImport = `${newBusJobLog}\n${entriesData}`;
   busJobLogToImport = await constructBusJobLogData(entriesDataToImport);
}

let newBusJobLogData = `\n${busJobLogToImport}`;

if (!newBusJobLogData.includes("bus_job_log")) {
    newBusJobLogData = `bus_job_log : ${busJobLogName} {\n${busJobLogToImport}`;
}

console.log(newBusJobLogMatch[1]);

const TruckDataFiner = extractTruckData(data);
if (!TruckDataFiner) {
    notificationError("Error", "Truck data not found in the data");
    return;
}
const TruckData = TruckDataFiner.data;

const SelectedAccessory = new RegExp(`vehicle_addon_accessory\\s*:\\s*${nameless}\\s*\\{([\\s\\S]*?)\\}`, "s");
const SelectedAccessoryMatch = SelectedAccessory.exec(TruckData);
if (!SelectedAccessoryMatch) {
    notificationError("Error", "Accessory not found in the data");
    return;
}

const hookupMatch = new RegExp(`slot_hookup\\[${hookupIndex}\\]\\s*:\\s*"([^"]+)"`, "g");
const hookup = hookupMatch.exec(SelectedAccessoryMatch[1]);

const updatedAccessory = SelectedAccessoryMatch[1].replace(hookup[0], `slot_hookup[${hookupIndex}]: "${newBusJobLogMatch[1]}"`)
const updatedTruckData = TruckData.replace(SelectedAccessoryMatch[1], updatedAccessory);

let result = data.replace(TruckData, updatedTruckData).replace(remainingData, newBusJobLogData);

const removeEmptyLines = /:\s*\n/g;
result = result.replace(removeEmptyLines, "");

fs.writeFile(file, result, (err) => {
     if (err) {
         notificationError("Error", "An error occurred while importing the add-on mod");
         return;
     } else {
         notificationSuccess("Mod Added", "The Local Add-on Mod has been successfully imported");
     }
    });
    }).catch((err) => {
                notificationError("Error", "An error occurred while importing the add-on mod");
                console.log(err);
    })
})