const { ipcMain, dialog, app } = require('electron');
const fs = require('fs');
const path = require('path');
const decryptAndReadFile = require('../../middleware/decryptAndRead');
const { notificationSuccess, notificationError } = require('../../middleware/notifications');
const { indexSiiUnits, decodeTrailerChain, hexToScsLinearTuple } = require('../../alm/siiChainParser');

function getCustomDir() {
  // Store inside project resources/app/CustomTrailers AND userData mirror so custom .txt files stay portable with Bundle Studio!
  const localDir = path.join(__dirname, '../../CustomTrailers');
  fs.mkdirSync(localDir, { recursive: true });
  return localDir;
}

function nameless() {
  const r = (n) => Math.floor(Math.random() * 16 ** n).toString(16).padStart(n, '0');
  return `_nameless.${r(3)}.${r(4)}.${r(4)}`;
}

function sanitizeName(s) {
  return String(s || '')
    .replace(/\.(txt|sii)$/i, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

function readSave(file) {
  return new Promise((res, rej) => decryptAndReadFile(file, (e, d) => (e ? rej(e) : res(d))));
}

async function readAnyText(filePath) {
  let txt = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  if (!/(?:trailer|vehicle_\w*accessory)\s*:\s*_nameless/.test(txt)) {
    try { txt = await readSave(filePath); } catch (_) { /* keep plain */ }
  }
  return txt;
}

function backup(file) {
  try {
    if (!file || !fs.existsSync(file)) return;
    const dir = path.join(path.dirname(file), 'alm_backups');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(file, path.join(dir, `game_${new Date().toISOString().replace(/[:.]/g, '-')}.sii.bak`));
  } catch (_) {}
}

// Auto-wrap accessory-only .txt files (without "trailer : _nameless" header) into a valid trailer block
function normalizeIncomingTrailerTxt(rawText) {
  let text = String(rawText || '').replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error('Файл .txt пуст.');

  let index = indexSiiUnits(text);
  let trailers = index.byType.get('trailer') || [];

  if (trailers.length === 0) {
    // Check if file starts directly with trailer attributes (e.g. "accessories: 15 ...") without "trailer : _nameless {"
    if (/^\s*(?:trailer_definition|cargo_damage|accessories)\s*:/m.test(text) && text.includes('}')) {
      const tid = nameless();
      text = `trailer : ${tid} {\r\n ${text}`;
      index = indexSiiUnits(text);
      trailers = index.byType.get('trailer') || [];
    }
  }

  if (trailers.length === 0) {
    // Check if file contains raw vehicle_*_accessory blocks without a trailer header
    const accTypes = [
      'vehicle_accessory',
      'vehicle_paint_job_accessory',
      'vehicle_addon_accessory',
      'vehicle_wheel_accessory',
      'vehicle_cargo_accessory'
    ];
    const accUnits = index.ordered.filter(u => accTypes.includes(u.type));
    if (accUnits.length === 0) {
      throw new Error('В .txt не найдено блоков прицепа (trailer / vehicle_*_accessory).');
    }

    const tid = nameless();
    const accLines = [` accessories: ${accUnits.length}`];
    accUnits.forEach((u, i) => accLines.push(` accessories[${i}]: ${u.id}`));

    const header = [
      `trailer : ${tid} {`,
      ` trailer_definition: null`,
      ` oversize: false`,
      ` cargo_mass: 0`,
      ` cargo_damage: 0`,
      ` virtual_rear_wheels_offset: 0`,
      ` slave_trailer: null`,
      ` is_private: false`,
      ` trailer_body_wear: 0`,
      ` trailer_body_wear_unfixable: 0`,
      ...accLines,
      ` odometer: 0`,
      ` license_plate: "BUNDLE|russia"`,
      ` chassis_wear: 0`,
      ` wheels_wear: 0`,
      `}`
    ].join('\r\n');

    text = `${header}\r\n\r\n${accUnits.map(u => u.fullText).join('\r\n\r\n')}`;
    index = indexSiiUnits(text);
    trailers = index.byType.get('trailer') || [];
  }

  return { text, index, trailers };
}

function saveTrailersFromText(rawText, baseName) {
  const { text, index, trailers } = normalizeIncomingTrailerTxt(rawText);
  const dir = getCustomDir();
  const cleanBase = sanitizeName(baseName) || `Custom_${Date.now()}`;
  const saved = [];

  // Build clean full chain or single trailer block preserving slave_trailer links if multi-trailer .txt!
  const defs = index.byType.get('trailer_def') || [];
  const outBlocks = [];
  if (defs[0]) outBlocks.push(defs[0].fullText);

  for (const t of trailers) {
    outBlocks.push(t.fullText);
    for (const aid of (t.arrays.accessories || [])) {
      const au = index.units.get(aid);
      if (au) outBlocks.push(au.fullText);
    }
  }

  const fullCleanBody = outBlocks.join('\r\n\r\n');
  fs.writeFileSync(path.join(dir, `${cleanBase}.txt`), fullCleanBody, 'utf8');
  saved.push({
    name: cleanBase,
    unitCount: trailers.length,
    accessories: index.ordered.length - trailers.length - defs.length
  });

  // If the uploaded .txt is a multi-trailer chain (2 or 3 units), ALSO save individual units if user wants them in Trailer Builder slots
  if (trailers.length > 1) {
    trailers.forEach((t, idx) => {
      const singleBlocks = [
        t.fullText
          .replace(/slave_trailer\s*:\s*\S+/, 'slave_trailer: null')
          .replace(/trailer_definition\s*:\s*\S+/, 'trailer_definition: null')
      ];
      for (const aid of (t.arrays.accessories || [])) {
        const au = index.units.get(aid);
        if (au) singleBlocks.push(au.fullText);
      }
      const partName = sanitizeName(`${cleanBase} [Звено ${idx + 1}]`);
      fs.writeFileSync(path.join(dir, `${partName}.txt`), singleBlocks.join('\r\n\r\n'), 'utf8');
      saved.push({ name: partName, unitCount: 1, accessories: singleBlocks.length - 1 });
    });
  }

  return saved;
}

function listCustom() {
  const dir = getCustomDir();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.txt')).map(f => {
    const full = path.join(dir, f);
    const txt = fs.readFileSync(full, 'utf8');
    const unitCount = (txt.match(/(?:^|\n)[ \t]*trailer\s*:\s*_nameless/g) || []).length || 1;
    const accCount = (txt.match(/^\s*accessories\[\d+\]/gm) || []).length;
    const brandMatch = txt.match(/data_path:\s*"\/def\/vehicle\/trailer(?:_owned)?\/([^/"]+)/);
    const brandHint = brandMatch ? brandMatch[1].replace(/[._]/g, ' ') : 'Custom';
    return {
      name: path.basename(f, path.extname(f)),
      filePath: full,
      unitCount,
      accessories: accCount,
      brandHint,
      isDolly: /dolly/i.test(f) || /\/chassis\/dolly/i.test(txt),
      mtime: fs.statSync(full).mtime.toISOString()
    };
  }).sort((a, b) => b.mtime.localeCompare(a.mtime));
}

