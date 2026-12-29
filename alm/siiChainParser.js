const fs = require('fs');
const path = require('path');

// ============================================================================
// IEEE-754 & SCS Color Utilities
// ============================================================================

function decodeScsFloat(rawVal) {
  if (rawVal === null || rawVal === undefined) return 0;
  const s = String(rawVal).trim().replace(/^&amp;/i, '&');
  if (s.startsWith('&')) {
    const hex = s.slice(1).trim();
    if (/^[0-9a-fA-F]{8}$/.test(hex)) {
      const buf = Buffer.alloc(4);
      buf.writeUInt32BE(parseInt(hex, 16), 0);
      return buf.readFloatBE(0);
    }
  }
  const num = parseFloat(s);
  return Number.isFinite(num) ? num : 0;
}

function encodeScsFloat(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n === 0) return '0';
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(4);
}

function linearToSrgbByte(c) {
  const clamped = Math.max(0, Math.min(1, c));
  const srgb = clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(srgb * 255)));
}

function srgbByteToLinear(byteVal) {
  const c = Math.max(0, Math.min(255, byteVal)) / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function decodeScsColor(tupleStr) {
  if (!tupleStr) return null;
  const m = String(tupleStr).match(/\(\s*([^,]+)\s*,\s*([^,]+)\s*,\s*([^)]+)\s*\)/);
  if (!m) return null;
  const rLin = decodeScsFloat(m[1]);
  const gLin = decodeScsFloat(m[2]);
  const bLin = decodeScsFloat(m[3]);
  const r = linearToSrgbByte(rLin);
  const g = linearToSrgbByte(gLin);
  const b = linearToSrgbByte(bLin);
  return {
    raw: tupleStr.trim(),
    linear: [Number(rLin.toFixed(4)), Number(gLin.toFixed(4)), Number(bLin.toFixed(4))],
    srgb: [r, g, b],
    hex: rgbToHex(r, g, b)
  };
}

function hexToScsLinearTuple(hexStr) {
  const clean = String(hexStr || '#FFFFFF').replace('#', '').trim();
  if (clean.length !== 6) return '(1.0000, 1.0000, 1.0000)';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `(${srgbByteToLinear(r).toFixed(4)}, ${srgbByteToLinear(g).toFixed(4)}, ${srgbByteToLinear(b).toFixed(4)})`;
}

// ============================================================================
// Dictionaries for Human-Readable Decoding (RU + EN)
// ============================================================================

const BRAND_DICT = {
  'scs': 'SCS Software',
  'krone': 'Krone',
  'schmitz': 'Schmitz Cargobull',
  'kogel': 'Kögel',
  'weilton': 'Wielton',
  'wielton': 'Wielton',
  'schwarzmuller': 'Schwarzmüller',
  'swm': 'Schwarzmüller',
  'tirsan': 'Tırsan',
  'feldbinder': 'Feldbinder',
  'kassbohrer': 'Kässbohrer'
};

const BODY_TYPE_DICT = {
  'dryvan': { ru: 'Сухогрузный фургон (Dry Van)', en: 'Dry Van' },
  'curtainside': { ru: 'Шторный полуприцеп (Curtainsider)', en: 'Curtainsider' },
  'curtain': { ru: 'Шторный полуприцеп (Curtainsider)', en: 'Curtainsider' },
  'reefer': { ru: 'Рефрижератор (Reefer)', en: 'Reefer' },
  'insulated': { ru: 'Изотермический фургон (Insulated)', en: 'Insulated' },
  'container': { ru: 'Контейнеровоз (Container Carrier)', en: 'Container Carrier' },
  'flatbed': { ru: 'Бортовой / Платформа (Flatbed)', en: 'Flatbed' },
  'lowbed': { ru: 'Низкорамный трал (Lowbed)', en: 'Lowbed' },
  'lowloader': { ru: 'Тяжеловозный трал (Lowloader)', en: 'Lowloader' },
  'dumper': { ru: 'Самосвал (Dumper / Tipper)', en: 'Dumper' },
  'silo': { ru: 'Силос / Цементовоз (Silo)', en: 'Silo' },
  'foodtank': { ru: 'Пищевая цистерна (Food Tanker)', en: 'Food Tanker' },
  'fueltank': { ru: 'Топливная цистерна (Fuel Tanker)', en: 'Fuel Tanker' },
  'chemtank': { ru: 'Химическая цистерна (Chemical Tanker)', en: 'Chemical Tanker' },
  'gastank': { ru: 'Газовоз (Gas Tanker)', en: 'Gas Tanker' },
  'log': { ru: 'Лесовоз (Logger)', en: 'Log Trailer' },
  'livestock': { ru: 'Скотовоз (Livestock)', en: 'Livestock' },
  'glass': { ru: 'Стекловоз (Glass Inloader)', en: 'Glass Transporter' },
  'panel': { ru: 'Панелевоз (Panel Transporter)', en: 'Panel Transporter' },
  'movingfloor': { ru: 'Подвижный пол (Moving Floor)', en: 'Moving Floor' },
  'dolly': { ru: 'Подкатная тележка (Converter Dolly)', en: 'Converter Dolly' }
};

const CHAIN_TYPE_DICT = {
  'single': { ru: 'Одиночный (Single)', en: 'Single' },
  'double': { ru: 'Двойной автопоезд (Double)', en: 'Double' },
  'b_double': { ru: 'B-Double (Двухзвенный на седле)', en: 'B-Double' },
  'bdouble': { ru: 'B-Double (Двухзвенный на седле)', en: 'B-Double' },
  'triple': { ru: 'Тройной автопоезд (Triple — 3 прицепа)', en: 'Triple (3 Trailers)' },
  'hct': { ru: 'HCT / Double HTC (Полуприцеп + Dolly + Полуприцеп — 3 звена)', en: 'HCT (3 Units with Dolly)' }
};

