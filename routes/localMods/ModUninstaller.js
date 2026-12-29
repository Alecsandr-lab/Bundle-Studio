const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const fsExtra = require('fs-extra');
const { readDecryptedSave } = require("../../middleware/saveEditHelpers");
const {constructTailerData, constructBusJobLogData} = require('../../middleware/ConstructAndDeploy');
const {notificationSuccess, notificationError} = require('../../middleware/notifications');

ipcMain.handle("RetrieveBusJobLogs", async (event, file) => {
    return new Promise((resolve, reject) => {
        readDecryptedSave(file).then((data) => {
            const busJobLogItem = /(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\s*:\s*(.*)\s*{[^}]*}/g;
            let busJobLogItems = [];
            while ((match = busJobLogItem.exec(data)) !== null) {
                busJobLogItems.push(match[1]);
            }
            resolve(busJobLogItems);
        }).catch((err) => {
            reject(err);
        });
    }
)})

ipcMain.handle("UninstallBusJobLogs", async (event, file, itemToUninstall) => {
    return new Promise((resolve, reject) => {
        readDecryptedSave(file).then((data) => {
            const BusJobLogArray = /bus_job_log\s*:\s*\S+\s*{[^}]+}/gm;
            const match = BusJobLogArray.exec(data)[0];
            const FindBusJobLogNameless = /bus_job_log : (.*){/;
            const BusJobLogNameless = FindBusJobLogNameless.exec(match)[1];
            itemToUninstall = itemToUninstall.trim().replace(/\s+/g, ' ');
            const normalizedMatch = match.replace(/\s+/g, ' ').trim();
            const findItem = new RegExp(`entries\\[\\d+\\]:\\s*${itemToUninstall}`, "s");
            const itemToRemove = findItem.exec(normalizedMatch);

            if (itemToRemove) {
                const itemLine = itemToRemove[0]; 
                let updatedMatch = normalizedMatch.replace(itemLine, '').trim();
                let entries = updatedMatch.split('entries[');
                entries = entries.slice(1); 
                entries = entries.map((entry, index) => {
                    return `entries[${index}]: ${entry.split(']:').slice(-1).join(']:').trim()}`;
                });
                updatedMatch = `bus_job_log : ${BusJobLogNameless} {\n version: 0\n entries: ${entries.length}\n` + entries.join('\n') + '\n';
                const FindFullItemToRemove = new RegExp(`(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\\s*: ${itemToUninstall}\\s*{[^}]+}`, "gm");
                const FullItemToRemove = FindFullItemToRemove.exec(data);
                const UpdatedFullItemToRemove = data.replace(FullItemToRemove[0], '');
                const UpdatedData = UpdatedFullItemToRemove.replace(match, updatedMatch);
                let result = data.replace(data, UpdatedData);

                fs.writeFile(file, result, (err) => {
                    if (err) {
                        notificationError("Error", "An error occurred while uninstalling the local mod");
                        return;
                    } else {
                        notificationSuccess("Success", `Successfully uninstalled ${itemToUninstall}`);
                    }
                });

            } else {
                console.log('Item not found in the log');
                notificationError("Error", "Item to uninstall not found in bus job log.");
                reject("Item not found");
            }
        }).catch((err) => {
            reject(err);
        });
    });
});