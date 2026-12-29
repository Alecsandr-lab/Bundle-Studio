const { ipcMain, dialog, clipboard } = require('electron');
const fs = require('fs');
const path = require('path');
const decryptAndReadFile = require('../../middleware/decryptAndRead');
const { notificationSuccess, notificationWarning, notificationError } = require('../../middleware/notifications');
const {
  hexToScsLinearTuple,
  indexSiiUnits,
  loadDatabases,
  decodeTrailerChain,
  formatDecodedChainMarkdown
} = require('../../alm/siiChainParser');

function readSaveAsync(file) {
  return new Promise((resolve, reject) => {
    decryptAndReadFile(file, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
}

function createBackupIfNeeded(file) {
  try {
    if (!file || !fs.existsSync(file)) return null;
    const bakDir = path.join(path.dirname(file), 'alm_backups');
    fs.mkdirSync(bakDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const bakPath = path.join(bakDir, `game_${stamp}.sii.bak`);
    fs.copyFileSync(file, bakPath);
    // Keep last 10 backups so disk usage stays tiny
    const files = fs.readdirSync(bakDir)
      .filter(f => f.endsWith('.sii.bak'))
      .sort();
    while (files.length > 10) {
      const oldest = files.shift();
      try { fs.unlinkSync(path.join(bakDir, oldest)); } catch (_) {}
    }
    return bakPath;
  } catch (e) {
    console.warn('Backup warning:', e.message);
    return null;
  }
}

function generateUniqueNameless() {
  const s1 = Math.floor(Math.random() * 0x1000).toString(16).padStart(3, '0');
  const s2 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  const s3 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `_nameless.${s1}.${s2}.${s3}`;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function listAvailablePresets() {
  const trailersRoot = path.join(__dirname, '../../Trailers');
  const presets = [];
  if (!fs.existsSync(trailersRoot)) return presets;

  const brands = fs.readdirSync(trailersRoot, { withFileTypes: true })
    .filter(d => d.isDirectory() && d.name !== 'Defs')
    .map(d => d.name);

  for (const brand of brands) {
    const dir = path.join(trailersRoot, brand);
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt'));
    for (const f of files) {
      const name = path.basename(f, '.txt');
      presets.push({
        brand,
        name,
        isDolly: /dolly/i.test(name),
        filePath: path.join(dir, f)
      });
    }
  }
  try {
    const { listCustom } = require('./CustomTrailers');
    for (const c of listCustom()) {
      presets.push({ brand: 'Custom', name: c.name, isDolly: c.isDolly, isCustom: true, filePath: c.filePath });
    }
  } catch (e) {
    console.warn('Custom trailers unavailable:', e.message);
  }
  return presets.sort((a, b) => a.name.localeCompare(b.name));
}

// 1. Decode 3-trailer chain from save file or raw text
ipcMain.handle('ALM:DecodeThreeTrailers', async (event, file, targetRootId = null, rawTextOverride = null) => {
  try {
    let siiText = rawTextOverride;
    if (!siiText) {
      if (!file || !fs.existsSync(file)) {
        throw new Error('Файл сохранения не выбран или не найден.');
      }
      siiText = await readSaveAsync(file);
    }
    const decoded = decodeTrailerChain(siiText, targetRootId);
    const markdown = formatDecodedChainMarkdown(decoded);
    const presets = listAvailablePresets();
    return {
      success: true,
      decoded,
      markdown,
      presets
    };
  } catch (err) {
    console.error('ALM:DecodeThreeTrailers error:', err);
    return {
      success: false,
      error: err.message || String(err)
    };
  }
});

// 2. Build & decode a 3-trailer preview directly from any 3 presets (works even without a save!)
ipcMain.handle('ALM:PreviewPresetThreeTrailers', async (event, slotNames, hexColor = '#2563EB') => {
  try {
    const presets = listAvailablePresets();
    const chosen = (slotNames || []).filter(Boolean);
    if (!chosen.length) throw new Error('Выберите хотя бы 1 прицеп.');

    const linearColor = hexToScsLinearTuple(hexColor);
    const defPath = path.join(__dirname, '../../Trailers/Defs/Front Box.txt');
    let defBlock = '';
    let defId = generateUniqueNameless();
    if (fs.existsSync(defPath)) {
      const rawDef = fs.readFileSync(defPath, 'utf8');
      const m = rawDef.match(/trailer_def\s*:\s*(_nameless\.[0-9a-fA-F.]+)/);
      defBlock = m ? rawDef.split(m[1]).join(defId) : rawDef;
    }

    const builtUnits = chosen.map((presetName, idx) => {
      const p = presets.find(x => x.name === presetName);
      if (!p || !fs.existsSync(p.filePath)) {
        throw new Error(`Пресет не найден: ${presetName}`);
      }
      let txt = fs.readFileSync(p.filePath, 'utf8');
      const ids = [...new Set(txt.match(/_nameless\.[0-9a-fA-F.]+/g) || [])];
      for (const oldId of ids) {
        txt = txt.split(oldId).join(generateUniqueNameless());
      }
      if (!p.isDolly) {
        txt = txt.replace(/(vehicle_paint_job_accessory\s*:\s*_nameless\.[0-9a-fA-F.]+\s*\{[\s\S]*?\})/g, (block) => {
          return block.replace(/base_color\s*:\s*\([^)]+\)/g, `base_color: ${linearColor}`);
        });
      }
      if (idx === 0 && defBlock) {
        txt = txt.replace(/trailer_definition\s*:\s*\S+/g, `trailer_definition: ${defId}`);
      } else {
        txt = txt.replace(/trailer_definition\s*:\s*\S+/g, 'trailer_definition: null');
      }
      const idMatch = txt.match(/trailer\s*:\s*(_nameless\.[0-9a-fA-F.]+)/);
      return { id: idMatch ? idMatch[1] : null, text: txt };
    });

    for (let i = 0; i < builtUnits.length - 1; i++) {
      if (builtUnits[i].id && builtUnits[i + 1].id) {
        builtUnits[i].text = builtUnits[i].text.replace(/slave_trailer\s*:\s*\S+/, `slave_trailer: ${builtUnits[i + 1].id}`);
      }
    }

    const combinedSii = `SiiNunit\n{\n${defBlock}\n\n${builtUnits.map(u => u.text).join('\n\n')}\n}\n`;
    const decoded = decodeTrailerChain(combinedSii, builtUnits[0].id);
    const markdown = formatDecodedChainMarkdown(decoded);
    return {
      success: true,
      combinedSii,
      decoded,
      markdown,
      presets
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// 3. Set active/assigned trailer in player block (Project-ALM feature)
ipcMain.handle('ALM:SetAssignedTrailer', async (event, file, targetRootId) => {
  try {
    const data = await readSaveAsync(file);
    createBackupIfNeeded(file);
    const index = indexSiiUnits(data);
    const player = (index.byType.get('player') || [])[0];
    if (!player) throw new Error('Блок player не найден в сохранении.');

    const updatedPlayer = player.fullText.replace(
      /\bassigned_trailer\s*:\s*\S+/,
      `assigned_trailer: ${targetRootId}`
    );
    const updated = data.replace(player.fullText, updatedPlayer);
    fs.writeFileSync(file, updated, 'utf8');
    notificationSuccess('Активный прицеп изменён', `Назначена сцепка ${targetRootId}`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка', err.message);
    return { success: false, error: err.message };
  }
});

// 4. Repair ALL units (1, 2, 3) in a multi-trailer chain!
ipcMain.handle('ALM:RepairTrailerChain', async (event, file, targetRootId = null) => {
  try {
    const data = await readSaveAsync(file);
    createBackupIfNeeded(file);
    const index = indexSiiUnits(data);
    const decoded = decodeTrailerChain(data, targetRootId);
    if (!decoded.selectedChain) throw new Error('Сцепка прицепов не найдена.');

    let updated = data;
    for (const uid of decoded.selectedChain.chainIds) {
      const u = index.units.get(uid);
      if (!u) continue;
      const repairedBlock = u.fullText
        .replace(/cargo_damage\s*:\s*[^\r\n]+/g, 'cargo_damage: 0')
        .replace(/trailer_body_wear\s*:\s*[^\r\n]+/g, 'trailer_body_wear: 0')
        .replace(/trailer_body_wear_unfixable\s*:\s*[^\r\n]+/g, 'trailer_body_wear_unfixable: 0')
        .replace(/chassis_wear\s*:\s*[^\r\n]+/g, 'chassis_wear: 0')
        .replace(/chassis_wear_unfixable\s*:\s*[^\r\n]+/g, 'chassis_wear_unfixable: 0')
        .replace(/wheels_wear\[(\d+)\]\s*:\s*[^\r\n]+/g, 'wheels_wear[$1]: 0')
        .replace(/wheels_wear_unfixable\[(\d+)\]\s*:\s*[^\r\n]+/g, 'wheels_wear_unfixable[$1]: 0');
      updated = updated.replace(u.fullText, repairedBlock);
    }

    fs.writeFileSync(file, updated, 'utf8');
    notificationSuccess('Ремонт завершён', `Отремонтировано звеньев сцепки: ${decoded.selectedChain.chainIds.length}`);
    return { success: true, repairedCount: decoded.selectedChain.chainIds.length };
  } catch (err) {
    notificationError('Ошибка ремонта', err.message);
    return { success: false, error: err.message };
  }
});

// 5. Repaint a single trailer unit OR all 3 trailers in the chain
ipcMain.handle('ALM:RepaintTrailerChain', async (event, file, targetRootId, unitIdOrAll, hexColor) => {
  try {
    const data = await readSaveAsync(file);
    createBackupIfNeeded(file);
    const index = indexSiiUnits(data);
    const decoded = decodeTrailerChain(data, targetRootId);
    if (!decoded.selectedChain) throw new Error('Прицеп не найден.');

    const linearTuple = hexToScsLinearTuple(hexColor);
    const targetUnitIds = unitIdOrAll === 'all'
      ? decoded.selectedChain.chainIds
      : [unitIdOrAll];

    let updated = data;
    let paintedCount = 0;

    for (const uid of targetUnitIds) {
      const tUnit = index.units.get(uid);
      if (!tUnit) continue;
      for (const accId of (tUnit.arrays.accessories || [])) {
        const acc = index.units.get(accId);
        if (!acc) continue;
        if (acc.type === 'vehicle_paint_job_accessory') {
          let newAcc = acc.fullText;
          if (/base_color\s*:/.test(newAcc)) {
            newAcc = newAcc.replace(/base_color\s*:\s*\([^)]+\)/g, `base_color: ${linearTuple}`);
          } else {
            newAcc = newAcc.replace(/\{/, `{\n base_color: ${linearTuple}`);
          }
          updated = updated.replace(acc.fullText, newAcc);
          paintedCount++;
        }
      }
    }

    fs.writeFileSync(file, updated, 'utf8');
    notificationSuccess('Покраска применена', `Обновлено блоков покраски: ${paintedCount}`);
    return { success: true, paintedCount };
  } catch (err) {
    notificationError('Ошибка покраски', err.message);
    return { success: false, error: err.message };
  }
});

// 6. Update License Plate on Unit #1, #2, #3, or all 3 units
ipcMain.handle('ALM:UpdateTrailerChainPlate', async (event, file, targetRootId, unitIdOrAll, newPlateValue) => {
  try {
    const data = await readSaveAsync(file);
    createBackupIfNeeded(file);
    const index = indexSiiUnits(data);
    const decoded = decodeTrailerChain(data, targetRootId);
    if (!decoded.selectedChain) throw new Error('Прицеп не найден.');

    const cleanPlate = String(newPlateValue).replace(/^"|"$/g, '');
    const targetIds = unitIdOrAll === 'all' ? decoded.selectedChain.chainIds : [unitIdOrAll];
    let updated = data;

    for (const uid of targetIds) {
      const u = index.units.get(uid);
      if (!u) continue;
      const newBlock = u.fullText.replace(
        /license_plate\s*:\s*"[^"]*"/,
        `license_plate: "${cleanPlate}"`
      );
      updated = updated.replace(u.fullText, newBlock);
    }

    fs.writeFileSync(file, updated, 'utf8');
    notificationSuccess('Госномер обновлён', `Номер применён (${targetIds.length} зв.)`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка номера', err.message);
    return { success: false, error: err.message };
  }
});

// 7. Edit or Add an individual accessory on Trailer #1, #2, or #3
ipcMain.handle('ALM:SaveTrailerUnitAccessory', async (event, file, trailerUnitId, existingAccId, newAccText) => {
  try {
    const data = await readSaveAsync(file);
    createBackupIfNeeded(file);
    const index = indexSiiUnits(data);
    const tUnit = index.units.get(trailerUnitId);
    if (!tUnit) throw new Error(`Прицеп ${trailerUnitId} не найден.`);

    const trimmedBlock = String(newAccText || '').trim();
    const headerMatch = trimmedBlock.match(/^([a-zA-Z0-9_]+)\s*:\s*(_nameless\.[a-zA-Z0-9_.]+)\s*\{/);
    if (!headerMatch) {
      throw new Error('Некорректный SII-блок аксессуара (ожидается vehicle_*_accessory : _nameless.xxx { ... }).');
    }
    let blockToInsert = trimmedBlock;
    let newId = headerMatch[2];

    let updated = data;
    if (existingAccId && index.units.has(existingAccId)) {
      // Editing an existing accessory
      const oldAcc = index.units.get(existingAccId);
      if (newId !== existingAccId) {
        // Update reference inside trailer unit too
        const updatedTrailer = tUnit.fullText.split(existingAccId).join(newId);
        updated = updated.replace(tUnit.fullText, updatedTrailer);
      }
      updated = updated.replace(oldAcc.fullText, blockToInsert);
    } else {
      // Adding a brand-new accessory to this specific trailer unit (1, 2, or 3!)
      if (index.units.has(newId)) {
        const freshId = generateUniqueNameless();
        blockToInsert = blockToInsert.split(newId).join(freshId);
        newId = freshId;
      }
      const curAccs = [...(tUnit.arrays.accessories || []), newId];
      const accLines = [` accessories: ${curAccs.length}`];
      curAccs.forEach((aid, idx) => accLines.push(` accessories[${idx}]: ${aid}`));

      let newTrailerText = tUnit.fullText.replace(
        /[ \t]*accessories:\s*\d+(?:\r?\n[ \t]*accessories\[\d+\]:\s*[^\r\n]+)*/,
        accLines.join('\r\n')
      );
      updated = updated.replace(tUnit.fullText, `${newTrailerText}\r\n\r\n${blockToInsert}`);
    }

    fs.writeFileSync(file, updated, 'utf8');
    notificationSuccess('Деталь сохранена', `Обновлён аксессуар ${newId} на ${trailerUnitId}`);
    return { success: true, accessoryId: newId };
  } catch (err) {
    notificationError('Ошибка сохранения детали', err.message);
    return { success: false, error: err.message };
  }
});

// 8. Delete an individual accessory from Trailer #1, #2, or #3
ipcMain.handle('ALM:DeleteTrailerUnitAccessory', async (event, file, trailerUnitId, accIdToDelete) => {
  try {
    const data = await readSaveAsync(file);
    createBackupIfNeeded(file);
    const index = indexSiiUnits(data);
    const tUnit = index.units.get(trailerUnitId);
    if (!tUnit) throw new Error(`Прицеп ${trailerUnitId} не найден.`);

    const remaining = (tUnit.arrays.accessories || []).filter(id => id !== accIdToDelete);
    const accLines = [` accessories: ${remaining.length}`];
    remaining.forEach((aid, idx) => accLines.push(` accessories[${idx}]: ${aid}`));

    const newTrailerText = tUnit.fullText.replace(
      /[ \t]*accessories:\s*\d+(?:\r?\n[ \t]*accessories\[\d+\]:\s*[^\r\n]+)*/,
      accLines.join('\r\n')
    );

    let updated = data.replace(tUnit.fullText, newTrailerText);
    const accUnit = index.units.get(accIdToDelete);
    if (accUnit) {
      updated = updated.replace(accUnit.fullText, '');
    }
    updated = updated.replace(/(\r?\n){3,}/g, '\r\n\r\n');

    fs.writeFileSync(file, updated, 'utf8');
    notificationSuccess('Деталь удалена', `Удалён блок ${accIdToDelete}`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка удаления детали', err.message);
    return { success: false, error: err.message };
  }
});

// 9. Attach, Replace, or Detach Unit #2 or Unit #3 in a chain to build/modify 3-trailer setups live!
ipcMain.handle('ALM:ModifyChainSlot', async (event, file, rootTrailerId, slotNumber /* 2 or 3 */, presetNameOrNull, hexColor = '#2563EB') => {
  try {
    const data = await readSaveAsync(file);
    createBackupIfNeeded(file);
    const index = indexSiiUnits(data);
    const decoded = decodeTrailerChain(data, rootTrailerId);
    if (!decoded.selectedChain) throw new Error('Корневой прицеп не найден.');

    const chainIds = [...decoded.selectedChain.chainIds];
    const targetIdx = slotNumber - 1; // 1 for Unit #2, 2 for Unit #3
    if (targetIdx < 1 || targetIdx > 2) {
      throw new Error('Поддерживается изменение звена №2 или №3.');
    }
    if (targetIdx === 2 && chainIds.length < 2) {
      throw new Error('Сначала добавьте Прицеп №2 перед добавлением Прицепа №3.');
    }

    let updated = data;

    if (!presetNameOrNull) {
      // Detach targetIdx and any subsequent units
      const toRemoveUnitIds = chainIds.slice(targetIdx);
      const prevUnit = index.units.get(chainIds[targetIdx - 1]);
      if (prevUnit) {
        const unlinkedPrev = prevUnit.fullText.replace(/slave_trailer\s*:\s*\S+/, 'slave_trailer: null');
        updated = updated.replace(prevUnit.fullText, unlinkedPrev);
      }
      for (const remId of toRemoveUnitIds) {
        const remU = index.units.get(remId);
        if (!remU) continue;
        for (const aid of (remU.arrays.accessories || [])) {
          const au = index.units.get(aid);
          if (au) updated = updated.replace(au.fullText, '');
        }
        updated = updated.replace(remU.fullText, '');
      }
      updated = updated.replace(/(\r?\n){3,}/g, '\r\n\r\n');
      fs.writeFileSync(file, updated, 'utf8');
      notificationSuccess('Звено отцеплено', `Звено №${slotNumber} удалено из сцепки.`);
      return { success: true };
    }

    // Load preset
    const presets = listAvailablePresets();
    const p = presets.find(x => x.name === presetNameOrNull);
    if (!p || !fs.existsSync(p.filePath)) {
      throw new Error(`Пресет прицепа не найден: ${presetNameOrNull}`);
    }

    let presetText = fs.readFileSync(p.filePath, 'utf8');
    const uniqueIds = [...new Set(presetText.match(/_nameless\.[0-9a-fA-F.]+/g) || [])];
    for (const oldId of uniqueIds) {
      presetText = presetText.split(oldId).join(generateUniqueNameless());
    }

    if (!p.isDolly) {
      const linearColor = hexToScsLinearTuple(hexColor);
      presetText = presetText.replace(/(vehicle_paint_job_accessory\s*:\s*_nameless\.[0-9a-fA-F.]+\s*\{[\s\S]*?\})/g, (b) => {
        return b.replace(/base_color\s*:\s*\([^)]+\)/g, `base_color: ${linearColor}`);
      });
    }
    presetText = presetText.replace(/trailer_definition\s*:\s*\S+/g, 'trailer_definition: null');

    const newIdMatch = presetText.match(/trailer\s*:\s*(_nameless\.[0-9a-fA-F.]+)/);
    const newUnitId = newIdMatch ? newIdMatch[1] : null;
    if (!newUnitId) throw new Error('Не удалось определить ID нового звена.');

    // Preserve downstream slave if replacing middle unit #2 when unit #3 exists
    const downstreamId = chainIds[targetIdx + 1] || 'null';
    presetText = presetText.replace(/slave_trailer\s*:\s*\S+/, `slave_trailer: ${downstreamId}`);

    // Remove old unit at targetIdx if one existed
    if (chainIds[targetIdx]) {
      const oldU = index.units.get(chainIds[targetIdx]);
      if (oldU) {
        for (const aid of (oldU.arrays.accessories || [])) {
          const au = index.units.get(aid);
          if (au) updated = updated.replace(au.fullText, '');
        }
        updated = updated.replace(oldU.fullText, '');
      }
    }

    // Link previous unit -> newUnitId and insert presetText right after previous unit
    const prevUnit = index.units.get(chainIds[targetIdx - 1]);
    if (!prevUnit) throw new Error('Предыдущее звено сцепки не найдено.');
    const linkedPrev = prevUnit.fullText.replace(/slave_trailer\s*:\s*\S+/, `slave_trailer: ${newUnitId}`);
    updated = updated.replace(prevUnit.fullText, `${linkedPrev}\r\n\r\n${presetText}`);
    updated = updated.replace(/(\r?\n){3,}/g, '\r\n\r\n');

    fs.writeFileSync(file, updated, 'utf8');
    notificationSuccess('Звено сцепки обновлено', `Прицеп №${slotNumber}: ${presetNameOrNull}`);
    return { success: true, newUnitId };
  } catch (err) {
    notificationError('Ошибка модификации сцепки', err.message);
    return { success: false, error: err.message };
  }
});

// 10. Export Full 3-Trailer Decoded Report or SII Code
ipcMain.handle('ALM:ExportThreeTrailerData', async (event, file, targetRootId, mode /* 'copy_report' | 'save_report' | 'copy_sii' | 'save_sii' */, rawTextOverride = null) => {
  try {
    const siiText = rawTextOverride || await readSaveAsync(file);
    const index = indexSiiUnits(siiText);
    const decoded = decodeTrailerChain(siiText, targetRootId);
    if (!decoded.selectedChain) throw new Error('Прицеп не найден.');

    let content = '';
    let defaultExt = 'md';
    if (mode.endsWith('report')) {
      content = formatDecodedChainMarkdown(decoded);
      defaultExt = 'md';
    } else {
      const blocks = [];
      if (decoded.trailerDef && decoded.trailerDef.raw) {
        blocks.push(decoded.trailerDef.raw);
      }
      for (const uid of decoded.selectedChain.chainIds) {
        const u = index.units.get(uid);
        if (!u) continue;
        blocks.push(u.fullText);
        for (const aid of (u.arrays.accessories || [])) {
          const au = index.units.get(aid);
          if (au) blocks.push(au.fullText);
        }
      }
      content = blocks.join('\r\n\r\n');
      defaultExt = 'txt';
    }

    if (mode.startsWith('copy_')) {
      clipboard.writeText(content);
      notificationSuccess('Скопировано в буфер', mode === 'copy_report' ? 'Полная расшифровка скопирована!' : 'SII-код всей сцепки скопирован!');
      return { success: true };
    } else {
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: mode === 'save_report' ? 'Сохранить полную расшифровку прицепов' : 'Экспортировать SII-код сцепки',
        defaultPath: `3-Trailers-Decoded.${defaultExt}`,
        filters: [{ name: defaultExt.toUpperCase(), extensions: [defaultExt, 'txt'] }]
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
