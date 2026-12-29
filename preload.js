const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  LiveEditRetrieve: (file) => ipcRenderer.invoke('LiveEditRetrieve', file),

  AddonAccessoriesRetrieve: (file) => ipcRenderer.invoke('AddonAccessoriesRetrieve', file),

  RetrieveBusJobLogs: (file) => ipcRenderer.invoke('RetrieveBusJobLogs', file),

  LogTrucks: (file) => ipcRenderer.invoke('LogTrucks', file),

  LogTrailers: (file) => ipcRenderer.invoke('LogTrailers', file),

  GetGameData: () => ipcRenderer.invoke('GetGameData'),

  RetrieveModels: (folder) => ipcRenderer.invoke('RetrieveModels', folder),

  RetrieveSaves: () => ipcRenderer.invoke('RetrieveSaves'),

  // Full 3-Trailer Decoder & Editor (NTS x ALM Hybrid)
  ALM_DecodeThreeTrailers: (file, targetRootId, rawTextOverride) =>
    ipcRenderer.invoke('ALM:DecodeThreeTrailers', file, targetRootId, rawTextOverride),
  ALM_PreviewPresetThreeTrailers: (slotNames, hexColor) =>
    ipcRenderer.invoke('ALM:PreviewPresetThreeTrailers', slotNames, hexColor),
  ALM_SetAssignedTrailer: (file, targetRootId) =>
    ipcRenderer.invoke('ALM:SetAssignedTrailer', file, targetRootId),
  ALM_RepairTrailerChain: (file, targetRootId) =>
    ipcRenderer.invoke('ALM:RepairTrailerChain', file, targetRootId),
  ALM_RepaintTrailerChain: (file, targetRootId, unitIdOrAll, hexColor) =>
    ipcRenderer.invoke('ALM:RepaintTrailerChain', file, targetRootId, unitIdOrAll, hexColor),
  ALM_UpdateTrailerChainPlate: (file, targetRootId, unitIdOrAll, newPlateValue) =>
    ipcRenderer.invoke('ALM:UpdateTrailerChainPlate', file, targetRootId, unitIdOrAll, newPlateValue),
  ALM_SaveTrailerUnitAccessory: (file, trailerUnitId, existingAccId, newAccText) =>
    ipcRenderer.invoke('ALM:SaveTrailerUnitAccessory', file, trailerUnitId, existingAccId, newAccText),
  ALM_DeleteTrailerUnitAccessory: (file, trailerUnitId, accIdToDelete) =>
    ipcRenderer.invoke('ALM:DeleteTrailerUnitAccessory', file, trailerUnitId, accIdToDelete),
  ALM_ModifyChainSlot: (file, rootTrailerId, slotNumber, presetNameOrNull, hexColor) =>
    ipcRenderer.invoke('ALM:ModifyChainSlot', file, rootTrailerId, slotNumber, presetNameOrNull, hexColor),
  ALM_ExportThreeTrailerData: (file, targetRootId, mode, rawTextOverride) =>
    ipcRenderer.invoke('ALM:ExportThreeTrailerData', file, targetRootId, mode, rawTextOverride),

  // Project: ALM Smart Local Mods, PMD Path Converter, Config & Backups
  ALM_InspectModFolder: (modFolder) =>
    ipcRenderer.invoke('ALM:InspectModFolder', modFolder),
  ALM_GetTargetHookupSlots: (file, targetType, targetRootTrailerId) =>
    ipcRenderer.invoke('ALM:GetTargetHookupSlots', file, targetType, targetRootTrailerId),
  ALM_InstallLocalMod: (payload) =>
    ipcRenderer.invoke('ALM:InstallLocalMod', payload),
  ALM_ListInstalledLocalMods: (file) =>
    ipcRenderer.invoke('ALM:ListInstalledLocalMods', file),
  ALM_UninstallLocalMods: (file, modIdsToRemove) =>
    ipcRenderer.invoke('ALM:UninstallLocalMods', file, modIdsToRemove),
  ALM_ScanPmdFolder: (folderPath) =>
    ipcRenderer.invoke('ALM:ScanPmdFolder', folderPath),
  ALM_ConvertPmdPaths: (folderPath, oldPrefix, newPrefix) =>
    ipcRenderer.invoke('ALM:ConvertPmdPaths', folderPath, oldPrefix, newPrefix),
  ALM_UndoPmdPaths: (folderPath) =>
    ipcRenderer.invoke('ALM:UndoPmdPaths', folderPath),
  ALM_ReadGameConfig: (game) =>
    ipcRenderer.invoke('ALM:ReadGameConfig', game),
  ALM_SaveGameConfig: (game, updates) =>
    ipcRenderer.invoke('ALM:SaveGameConfig', game, updates),
  ALM_ListSaveBackups: (file) =>
    ipcRenderer.invoke('ALM:ListSaveBackups', file),
  ALM_RestoreSaveBackup: (file, backupPath) =>
    ipcRenderer.invoke('ALM:RestoreSaveBackup', file, backupPath),
  ALM_GetAlmCatalogs: () =>
    ipcRenderer.invoke('ALM:GetAlmCatalogs'),

  // Project: ALM — Прописка грузовиков (Truck Registration & Hybrid Part Coding)
  ALM_ListCustomTrailers: () =>
    ipcRenderer.invoke('ALM:ListCustomTrailers'),
  ALM_GetCustomTrailerRaw: (name) =>
    ipcRenderer.invoke('ALM:GetCustomTrailerRaw', name),
  ALM_ImportCustomTrailerFiles: () =>
    ipcRenderer.invoke('ALM:ImportCustomTrailerFiles'),
  ALM_ImportCustomTrailerText: (name, text) =>
    ipcRenderer.invoke('ALM:ImportCustomTrailerText', name, text),
  ALM_DeleteCustomTrailer: (name) =>
    ipcRenderer.invoke('ALM:DeleteCustomTrailer', name),
  ALM_AddCustomTrailerToGarage: (file, name, hexColor, makeActive) =>
    ipcRenderer.invoke('ALM:AddCustomTrailerToGarage', file, name, hexColor, makeActive),
  ALM_ReplaceChainWithCustomTrailer: (file, targetRootId, customName, hexColor) =>
    ipcRenderer.invoke('ALM:ReplaceChainWithCustomTrailer', file, targetRootId, customName, hexColor),

  // Custom & Stock Cargoes (1-3 Trailers)
  ALM_GetCargoCatalog: () =>
    ipcRenderer.invoke('ALM:GetCargoCatalog'),
  ALM_SaveCustomCargo: (payload) =>
    ipcRenderer.invoke('ALM:SaveCustomCargo', payload),
  ALM_ImportCustomCargoFiles: () =>
    ipcRenderer.invoke('ALM:ImportCustomCargoFiles'),
  ALM_DeleteCustomCargo: (cargoId) =>
    ipcRenderer.invoke('ALM:DeleteCustomCargo', cargoId),
  ALM_ApplyCargoToTrailers: (payload) =>
    ipcRenderer.invoke('ALM:ApplyCargoToTrailers', payload),
  ALM_RemoveCargoFromTrailers: (file, targetRootId, targetSlot) =>
    ipcRenderer.invoke('ALM:RemoveCargoFromTrailers', file, targetRootId, targetSlot),
  ALM_GetTruckPartsCatalog: () =>
    ipcRenderer.invoke('ALM:GetTruckPartsCatalog'),
  ALM_DecodeTruckRegistration: (file, targetTruckId) =>
    ipcRenderer.invoke('ALM:DecodeTruckRegistration', file, targetTruckId),
  ALM_SetAssignedTruck: (file, targetTruckId) =>
    ipcRenderer.invoke('ALM:SetAssignedTruck', file, targetTruckId),
  ALM_RegisterTruckPart: (payload) =>
    ipcRenderer.invoke('ALM:RegisterTruckPart', payload),
  ALM_SaveTruckAccessoryRaw: (file, truckId, existingAccId, rawSiiBlock) =>
    ipcRenderer.invoke('ALM:SaveTruckAccessoryRaw', file, truckId, existingAccId, rawSiiBlock),
  ALM_DeleteTruckAccessory: (file, truckId, accIdToDelete) =>
    ipcRenderer.invoke('ALM:DeleteTruckAccessory', file, truckId, accIdToDelete),
  ALM_RepaintTruckOrPart: (file, truckId, targetAccIdOrAll, hexColor) =>
    ipcRenderer.invoke('ALM:RepaintTruckOrPart', file, truckId, targetAccIdOrAll, hexColor),
  ALM_ExportFullTruckSii: (file, truckId, toFile) =>
    ipcRenderer.invoke('ALM:ExportFullTruckSii', file, truckId, toFile)
});

