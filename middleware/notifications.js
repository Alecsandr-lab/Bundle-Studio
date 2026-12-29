const { Notification, dialog } = require('electron')
const path = require("path");
const settingsStore = require('./../settingsStore');

function notificationSuccess(title, body) {
    if (settingsStore.getBooleanSetting('notifications')) {
        const notification = {
            title: title,
            body: body,
            icon: path.join(__dirname, './../src/icon.png')
        }
        new Notification(notification).show();
    } else {
        dialog.showMessageBox({
            title: title,
            message: body,
            icon: path.join(__dirname, './../src/icon.png')
        });
    }
}

function notificationWarning(title, body) {
    if (settingsStore.getBooleanSetting('notifications')) {
        const notification = {
            title: title,
            body: body,
            icon: path.join(__dirname, './../src/warning.png')
        }
        new Notification(notification).show();
    } else {
        dialog.showMessageBox({
            title: title,
            message: body,
            icon: path.join(__dirname, './../src/warning.png')
        });
    }
}

function notificationError(title, body) {
    if (settingsStore.getBooleanSetting('notifications')) {
        const notification = {
            title: title,
            body: body,
            icon: path.join(__dirname, './../src/error.png')
        }
        new Notification(notification).show();
    } else {
        dialog.showMessageBox({
            title: title,
            message: body,
            icon: path.join(__dirname, './../src/error.png')
        });
    }
}

module.exports = {notificationSuccess, notificationWarning, notificationError};