function remapAllIdsInChain(rawTxt, hexColor = null) {
  let txt = rawTxt;
  const ids = [...new Set(txt.match(/_nameless\.[0-9a-fA-F_.]+/g) || [])];
  for (const oldId of ids) {
    txt = txt.split(oldId).join(nameless());
  }
  if (hexColor) {
    const lin = hexToScsLinearTuple(hexColor);
    txt = txt.replace(/(vehicle_paint_job_accessory\s*:\s*_nameless\.[0-9a-fA-F_.]+\s*\{[\s\S]*?\})/g,
      b => b.replace(/base_color\s*:\s*\([^)]+\)/g, `base_color: ${lin}`));
  }
  return txt;
}

ipcMain.handle('ALM:ListCustomTrailers', async () => ({
  success: true,
  customDir: getCustomDir(),
  trailers: listCustom()
}));

ipcMain.handle('ALM:GetCustomTrailerRaw', async (event, name) => {
  try {
    const p = path.join(getCustomDir(), `${sanitizeName(name)}.txt`);
    if (!fs.existsSync(p)) throw new Error('Файл прицепа не найден.');
    return { success: true, name: sanitizeName(name), text: fs.readFileSync(p, 'utf8') };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:ImportCustomTrailerFiles', async () => {
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Выберите .TXT файлы своих прицепов (одиночные или сцепки из 2-3 прицепов)',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'TXT / SII Файлы прицепов', extensions: ['txt', 'sii'] }]
    });
    if (canceled || !filePaths.length) return { success: false, canceled: true };

    const imported = [];
    const errors = [];
    for (const fp of filePaths) {
      try {
        const txt = await readAnyText(fp);
        imported.push(...saveTrailersFromText(txt, path.basename(fp, path.extname(fp))));
      } catch (e) {
        errors.push(`${path.basename(fp)}: ${e.message}`);
      }
    }
    if (imported.length) {
      notificationSuccess('TXT-прицепы загружены', `Добавлено в библиотеку: ${imported.length} шт.`);
    }
    if (errors.length) {
      notificationError('Ошибки при загрузке некоторых файлов', errors.join('\n'));
    }
    return { success: imported.length > 0, imported, errors, trailers: listCustom() };
  } catch (err) {
    notificationError('Ошибка загрузки TXT', err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:ImportCustomTrailerText', async (event, name, text) => {
  try {
    const imported = saveTrailersFromText(String(text || ''), sanitizeName(name) || `Custom_${Date.now()}`);
    notificationSuccess('TXT-прицеп сохранён в библиотеку', imported.map(i => i.name).join(', '));
    return { success: true, imported, trailers: listCustom() };
  } catch (err) {
    notificationError('Ошибка сохранения TXT', err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:DeleteCustomTrailer', async (event, name) => {
  try {
    const p = path.join(getCustomDir(), `${sanitizeName(name)}.txt`);
    if (fs.existsSync(p)) fs.unlinkSync(p);
    return { success: true, trailers: listCustom() };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Добавить свой .txt прицеп (или сцепку из 2-3 прицепов) новым слотом в гараж HQ!
ipcMain.handle('ALM:AddCustomTrailerToGarage', async (event, file, name, hexColor = null, makeActive = false) => {
  try {
    if (!file || !fs.existsSync(file)) throw new Error('Сначала выберите сохранение.');
    const src = path.join(getCustomDir(), `${sanitizeName(name)}.txt`);
    if (!fs.existsSync(src)) throw new Error('Прицеп не найден в библиотеке.');

    let data = await readSave(file);
    backup(file);

    const remapped = remapAllIdsInChain(fs.readFileSync(src, 'utf8'), hexColor);
    const customIdx = indexSiiUnits(remapped);
    const customTrailers = customIdx.byType.get('trailer') || [];
    if (!customTrailers.length) throw new Error('В файле нет блока trailer.');

    // Find root trailer in chain (not referenced as slave_trailer)
    const slaveIds = new Set(customTrailers.map(t => t.attrs.slave_trailer).filter(Boolean));
    const rootTrailer = customTrailers.find(t => !slaveIds.has(t.id)) || customTrailers[0];
    const primaryTrailerId = rootTrailer.id;

    // Ensure trailer_def exists
    let existingDefs = customIdx.byType.get('trailer_def') || [];
    let defText = '';
    let defId = null;

    if (existingDefs.length > 0) {
      defId = existingDefs[0].id;
      defText = existingDefs[0].fullText;
    } else {
      const defPath = path.join(__dirname, '../../Trailers/Defs/Front Box.txt');
      defId = nameless();
      if (fs.existsSync(defPath)) {
        const raw = fs.readFileSync(defPath, 'utf8');
        const m = raw.match(/trailer_def\s*:\s*(_nameless\.[0-9a-fA-F.]+)/);
        defText = m ? raw.split(m[1]).join(defId) : raw;
      }
    }

    // Build payload without trailer_def (trailer_def goes above vehicle section)
    const bodyUnits = customIdx.ordered.filter(u => u.type !== 'trailer_def');
    let finalBodyText = bodyUnits.map(u => {
      if (u.id === primaryTrailerId && defId) {
        return u.fullText.replace(/trailer_definition\s*:\s*\S+/, `trailer_definition: ${defId}`);
      }
      if (u.type === 'trailer' && u.id !== primaryTrailerId) {
        return u.fullText.replace(/trailer_definition\s*:\s*\S+/, 'trailer_definition: null');
      }
      return u.fullText;
    }).join('\r\n\r\n');

    const logRe = /(\r?\n)([ \t]*trailer_utilization_log[s]?\s*:\s*_nameless)/;
    data = logRe.test(data)
      ? data.replace(logRe, `\r\n\r\n${finalBodyText}\r\n\r\n$2`)
      : data.trimEnd() + `\r\n\r\n${finalBodyText}\r\n`;

    if (defText && defId) {
      const vehRe = /(\bvehicle\s*:\s*_nameless\.[0-9a-fA-F.]+\s*\{)/;
      if (vehRe.test(data)) data = data.replace(vehRe, `${defText}\r\n\r\n$1`);
      const defsRe = /(\btrailer_defs:\s*(\d+))([\s\S]*?)(?=\r?\n[ \t]*\w+\s*:|\r?\n\r?\n)/;
      const dm = data.match(defsRe);
      if (dm) {
        const n = parseInt(dm[2], 10);
        data = data.replace(defsRe, `trailer_defs: ${n + 1}${dm[3].trimEnd()}\r\n trailer_defs[${n}]: ${defId}\r\n`);
      }
    }

    const trRe = /(\btrailers:\s*(\d+))([\s\S]*?)(?=\b\w+:\s*_nameless|\b\w+_utilization_logs:|\r?\n\r?\n)/;
    const tm = data.match(trRe);
    if (!tm) throw new Error('Не найден массив trailers в сохранении.');
    const cnt = parseInt(tm[2], 10);
    data = data.replace(trRe, `trailers: ${cnt + 1}${tm[3].trimEnd()}\r\n trailers[${cnt}]: ${primaryTrailerId}\r\n`);

    const hq = (data.match(/\bhq_city\s*:\s*([\w_]+)/) || [])[1];
    if (hq) {
      const gRe = new RegExp(`(garage\\s*:\\s*garage\\.${hq}\\s*\\{[\\s\\S]*?\\})`);
      data = data.replace(gRe, (gb) => {
        const cm = gb.match(/trailers:\s*(\d+)/);
        if (!cm) return gb;
        const c = parseInt(cm[1], 10);
        const out = gb.replace(/trailers:\s*\d+/, `trailers: ${c + 1}`);
        const last = new RegExp(`(trailers\\[${c - 1}\\]\\s*:\\s*[^\\r\\n]+)`);
        return last.test(out)
          ? out.replace(last, `$1\r\n trailers[${c}]: ${primaryTrailerId}`)
          : out.replace(/trailers:\s*\d+/, `trailers: 1\r\n trailers[0]: ${primaryTrailerId}`);
      });
    }

    if (makeActive) {
      data = data.replace(/\bassigned_trailer\s*:\s*\S+/, `assigned_trailer: ${primaryTrailerId}`);
    }

    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess(
      makeActive ? 'Свой прицеп добавлен и активирован' : 'Свой прицеп добавлен в гараж',
      `${name} (${customTrailers.length} зв.) -> ${primaryTrailerId}`
    );
    return { success: true, trailerId: primaryTrailerId, unitCount: customTrailers.length };
  } catch (err) {
    notificationError('Ошибка добавления прицепа', err.message);
    return { success: false, error: err.message };
  }
});

// Заменить текущую выбранную сцепку в сохранении на свой .txt прицеп (одиночный или 2-3 прицепа)!
ipcMain.handle('ALM:ReplaceChainWithCustomTrailer', async (event, file, targetRootId, customName, hexColor = null) => {
  try {
    if (!file || !fs.existsSync(file)) throw new Error('Сначала выберите сохранение.');
    const src = path.join(getCustomDir(), `${sanitizeName(customName)}.txt`);
    if (!fs.existsSync(src)) throw new Error('Прицеп не найден в библиотеке.');

    let data = await readSave(file);
    backup(file);

    const saveIdx = indexSiiUnits(data);
    const decoded = decodeTrailerChain(data, targetRootId);
    if (!decoded.selectedChain) {
      throw new Error('В сохранении нет выбранного прицепа для замены — используйте кнопку «В гараж».');
    }

    const oldChainIds = decoded.selectedChain.chainIds;
    const keepRootId = oldChainIds[0];
    const oldRootUnit = saveIdx.units.get(keepRootId);
    const keepDefId = oldRootUnit?.attrs.trailer_definition || 'null';
    const keepPlate = oldRootUnit?.attrs.license_plate ? `"${oldRootUnit.attrs.license_plate}"` : null;

    // Prepare new custom chain keeping root ID = keepRootId so player/garage pointers stay 100% valid!
    const remapped = remapAllIdsInChain(fs.readFileSync(src, 'utf8'), hexColor);
    const customIdx = indexSiiUnits(remapped);
    const customTrailers = customIdx.byType.get('trailer') || [];
    if (!customTrailers.length) throw new Error('В .txt нет блока trailer.');

    const slaveSet = new Set(customTrailers.map(t => t.attrs.slave_trailer).filter(Boolean));
    const newRoot = customTrailers.find(t => !slaveSet.has(t.id)) || customTrailers[0];

    let bodyUnits = customIdx.ordered.filter(u => u.type !== 'trailer_def');
    let newChainText = bodyUnits.map(u => u.fullText).join('\r\n\r\n');
    // Replace newRoot.id -> keepRootId across the new chain
    newChainText = newChainText.split(newRoot.id).join(keepRootId);

    // Restore original trailer_definition (and license plate if custom didn't specify one) on root trailer
    const reindexedNew = indexSiiUnits(newChainText);
    newChainText = reindexedNew.ordered.map(u => {
      if (u.id === keepRootId) {
        let t = u.fullText.replace(/trailer_definition\s*:\s*\S+/, `trailer_definition: ${keepDefId}`);
        if (keepPlate && !/license_plate\s*:/.test(t)) {
          t = t.replace(/\{/, `{\r\n license_plate: ${keepPlate}`);
        }
        return t;
      }
      return u.fullText;
    }).join('\r\n\r\n');

    // Remove all old slave units & old accessories of oldChainIds from save
    for (let i = 0; i < oldChainIds.length; i++) {
      const oid = oldChainIds[i];
      const ou = saveIdx.units.get(oid);
      if (!ou) continue;
      for (const aid of (ou.arrays.accessories || [])) {
        const au = saveIdx.units.get(aid);
        if (au) data = data.replace(au.fullText, '');
      }
      if (i > 0) {
        data = data.replace(ou.fullText, '');
      }
    }

    // Replace old root trailer unit with complete newChainText
    const freshRootOld = indexSiiUnits(data).units.get(keepRootId);
    if (!freshRootOld) throw new Error('Не удалось найти корневой блок прицепа для замены.');
    data = data.replace(freshRootOld.fullText, newChainText);
    data = data.replace(/(\r?\n){3,}/g, '\r\n\r\n');

    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess('Прицеп заменён из TXT', `Установлен "${customName}" (${customTrailers.length} зв.)`);
    return { success: true, rootId: keepRootId };
  } catch (err) {
    notificationError('Ошибка замены прицепа', err.message);
    return { success: false, error: err.message };
  }
});

module.exports = { getCustomDir, listCustom, saveTrailersFromText };