contextBridge.exposeInMainWorld('indexBridge', {
    selectFile: async () => {
        const filePath = await ipcRenderer.invoke('select-file');
        return filePath;
    },

    selectFolder: async () => {
        const folderPath = await ipcRenderer.invoke('select-folder');
        return folderPath;
    },

    // Profile tools start

    EditFuel: async (file, value) => {
        await ipcRenderer.invoke('EditFuel', file, value);
    },

    EditMoney: async (file, value) => {
        await ipcRenderer.invoke('EditMoney', file, value);
    },

    EditXP: async (file, value) => {
        await ipcRenderer.invoke('EditXP', file, value);
    },

    EditEngine: async (file, value, engine) => {
        await ipcRenderer.invoke('EditEngine', file, value, engine);
    },

    EditTransmission: async (file, value, transmission) => {
        await ipcRenderer.invoke('EditTransmission', file, value, transmission);
    },

    EditTPCATS: async (file) => {
        await ipcRenderer.invoke('EditTPCATS', file);
    },
    EditTPCETS: async (file) => {
        await ipcRenderer.invoke('EditTPCETS', file);
    },
    EditClearCache: async (file) => {
        await ipcRenderer.invoke('EditClearCache', file);
    },
    EditUnlockSkills: async (file) => {
        await ipcRenderer.invoke('EditUnlockSkills', file);
    },
    EditLPReset: async (file) => {
        await ipcRenderer.invoke('EditLPReset', file);
    },
    EditRepairTruck: async (file) => {
        await ipcRenderer.invoke('EditRepairTruck', file);
    },
    EditRepairTrailer: async (file) => {
        await ipcRenderer.invoke('EditRepairTrailer', file);
    },
    EditDecryptSave: async (file) => {
        await ipcRenderer.invoke('EditDecryptSave', file);
        // await ipcRenderer.invoke('LogTrucks', file);
    },

    // Profile tools end
    
    DeleteVehicles: async (file, selectedVehicles) => {
        await ipcRenderer.invoke('DeleteVehicles', file, selectedVehicles);
    },

    DeleteTrailers: async (file, selectedTrailers) => {
        await ipcRenderer.invoke('DeleteTrailers', file, selectedTrailers);
    },

    ExportVehicles: async (file, selectedVehicles) => {
        await ipcRenderer.invoke('ExportVehicles', file, selectedVehicles);
    },

    ExportTrailers: async (file, selectedTrailers) => {
        await ipcRenderer.invoke('ExportTrailers', file, selectedTrailers);
    },

     // Truck Save Edits Start

    ImportTruck: async (file, value, targetNameless) => {
        await ipcRenderer.invoke('ImportTruck', file, value, targetNameless);
    },

    ExportTruck: async (file) => {
        await ipcRenderer.invoke('ExportTruck', file);
    },
    ImportTruckParts: async (file, value) => {
        await ipcRenderer.invoke('ImportTruckParts', file, value);
    },
    ImportTruckPlate: async (file, value) => {
        await ipcRenderer.invoke('ImportTruckPlate', file, value);
    },
    SwapTruck: async (file, value) => {
        await ipcRenderer.invoke('SwapTruck', file, value);
    },
    // Truck Save Edits End
    // Trailer Save Edits Start

    ImportTrailer: async (file, value) => {
        await ipcRenderer.invoke('ImportTrailer', file, value);
    },
    ExportTrailer: async (file) => {
        await ipcRenderer.invoke('ExportTrailer', file);
    },
    ImportTrailerParts: async (file, value) => {
        await ipcRenderer.invoke('ImportTrailerParts', file, value);
    },
    ImportTrailerPlate: async (file, value) => {
        await ipcRenderer.invoke('ImportTrailerPlate', file, value);
    },
    RemoveTrailerParts: async (file, value) => {
        await ipcRenderer.invoke('RemoveTrailerParts', file, value);
    },
    SwapTrailer: async (file, value) => {
        await ipcRenderer.invoke('SwapTrailer', file, value);
    },
    // Trailer Save Edits End
    // Plate Save Edits Start
    generatePlate: async (file, plate) => {
        await ipcRenderer.invoke('generatePlate', file, plate);
    },
    generatePlateAll: async (file, plate) => {
        await ipcRenderer.invoke('generatePlateAll', file, plate);
    },
    // Plate Save Edits End

    // Trailer Builder Start

    // Trailer Builder Start
    GenerateTrailer: async (file, trailerType, trailerColor, ...trailerSlots) => {
        await ipcRenderer.invoke('GenerateTrailer', file, trailerType, trailerColor, ...trailerSlots);
    },

    // Local Mod Start
    ImportTruckMod: async (file, modfolder) => {
        await ipcRenderer.invoke('ImportTruckMod', file, modfolder);
    },
    RemoveTruckMod: async (file, modfolder) => {
        await ipcRenderer.invoke('RemoveTruckMod', file, modfolder);
    },

    ImportTrailerMod: async (file, modfolder) => {
        await ipcRenderer.invoke('ImportTrailerMod', file, modfolder);
    },
    RemoveTrailerMod: async (file, modfolder) => {
        await ipcRenderer.invoke('RemoveTrailerMod', file, modfolder);
    },

    ImportAddonMod: async (file, modfolder, selectedHookup, nameless, hookupIndex) => {
        await ipcRenderer.invoke('ImportAddonMod', file, modfolder, selectedHookup, nameless, hookupIndex);
    },

    UninstallBusJobLogs: async (file, busJobLogItems) => {
        await ipcRenderer.invoke('UninstallBusJobLogs', file, busJobLogItems);
    },
    // Local Mod End

    // Truck Stealer start
    StealTruck: async (tmpid, file, accessoryColor, wheelColor, tireColor) => {
        await ipcRenderer.invoke('StealTruck', tmpid, file, accessoryColor, wheelColor, tireColor);
    },
    StealTrailer: async (tmpid, file, accessoryColor, wheelColor, tireColor) => {
        await ipcRenderer.invoke('StealTrailer', tmpid, file, accessoryColor, wheelColor, tireColor);
    },
    // Truck Stealer End

    // Internal Start

    generatejson: async (folder) => {
        await ipcRenderer.invoke('generatetransmissionsjson', folder);
    },

    Copy: async (text) => {
        await ipcRenderer.invoke('Copy', text);
    },

    // Internal End

    close: async () => {
        await ipcRenderer.invoke('close');
    },

    minimize: async () => {
        await ipcRenderer.invoke('minimize');
    },

    maximize: async () => {
        await ipcRenderer.invoke('maximize');
    },
    external: async (url) => {
        await ipcRenderer.invoke('external', url);
    },
    Uninstall: async () => {
        await ipcRenderer.invoke('Uninstall');
    },
    GetSettings: async () => {
        return await ipcRenderer.invoke('GetSettings');
    },
    SetSetting: async (key, value) => {
        return await ipcRenderer.invoke('SetSetting', key, value);
    },
    ClearSetting: async (key) => {
        return await ipcRenderer.invoke('ClearSetting', key);
    },
    ToggleRPC: async () => {
        await ipcRenderer.invoke('ToggleRPC');
    },
    ToggleQuickTeleport: async () => {
        await ipcRenderer.invoke('ToggleQuickTeleport');
    },
    ToggleNotifications: async () => {
        await ipcRenderer.invoke('ToggleNotifications');
    },
    Notification: async (title, body) => {
        await ipcRenderer.invoke('Notification', title, body);
    },
    EnableGameOverlay: async (JSONOverlayOptions) => {
        await ipcRenderer.invoke('EnableGameOverlay', JSONOverlayOptions);
    },
    
});