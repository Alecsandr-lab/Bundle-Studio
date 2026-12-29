const { app, BrowserWindow, nativeImage } = require("electron");
const path = require('path');

require('./routes/SaveRetrieve');
require('./routes/saveEdits/dynamicSaveEdit');
require('./routes/saveEdits/saveEdits');
require('./routes/saveEdits/truckSaveEdits');
require('./routes/saveEdits/trailerSaveEdits');
require('./routes/saveEdits/cloner');
require('./routes/saveEdits/VehicleManager');
require('./routes/saveEdits/TrailerBuilder');

// Bundle-Studio modules: Full 3-Trailer Decoder, Custom Trailers & Cargoes, Truck Registration & Project: ALM
require('./routes/saveEdits/CustomTrailers');
require('./routes/saveEdits/CustomCargoes');
require('./routes/saveEdits/ThreeTrailerDecoder');
require('./routes/alm/ProjectAlmBackend');
require('./routes/alm/TruckRegistrationBackend');

require('./routes/localMods/TruckMods');
require('./routes/localMods/TrailerMods');
require('./routes/localMods/AddonMods');
require('./routes/localMods/ModUninstaller');
const settingsStore = require('./settingsStore');

require('./routes/mainHandler');

const verison = '1.0.0';
const startTime = Date.now();
let currentTitle = "Bundle Studio";

const DiscordRPC = require('discord-rpc');
const clientId = "1060630539096305715";
let RPC = null;
let rpcEnabled = false;

function setDiscordActivity() {
  if (!RPC || !rpcEnabled) return;
  RPC.setActivity({
    details: `Viewing: ${currentTitle}`,
    state: `Hybrid: ${verison}`,
    startTimestamp: startTime,
    largeImageKey: 'nts_logo',
    largeImageText: "Bundle Studio",
    smallImageKey: 'version',
    smallImageText: verison
  }).catch(console.error);
}

function createWindow() {
  const iconPath = path.join(__dirname, "src/icon.ico");
  const windowIcon = nativeImage.createFromPath(iconPath);

  const win = new BrowserWindow({
    width: 1280,
    height: 780,
    maxWidth: 2560,
    maxHeight: 1800,
    minWidth: 760,
    minHeight: 480,
    autoHideMenuBar: true,
    frame: false,
    backgroundColor: '#141617',
    icon: windowIcon,
    webPreferences: {
      devTools: true,
      nodeIntegration: true,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  win.on('page-title-updated', (event, title) => {
    currentTitle = title;
    setDiscordActivity();
  });

  win.loadFile('main/pages/home.html');
}

app.whenReady().then(() => {
  createWindow();
});

function initRPC() {
  if (RPC) return;
  RPC = new DiscordRPC.Client({ transport: 'ipc' });
  RPC.on('ready', () => setDiscordActivity());
  RPC.login({ clientId }).catch(console.error);
}

function destroyRPC() {
  if (RPC) {
    RPC.destroy().catch(console.error);
    RPC = null;
  }
}

function updateRPC() {
  const shouldEnable = settingsStore.getBooleanSetting('discordRPC');
  if (shouldEnable && !rpcEnabled) {
    rpcEnabled = true;
    initRPC();
  } else if (!shouldEnable && rpcEnabled) {
    rpcEnabled = false;
    destroyRPC();
  }
}

updateRPC();
settingsStore.onDidChange('discordRPC', updateRPC);
app.setAppUserModelId('bundle-studio.app');
