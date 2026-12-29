const { ipcMain, dialog, clipboard } = require('electron');
const fs = require('fs');
const path = require('path');
const decryptAndReadFile = require('../../middleware/decryptAndRead');
const { notificationSuccess, notificationWarning, notificationError } = require('../../middleware/notifications');
const {
  decodeScsFloat,
  decodeScsColor,
  hexToScsLinearTuple,
  decodeLicensePlate,
  indexSiiUnits,
  loadDatabases
} = require('../../alm/siiChainParser');

function readSaveAsync(file) {
  return new Promise((resolve, reject) => {
    decryptAndReadFile(file, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
}

function createBackup(file) {
  try {
    if (!file || !fs.existsSync(file)) return null;
    const bakDir = path.join(path.dirname(file), 'alm_backups');
    fs.mkdirSync(bakDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const bakPath = path.join(bakDir, `game_${stamp}.sii.bak`);
    fs.copyFileSync(file, bakPath);
    return bakPath;
  } catch (_) {
    return null;
  }
}

function generateNameless() {
  const s1 = Math.floor(Math.random() * 0x1000).toString(16).padStart(3, '0');
  const s2 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  const s3 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `_nameless.${s1}.${s2}.${s3}`;
}

// ============================================================================
// Dictionaries for Human-Readable Truck Part Registration (RU)
// ============================================================================

const TRUCK_BRAND_NAMES = {
  'daf.2021': 'DAF NGD (2021 / XG+)',
  'daf.xd': 'DAF XD',
  'daf.xf': 'DAF XF 105',
  'daf.xf_electric': 'DAF XF Electric',
  'daf.xf_euro6': 'DAF XF Euro 6',
  'iveco.hiway': 'Iveco Stralis Hi-Way',
  'iveco.stralis': 'Iveco Stralis',
  'iveco.sway': 'Iveco S-Way',
  'man.tgx': 'MAN TGX Euro 5',
  'man.tgx_2020': 'MAN TGX (2020)',
  'man.tgx_euro6': 'MAN TGX Euro 6',
  'mercedes.actros': 'Mercedes-Benz Actros MP3',
  'mercedes.actros2014': 'Mercedes-Benz New Actros (2014)',
  'renault.etech_t': 'Renault E-Tech T',
  'renault.magnum': 'Renault Magnum',
  'renault.premium': 'Renault Premium',
  'renault.t': 'Renault T',
  'scania.r': 'Scania R (2009)',
  'scania.r_2016': 'Scania R Next-Gen (2016)',
  'scania.streamline': 'Scania Streamline',
  'scania.s_2016': 'Scania S Next-Gen (2016)',
  'scania.s_2024e': 'Scania S BEV Electric',
  'volvo.fh16': 'Volvo FH16 Classic (2009)',
  'volvo.fh16_2012': 'Volvo FH16 (2012)',
  'volvo.fh_2021': 'Volvo FH5 (2021)',
  'volvo.fh_2024': 'Volvo FH6 Aero (2024)'
};

const TRUCK_CAT_RU = {
  'data': { ru: 'База шасси тягача (Data)', group: 'core' },
  'cabin': { ru: 'Кабина (Cabin)', group: 'core' },
  'chassis': { ru: 'Рама и Осевая формула (Chassis)', group: 'core' },
  'interior': { ru: 'Салон / Интерьер (Interior)', group: 'core' },
  'engine': { ru: 'Двигатель (Engine)', group: 'core' },
  'transmission': { ru: 'Коробка передач (Transmission)', group: 'core' },
  'sound': { ru: 'Звуковой пакет (Sound)', group: 'core' },
  'head_light': { ru: 'Головные фары (Headlights)', group: 'core' },
  'paint_job': { ru: 'Покраска / Скин (Paint Job)', group: 'paint' },
  'f_bumper': { ru: 'Передний бампер (f_bumper)', group: 'exterior' },
  'r_bumper': { ru: 'Задний бампер (r_bumper)', group: 'exterior' },
  'b_grill': { ru: 'Кенгурятник / Нижняя дуга (b_grill)', group: 'exterior' },
  'r_grill': { ru: 'Лайтбар на крышу (r_grill)', group: 'exterior' },
  'f_grill': { ru: 'Передняя дуга / Решётка (f_grill)', group: 'exterior' },
  'c_grill': { ru: 'Нижняя решётка (c_grill)', group: 'exterior' },
  'sunshld': { ru: 'Солнцезащитный козырёк (sunshld)', group: 'exterior' },
  'sideskirt': { ru: 'Боковые юбки (sideskirt)', group: 'exterior' },
  'exhaust_m': { ru: 'Выхлоп центральный (exhaust_m)', group: 'exterior' },
  'exhaust_l': { ru: 'Выхлоп левый (exhaust_l)', group: 'exterior' },
  'exhaust_r': { ru: 'Выхлоп правый (exhaust_r)', group: 'exterior' },
  'tank': { ru: 'Топливные баки (tank)', group: 'exterior' },
  'r_chs_cover': { ru: 'Накладка на раму (r_chs_cover)', group: 'exterior' },
  'f_intake_cab': { ru: 'Решётка капота верхняя (f_intake_cab)', group: 'exterior' },
  'f_intake_chs': { ru: 'Решётка капота нижняя (f_intake_chs)', group: 'exterior' },
  'f_inlay_cab': { ru: 'Вставка решётки (f_inlay_cab)', group: 'exterior' },
  'f_light_chs': { ru: 'Фары в бампере / ПТФ (f_light_chs)', group: 'exterior' },
  'f_light_mid': { ru: 'Доп. дальний свет (f_light_mid)', group: 'exterior' },
  'f_light_top': { ru: 'Верхние прожекторы (f_light_top)', group: 'exterior' },
  'r_light': { ru: 'Задние фонари (r_light)', group: 'exterior' },
  'f_logo': { ru: 'Передний логотип (f_logo)', group: 'exterior' },
  'badge': { ru: 'Шильдик мощности (badge)', group: 'exterior' },
  'f_badge': { ru: 'Передний бейдж (f_badge)', group: 'exterior' },
  's_badge': { ru: 'Боковой бейдж (s_badge)', group: 'exterior' },
  'mirror': { ru: 'Основные зеркала (mirror)', group: 'exterior' },
  'f_mirror': { ru: 'Фронтальное зеркало (f_mirror)', group: 'exterior' },
  's_mirror': { ru: 'Бордюрное зеркало (s_mirror)', group: 'exterior' },
  'f_fender': { ru: 'Передние крылья (f_fender)', group: 'exterior' },
  'r_fender': { ru: 'Задние крылья (r_fender)', group: 'exterior' },
  'r_fendr_top': { ru: 'Верх задних крыльев (r_fendr_top)', group: 'exterior' },
  'f_mudflap': { ru: 'Передние брызговики (f_mudflap)', group: 'exterior' },
  'r_mudflap': { ru: 'Задний брызговик (r_mudflap)', group: 'exterior' },
  'doorhndl': { ru: 'Дверные ручки (doorhndl)', group: 'exterior' },
  'doorstep': { ru: 'Подножки (doorstep)', group: 'exterior' },
  'beacon': { ru: 'Проблесковые маячки (beacon)', group: 'exterior' },
  'l_horn': { ru: 'Левый пневмосигнал (l_horn)', group: 'exterior' },
  'r_horn': { ru: 'Правый пневмосигнал (r_horn)', group: 'exterior' },
  'r_deflector': { ru: 'Спойлеры кабины (r_deflector)', group: 'exterior' },
  'steering_w': { ru: 'Рулевое колесо (steering_w)', group: 'interior' },
  'drv_plate': { ru: 'Табличка водителя / Лайтбокс (drv_plate)', group: 'interior' },
  'codrv_plate': { ru: 'Табличка напарника / Лайтбокс (codrv_plate)', group: 'interior' },
  'curtain_f': { ru: 'Шторки лобового стекла (curtain_f)', group: 'interior' },
  'frntglss_mid': { ru: 'Вымпел / Стекло центр (frntglss_mid)', group: 'interior' },
  'set_lglass': { ru: 'Аксессуар на стекле (set_lglass)', group: 'interior' },
  'intlight_bck': { ru: 'Подсветка задней стенки (intlight_bck)', group: 'interior' },
  'f_tire': { ru: 'Передняя шина (f_tire)', group: 'wheels' },
  'f_disc': { ru: 'Передний диск (f_disc)', group: 'wheels' },
  'f_hub': { ru: 'Передняя ступица (f_hub)', group: 'wheels' },
  'f_nuts': { ru: 'Передние гайки (f_nuts)', group: 'wheels' },
  'f_cover': { ru: 'Передний колпак (f_cover)', group: 'wheels' },
  'r_tire': { ru: 'Задняя шина (r_tire)', group: 'wheels' },
  'r_disc': { ru: 'Задний диск (r_disc)', group: 'wheels' },
  'r_hub': { ru: 'Задняя ступица (r_hub)', group: 'wheels' },
  'r_nuts': { ru: 'Задние гайки (r_nuts)', group: 'wheels' },
  'r_cover': { ru: 'Задний колпак (r_cover)', group: 'wheels' }
};

function cleanTokenName(rawName, fallbackFile) {
  if (!rawName) return fallbackFile.replace(/\.sii$/i, '').replace(/_/g, ' ');
  const cleaned = String(rawName)
    .replace(/@@([a-zA-Z0-9_]+)@@/g, (_, tok) => tok.replace(/_/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallbackFile.replace(/\.sii$/i, '');
}

let cachedPartsCatalog = null;

function loadTruckPartsCatalog() {
  if (cachedPartsCatalog) return cachedPartsCatalog;
  const appRoot = path.join(__dirname, '../..');
  const catalog = {};

  const mergePartsFile = (relPath, tag = '') => {
    const full = path.join(appRoot, relPath);
    if (!fs.existsSync(full)) return;
    const json = JSON.parse(fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, ''));
    for (const [truckKey, cats] of Object.entries(json)) {
      if (!catalog[truckKey]) {
        catalog[truckKey] = {
          brandLabel: TRUCK_BRAND_NAMES[truckKey] || truckKey,
          categories: {}
        };
      }
      for (const [catKey, items] of Object.entries(cats || {})) {
        if (!catalog[truckKey].categories[catKey]) {
          catalog[truckKey].categories[catKey] = {
            labelRu: TRUCK_CAT_RU[catKey]?.ru || `Аксессуар (${catKey})`,
            items: []
          };
        }
        const existingPaths = new Set(catalog[truckKey].categories[catKey].items.map(x => x.dataPath));
        for (const it of (items || [])) {
          const dp = `/def/vehicle/truck/${truckKey}/accessory/${catKey}/${it.file}`;
          if (existingPaths.has(dp)) continue;
          existingPaths.add(dp);
          catalog[truckKey].categories[catKey].items.push({
            file: it.file,
            name: `${cleanTokenName(it.name, it.file)}${tag ? ` [${tag}]` : ''}`,
            dataPath: dp,
            unitType: 'vehicle_addon_accessory'
          });
        }
      }
    }
  };

  mergePartsFile('main/json/parts.json', '');
  mergePartsFile('main/json/DutchParts.json', 'Dutch Style');

  // Merge Engines & Transmissions from Project: ALM JSONs
  const mergeCoreSystem = (relPath, catKey, unitType, labelRu) => {
    const full = path.join(appRoot, relPath);
    if (!fs.existsSync(full)) return;
    const json = JSON.parse(fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, ''));
    for (const [truckKey, list] of Object.entries(json)) {
      if (!catalog[truckKey]) {
        catalog[truckKey] = {
          brandLabel: TRUCK_BRAND_NAMES[truckKey] || truckKey,
          categories: {}
        };
      }
      catalog[truckKey].categories[catKey] = {
        labelRu,
        items: (list || []).map(x => ({
          file: path.posix.basename(x.path),
          name: x.name,
          dataPath: x.path,
          unitType
        }))
      };
    }
  };

  mergeCoreSystem('alm/data/ETS2-Engines.json', 'engine', 'vehicle_accessory', 'Двигатель (Engine)');
  mergeCoreSystem('alm/data/ETS2-Transmissions.json', 'transmission', 'vehicle_accessory', 'Коробка передач (КПП)');
  mergeCoreSystem('alm/data/ATS-Engines.json', 'engine', 'vehicle_accessory', 'Двигатель ATS (Engine)');
  mergeCoreSystem('alm/data/ATS-Transmissions.json', 'transmission', 'vehicle_accessory', 'Коробка передач ATS (КПП)');

  cachedPartsCatalog = catalog;
  return catalog;
}

function classifyTruckDataPath(dataPath) {
  const clean = String(dataPath || '').replace(/\\/g, '/');
  const fileName = path.posix.basename(clean, '.sii');
  const segs = clean.split('/').filter(Boolean);

  let truckKey = '';
  let brandLabel = 'Custom / Mod';
  let catKey = 'other';

  const tIdx = segs.findIndex(s => s === 'truck');
  if (tIdx !== -1 && segs[tIdx + 1]) {
    truckKey = segs[tIdx + 1];
    brandLabel = TRUCK_BRAND_NAMES[truckKey] || truckKey.replace(/[._]/g, ' ');
    const sub = segs[tIdx + 2] || '';
    if (sub === 'accessory' && segs[tIdx + 3]) {
      catKey = segs[tIdx + 3];
    } else if (sub.endsWith('.sii')) {
      catKey = path.posix.basename(sub, '.sii');
    } else {
      catKey = sub;
    }
  } else if (clean.includes('/f_wheel/') || clean.includes('/r_wheel/') || /\/(f|r)_(tire|disc|hub|nuts|cover)\//.test(clean)) {
    const m = clean.match(/\/((?:f|r)_(?:tire|disc|hub|nuts|cover))\//);
    catKey = m ? m[1] : 'f_tire';
    brandLabel = 'Колёсная база';
  }

  const catEntry = TRUCK_CAT_RU[catKey];
  return {
    truckKey,
    brandLabel,
    catKey,
    categoryRu: catEntry ? catEntry.ru : `Узел (${catKey})`,
    group: catEntry ? catEntry.group : 'exterior',
    partFile: `${fileName}.sii`,
    partName: fileName.replace(/_/g, ' ').replace(/\b([a-z])/g, c => c.toUpperCase())
  };
}

function decodeOwnedTrucksAndTarget(siiText, targetTruckId = null) {
  const index = indexSiiUnits(siiText);
  const dbs = loadDatabases();
  const players = index.byType.get('player') || [];
  const player = players[0] || null;

  const activeTruckId = player?.attrs.assigned_truck && player.attrs.assigned_truck !== 'null'
    ? player.attrs.assigned_truck
    : ((siiText.match(/\bvehicle\s*:\s*(_nameless\.\S+)/) || [])[1] || null);

  // Map garage city for each truck
  const garageByTruck = new Map();
  for (const g of (index.byType.get('garage') || [])) {
    const city = g.id.replace(/^garage\./, '');
    for (const vid of (g.arrays.vehicles || [])) {
      if (vid && vid !== 'null') garageByTruck.set(vid, city);
    }
  }

  // Local mod lookup from bus_job_log
  const localModMap = new Map();
  for (const t of ['accessory_hookup_int_data', 'accessory_hookup_data', 'accessory_hookup_int_ui_data', 'accessory_horn_hookup_data', 'flare_vehicle', 'flare_blink', 'animated_hookup']) {
    for (const u of (index.byType.get(t) || [])) {
      localModMap.set(u.id.toLowerCase(), u);
    }
  }

  let truckIds = [];
  if (player && Array.isArray(player.arrays.trucks) && player.arrays.trucks.length) {
    truckIds = player.arrays.trucks.filter(id => id && id !== 'null' && index.units.has(id));
  }
  if (activeTruckId && index.units.has(activeTruckId) && !truckIds.includes(activeTruckId)) {
    truckIds.unshift(activeTruckId);
  }
  if (truckIds.length === 0) {
    truckIds = (index.byType.get('vehicle') || []).map(v => v.id);
  }

  const ownedTrucks = truckIds.map((vid, idx) => {
    const v = index.units.get(vid);
    let brandLabel = 'Грузовик';
    let truckKey = '';
    for (const aid of (v?.arrays.accessories || [])) {
      const au = index.units.get(aid);
      const dp = au?.attrs.data_path || '';
      if (dp.includes('/data.sii') || dp.includes('/cabin/') || dp.includes('/chassis/')) {
        const info = classifyTruckDataPath(dp);
        if (info.truckKey) {
          truckKey = info.truckKey;
          brandLabel = info.brandLabel;
          if (dp.includes('/data.sii')) break;
        }
      }
    }
    const odo = parseInt(v?.attrs.odometer || '0', 10) || 0;
    const garageCity = garageByTruck.get(vid) || null;
    return {
      slotNumber: idx + 1,
      id: vid,
      truckKey,
      brandLabel,
      odometerKm: odo,
      garageCity,
      isActive: vid === activeTruckId,
      title: `${vid === activeTruckId ? '★ [АКТИВЕН] ' : ''}#${idx + 1} ${brandLabel} — ${odo.toLocaleString()} км${garageCity ? ` (${garageCity})` : ''}`
    };
  });

  if (ownedTrucks.length === 0) {
    return { ownedTrucks: [], selectedTruck: null };
  }

  const chosenSummary = (targetTruckId && ownedTrucks.find(t => t.id === targetTruckId))
    || ownedTrucks.find(t => t.isActive)
    || ownedTrucks[0];

  const vUnit = index.units.get(chosenSummary.id);
  const baseTruckKey = chosenSummary.truckKey;
  const accIds = vUnit.arrays.accessories || [];

  const parts = [];
  let cabinName = '—', chassisName = '—', interiorName = '—', engineName = '—', transName = '—';
  let primaryPaintHex = '#2563EB';
  let hybridPartsCount = 0;
  let localModSlotsCount = 0;

  for (let i = 0; i < accIds.length; i++) {
    const aid = accIds[i];
    const au = index.units.get(aid);
    if (!au) continue;

    const dataPath = au.attrs.data_path || '';
    const info = classifyTruckDataPath(dataPath);
    const isHybrid = Boolean(baseTruckKey && info.truckKey && info.truckKey !== baseTruckKey);
    if (isHybrid) hybridPartsCount++;

    if (info.catKey === 'cabin') cabinName = `${info.partName} (${info.brandLabel})`;
    if (info.catKey === 'chassis') chassisName = `${info.partName} (${info.brandLabel})`;
    if (info.catKey === 'interior') interiorName = `${info.partName} (${info.brandLabel})`;
    if (info.catKey === 'engine') engineName = `${info.partName} (${info.brandLabel})`;
    if (info.catKey === 'transmission') transName = `${info.partName} (${info.brandLabel})`;

    let colorObj = null;
    if (au.type === 'vehicle_paint_job_accessory') {
      colorObj = decodeScsColor(au.attrs.base_color) || decodeScsColor(au.attrs.paint_color);
      if (colorObj) primaryPaintHex = colorObj.hex;
    } else if (au.attrs.paint_color) {
      colorObj = decodeScsColor(au.attrs.paint_color);
    }

    const slotNames = au.arrays.slot_name || [];
    const slotHookups = au.arrays.slot_hookup || [];
    const slotLen = Math.max(slotNames.length, slotHookups.length);
    const slots = [];
    for (let s = 0; s < slotLen; s++) {
      const rawH = (slotHookups[s] || '').replace(/^"|"$/g, '').trim();
      if (!rawH || rawH === '0') continue;
      const cleanK = rawH.split(':')[0].trim().toLowerCase();
      const friendly = dbs.hookupsMap.get(cleanK) || null;
      const isLocal = localModMap.has(cleanK);
      if (isLocal) localModSlotsCount++;
      slots.push({
        index: s,
        slotName: slotNames[s] || `slot_${s}`,
        hookup: rawH,
        friendlyName: friendly,
        isLocalMod: isLocal
      });
    }

    parts.push({
      index: i,
      id: au.id,
      unitType: au.type,
      dataPath,
      truckKey: info.truckKey,
      donorBrand: info.brandLabel,
      isHybrid,
      catKey: info.catKey,
      categoryRu: info.categoryRu,
      group: slots.length > 0 ? 'hookups' : info.group,
      baseGroup: info.group,
      partFile: info.partFile,
      partName: info.partName,
      offset: au.attrs.offset !== undefined ? parseInt(au.attrs.offset, 10) : null,
      colorHex: colorObj ? colorObj.hex : null,
      slots,
      raw: au.fullText
    });
  }

  const plate = decodeLicensePlate(vUnit.attrs.license_plate || '');
  const fuelPct = Math.round(decodeScsFloat(vUnit.attrs.fuel_relative || '1') * 100);

  return {
    ownedTrucks,
    selectedTruck: {
      ...chosenSummary,
      plate,
      fuelPct,
      primaryPaintHex,
      summary: {
        cabinName,
        chassisName,
        interiorName,
        engineName,
        transName,
        totalParts: parts.length,
        hybridPartsCount,
        localModSlotsCount
      },
      parts
    }
  };
}

// ============================================================================
// IPC Handlers for Project: ALM — Прописка грузовиков
// ============================================================================

ipcMain.handle('ALM:GetTruckPartsCatalog', async () => {
  try {
    const catalog = loadTruckPartsCatalog();
    return { success: true, catalog };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:DecodeTruckRegistration', async (event, file, targetTruckId = null) => {
  try {
    if (!file || !fs.existsSync(file)) {
      throw new Error('Выберите профиль и сохранение.');
    }
    const siiText = await readSaveAsync(file);
    const result = decodeOwnedTrucksAndTarget(siiText, targetTruckId);
    return { success: true, ...result };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:SetAssignedTruck', async (event, file, targetTruckId) => {
  try {
    const data = await readSaveAsync(file);
    createBackup(file);
    const index = indexSiiUnits(data);
    const player = (index.byType.get('player') || [])[0];
    if (!player) throw new Error('Блок player не найден.');

    let updatedPlayer = player.fullText
      .replace(/\bassigned_truck\s*:\s*\S+/, `assigned_truck: ${targetTruckId}`)
      .replace(/\bmy_truck\s*:\s*\S+/, `my_truck: ${targetTruckId}`);

    const updated = data.replace(player.fullText, updatedPlayer);
    fs.writeFileSync(file, updated, 'utf8');
    notificationSuccess('Активный тягач переключён', `Выбран грузовик ${targetTruckId}`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка', err.message);
    return { success: false, error: err.message };
  }
});

// Register (Прописать) a part onto the truck — either replacing existing category or stacking (multi-propiska)
ipcMain.handle('ALM:RegisterTruckPart', async (event, payload) => {
  try {
    const {
      file,
      truckId,
      dataPath,
      unitType = 'vehicle_addon_accessory',
      hexColor = '#FFFFFF',
      mode = 'replace_category' // 'replace_category' | 'stack_add'
    } = payload;

    if (!file || !dataPath) throw new Error('Укажите сохранение и путь детали (data_path).');
    let data = await readSaveAsync(file);
    createBackup(file);
    const index = indexSiiUnits(data);
    const vUnit = index.units.get(truckId);
    if (!vUnit) throw new Error(`Грузовик ${truckId} не найден.`);

    const newInfo = classifyTruckDataPath(dataPath);
    const linearTuple = hexToScsLinearTuple(hexColor);

    // Check if an existing accessory of the same catKey exists when mode === 'replace_category'
    if (mode === 'replace_category' && newInfo.catKey && newInfo.catKey !== 'other') {
      for (const aid of (vUnit.arrays.accessories || [])) {
        const au = index.units.get(aid);
        if (!au) continue;
        const exInfo = classifyTruckDataPath(au.attrs.data_path || '');
        if (exInfo.catKey === newInfo.catKey) {
          let updatedBlock = au.fullText.replace(/data_path\s*:\s*"[^"]*"/, `data_path: "${dataPath}"`);
          if (hexColor && /paint_color\s*:/.test(updatedBlock)) {
            updatedBlock = updatedBlock.replace(/paint_color\s*:\s*\([^)]+\)/, `paint_color: ${linearTuple}`);
          }
          data = data.replace(au.fullText, updatedBlock);
          fs.writeFileSync(file, data, 'utf8');
          notificationSuccess('Прописка обновлена', `Заменён узел ${newInfo.categoryRu}`);
          return { success: true, replacedId: aid };
        }
      }
    }

    // Add new accessory block to truck
    const freshId = generateNameless();
    let newBlockLines = [];
    if (unitType === 'vehicle_accessory') {
      newBlockLines = [
        `vehicle_accessory : ${freshId} {`,
        ` wear: 0`,
        ` data_path: "${dataPath}"`,
        ` refund: 1500`,
        `}`
      ];
    } else {
      newBlockLines = [
        `vehicle_addon_accessory : ${freshId} {`,
        ` slot_name: 0`,
        ` slot_hookup: 0`,
        ` paint_color: ${linearTuple}`,
        ` wear: 0`,
        ` data_path: "${dataPath}"`,
        ` refund: 1000`,
        `}`
      ];
    }
    const newBlock = newBlockLines.join('\r\n');

    const curAccs = [...(vUnit.arrays.accessories || []), freshId];
    const accLines = [` accessories: ${curAccs.length}`];
    curAccs.forEach((id, idx) => accLines.push(` accessories[${idx}]: ${id}`));

    const updatedVehicle = vUnit.fullText.replace(
      /[ \t]*accessories:\s*\d+(?:\r?\n[ \t]*accessories\[\d+\]:\s*[^\r\n]+)*/,
      accLines.join('\r\n')
    );

    data = data.replace(vUnit.fullText, `${updatedVehicle}\r\n\r\n${newBlock}`);
    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess('Деталь прописана', `Добавлен блок ${newInfo.partName} (${newInfo.donorBrand || newInfo.brandLabel})`);
    return { success: true, addedId: freshId };
  } catch (err) {
    notificationError('Ошибка прописки', err.message);
    return { success: false, error: err.message };
  }
});

// Edit raw SII block of any truck accessory (or add custom raw SII block)
ipcMain.handle('ALM:SaveTruckAccessoryRaw', async (event, file, truckId, existingAccId, rawSiiBlock) => {
  try {
    let data = await readSaveAsync(file);
    createBackup(file);
    const index = indexSiiUnits(data);
    const vUnit = index.units.get(truckId);
    if (!vUnit) throw new Error('Грузовик не найден.');

    const trimmed = String(rawSiiBlock || '').trim();
    const hdr = trimmed.match(/^([a-zA-Z0-9_]+)\s*:\s*(_nameless\.[a-zA-Z0-9_.]+)\s*\{/);
    if (!hdr) throw new Error('Неверный формат SII блока аксессуара.');

    let block = trimmed;
    let newId = hdr[2];

    if (existingAccId && index.units.has(existingAccId)) {
      const oldU = index.units.get(existingAccId);
      if (newId !== existingAccId) {
        data = data.replace(vUnit.fullText, vUnit.fullText.split(existingAccId).join(newId));
      }
      data = data.replace(oldU.fullText, block);
    } else {
      if (index.units.has(newId)) {
        const fresh = generateNameless();
        block = block.split(newId).join(fresh);
        newId = fresh;
      }
      const curAccs = [...(vUnit.arrays.accessories || []), newId];
      const accLines = [` accessories: ${curAccs.length}`];
      curAccs.forEach((id, idx) => accLines.push(` accessories[${idx}]: ${id}`));
      const updatedVeh = vUnit.fullText.replace(
        /[ \t]*accessories:\s*\d+(?:\r?\n[ \t]*accessories\[\d+\]:\s*[^\r\n]+)*/,
        accLines.join('\r\n')
      );
      data = data.replace(vUnit.fullText, `${updatedVeh}\r\n\r\n${block}`);
    }

    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess('Прописка детали сохранена', `Обновлён блок ${newId}`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка сохранения', err.message);
    return { success: false, error: err.message };
  }
});

// Delete a part from truck registration cleanly
ipcMain.handle('ALM:DeleteTruckAccessory', async (event, file, truckId, accIdToDelete) => {
  try {
    let data = await readSaveAsync(file);
    createBackup(file);
    const index = indexSiiUnits(data);
    const vUnit = index.units.get(truckId);
    if (!vUnit) throw new Error('Грузовик не найден.');

    const remaining = (vUnit.arrays.accessories || []).filter(id => id !== accIdToDelete);
    const accLines = [` accessories: ${remaining.length}`];
    remaining.forEach((id, idx) => accLines.push(` accessories[${idx}]: ${id}`));

    const updatedVeh = vUnit.fullText.replace(
      /[ \t]*accessories:\s*\d+(?:\r?\n[ \t]*accessories\[\d+\]:\s*[^\r\n]+)*/,
      accLines.join('\r\n')
    );

    data = data.replace(vUnit.fullText, updatedVeh);
    const accU = index.units.get(accIdToDelete);
    if (accU) data = data.replace(accU.fullText, '');
    data = data.replace(/(\r?\n){3,}/g, '\r\n\r\n');

    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess('Деталь удалена', `Блок ${accIdToDelete} убран из прописки тягача`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка удаления', err.message);
    return { success: false, error: err.message };
  }
});

// Repaint whole truck (paint_job base_color) or a single accessory's paint_color
ipcMain.handle('ALM:RepaintTruckOrPart', async (event, file, truckId, targetAccIdOrAll, hexColor) => {
  try {
    let data = await readSaveAsync(file);
    createBackup(file);
    const index = indexSiiUnits(data);
    const vUnit = index.units.get(truckId);
    if (!vUnit) throw new Error('Грузовик не найден.');

    const linearTuple = hexToScsLinearTuple(hexColor);
    let count = 0;

    if (targetAccIdOrAll === 'all') {
      for (const aid of (vUnit.arrays.accessories || [])) {
        const au = index.units.get(aid);
        if (!au) continue;
        if (au.type === 'vehicle_paint_job_accessory') {
          const upd = /base_color\s*:/.test(au.fullText)
            ? au.fullText.replace(/base_color\s*:\s*\([^)]+\)/g, `base_color: ${linearTuple}`)
            : au.fullText.replace(/\{/, `{\r\n base_color: ${linearTuple}`);
          data = data.replace(au.fullText, upd);
          count++;
        }
      }
    } else {
      const au = index.units.get(targetAccIdOrAll);
      if (au) {
        let upd = au.fullText;
        if (au.type === 'vehicle_paint_job_accessory') {
          upd = /base_color\s*:/.test(upd)
            ? upd.replace(/base_color\s*:\s*\([^)]+\)/g, `base_color: ${linearTuple}`)
            : upd.replace(/\{/, `{\r\n base_color: ${linearTuple}`);
        } else {
          upd = /paint_color\s*:/.test(upd)
            ? upd.replace(/paint_color\s*:\s*\([^)]+\)/g, `paint_color: ${linearTuple}`)
            : upd.replace(/\{/, `{\r\n paint_color: ${linearTuple}`);
        }
        data = data.replace(au.fullText, upd);
        count++;
      }
    }

    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess('Цвет обновлён', `Покрашено блоков: ${count}`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка покраски', err.message);
    return { success: false, error: err.message };
  }
});

// Export Full Truck Registration SII (clipboard or .txt)
ipcMain.handle('ALM:ExportFullTruckSii', async (event, file, truckId, toFile = false) => {
  try {
    const data = await readSaveAsync(file);
    const index = indexSiiUnits(data);
    const vUnit = index.units.get(truckId);
    if (!vUnit) throw new Error('Грузовик не найден.');

    const blocks = [vUnit.fullText];
    for (const aid of (vUnit.arrays.accessories || [])) {
      const au = index.units.get(aid);
      if (au) blocks.push(au.fullText);
    }
    const content = blocks.join('\r\n\r\n');

    if (!toFile) {
      clipboard.writeText(content);
      notificationSuccess('Скопировано', 'Полная SII-прописка тягача скопирована в буфер обмена!');
      return { success: true };
    } else {
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'Сохранить полную прописку грузовика',
        defaultPath: `Truck-Registration-${truckId}.txt`,
        filters: [{ name: 'TXT / SII', extensions: ['txt', 'sii'] }]
      });
      if (canceled || !filePath) return { success: false, canceled: true };
      fs.writeFileSync(filePath, content, 'utf8');
      notificationSuccess('Файл сохранён', filePath);
      return { success: true, filePath };
    }
  } catch (err) {
    notificationError('Ошибка экспорта', err.message);
    return { success: false, error: err.message };
  }
});
