const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const { extractTruckData, readDecryptedSave } = require("../../middleware/saveEditHelpers");
const {notificationSuccess, notificationWarning, notificationError} = require('../../middleware/notifications');
const {constructTruckData} = require('../../middleware/ConstructAndDeploy');

ipcMain.handle("LiveEditRetrieve", async (event, file) => {
    return new Promise((resolve, reject) => {
      readDecryptedSave(file)
        .then((data) => {
          const truckData = extractTruckData(data);

          if (!truckData) {
            reject(new Error('Truck not found in the data'));
            return;
          }

          resolve(truckData.data);
        })
        .catch((err) => {
          notificationError("Error", "An error occurred while exporting the truck");
          reject(err);
        });
    });
  });