const ADDON_CATEGORY_DICT = {
  'r_bumper': { ru: 'Задний бампер', en: 'Rear Bumper' },
  'r_lights': { ru: 'Задние фонари', en: 'Rear Lights' },
  'r_mudflap': { ru: 'Задний брызговик', en: 'Rear Mudflap' },
  'mudflaps': { ru: 'Брызговики крыльев', en: 'Mudflaps' },
  'markers': { ru: 'Габаритные огни / Маркеры', en: 'Marker Lights' },
  'chs_f_l': { ru: 'Боковой обвес / Ящик (Передний левый)', en: 'Chassis Front-Left Side' },
  'chs_f_r': { ru: 'Боковой обвес / Ящик (Передний правый)', en: 'Chassis Front-Right Side' },
  'chs_m_l': { ru: 'Боковой обвес / Ящик (Средний левый)', en: 'Chassis Mid-Left Side' },
  'chs_m_r': { ru: 'Боковой обвес / Ящик (Средний правый)', en: 'Chassis Mid-Right Side' },
  'chs_r_l': { ru: 'Боковой обвес / Паллетник (Задний левый)', en: 'Chassis Rear-Left Side' },
  'chs_r_r': { ru: 'Боковой обвес / Запаска (Задний правый)', en: 'Chassis Rear-Right Side' },
  'f_body': { ru: 'Передняя стенка / Холодильная установка', en: 'Front Body / Cooler Unit' },
  'r_body': { ru: 'Задние ворота / Задняя стенка', en: 'Rear Doors / Body' },
  'l_body': { ru: 'Левая боковина кузова', en: 'Left Body Accessory' },
  'body_l': { ru: 'Левый борт / Таблички', en: 'Left Body Plate' },
  'body_r': { ru: 'Правый борт / Таблички', en: 'Right Body Plate' },
  'f_fender': { ru: 'Передние крылья', en: 'Front Fenders' },
  'r_fender': { ru: 'Задние крылья осей', en: 'Rear Axle Fenders' },
  'r_tire': { ru: 'Шина прицепа', en: 'Trailer Tire' },
  'r_disc': { ru: 'Колёсный диск', en: 'Wheel Rim / Disc' },
  'r_hub': { ru: 'Ступица колеса', en: 'Wheel Hub' },
  'r_nuts': { ru: 'Колёсные гайки', en: 'Wheel Nuts' },
  'r_cover': { ru: 'Колпак ступицы', en: 'Wheel Cover' },
  'custom_lp': { ru: 'Номерная рамка / Табличка', en: 'Custom Plate' },
  'warning': { ru: 'Предупреждающие знаки / Маячки', en: 'Warning Signs / Beacons' },
  'beacon': { ru: 'Проблесковый маячок', en: 'Beacon' }
};

// ============================================================================
// SII Block Indexer
// ============================================================================

function parseUnitAttributes(body) {
  const attrs = {};
  const arrays = {};
  const lines = body.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).trim();
    let valPart = line.slice(colonIdx + 1).trim();
    if (valPart.startsWith('"') && valPart.endsWith('"') && valPart.length >= 2) {
      valPart = valPart.slice(1, -1);
    }
    const arrMatch = keyPart.match(/^([a-zA-Z0-9_]+)\[(\d*)\]$/);
    if (arrMatch) {
      const arrName = arrMatch[1];
      if (!arrays[arrName]) arrays[arrName] = [];
      if (arrMatch[2] !== '') {
        arrays[arrName][parseInt(arrMatch[2], 10)] = valPart;
      } else {
        arrays[arrName].push(valPart);
      }
    } else {
      attrs[keyPart] = valPart;
    }
  }
  for (const k of Object.keys(arrays)) {
    arrays[k] = arrays[k].filter(v => v !== undefined);
  }
  return { attrs, arrays };
}

