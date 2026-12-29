const { ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const decryptAndReadFile = require('../../middleware/decryptAndRead');
const { notificationSuccess, notificationError } = require('../../middleware/notifications');
const { indexSiiUnits, decodeTrailerChain } = require('../../alm/siiChainParser');

function getCustomCargoFile() {
  const dir = path.join(__dirname, '../../CustomCargoes');
  fs.mkdirSync(dir, { recursive: true });
  const fp = path.join(dir, 'custom_cargoes.json');
  if (!fs.existsSync(fp)) {
    fs.writeFileSync(fp, '[]', 'utf8');
  }
  return fp;
}

function loadCustomCargoesList() {
  try {
    const fp = getCustomCargoFile();
    const arr = JSON.parse(fs.readFileSync(fp, 'utf8').replace(/^\uFEFF/, ''));
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function saveCustomCargoesList(list) {
  fs.writeFileSync(getCustomCargoFile(), JSON.stringify(list, null, 2), 'utf8');
}

function loadStockCargoesList() {
  try {
    const fp = path.join(__dirname, './cargo.json');
    if (!fs.existsSync(fp)) return [];
    return JSON.parse(fs.readFileSync(fp, 'utf8').replace(/^\uFEFF/, ''));
  } catch (_) {
    return [];
  }
}

function nameless() {
  const r = (n) => Math.floor(Math.random() * 16 ** n).toString(16).padStart(n, '0');
  return `_nameless.${r(3)}.${r(4)}.${r(4)}`;
}

function readSave(file) {
  return new Promise((res, rej) => decryptAndReadFile(file, (e, d) => (e ? rej(e) : res(d))));
}

function backup(file) {
  try {
    if (!file || !fs.existsSync(file)) return;
    const dir = path.join(path.dirname(file), 'alm_backups');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(file, path.join(dir, `game_${new Date().toISOString().replace(/[:.]/g, '-')}.sii.bak`));
  } catch (_) {}
}

function inferCargoDataFromPath(dataPath) {
  const m = String(dataPath || '').match(/\/cargo\/([^/]+)\//);
  return m ? `cargo.${m[1]}` : 'cargo.custom';
}

function buildCargoSiiBlock(cargoEntry, blockId, unitsCountOverride = null) {
  const count = Math.max(1, parseInt(unitsCountOverride || cargoEntry.models_count || cargoEntry.units_to_visualize || 1, 10) || 1);
  const dataPath = cargoEntry.data_path;
  const cargoData = cargoEntry.cargo_data || (cargoEntry.cargo_folder ? `cargo.${cargoEntry.cargo_folder}` : inferCargoDataFromPath(dataPath));
  const loadingMethod = cargoEntry.loading_method || 'area';
  const lashingMethod = cargoEntry.lashing_method || 'none';
  const lashingGear = cargoEntry.lashing_gear_type || 'none';
  const dims = cargoEntry.dimensions || '(&3c23d70a, &3c23d70a, &3c23d70a)';

  return [
    `vehicle_cargo_accessory : ${blockId} {`,
    ` cargo_data: ${cargoData}`,
    ` model_seed: 0`,
    ` loading_method: ${loadingMethod}`,
    ` lashing_method: ${lashingMethod}`,
    ` lashing_gear_type: ${lashingGear}`,
    ` lashing_hook_angle_constraints: (90, 90, 90)`,
    ` units_to_visualize: ${count}`,
    ` models_count: ${count}`,
    ` model_dimensions: ${dims}`,
    ` data_path: "${dataPath}"`,
    ` refund: 0`,
    `}`
  ].join('\r\n');
}

function extractCargoesFromText(rawText, defaultLabel = 'Свой груз') {
  const txt = String(rawText || '').replace(/^\uFEFF/, '');
  const index = indexSiiUnits(txt);
  const cargoUnits = index.byType.get('vehicle_cargo_accessory') || [];
  const extracted = [];

  if (cargoUnits.length > 0) {
    cargoUnits.forEach((u, idx) => {
      const dp = u.attrs.data_path || '';
      if (!dp) return;
      const folder = (dp.match(/\/cargo\/([^/]+)\//) || [])[1] || 'custom';
      const fileSlug = path.posix.basename(dp, '.sii');
      const label = cargoUnits.length > 1
        ? `${defaultLabel} #${idx + 1} (${folder})`
        : `${defaultLabel} (${folder} / ${fileSlug})`;

      extracted.push({
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        isCustom: true,
        name: label,
        data_path: dp,
        cargo_data: u.attrs.cargo_data || `cargo.${folder}`,
        cargo_folder: folder,
        loading_method: u.attrs.loading_method || 'custom',
        lashing_method: u.attrs.lashing_method || 'none',
        lashing_gear_type: u.attrs.lashing_gear_type || 'none',
        dimensions: u.attrs.model_dimensions || '(&3c23d70a, &3c23d70a, &3c23d70a)',
        units_to_visualize: parseInt(u.attrs.units_to_visualize || '1', 10) || 1,
        models_count: parseInt(u.attrs.models_count || '1', 10) || 1,
        mass: 0
      });
    });
  } else {
    // Fallback: look for any "/def/vehicle/cargo/...sii" path inside a plain .txt snippet
    const pathMatches = [...txt.matchAll(/(\/def\/vehicle\/cargo\/[^\s"']+\.sii)/g)];
    pathMatches.forEach((pm, idx) => {
      const dp = pm[1];
      const folder = (dp.match(/\/cargo\/([^/]+)\//) || [])[1] || 'custom';
      extracted.push({
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        isCustom: true,
        name: pathMatches.length > 1 ? `${defaultLabel} #${idx + 1} (${folder})` : `${defaultLabel} (${folder})`,
        data_path: dp,
        cargo_data: `cargo.${folder}`,
        cargo_folder: folder,
        loading_method: 'area',
        lashing_method: 'top_over',
        lashing_gear_type: 'strap',
        dimensions: '(2.40, 2.50, 3.00)',
        units_to_visualize: 1,
        models_count: 1,
        mass: 0
      });
    });
  }

  if (extracted.length === 0) {
    throw new Error('В тексте не найдено блоков vehicle_cargo_accessory или путей /def/vehicle/cargo/...sii');
  }
  return extracted;
}

// 1. List both Custom Cargoes + Stock SCS Cargo catalog
ipcMain.handle('ALM:GetCargoCatalog', async () => {
  const custom = loadCustomCargoesList();
  const stock = loadStockCargoesList().map((c, idx) => ({
    ...c,
    id: `stock_${idx}`,
    isCustom: false,
    cargo_data: c.cargo_folder ? `cargo.${c.cargo_folder}` : inferCargoDataFromPath(c.data_path)
  }));
  return {
    success: true,
    customCargoes: custom,
    stockCargoes: stock
  };
});

// 2. Save / Create a new Custom Cargo (either from form fields or raw SII text)
ipcMain.handle('ALM:SaveCustomCargo', async (event, payload) => {
  try {
    const list = loadCustomCargoesList();
    let newEntries = [];

    if (payload.rawText && payload.rawText.trim()) {
      newEntries = extractCargoesFromText(payload.rawText, payload.name || 'Мой груз');
      if (payload.name && newEntries.length === 1) {
        newEntries[0].name = payload.name.trim();
      }
      if (payload.mass !== undefined) {
        newEntries.forEach(e => e.mass = Math.max(0, Number(payload.mass) || 0));
      }
    } else {
      const dp = String(payload.data_path || '').trim();
      if (!dp) throw new Error('Укажите путь data_path груза (например /def/vehicle/cargo/...).');
      const folder = (dp.match(/\/cargo\/([^/]+)\//) || [])[1] || 'custom';
      const count = Math.max(1, parseInt(payload.models_count || '1', 10) || 1);
      newEntries.push({
        id: payload.id || `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        isCustom: true,
        name: String(payload.name || `Свой груз (${folder})`).trim(),
        data_path: dp,
        cargo_data: String(payload.cargo_data || `cargo.${folder}`).trim(),
        cargo_folder: folder,
        loading_method: payload.loading_method || 'area',
        lashing_method: payload.lashing_method || 'none',
        lashing_gear_type: payload.lashing_gear_type || 'none',
        dimensions: String(payload.dimensions || '(&3c23d70a, &3c23d70a, &3c23d70a)').trim(),
        units_to_visualize: count,
        models_count: count,
        mass: Math.max(0, Number(payload.mass) || 0)
      });
    }

    for (const entry of newEntries) {
      const exIdx = list.findIndex(x => x.id === entry.id);
      if (exIdx !== -1) list[exIdx] = entry;
      else list.unshift(entry);
    }

    saveCustomCargoesList(list);
    notificationSuccess('Свой груз сохранён', `Добавлено в библиотеку: ${newEntries.map(e => e.name).join(', ')}`);
    return { success: true, added: newEntries, customCargoes: list };
  } catch (err) {
    notificationError('Ошибка сохранения груза', err.message);
    return { success: false, error: err.message };
  }
});

// 3. Import Custom Cargoes from .TXT / .SII files
ipcMain.handle('ALM:ImportCustomCargoFiles', async () => {
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Выберите .TXT / .SII файлы с грузами (или прицепами, из которых нужно вытащить груз)',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'TXT / SII', extensions: ['txt', 'sii'] }]
    });
    if (canceled || !filePaths.length) return { success: false, canceled: true };

    const list = loadCustomCargoesList();
    const added = [];
    const errors = [];

    for (const fp of filePaths) {
      try {
        let raw = fs.readFileSync(fp, 'utf8').replace(/^\uFEFF/, '');
        if (!/vehicle_cargo_accessory|\/def\/vehicle\/cargo\//.test(raw)) {
          try { raw = await readSave(fp); } catch (_) {}
        }
        const items = extractCargoesFromText(raw, path.basename(fp, path.extname(fp)));
        for (const it of items) {
          list.unshift(it);
          added.push(it);
        }
      } catch (e) {
        errors.push(`${path.basename(fp)}: ${e.message}`);
      }
    }

    saveCustomCargoesList(list);
    if (added.length) notificationSuccess('Грузы загружены из TXT', `Добавлено грузов: ${added.length}`);
    if (errors.length) notificationError('Ошибки в некоторых файлах', errors.join('\n'));
    return { success: added.length > 0, added, customCargoes: list };
  } catch (err) {
    notificationError('Ошибка импорта груза', err.message);
    return { success: false, error: err.message };
  }
});

// 4. Delete Custom Cargo from Library
ipcMain.handle('ALM:DeleteCustomCargo', async (event, cargoId) => {
  const list = loadCustomCargoesList().filter(x => x.id !== cargoId);
  saveCustomCargoesList(list);
  return { success: true, customCargoes: list };
});

// 5. Apply Cargo (Custom or Stock) to Trailer #1, #2, #3, or ALL Trailers in the Chain!
ipcMain.handle('ALM:ApplyCargoToTrailers', async (event, payload) => {
  try {
    const {
      file,
      targetRootId = null,
      targetSlot = 'all', // 'all' | '1' | '2' | '3' | '_nameless...'
      cargoEntry,
      unitsCount = 1,
      cargoMassKg = 0
    } = payload;

    if (!file || !fs.existsSync(file)) throw new Error('Сначала выберите сохранение.');
    if (!cargoEntry || !cargoEntry.data_path) throw new Error('Выберите груз для установки.');

    let data = await readSave(file);
    backup(file);

    let index = indexSiiUnits(data);
    const decoded = decodeTrailerChain(data, targetRootId);
    if (!decoded.selectedChain) throw new Error('В сохранении нет прицепов.');

    const chainUnits = decoded.units;
    let targetUnitIds = [];

    if (targetSlot === 'all') {
      // Skip converter dollies so cargo isn't floating on a dolly fifth-wheel!
      targetUnitIds = chainUnits.filter(u => !u.isDolly).map(u => u.id);
      if (targetUnitIds.length === 0) targetUnitIds = [chainUnits[0].id];
    } else if (['1', '2', '3'].includes(String(targetSlot))) {
      const idx = parseInt(targetSlot, 10) - 1;
      if (!chainUnits[idx]) throw new Error(`Прицеп №${targetSlot} отсутствует в выбранной сцепке.`);
      targetUnitIds = [chainUnits[idx].id];
    } else {
      targetUnitIds = [targetSlot];
    }

    let appliedCount = 0;
    const massVal = Math.max(0, Number(cargoMassKg) || 0);

    for (const uid of targetUnitIds) {
      index = indexSiiUnits(data);
      const tUnit = index.units.get(uid);
      if (!tUnit) continue;

      // Remove any old vehicle_cargo_accessory on this trailer unit first
      const curAccIds = tUnit.arrays.accessories || [];
      const oldCargoIds = [];
      for (const aid of curAccIds) {
        const au = index.units.get(aid);
        if (au && au.type === 'vehicle_cargo_accessory') {
          oldCargoIds.push(aid);
          data = data.replace(au.fullText, '');
        }
      }

      const newCargoId = nameless();
      const newCargoBlock = buildCargoSiiBlock(cargoEntry, newCargoId, unitsCount);
      const keptAccIds = curAccIds.filter(id => !oldCargoIds.includes(id));
      keptAccIds.push(newCargoId);

      const accLines = [` accessories: ${keptAccIds.length}`];
      keptAccIds.forEach((aid, i) => accLines.push(` accessories[${i}]: ${aid}`));

      index = indexSiiUnits(data);
      const freshTUnit = index.units.get(uid);
      let updatedTrailerHeader = freshTUnit.fullText
        .replace(/[ \t]*accessories:\s*\d+(?:\r?\n[ \t]*accessories\[\d+\]:\s*[^\r\n]+)*/, accLines.join('\r\n'))
        .replace(/cargo_mass\s*:\s*[^\r\n]+/, `cargo_mass: ${massVal}`)
        .replace(/cargo_damage\s*:\s*[^\r\n]+/, 'cargo_damage: 0');

      data = data.replace(freshTUnit.fullText, `${updatedTrailerHeader}\r\n\r\n${newCargoBlock}`);
      appliedCount++;
    }

    data = data.replace(/(\r?\n){3,}/g, '\r\n\r\n');
    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess('Груз установлен', `"${cargoEntry.name}" погружен на ${appliedCount} прицеп(а)`);
    return { success: true, appliedCount };
  } catch (err) {
    notificationError('Ошибка погрузки', err.message);
    return { success: false, error: err.message };
  }
});

// 6. Remove Cargo from Trailer #1, #2, #3, or ALL Trailers
ipcMain.handle('ALM:RemoveCargoFromTrailers', async (event, file, targetRootId = null, targetSlot = 'all') => {
  try {
    if (!file || !fs.existsSync(file)) throw new Error('Выберите сохранение.');
    let data = await readSave(file);
    backup(file);

    let index = indexSiiUnits(data);
    const decoded = decodeTrailerChain(data, targetRootId);
    if (!decoded.selectedChain) throw new Error('Прицепы не найдены.');

    const chainIds = decoded.selectedChain.chainIds;
    const targetIds = targetSlot === 'all'
      ? chainIds
      : (['1', '2', '3'].includes(String(targetSlot)) ? [chainIds[parseInt(targetSlot, 10) - 1]].filter(Boolean) : [targetSlot]);

    let removedBlocks = 0;
    for (const uid of targetIds) {
      index = indexSiiUnits(data);
      const tUnit = index.units.get(uid);
      if (!tUnit) continue;

      const curAccs = tUnit.arrays.accessories || [];
      const toRemove = [];
      for (const aid of curAccs) {
        const au = index.units.get(aid);
        if (au && au.type === 'vehicle_cargo_accessory') {
          toRemove.push(aid);
          data = data.replace(au.fullText, '');
          removedBlocks++;
        }
      }
      if (toRemove.length > 0) {
        const remaining = curAccs.filter(id => !toRemove.includes(id));
        const accLines = [` accessories: ${remaining.length}`];
        remaining.forEach((aid, i) => accLines.push(` accessories[${i}]: ${aid}`));

        index = indexSiiUnits(data);
        const freshT = index.units.get(uid);
        const updT = freshT.fullText
          .replace(/[ \t]*accessories:\s*\d+(?:\r?\n[ \t]*accessories\[\d+\]:\s*[^\r\n]+)*/, accLines.join('\r\n'))
          .replace(/cargo_mass\s*:\s*[^\r\n]+/, 'cargo_mass: 0');
        data = data.replace(freshT.fullText, updT);
      }
    }

    data = data.replace(/(\r?\n){3,}/g, '\r\n\r\n');
    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess('Груз снят', `Удалено блоков груза: ${removedBlocks}`);
    return { success: true, removedBlocks };
  } catch (err) {
    notificationError('Ошибка удаления груза', err.message);
    return { success: false, error: err.message };
  }
});

module.exports = { loadCustomCargoesList, buildCargoSiiBlock };
