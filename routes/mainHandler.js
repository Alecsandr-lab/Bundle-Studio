const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard, globalShortcut } = require("electron");
const fs = require("fs");
const path = require("path");
const {notificationSuccess, notificationWarning, notificationError} = require('./../middleware/notifications');
const settingsStore = require('./../settingsStore');

ipcMain.handle('select-file', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [
            { name: 'SII, CFG, TXT Files', extensions: ['sii', 'cfg', 'txt'] },
        ]
    });

    if (canceled || !filePaths[0]) return null;
    return filePaths[0];
});

ipcMain.handle('select-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ['openDirectory'],
    });
    if (canceled || !filePaths[0]) return null;
    return filePaths[0];
});

ipcMain.handle("close", () => {
    app.quit();
});

ipcMain.handle("minimize", () => {
    BrowserWindow.getFocusedWindow().minimize();
});

ipcMain.handle("maximize", () => {
    if (BrowserWindow.getFocusedWindow().isMaximized()) {
        BrowserWindow.getFocusedWindow().restore();
        return;
    } else {
        BrowserWindow.getFocusedWindow().maximize();
    }
});

ipcMain.handle("external", (event, url) => {
    shell.openExternal(url);
});

ipcMain.handle("Copy", (event, text) => {
    clipboard.writeText(text);
    notificationSuccess("Copied to Clipboard", text);
});

ipcMain.handle("Uninstall", () => {
    shell.openPath("Uninstall Bundle-Studio.exe").rootPath;
    app.quit();
})

ipcMain.handle("GetSettings", () => {
    return settingsStore.getSettingsSnapshot();
});

ipcMain.handle("SetSetting", (event, key, value) => {
    try {
        if (typeof key !== 'string' || !key) {
            throw new Error('Invalid setting key');
        }

        if (typeof value === 'boolean') {
            return settingsStore.setBooleanSetting(key, value);
        }

        return settingsStore.setStringSetting(key, value);
    } catch (err) {
        notificationError("Error", err.message);
        return null;
    }
});

ipcMain.handle("ClearSetting", (event, key) => {
    try {
        if (typeof key !== 'string' || !key) {
            throw new Error('Invalid setting key');
        }

        return settingsStore.clearSetting(key);
    } catch (err) {
        notificationError("Error", err.message);
        return false;
    }
});

ipcMain.handle("ToggleRPC", (event, arg) => {
    try{
            const enabled = settingsStore.toggleBooleanSetting('discordRPC');
            notificationSuccess("Success", `Discord RPC is now ${enabled ? "enabled" : "disabled"}`);
    } catch (err) {
        notificationError("Error", err.message);
    }
});

ipcMain.handle("ToggleQuickTeleport", (event, arg) => {
    try{
        const enabled = settingsStore.toggleBooleanSetting('quickTeleport');
        notificationSuccess("Success", `Quick Teleport is now ${enabled ? "enabled" : "disabled"}`);
    } catch (err) {
        notificationError("Error", err.message);
    }
});

ipcMain.handle("ToggleNotifications", (event, arg) => {
    try{
            const enabled = settingsStore.toggleBooleanSetting('notifications');
            notificationSuccess("Success", `Now using: ${enabled ? "Toast Notifications" : "Dialog Notifications"}`);
    } catch (err) {
        notificationError("Error", err.message);
    }
});

ipcMain.handle("Notification", (event, title, body) => {
    try{
    if (settingsStore.getBooleanSetting('notifications')) {
        notificationSuccess(title, body);
    } else {
        dialog.showMessageBox({
            type: "info",
            title: title,
            message: body,
        });
    }
}
catch (err) {
    notificationError("Error", err.message);
}
});