const fs = require('fs');
const path = require('path');
const Store = require('electron-store');

const defaultSettings = {
  notifications: true,
  discordRPC: true,
  quickTeleport: true,
  ets2ProfilePath: '',
  atsProfilePath: '',
};

const legacySettingsPath = path.join(__dirname, 'lib', 'settings.json');

let store;
let migrationChecked = false;

function getStore() {
  if (!store) {
    store = new Store({
      name: 'settings',
      defaults: {
        ...defaultSettings,
        migratedFromLegacySettings: false,
      },
    });
  }

  return store;
}

function normalizeBoolean(value, fallback) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    return value === 'true';
  }

  return fallback;
}

function normalizeString(value, fallback) {
  if (typeof value === 'string') {
    return value;
  }

  if (value == null) {
    return fallback;
  }

  return String(value);
}

function migrateLegacySettings() {
  const settingsStore = getStore();

  if (migrationChecked || settingsStore.get('migratedFromLegacySettings')) {
    return settingsStore;
  }

  migrationChecked = true;

  if (fs.existsSync(legacySettingsPath)) {
    try {
      const legacySettings = JSON.parse(fs.readFileSync(legacySettingsPath, 'utf8'));

      settingsStore.set({
        notifications: normalizeBoolean(legacySettings.notifications, defaultSettings.notifications),
        discordRPC: normalizeBoolean(legacySettings.discordRPC, defaultSettings.discordRPC),
        quickTeleport: normalizeBoolean(legacySettings.quickTeleport, defaultSettings.quickTeleport),
        ets2ProfilePath: normalizeString(legacySettings.ets2ProfilePath, defaultSettings.ets2ProfilePath),
        atsProfilePath: normalizeString(legacySettings.atsProfilePath, defaultSettings.atsProfilePath),
        migratedFromLegacySettings: true,
      });

      return settingsStore;
    } catch (error) {
      console.error('Failed to migrate legacy settings:', error);
    }
  }

  settingsStore.set('migratedFromLegacySettings', true);
  return settingsStore;
}

function getBooleanSetting(key) {
  const settingsStore = migrateLegacySettings();
  const fallback = defaultSettings[key];
  const value = settingsStore.get(key);

  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    return value === 'true';
  }

  return fallback;
}

function setBooleanSetting(key, value) {
  const settingsStore = migrateLegacySettings();
  settingsStore.set(key, Boolean(value));
  return settingsStore.get(key);
}

function getStringSetting(key, fallback = '') {
  const settingsStore = migrateLegacySettings();
  const value = settingsStore.get(key);

  if (typeof value === 'string') {
    return value;
  }

  if (value == null) {
    return fallback;
  }

  return String(value);
}

function setStringSetting(key, value) {
  const settingsStore = migrateLegacySettings();
  settingsStore.set(key, typeof value === 'string' ? value : String(value ?? ''));
  return settingsStore.get(key);
}

function clearSetting(key) {
  const settingsStore = migrateLegacySettings();
  settingsStore.delete(key);
  return true;
}

function toggleBooleanSetting(key) {
  const nextValue = !getBooleanSetting(key);
  setBooleanSetting(key, nextValue);
  return nextValue;
}

function onDidChange(key, callback) {
  return migrateLegacySettings().onDidChange(key, callback);
}

function getSettingsSnapshot() {
  return {
    notifications: getBooleanSetting('notifications'),
    discordRPC: getBooleanSetting('discordRPC'),
    quickTeleport: getBooleanSetting('quickTeleport'),
    ets2ProfilePath: getStringSetting('ets2ProfilePath', defaultSettings.ets2ProfilePath),
    atsProfilePath: getStringSetting('atsProfilePath', defaultSettings.atsProfilePath),
  };
}

module.exports = {
  getBooleanSetting,
  setBooleanSetting,
  getStringSetting,
  setStringSetting,
  clearSetting,
  toggleBooleanSetting,
  onDidChange,
  getSettingsSnapshot,
};