function indexSiiUnits(siiText) {
  const units = new Map();
  const ordered = [];
  const byType = new Map();

  // Match top-level SII blocks: type : id { ... }
  const blockRegex = /(?:^|\n)[ \t]*([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*([a-zA-Z0-9_.-]+)\s*\{([\s\S]*?)\n[ \t]*\}/g;
  let m;
  while ((m = blockRegex.exec(siiText)) !== null) {
    const type = m[1];
    const id = m[2];
    const body = m[3];
    const fullText = m[0].replace(/^\r?\n/, '');
    const startOffset = m.index + (m[0].startsWith('\n') || m[0].startsWith('\r') ? 1 : 0);
    const { attrs, arrays } = parseUnitAttributes(body);
    const unit = {
      type,
      id,
      body,
      fullText,
      startOffset,
      endOffset: m.index + m[0].length,
      attrs,
      arrays
    };
    units.set(id, unit);
    ordered.push(unit);
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type).push(unit);
  }

  // Fallback for single-line braces if any (e.g. flare_vehicle : xxx { model: "..." })
  const inlineRegex = /(?:^|\n)[ \t]*([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*([a-zA-Z0-9_.-]+)\s*\{([^\n}]*)\}/g;
  while ((m = inlineRegex.exec(siiText)) !== null) {
    const id = m[2];
    if (units.has(id)) continue;
    const type = m[1];
    const body = m[3];
    const fullText = m[0].replace(/^\r?\n/, '');
    const { attrs, arrays } = parseUnitAttributes(body);
    const unit = { type, id, body, fullText, attrs, arrays };
    units.set(id, unit);
    ordered.push(unit);
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type).push(unit);
  }

  return { units, ordered, byType };
}

// ============================================================================
// Databases Loader (Project-ALM + NTS)
// ============================================================================

let cachedDatabases = null;

function loadDatabases() {
  const appRoot = path.join(__dirname, '..');
  if (!cachedDatabases) {
    const hookupsMap = new Map();
    const cargoMap = new Map();
    let trailersConfig = {};

    try {
      const hookupsPath = path.join(appRoot, 'alm', 'data', 'ETS2-hookups.json');
      if (fs.existsSync(hookupsPath)) {
        const list = JSON.parse(fs.readFileSync(hookupsPath, 'utf8').replace(/^\uFEFF/, ''));
        for (const item of list) {
          if (item.addon_hookup) {
            hookupsMap.set(item.addon_hookup.toLowerCase(), item.userFriendlyName);
          }
        }
      }
    } catch (e) {
      console.warn('Could not load ETS2-hookups.json:', e.message);
    }

    try {
      const cargoPath = path.join(appRoot, 'routes', 'saveEdits', 'cargo.json');
      if (fs.existsSync(cargoPath)) {
        const list = JSON.parse(fs.readFileSync(cargoPath, 'utf8').replace(/^\uFEFF/, ''));
        for (const item of list) {
          if (item.data_path) {
            cargoMap.set(item.data_path, item);
          }
        }
      }
    } catch (e) {
      console.warn('Could not load cargo.json:', e.message);
    }

    try {
      const trailersPath = path.join(appRoot, 'main', 'json', 'trailers.json');
      if (fs.existsSync(trailersPath)) {
        trailersConfig = JSON.parse(fs.readFileSync(trailersPath, 'utf8').replace(/^\uFEFF/, ''));
      }
    } catch (e) {
      console.warn('Could not load trailers.json:', e.message);
    }

    cachedDatabases = { hookupsMap, cargoMap, trailersConfig };
  }

  // Always overlay user's CustomCargoes/custom_cargoes.json so newly added custom cargoes show their custom names in 3-Trailer Decoder
  try {
    const customCargoPath = path.join(appRoot, 'CustomCargoes', 'custom_cargoes.json');
    if (fs.existsSync(customCargoPath)) {
      const customList = JSON.parse(fs.readFileSync(customCargoPath, 'utf8').replace(/^\uFEFF/, ''));
      if (Array.isArray(customList)) {
        for (const item of customList) {
          if (item && item.data_path) {
            cachedDatabases.cargoMap.set(item.data_path, item);
          }
        }
      }
    }
  } catch (_) {}

  return cachedDatabases;
}

// ============================================================================
// License Plate & DataPath Decoders
// ============================================================================

function decodeLicensePlate(rawPlate) {
  if (!rawPlate) {
    return { raw: '', text: '—', country: '', isCustomStyled: false, bgHex: '#F4F6F9', fgHex: '#111827' };
  }
  const str = String(rawPlate).replace(/^"|"$/g, '');
  const pipeIdx = str.lastIndexOf('|');
  const contentPart = pipeIdx !== -1 ? str.slice(0, pipeIdx) : str;
  const country = pipeIdx !== -1 ? str.slice(pipeIdx + 1).trim() : '';
  const isCustomStyled = /<(color|img|font|align|margin)/i.test(contentPart);

  // Extract SCS ABGR color tags: <color value=FFBBGGRR>
  const colorMatches = [...contentPart.matchAll(/<color\s+value=([0-9a-fA-F]{6,8})>/gi)];
  let bgHex = '#FFFFFF';
  let fgHex = '#111827';
  const abgrToHex = (abgr) => {
    const c = abgr.length === 8 ? abgr.slice(2) : abgr;
    // Note: SCS markup uses AABBGGRR (little-endian BGR)
    const b = c.slice(0, 2);
    const g = c.slice(2, 4);
    const r = c.slice(4, 6);
    return `#${r}${g}${b}`.toUpperCase();
  };
  if (colorMatches.length >= 2) {
    bgHex = abgrToHex(colorMatches[0][1]);
    fgHex = abgrToHex(colorMatches[colorMatches.length - 1][1]);
  } else if (colorMatches.length === 1) {
    fgHex = abgrToHex(colorMatches[0][1]);
  }

  const cleanText = contentPart.replace(/<[^>]+>/g, '').trim() || '(Пустой номер)';
  return {
    raw: str,
    text: cleanText,
    country: country.toUpperCase(),
    isCustomStyled,
    bgHex,
    fgHex
  };
}

function classifyDataPath(dataPath) {
  if (!dataPath) {
    return {
      brandKey: 'unknown',
      brandLabel: 'Unknown',
      series: '',
      categoryKey: 'other',
      categoryRu: 'Прочее',
      categoryEn: 'Other',
      partFile: '',
      partName: 'Unknown'
    };
  }

  const clean = dataPath.replace(/\\/g, '/');
  const fileName = path.posix.basename(clean, '.sii');
  const segments = clean.split('/').filter(Boolean);

  // Example: /def/vehicle/trailer_owned/krone.coolliner/accessory/r_bumper/bumper_01.sii
  // Example: /def/vehicle/trailer_owned/scs.box/chassis/ch_3_bd.sii
  // Example: /def/vehicle/trailer_wheel/r_tire/385_55_r22_t.sii
  let brandKey = 'scs';
  let brandLabel = 'SCS Software';
  let series = '';
  let categoryKey = 'other';

  const trailerIdx = segments.findIndex(s => s === 'trailer_owned' || s === 'trailer');
  if (trailerIdx !== -1 && segments[trailerIdx + 1]) {
    const folder = segments[trailerIdx + 1];
    const dotParts = folder.split('.');
    brandKey = dotParts[0].toLowerCase();
    brandLabel = BRAND_DICT[brandKey] || (brandKey.charAt(0).toUpperCase() + brandKey.slice(1));
    series = dotParts.slice(1).join(' ').replace(/_/g, ' ');

    const sub = segments[trailerIdx + 2] || '';
    if (sub === 'accessory' && segments[trailerIdx + 3]) {
      categoryKey = segments[trailerIdx + 3];
    } else if (sub.endsWith('.sii')) {
      categoryKey = path.posix.basename(sub, '.sii'); // e.g. data, chassis
    } else {
      categoryKey = sub; // chassis, body, paint_job
    }
  } else if (clean.includes('/trailer_wheel/') || clean.includes('/f_wheel/') || clean.includes('/r_wheel/')) {
    const wheelIdx = segments.findIndex(s => s.includes('wheel'));
    categoryKey = segments[wheelIdx + 1] || 'wheel';
    brandKey = 'wheel';
    brandLabel = 'Колёсная база';
  } else if (clean.includes('/cargo/')) {
    categoryKey = 'cargo';
    brandKey = 'cargo';
    brandLabel = 'Груз SCS';
  }

  let categoryRu = ADDON_CATEGORY_DICT[categoryKey]?.ru;
  let categoryEn = ADDON_CATEGORY_DICT[categoryKey]?.en;
  if (!categoryRu) {
    const builtinMap = {
      'data': { ru: 'Базовая модель (Data)', en: 'Base Vehicle Data' },
      'chassis': { ru: 'Шасси / Рама (Chassis)', en: 'Chassis' },
      'body': { ru: 'Кузов / Надстройка (Body)', en: 'Body' },
      'paint_job': { ru: 'Покраска / Скин (Paint Job)', en: 'Paint Job' },
      'cargo': { ru: 'Груз (Cargo)', en: 'Cargo' }
    };
    categoryRu = builtinMap[categoryKey]?.ru || `Аксессуар (${categoryKey})`;
    categoryEn = builtinMap[categoryKey]?.en || `Accessory (${categoryKey})`;
  }

  const prettyPart = fileName
    .replace(/_/g, ' ')
    .replace(/\b([a-z])/g, c => c.toUpperCase());

  return {
    brandKey,
    brandLabel,
    series: series ? series.replace(/\b([a-z])/g, c => c.toUpperCase()) : '',
    categoryKey,
    categoryRu,
    categoryEn,
    partFile: `${fileName}.sii`,
    partName: prettyPart
  };
}

// ============================================================================
// Trailer Chain Discovery & Full 3-Trailer Decoding
// ============================================================================

function getBusJobLogEntries(index) {
  const localModEntries = new Map();
  const localTypes = [
    'accessory_hookup_int_data',
    'accessory_hookup_data',
    'accessory_hookup_int_ui_data',
    'accessory_horn_hookup_data',
    'flare_vehicle',
    'flare_blink',
    'animated_hookup'
  ];
  for (const t of localTypes) {
    const list = index.byType.get(t) || [];
    for (const u of list) {
      localModEntries.set(u.id.toLowerCase(), {
        id: u.id,
        type: u.type,
        model: u.attrs.model || u.attrs.data_path || '',
        raw: u.fullText
      });
    }
  }
  return localModEntries;
}

function followTrailerChainIds(index, rootId) {
  const chain = [];
  const visited = new Set();
  let cur = rootId;
  while (cur && cur !== 'null' && !visited.has(cur)) {
    visited.add(cur);
    const unit = index.units.get(cur);
    if (!unit || unit.type !== 'trailer') break;
    chain.push(cur);
    const next = unit.attrs.slave_trailer;
    cur = next && next !== 'null' ? next.trim() : null;
  }
  return chain;
}

function decodeSingleTrailerUnit(unit, unitNumber, totalInChain, index, dbs, localModEntries) {
  const accIds = unit.arrays.accessories || [];
  const baseAndChassis = [];
  const paintJobs = [];
  const addons = [];
  const cargos = [];
  const axlesMap = new Map(); // offset -> { offset, axleNumber, items: [] }
  const allAccessories = [];

  let detectedBrand = null;
  let detectedSeries = null;
  let detectedChassis = null;
  let detectedBody = null;
  let isDolly = false;

  for (let i = 0; i < accIds.length; i++) {
    const accId = accIds[i];
    const accUnit = index.units.get(accId);
    if (!accUnit) {
      allAccessories.push({
        index: i,
        id: accId,
        type: 'missing',
        categoryRu: 'Отсутствующий блок',
        partName: accId,
        dataPath: '',
        raw: ''
      });
      continue;
    }

    const dataPath = accUnit.attrs.data_path || '';
    const info = classifyDataPath(dataPath);
    const refund = parseInt(accUnit.attrs.refund || '0', 10) || 0;
    const paintColor = accUnit.attrs.paint_color ? decodeScsColor(accUnit.attrs.paint_color) : null;

    if (!detectedBrand && info.brandKey !== 'wheel' && info.brandKey !== 'cargo' && info.brandKey !== 'unknown') {
      detectedBrand = info.brandLabel;
      detectedSeries = info.series;
    }
    if (/dolly/i.test(dataPath)) {
      isDolly = true;
    }

    const baseItem = {
      index: i,
      id: accUnit.id,
      type: accUnit.type,
      dataPath,
      brandLabel: info.brandLabel,
      series: info.series,
      categoryKey: info.categoryKey,
      categoryRu: info.categoryRu,
      categoryEn: info.categoryEn,
      partFile: info.partFile,
      partName: info.partName,
      refund,
      paintColor,
      raw: accUnit.fullText
    };

    if (accUnit.type === 'vehicle_accessory') {
      if (info.categoryKey === 'chassis' || /\/chassis/i.test(dataPath)) {
        detectedChassis = `${info.partName} (${info.partFile})`;
      } else if (info.categoryKey === 'body' || /\/body/i.test(dataPath)) {
        detectedBody = `${info.partName} (${info.partFile})`;
      }
      baseAndChassis.push(baseItem);
    } else if (accUnit.type === 'vehicle_paint_job_accessory') {
      const colors = {};
      for (const colKey of ['base_color', 'mask_r_color', 'mask_g_color', 'mask_b_color', 'flake_color', 'flip_color']) {
        if (accUnit.attrs[colKey]) {
          colors[colKey] = decodeScsColor(accUnit.attrs[colKey]);
        }
      }
      paintJobs.push({
        ...baseItem,
        isCustomColor: /color_custom|color\.sii/i.test(dataPath),
        colors
      });
    } else if (accUnit.type === 'vehicle_wheel_accessory') {
      const offset = parseInt(accUnit.attrs.offset || '0', 10) || 0;
      const axleNumber = Math.floor(offset / 2) + 1;
      if (!axlesMap.has(offset)) {
        axlesMap.set(offset, { offset, axleNumber, parts: [] });
      }
      // Decode tire dimension if r_tire (e.g. 385_55_r22_t -> 385/55 R22.5)
      let readableWheel = info.partName;
      const tireDim = info.partFile.match(/^(\d{3})_(\d{2})_r(\d{2})/i);
      if (tireDim) {
        readableWheel = `${tireDim[1]}/${tireDim[2]} R${tireDim[3]}.5 (${info.partFile})`;
      }
      axlesMap.get(offset).parts.push({
        ...baseItem,
        offset,
        axleNumber,
        readableWheel
      });
    } else if (accUnit.type === 'vehicle_addon_accessory') {
      const slotNames = accUnit.arrays.slot_name || [];
      const slotHookups = accUnit.arrays.slot_hookup || [];
      const slotCount = Math.max(slotNames.length, slotHookups.length);
      const slots = [];
      for (let s = 0; s < slotCount; s++) {
        const rawHookup = (slotHookups[s] || '').replace(/^"|"$/g, '').trim();
        const cleanHookupKey = rawHookup.split(':')[0].trim().toLowerCase();
        const friendly = dbs.hookupsMap.get(cleanHookupKey) || null;
        const localEntry = localModEntries.get(cleanHookupKey) || null;
        slots.push({
          slotIndex: s,
          slotName: slotNames[s] || '',
          hookup: rawHookup,
          friendlyName: friendly || (localEntry ? `Локальный мод (${localEntry.type})` : null),
          isLocalMod: Boolean(localEntry),
          localModModel: localEntry ? localEntry.model : null
        });
      }
      addons.push({
        ...baseItem,
        slotCount,
        hasLocalMods: slots.some(sl => sl.isLocalMod),
        slots
      });
    } else if (accUnit.type === 'vehicle_cargo_accessory') {
      const cargoDbEntry = dbs.cargoMap.get(dataPath) || null;
      cargos.push({
        ...baseItem,
        cargoName: cargoDbEntry ? (cargoDbEntry.name || info.partName) : info.partName,
        cargoData: accUnit.attrs.cargo_data || '',
        loadingMethod: accUnit.attrs.loading_method || '',
        lashingMethod: accUnit.attrs.lashing_method || '',
        lashingGearType: accUnit.attrs.lashing_gear_type || '',
        rollsAngle: accUnit.attrs.rolls_angle || '0'
      });
    } else {
      addons.push({ ...baseItem, slotCount: 0, hasLocalMods: false, slots: [] });
    }

    allAccessories.push(baseItem);
  }

  const axles = Array.from(axlesMap.values()).sort((a, b) => a.offset - b.offset);
  const wheelsWear = (unit.arrays.wheels_wear || []).map(v => Number((decodeScsFloat(v) * 100).toFixed(2)));
  const wheelsWearUnfixable = (unit.arrays.wheels_wear_unfixable || []).map(v => Number((decodeScsFloat(v) * 100).toFixed(2)));
  for (const ax of axles) {
    const idx = ax.axleNumber - 1;
    ax.wearPct = wheelsWear[idx] !== undefined ? wheelsWear[idx] : 0;
    ax.wearUnfixablePct = wheelsWearUnfixable[idx] !== undefined ? wheelsWearUnfixable[idx] : 0;
  }

  const odoInt = parseInt(unit.attrs.odometer || '0', 10) || 0;
  const odoFloat = decodeScsFloat(unit.attrs.odometer_float_part || '0');
  const odometerKm = Number((odoInt + odoFloat).toFixed(2));

  const bodyWearPct = Number((decodeScsFloat(unit.attrs.trailer_body_wear || '0') * 100).toFixed(2));
  const chassisWearPct = Number((decodeScsFloat(unit.attrs.chassis_wear || '0') * 100).toFixed(2));
  const cargoDamagePct = Number((decodeScsFloat(unit.attrs.cargo_damage || '0') * 100).toFixed(2));
  const cargoMassKg = decodeScsFloat(unit.attrs.cargo_mass || '0');

  let roleRu = `Прицеп №${unitNumber}`;
  let roleEn = `Trailer #${unitNumber}`;
  if (unitNumber === 1) {
    roleRu = totalInChain > 1 ? 'Прицеп №1 — Ведущий полуприцеп (Lead Unit)' : 'Прицеп №1 — Основной полуприцеп';
    roleEn = totalInChain > 1 ? 'Trailer #1 — Lead Unit' : 'Trailer #1 — Primary Semi-Trailer';
  } else if (unitNumber === 2) {
    if (isDolly) {
      roleRu = 'Прицеп №2 — Подкатная тележка (Converter Dolly / HTC)';
      roleEn = 'Trailer #2 — Converter Dolly (HTC)';
    } else {
      roleRu = totalInChain >= 3 ? 'Прицеп №2 — Среднее звено сцепки (Middle Unit)' : 'Прицеп №2 — Задняя секция (B-Double)';
      roleEn = totalInChain >= 3 ? 'Trailer #2 — Middle B-Triple Unit' : 'Trailer #2 — Rear B-Double Unit';
    }
  } else if (unitNumber === 3) {
    roleRu = 'Прицеп №3 — Замыкающий задний прицеп (Rear Triple / HCT Unit)';
    roleEn = 'Trailer #3 — Rear Closing Trailer';
  } else {
    roleRu = `Прицеп №${unitNumber} — Дополнительное звено автопоезда`;
    roleEn = `Trailer #${unitNumber} — Road-Train Unit`;
  }

  const plate = decodeLicensePlate(unit.attrs.license_plate || '');
  const primaryColorHex = paintJobs[0]?.colors?.base_color?.hex || paintJobs[0]?.paintColor?.hex || '#2563EB';

  return {
    unitNumber,
    id: unit.id,
    slaveTrailerId: unit.attrs.slave_trailer && unit.attrs.slave_trailer !== 'null' ? unit.attrs.slave_trailer : null,
    trailerDefinitionId: unit.attrs.trailer_definition && unit.attrs.trailer_definition !== 'null' ? unit.attrs.trailer_definition : null,
    isDolly,
    roleRu,
    roleEn,
    brand: detectedBrand || 'SCS / Custom',
    series: detectedSeries || (isDolly ? 'Dolly' : 'Trailer'),
    fullTitle: `${detectedBrand || 'SCS'}${detectedSeries ? ' ' + detectedSeries : ''}${isDolly && !/dolly/i.test(detectedSeries || '') ? ' (Dolly)' : ''}`,
    chassisSummary: detectedChassis || 'Стандартное шасси',
    bodySummary: detectedBody || (isDolly ? 'Сцепное устройство Dolly (Седло)' : 'Интегрированный кузов'),
    primaryColorHex,
    plate,
    telemetry: {
      odometerKm,
      cargoMassKg,
      cargoDamagePct,
      bodyWearPct,
      chassisWearPct,
      wheelsWear,
      oversize: unit.attrs.oversize === 'true',
      isPrivate: unit.attrs.is_private === 'true',
      virtualRearWheelsOffset: decodeScsFloat(unit.attrs.virtual_rear_wheels_offset || '0'),
      slidingAxleOffset: decodeScsFloat(unit.attrs.sliding_axle_offset || '0')
    },
    counts: {
      totalAccessories: accIds.length,
      axles: axles.length,
      wheelParts: axles.reduce((sum, a) => sum + a.parts.length, 0),
      addons: addons.length,
      hookupSlots: addons.reduce((sum, a) => sum + a.slotCount, 0),
      localModSlots: addons.reduce((sum, a) => sum + a.slots.filter(s => s.isLocalMod).length, 0),
      cargos: cargos.length
    },
    baseAndChassis,
    paintJobs,
    axles,
    addons,
    cargos,
    allAccessories,
    rawUnitHeader: unit.fullText
  };
}

function decodeTrailerDef(defId, index) {
  if (!defId || defId === 'null') return null;
  const defUnit = index.units.get(defId);
  if (!defUnit) {
    // Stock definition string like trailer_def.scs.box.single_3.curtain
    return {
      id: defId,
      isStockRef: true,
      sourceName: defId,
      bodyType: defId.split('.').pop() || 'unknown',
      bodyTypeRu: BODY_TYPE_DICT[defId.split('.').pop()]?.ru || defId,
      chainType: 'single',
      chainTypeRu: 'Штатная конфигурация SCS',
      grossWeightLimitKg: 0,
      chassisMassKg: 0,
      bodyMassKg: 0,
      totalTareMassKg: 0,
      axles: 0,
      volumeM3: 0,
      lengthM: 0,
      massRatios: [],
      countries: []
    };
  }

  const bodyType = (defUnit.attrs.body_type || 'unknown').toLowerCase();
  const chainType = (defUnit.attrs.chain_type || 'single').toLowerCase();
  const grossWeightLimitKg = decodeScsFloat(defUnit.attrs.gross_trailer_weight_limit || '0');
  const chassisMassKg = decodeScsFloat(defUnit.attrs.chassis_mass || '0');
  const bodyMassKg = decodeScsFloat(defUnit.attrs.body_mass || '0');
  const lengthM = Number(decodeScsFloat(defUnit.attrs.length || '0').toFixed(2));
  const volumeM3 = decodeScsFloat(defUnit.attrs.volume || '0');
  const axles = parseInt(defUnit.attrs.axles || '0', 10) || 0;
  const massRatios = (defUnit.arrays.mass_ratio || []).map(v => Number(decodeScsFloat(v).toFixed(3)));
  const countries = defUnit.arrays.country_validity || [];

  return {
    id: defUnit.id,
    isStockRef: false,
    sourceName: defUnit.attrs.source_name || '',
    bodyType,
    bodyTypeRu: BODY_TYPE_DICT[bodyType]?.ru || bodyType,
    chainType,
    chainTypeRu: CHAIN_TYPE_DICT[chainType]?.ru || chainType,
    grossWeightLimitKg,
    chassisMassKg,
    bodyMassKg,
    totalTareMassKg: Number((chassisMassKg + bodyMassKg).toFixed(1)),
    axles,
    volumeM3,
    lengthM,
    massRatios,
    countries,
    raw: defUnit.fullText
  };
}

function listAllTrailerChains(siiText, prebuiltIndex = null) {
  const index = prebuiltIndex || indexSiiUnits(siiText);
  const dbs = loadDatabases();
  const players = index.byType.get('player') || [];
  const player = players[0] || null;

  const assignedTrailerId = player
    ? (player.attrs.assigned_trailer && player.attrs.assigned_trailer !== 'null' ? player.attrs.assigned_trailer : null)
    : null;

  // Map trailer root ID -> garage city
  const garageByTrailer = new Map();
  for (const g of (index.byType.get('garage') || [])) {
    const city = g.id.replace(/^garage\./, '');
    for (const tid of (g.arrays.trailers || [])) {
      if (tid && tid !== 'null') garageByTrailer.set(tid, city);
    }
  }

  let rootIds = [];
  if (player && Array.isArray(player.arrays.trailers) && player.arrays.trailers.length > 0) {
    rootIds = player.arrays.trailers.filter(id => id && id !== 'null' && index.units.has(id));
  }
  if (assignedTrailerId && index.units.has(assignedTrailerId) && !rootIds.includes(assignedTrailerId)) {
    rootIds.unshift(assignedTrailerId);
  }

  // Standalone snippet mode (no player block): find all trailer blocks that aren't someone else's slave_trailer
  if (rootIds.length === 0) {
    const allTrailers = index.byType.get('trailer') || [];
    const slaveSet = new Set();
    for (const t of allTrailers) {
      if (t.attrs.slave_trailer && t.attrs.slave_trailer !== 'null') {
        slaveSet.add(t.attrs.slave_trailer.trim());
      }
    }
    rootIds = allTrailers.filter(t => !slaveSet.has(t.id)).map(t => t.id);
  }

  return rootIds.map((rootId, idx) => {
    const chainIds = followTrailerChainIds(index, rootId);
    const unitSummaries = chainIds.map((uid, uIdx) => {
      const u = index.units.get(uid);
      let brand = 'SCS';
      let series = '';
      let isDolly = false;
      for (const accId of (u?.arrays.accessories || [])) {
        const acc = index.units.get(accId);
        const dp = acc?.attrs.data_path || '';
        if (/dolly/i.test(dp)) isDolly = true;
        if (brand === 'SCS' && !series) {
          const c = classifyDataPath(dp);
          if (c.brandKey !== 'wheel' && c.brandKey !== 'cargo' && c.brandKey !== 'unknown') {
            brand = c.brandLabel;
            series = c.series;
          }
        }
      }
      return {
        unitNumber: uIdx + 1,
        id: uid,
        isDolly,
        label: `${brand}${series ? ' ' + series : ''}${isDolly && !/dolly/i.test(series) ? ' (Dolly)' : ''}`
      };
    });

    const hasDolly = unitSummaries.some(u => u.isDolly);
    let configLabelRu = 'Одиночный (1 прицеп)';
    if (chainIds.length === 2) configLabelRu = 'B-Double / Двойной (2 прицепа)';
    else if (chainIds.length === 3) configLabelRu = hasDolly ? 'Double HTC с тележкой Dolly (3 прицепа)' : 'Triple / Тройной автопоезд (3 прицепа)';
    else if (chainIds.length > 3) configLabelRu = `Автопоезд (${chainIds.length} прицепов)`;

    return {
      slotNumber: idx + 1,
      rootId,
      isActive: rootId === assignedTrailerId,
      garageCity: garageByTrailer.get(rootId) || null,
      unitCount: chainIds.length,
      chainIds,
      configLabelRu,
      title: `#${idx + 1} ${unitSummaries[0]?.label || rootId} — ${configLabelRu}`,
      unitSummaries
    };
  });
}

function decodeTrailerChain(siiText, targetRootId = null) {
  const index = indexSiiUnits(siiText);
  const dbs = loadDatabases();
  const localModEntries = getBusJobLogEntries(index);
  const chains = listAllTrailerChains(siiText, index);

  if (chains.length === 0) {
    return {
      chains: [],
      selectedChain: null,
      trailerDef: null,
      units: [],
      totals: null
    };
  }

  const chosenSummary = (targetRootId && chains.find(c => c.rootId === targetRootId))
    || chains.find(c => c.isActive)
    || chains[0];

  const chainIds = chosenSummary.chainIds;
  const rootUnit = index.units.get(chosenSummary.rootId);
  const trailerDef = rootUnit ? decodeTrailerDef(rootUnit.attrs.trailer_definition, index) : null;

  const units = chainIds.map((uid, idx) => {
    const u = index.units.get(uid);
    return decodeSingleTrailerUnit(u, idx + 1, chainIds.length, index, dbs, localModEntries);
  });

  const totals = {
    unitCount: units.length,
    totalAxles: units.reduce((s, u) => s + u.counts.axles, 0),
    totalAccessories: units.reduce((s, u) => s + u.counts.totalAccessories, 0),
    totalWheelParts: units.reduce((s, u) => s + u.counts.wheelParts, 0),
    totalAddons: units.reduce((s, u) => s + u.counts.addons, 0),
    totalHookupSlots: units.reduce((s, u) => s + u.counts.hookupSlots, 0),
    totalLocalModSlots: units.reduce((s, u) => s + u.counts.localModSlots, 0),
    totalCargoMassKg: units.reduce((s, u) => s + u.telemetry.cargoMassKg, 0)
  };

  return {
    chains,
    selectedChain: chosenSummary,
    trailerDef,
    units,
    totals
  };
}

function formatDecodedChainMarkdown(decoded) {
  if (!decoded || !decoded.selectedChain || !decoded.units.length) {
    return '# Расшифровка прицепов\n\nПрицепы не найдены.';
  }

  const lines = [];
  const sc = decoded.selectedChain;
  lines.push(`# Полная расшифровка сцепки (${decoded.units.length} прицепа): ${sc.configLabelRu}`);
  lines.push('');
  lines.push(`- **Корневой ID сцепки:** \`${sc.rootId}\``);
  lines.push(`- **Статус:** ${sc.isActive ? 'Активный (прицеплен к тягачу)' : 'В гараже'}${sc.garageCity ? ` (\`${sc.garageCity}\`)` : ''}`);
  lines.push(`- **Цепочка звеньев (\`slave_trailer\`):** ${decoded.units.map(u => `\`${u.id}\` (${u.fullTitle})`).join(' ➔ ')}`);
  lines.push(`- **Суммарно по всем ${decoded.units.length} звеньям:** Осей: **${decoded.totals.totalAxles}** | Аксессуаров: **${decoded.totals.totalAccessories}** | Слотов тюнинга: **${decoded.totals.totalHookupSlots}** (Локальных модов: **${decoded.totals.totalLocalModSlots}**)`);
  lines.push('');

  if (decoded.trailerDef) {
    const td = decoded.trailerDef;
    lines.push(`## Техпаспорт сцепки (\`trailer_def : ${td.id}\`)`);
    lines.push(`- **Источник (\`source_name\`):** \`${td.sourceName || '—'}\``);
    lines.push(`- **Тип кузова / Тип сцепки:** ${td.bodyTypeRu} / ${td.chainTypeRu}`);
    lines.push(`- **Полная допустимая масса:** ${td.grossWeightLimitKg} кг | **Масса шасси:** ${td.chassisMassKg} кг | **Масса кузова:** ${td.bodyMassKg} кг (Снаряжённая: ${td.totalTareMassKg} кг)`);
    lines.push(`- **Габаритная длина:** ${td.lengthM} м | **Объём:** ${td.volumeM3} м³ | **Осей по паспорту:** ${td.axles}`);
    if (td.massRatios.length) {
      lines.push(`- **Распределение масс (\`mass_ratio\`):** ${td.massRatios.join(' / ')}`);
    }
    lines.push('');
  }

  for (const u of decoded.units) {
    lines.push(`---`);
    lines.push(`## ${u.roleRu} — ${u.fullTitle}`);
    lines.push(`- **Unit ID:** \`${u.id}\` | **Следующее звено (\`slave_trailer\`):** \`${u.slaveTrailerId || 'null (конец сцепки)'}\``);
    lines.push(`- **Шасси:** ${u.chassisSummary} | **Кузов:** ${u.bodySummary}`);
    lines.push(`- **Госномер:** \`${u.plate.text}\` (${u.plate.country || '—'})${u.plate.isCustomStyled ? ` [Кастомный стиль: фон ${u.plate.bgHex}, текст ${u.plate.fgHex}]` : ''}`);
    lines.push(`- **Пробег:** ${u.telemetry.odometerKm} км | **Износ кузова / шасси:** ${u.telemetry.bodyWearPct}% / ${u.telemetry.chassisWearPct}% | **Груз / Урон:** ${u.telemetry.cargoMassKg} кг (${u.telemetry.cargoDamagePct}%)`);
    lines.push('');

    if (u.baseAndChassis.length) {
      lines.push(`### 1. База, рама и кузов (${u.baseAndChassis.length})`);
      for (const b of u.baseAndChassis) {
        lines.push(`- **${b.categoryRu}:** ${b.partName} — \`${b.dataPath}\` (\`${b.id}\`, возврат: €${b.refund})`);
      }
      lines.push('');
    }

    if (u.paintJobs.length) {
      lines.push(`### 2. Покраска и цветовые каналы (${u.paintJobs.length})`);
      for (const pj of u.paintJobs) {
        lines.push(`- **Скин:** ${pj.partName} — \`${pj.dataPath}\` (\`${pj.id}\`)`);
        for (const [ck, cv] of Object.entries(pj.colors)) {
          if (cv) {
            lines.push(`  - \`${ck}\`: **${cv.hex}** | sRGB \`rgb(${cv.srgb.join(', ')})\` | Linear \`(${cv.linear.join(', ')})\` | Raw \`${cv.raw}\``);
          }
        }
      }
      lines.push('');
    }

    if (u.axles.length) {
      lines.push(`### 3. Оси и колёсные узлы (Осей: ${u.axles.length}, Узлов: ${u.counts.wheelParts})`);
      for (const ax of u.axles) {
        lines.push(`- **Ось №${ax.axleNumber} (\`offset: ${ax.offset}\`, износ: ${ax.wearPct}%):**`);
        for (const wp of ax.parts) {
          const colStr = wp.paintColor ? ` [Цвет: ${wp.paintColor.hex}]` : '';
          lines.push(`  - *${wp.categoryRu}:* ${wp.readableWheel}${colStr} — \`${wp.dataPath}\``);
        }
      }
      lines.push('');
    }

    if (u.addons.length) {
      lines.push(`### 4. Обвес, аксессуары и слоты тюнинга (${u.addons.length})`);
      for (const ad of u.addons) {
        const colStr = ad.paintColor ? ` [Цвет: ${ad.paintColor.hex}]` : '';
        lines.push(`- **${ad.categoryRu}:** ${ad.partName}${colStr} — \`${ad.dataPath}\` (\`${ad.id}\`)`);
        for (const sl of ad.slots) {
          const badge = sl.isLocalMod ? ' **[ЛОКАЛЬНЫЙ МОД]**' : '';
          const friendly = sl.friendlyName ? ` — *${sl.friendlyName}*` : '';
          lines.push(`  - Слот \`[${sl.slotIndex}]\` (\`${sl.slotName}\`): \`${sl.hookup}\`${friendly}${badge}`);
        }
      }
      lines.push('');
    }

    if (u.cargos.length) {
      lines.push(`### 5. Груз (${u.cargos.length})`);
      for (const cg of u.cargos) {
        lines.push(`- **${cg.cargoName}:** \`${cg.dataPath}\` | Погрузка: \`${cg.loadingMethod}\` | Крепление: \`${cg.lashingMethod}\` (\`${cg.lashingGearType}\`)`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

module.exports = {
  decodeScsFloat,
  encodeScsFloat,
  decodeScsColor,
  hexToScsLinearTuple,
  decodeLicensePlate,
  classifyDataPath,
  indexSiiUnits,
  loadDatabases,
  listAllTrailerChains,
  decodeTrailerChain,
  formatDecodedChainMarkdown
};
