const { ipcMain, app } = require('electron');
const fs = require('fs');
const path = require('path');
const fsExtra = require('fs-extra');
const { execSync } = require('child_process');
const decryptAndReadFile = require('../../middleware/decryptAndRead');
const { constructBusJobLogData } = require('../../middleware/ConstructAndDeploy');
const { notificationSuccess, notificationWarning, notificationError } = require('../../middleware/notifications');
const {
  indexSiiUnits,
  loadDatabases,
  decodeTrailerChain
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

function detectGameFromSavePath(file) {
  if (file && /American Truck Simulator/i.test(file)) return 'ATS';
  return 'ETS2';
}

function getGameDocumentsDir(game = 'ETS2') {
  const docs = app.getPath('documents');
  return path.join(docs, game === 'ATS' ? 'American Truck Simulator' : 'Euro Truck Simulator 2');
}

function generateNameless() {
  const s1 = Math.floor(Math.random() * 0x1000).toString(16).padStart(3, '0');
  const s2 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  const s3 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `_nameless.${s1}.${s2}.${s3}`;
}

// ============================================================================
// 1. Project-ALM Smart Local Mod Analyzer & Auto-Converter
// ============================================================================

const HOOKUP_BLOCK_REGEX = /(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\s*:\s*[a-zA-Z0-9_.]+\s*\{[\s\S]*?\}/g;
const VEH_ACC_BLOCK_REGEX = /vehicle_(?:accessory|addon_accessory|wheel_accessory|paint_job_accessory|drv_plate_accessory|cargo_accessory)\s*:\s*_nameless\.[a-zA-Z0-9_.]+\s*\{[\s\S]*?\}/g;

function autoConvertStandardSiiToAlm(text, fileName) {
  // Converts standard SCS accessory_addon_data / steering wheel / interior definitions to ALM hookup format
  const convertedHookups = [];
  const stdAddonRegex = /accessory_(?:addon|addon_int|interior)_data\s*:\s*([a-zA-Z0-9_.]+)\s*\{([\s\S]*?)\}/g;
  let m;
  while ((m = stdAddonRegex.exec(text)) !== null) {
    const rawId = m[1];
    const body = m[2];
    const extModel = (body.match(/exterior_model\s*:\s*"([^"]+)"/) || [])[1];
    const intModel = (body.match(/interior_model\s*:\s*"([^"]+)"/) || [])[1];
    const model = intModel || extModel || (body.match(/model\s*:\s*"([^"]+)"/) || [])[1];
    if (!model) continue;

    const variant = (body.match(/variant\s*:\s*([a-zA-Z0-9_]+)/) || [])[1];
    const look = (body.match(/look\s*:\s*([a-zA-Z0-9_]+)/) || [])[1];
    const cleanSlug = rawId.replace(/[^a-zA-Z0-9_.]/g, '_').toLowerCase();
    const hookupId = cleanSlug.endsWith('.addon_hookup') ? cleanSlug : `${cleanSlug}.alm.addon_hookup`;

    const lines = [
      `accessory_hookup_int_data : ${hookupId} {`,
      ` model: "${model}"`
    ];
    if (variant) lines.push(` variant: ${variant}`);
    if (look) lines.push(` look: ${look}`);
    lines.push('}');
    convertedHookups.push({
      id: hookupId,
      model,
      isSteering: /steering_w/i.test(fileName) || /steering_w/i.test(text),
      block: lines.join('\n')
    });
  }
  return convertedHookups;
}

function scanModDirectory(modFolder) {
  const resolved = path.resolve(modFolder);
  if (!fs.existsSync(resolved)) {
    throw new Error('Папка мода не существует.');
  }

  let copySourceDir = null;
  for (const candidate of ['copy_to_docs', 'modfiles', 'Copy_To_Docs', 'ModFiles']) {
    const p = path.join(resolved, candidate);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) {
      copySourceDir = p;
      break;
    }
  }

  const textFiles = [];
  const entries = fs.readdirSync(resolved, { withFileTypes: true });
  for (const e of entries) {
    if (e.isFile() && (e.name.endsWith('.txt') || e.name.endsWith('.sii'))) {
      textFiles.push(path.join(resolved, e.name));
    } else if (e.isDirectory() && e.name !== 'copy_to_docs' && e.name !== 'modfiles') {
      const subPath = path.join(resolved, e.name);
      for (const se of fs.readdirSync(subPath, { withFileTypes: true })) {
        if (se.isFile() && (se.name.endsWith('.txt') || se.name.endsWith('.sii'))) {
          textFiles.push(path.join(subPath, se.name));
        }
      }
    }
  }

  const hookupBlocks = new Map();
  const accessoryBlocks = [];
  const autoConverted = [];

  for (const tf of textFiles) {
    const content = fs.readFileSync(tf, 'utf8');
    let hm;
    HOOKUP_BLOCK_REGEX.lastIndex = 0;
    while ((hm = HOOKUP_BLOCK_REGEX.exec(content)) !== null) {
      const idMatch = hm[0].match(/:\s*([a-zA-Z0-9_.]+)\s*\{/);
      const id = idMatch ? idMatch[1] : `item_${hookupBlocks.size}`;
      hookupBlocks.set(id, hm[0]);
    }

    let am;
    VEH_ACC_BLOCK_REGEX.lastIndex = 0;
    while ((am = VEH_ACC_BLOCK_REGEX.exec(content)) !== null) {
      accessoryBlocks.push(am[0]);
    }

    if (hookupBlocks.size === 0) {
      const conv = autoConvertStandardSiiToAlm(content, path.basename(tf));
      for (const c of conv) {
        hookupBlocks.set(c.id, c.block);
        autoConverted.push(c);
      }
    }
  }

  // Determine recommended ALM install mode
  let detectedMode = 'paste_only';
  const allAccText = accessoryBlocks.join('\n');
  if (accessoryBlocks.length > 0) {
    if (/trailer_owned|\/trailer\//i.test(allAccText)) {
      detectedMode = 'trailer';
    } else {
      detectedMode = 'truck';
    }
  } else if (hookupBlocks.size > 0) {
    detectedMode = 'addon_slot';
  }

  const copySubfolders = copySourceDir
    ? fs.readdirSync(copySourceDir).filter(f => fs.statSync(path.join(copySourceDir, f)).isDirectory())
    : [];

  return {
    modFolder: resolved,
    modName: path.basename(resolved),
    copySourceDir,
    copySubfolders,
    textFileCount: textFiles.length,
    hookupIds: Array.from(hookupBlocks.keys()),
    hookupBlocks: Array.from(hookupBlocks.values()),
    accessoryCount: accessoryBlocks.length,
    accessoryBlocks,
    autoConvertedCount: autoConverted.length,
    detectedMode
  };
}

ipcMain.handle('ALM:InspectModFolder', async (event, modFolder) => {
  try {
    const info = scanModDirectory(modFolder);
    return { success: true, info };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Get available hookup slots on Truck OR Trailer #1/#2/#3 with Project-ALM friendly names!
ipcMain.handle('ALM:GetTargetHookupSlots', async (event, file, targetType = 'truck', targetRootTrailerId = null) => {
  try {
    const data = await readSaveAsync(file);
    const index = indexSiiUnits(data);
    const dbs = loadDatabases();

    let targetUnits = [];
    if (targetType === 'truck') {
      const player = (index.byType.get('player') || [])[0];
      const truckId = player?.attrs.assigned_truck || ((data.match(/\bvehicle\s*:\s*(_nameless\.\S+)/) || [])[1]);
      const truckUnit = truckId ? index.units.get(truckId) : null;
      if (truckUnit) targetUnits.push({ label: `Активный тягач (${truckId})`, unit: truckUnit });
    } else {
      const decoded = decodeTrailerChain(data, targetRootTrailerId);
      if (decoded.selectedChain) {
        decoded.selectedChain.chainIds.forEach((uid, idx) => {
          const u = index.units.get(uid);
          if (u) {
            if (targetType === 'all_trailers' || targetType === `trailer_${idx + 1}` || targetType === uid) {
              targetUnits.push({ label: `Прицеп №${idx + 1} (${uid})`, unit: u });
            }
          }
        });
      }
    }

    const slots = [];
    for (const tu of targetUnits) {
      for (const accId of (tu.unit.arrays.accessories || [])) {
        const acc = index.units.get(accId);
        if (!acc || acc.type !== 'vehicle_addon_accessory') continue;
        const dataPath = acc.attrs.data_path || '';
        const hookupMatches = [...acc.fullText.matchAll(/slot_hookup\[(\d+)\]\s*:\s*"?([^"\r\n]+)"?/g)];
        for (const hm of hookupMatches) {
          const hookupIdx = parseInt(hm[1], 10);
          const rawHookup = hm[2].trim();
          if (!rawHookup || rawHookup === '0' || rawHookup === '""') continue;
          const cleanKey = rawHookup.split(':')[0].trim().toLowerCase();
          const friendly = dbs.hookupsMap.get(cleanKey) || null;
          slots.push({
            unitId: tu.unit.id,
            unitLabel: tu.label,
            accessoryId: acc.id,
            dataPath,
            hookupIndex: hookupIdx,
            currentHookup: rawHookup,
            friendlyName: friendly,
            displayLabel: `${tu.label} | Слот [${hookupIdx}]: ${friendly ? `${friendly} (${rawHookup})` : rawHookup}`
          });
        }
      }
    }

    return { success: true, slots };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Install Local Mod (Supports Truck, Trailer #1, Trailer #2, Trailer #3, All 3 Trailers, Addon Slot, or Paste-Only)
ipcMain.handle('ALM:InstallLocalMod', async (event, payload) => {
  try {
    const {
      file,
      modFolder,
      installMode, // 'truck' | 'trailer_1' | 'trailer_2' | 'trailer_3' | 'all_trailers' | 'addon_slot' | 'paste_only'
      targetRootTrailerId,
      slotTarget // { accessoryId, hookupIndex, chosenHookupId }
    } = payload;

    if (!file || !fs.existsSync(file)) throw new Error('Выберите сохранение.');
    const scan = scanModDirectory(modFolder);
    const game = detectGameFromSavePath(file);
    const gameDocsDir = getGameDocumentsDir(game);

    // 1. Copy mod files to Documents/<Game>/ if present
    const copiedFolders = [];
    if (scan.copySourceDir && fs.existsSync(scan.copySourceDir)) {
      const items = fs.readdirSync(scan.copySourceDir);
      for (const item of items) {
        const srcPath = path.join(scan.copySourceDir, item);
        const dstPath = path.join(gameDocsDir, item);
        fsExtra.ensureDirSync(path.dirname(dstPath));
        await fsExtra.copy(srcPath, dstPath, { overwrite: true });
        copiedFolders.push(item);
      }
    }

    // 2. Read & backup save
    let data = await readSaveAsync(file);
    createBackup(file);
    let index = indexSiiUnits(data);

    // 3. Inject hookup definitions into bus_job_log
    if (scan.hookupBlocks.length > 0) {
      const busLogs = index.byType.get('bus_job_log') || [];
      if (busLogs.length === 0) {
        throw new Error('Секция bus_job_log не найдена в сохранении.');
      }
      const busLog = busLogs[0];
      const existingEntries = new Set((busLog.arrays.entries || []).map(e => e.trim()));
      const newBlocksToAppend = [];

      for (let i = 0; i < scan.hookupIds.length; i++) {
        const hid = scan.hookupIds[i];
        const hblock = scan.hookupBlocks[i];
        if (!existingEntries.has(hid)) {
          existingEntries.add(hid);
          newBlocksToAppend.push(hblock);
        } else if (index.units.has(hid)) {
          // Update existing definition block in place
          const oldUnit = index.units.get(hid);
          data = data.replace(oldUnit.fullText, hblock);
        }
      }

      const finalEntries = Array.from(existingEntries);
      const busLines = [
        `bus_job_log : ${busLog.id} {`,
        ` version: ${busLog.attrs.version || '0'}`,
        ` entries: ${finalEntries.length}`
      ];
      finalEntries.forEach((eid, idx) => busLines.push(` entries[${idx}]: ${eid}`));
      busLines.push('}');

      const replacementBus = newBlocksToAppend.length > 0
        ? `${busLines.join('\r\n')}\r\n\r\n${newBlocksToAppend.join('\r\n\r\n')}`
        : busLines.join('\r\n');

      data = data.replace(busLog.fullText, replacementBus);
      index = indexSiiUnits(data);
    }

    // 4. Attach accessories or replace slot_hookup according to installMode
    const appendAccessoriesToUnit = (unitId, rawBlocks) => {
      const targetUnit = index.units.get(unitId);
      if (!targetUnit) return 0;
      const curAccs = [...(targetUnit.arrays.accessories || [])];
      const clonedBlocks = [];

      for (const blk of rawBlocks) {
        let freshBlk = blk;
        const ids = [...new Set(freshBlk.match(/_nameless\.[a-zA-Z0-9_.]+/g) || [])];
        for (const oid of ids) {
          freshBlk = freshBlk.split(oid).join(generateNameless());
        }
        const m = freshBlk.match(/:\s*(_nameless\.[a-zA-Z0-9_.]+)\s*\{/);
        if (m) {
          curAccs.push(m[1]);
          clonedBlocks.push(freshBlk);
        }
      }

      if (clonedBlocks.length === 0) return 0;
      const accLines = [` accessories: ${curAccs.length}`];
      curAccs.forEach((aid, idx) => accLines.push(` accessories[${idx}]: ${aid}`));

      const newUnitHeader = targetUnit.fullText.replace(
        /[ \t]*accessories:\s*\d+(?:\r?\n[ \t]*accessories\[\d+\]:\s*[^\r\n]+)*/,
        accLines.join('\r\n')
      );
      data = data.replace(targetUnit.fullText, `${newUnitHeader}\r\n\r\n${clonedBlocks.join('\r\n\r\n')}`);
      index = indexSiiUnits(data);
      return clonedBlocks.length;
    };

    let attachedCount = 0;
    if (installMode === 'truck') {
      const player = (index.byType.get('player') || [])[0];
      const truckId = player?.attrs.assigned_truck || ((data.match(/\bvehicle\s*:\s*(_nameless\.\S+)/) || [])[1]);
      if (!truckId) throw new Error('Назначенный грузовик не найден.');
      attachedCount += appendAccessoriesToUnit(truckId, scan.accessoryBlocks);
    } else if (installMode.startsWith('trailer_') || installMode === 'all_trailers') {
      const decoded = decodeTrailerChain(data, targetRootTrailerId);
      if (!decoded.selectedChain) throw new Error('Назначенный прицеп не найден.');
      const chainIds = decoded.selectedChain.chainIds;
      if (installMode === 'all_trailers') {
        for (const uid of chainIds) {
          attachedCount += appendAccessoriesToUnit(uid, scan.accessoryBlocks);
        }
      } else {
        const slotNum = parseInt(installMode.split('_')[1], 10);
        const uid = chainIds[slotNum - 1];
        if (!uid) throw new Error(`Прицеп №${slotNum} отсутствует в выбранной сцепке.`);
        attachedCount += appendAccessoriesToUnit(uid, scan.accessoryBlocks);
      }
    } else if (installMode === 'addon_slot') {
      if (!slotTarget || !slotTarget.accessoryId) {
        throw new Error('Выберите слот аксессуара для замены.');
      }
      const chosenHookup = slotTarget.chosenHookupId || scan.hookupIds[0];
      if (!chosenHookup) throw new Error('В папке мода не найдены hookup-элементы.');
      const accUnit = index.units.get(slotTarget.accessoryId);
      if (!accUnit) throw new Error('Целевой аксессуар не найден в сохранении.');
      const re = new RegExp(`(slot_hookup\\[${slotTarget.hookupIndex}\\]\\s*:\\s*)"?[^"\\r\\n]+"?`);
      const updatedAcc = accUnit.fullText.replace(re, `$1"${chosenHookup}"`);
      data = data.replace(accUnit.fullText, updatedAcc);
      attachedCount = 1;
    }

    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess(
      'Project: ALM — Мод установлен',
      `Записей bus_job_log: ${scan.hookupIds.length}, деталей: ${attachedCount}, папок в Документы: ${copiedFolders.length}`
    );
    return {
      success: true,
      hookupsAdded: scan.hookupIds.length,
      attachedCount,
      copiedFolders
    };
  } catch (err) {
    notificationError('Ошибка установки мода', err.message);
    return { success: false, error: err.message };
  }
});

// List all installed local mods (Form_ViewMods)
ipcMain.handle('ALM:ListInstalledLocalMods', async (event, file) => {
  try {
    const data = await readSaveAsync(file);
    const index = indexSiiUnits(data);
    const busLogs = index.byType.get('bus_job_log') || [];
    const entries = busLogs[0]?.arrays.entries || [];

    const mods = entries.map((eid) => {
      const cleanId = eid.trim();
      const u = index.units.get(cleanId);
      // Count references across save accessories
      const escaped = cleanId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const refMatches = data.match(new RegExp(`slot_hookup\\[\\d+\\]\\s*:\\s*"?${escaped}(?::[^"\\r\\n]*)?"?`, 'g')) || [];
      return {
        id: cleanId,
        type: u ? u.type : 'bus_job_log_entry',
        model: u ? (u.attrs.model || u.attrs.data_path || '—') : '—',
        usageCount: refMatches.length,
        raw: u ? u.fullText : ''
      };
    });

    return { success: true, mods };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Multi-select uninstall local mods cleanly
ipcMain.handle('ALM:UninstallLocalMods', async (event, file, modIdsToRemove) => {
  try {
    if (!Array.isArray(modIdsToRemove) || modIdsToRemove.length === 0) {
      throw new Error('Не выбрано ни одной модификации для удаления.');
    }
    let data = await readSaveAsync(file);
    createBackup(file);
    const index = indexSiiUnits(data);
    const removeSet = new Set(modIdsToRemove.map(x => x.trim()));

    const busLog = (index.byType.get('bus_job_log') || [])[0];
    if (!busLog) throw new Error('Секция bus_job_log не найдена.');

    const remainingEntries = (busLog.arrays.entries || [])
      .map(e => e.trim())
      .filter(e => !removeSet.has(e));

    const busLines = [
      `bus_job_log : ${busLog.id} {`,
      ` version: ${busLog.attrs.version || '0'}`,
      ` entries: ${remainingEntries.length}`
    ];
    remainingEntries.forEach((eid, idx) => busLines.push(` entries[${idx}]: ${eid}`));
    busLines.push('}');

    data = data.replace(busLog.fullText, busLines.join('\r\n'));

    for (const rid of removeSet) {
      const u = index.units.get(rid);
      if (u) {
        data = data.replace(u.fullText, '');
      }
      // Replace dangling slot_hookup references with harmless smalllight1.addon_hookup so game won't crash
      const esc = rid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      data = data.replace(
        new RegExp(`(slot_hookup\\[\\d+\\]\\s*:\\s*)"?${esc}(?::[^"\\r\\n]*)?"?`, 'g'),
        '$10'
      );
    }

    data = data.replace(/(\r?\n){3,}/g, '\r\n\r\n');
    fs.writeFileSync(file, data, 'utf8');
    notificationSuccess('Моды удалены', `Удалено локальных модификаций: ${removeSet.size}`);
    return { success: true, removedCount: removeSet.size };
  } catch (err) {
    notificationError('Ошибка удаления модов', err.message);
    return { success: false, error: err.message };
  }
});

// ============================================================================
// 2. Project-ALM PMD / MAT / TOBJ Binary Path Converter & Undo
// ============================================================================

function parsePmdMaterials(buf) {
  if (buf.length < 64) throw new Error('Файл .pmd слишком мал.');
  const version = buf.readUInt32LE(0);
  if (version !== 4) throw new Error(`Неподдерживаемая версия PMD: ${version} (ожидалась 4).`);
  const materialCnt = buf.readUInt32LE(4);
  const lookCnt = buf.readUInt32LE(8);
  const materialBlockSize = buf.readUInt32LE(0x20);
  const materialOffset = buf.readUInt32LE(0x38);
  const materialDataOffset = buf.readUInt32LE(0x3C);

  const totalPtrs = materialCnt * lookCnt;
  const paths = [];
  for (let i = 0; i < totalPtrs; i++) {
    const strOff = buf.readUInt32LE(materialOffset + i * 4);
    let end = strOff;
    while (end < buf.length && buf[end] !== 0) end++;
    paths.push(buf.slice(strOff, end).toString('utf8'));
  }
  return {
    version,
    materialCnt,
    lookCnt,
    materialBlockSize,
    materialOffset,
    materialDataOffset,
    paths
  };
}

function rewritePmdMaterials(buf, newPaths) {
  const info = parsePmdMaterials(buf);
  if (newPaths.length !== info.paths.length) {
    throw new Error('Количество путей материалов не совпадает.');
  }

  const headBuf = Buffer.from(buf.slice(0, info.materialOffset));
  const ptrTableBuf = Buffer.alloc(newPaths.length * 4);
  const strChunks = [];
  let relOffset = 0;

  for (let i = 0; i < newPaths.length; i++) {
    ptrTableBuf.writeUInt32LE(info.materialDataOffset + relOffset, i * 4);
    const sBuf = Buffer.from(newPaths[i] + '\0', 'utf8');
    strChunks.push(sBuf);
    relOffset += sBuf.length;
  }

  headBuf.writeUInt32LE(relOffset, 0x20); // Update material_block_size
  return Buffer.concat([headBuf, ptrTableBuf, ...strChunks]);
}

function rewriteBinaryTobj(buf, transformFn) {
  // Binary TOBJ magic: 01 0A B1 70, string length uint32 LE at 0x28, string at 0x30
  if (buf.length >= 0x30 && buf.readUInt32LE(0) === 0x70B10A01) {
    const strLen = buf.readUInt32LE(0x28);
    if (0x30 + strLen <= buf.length) {
      const oldPath = buf.slice(0x30, 0x30 + strLen).toString('utf8');
      const newPath = transformFn(oldPath);
      if (newPath === oldPath) return null;
      const newStrBuf = Buffer.from(newPath, 'utf8');
      const header = Buffer.from(buf.slice(0, 0x30));
      header.writeUInt32LE(newStrBuf.length, 0x28);
      return Buffer.concat([header, newStrBuf]);
    }
  }
  return null;
}

function walkFilesByExt(rootDir, exts) {
  const results = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (exts.some(ext => entry.name.toLowerCase().endsWith(ext))) {
        results.push(full);
      }
    }
  }
  walk(rootDir);
  return results;
}

ipcMain.handle('ALM:ScanPmdFolder', async (event, folderPath) => {
  try {
    if (!folderPath || !fs.existsSync(folderPath)) throw new Error('Папка не выбрана.');
    const pmdFiles = walkFilesByExt(folderPath, ['.pmd']);
    const matFiles = walkFilesByExt(folderPath, ['.mat']);
    const tobjFiles = walkFilesByExt(folderPath, ['.tobj']);
    const bakFiles = walkFilesByExt(folderPath, ['.alm_bak']);

    const pmdDetails = pmdFiles.map(fp => {
      try {
        const buf = fs.readFileSync(fp);
        const parsed = parsePmdMaterials(buf);
        return {
          file: fp,
          relPath: path.relative(folderPath, fp),
          looks: parsed.lookCnt,
          materialsPerLook: parsed.materialCnt,
          paths: parsed.paths
        };
      } catch (e) {
        return { file: fp, relPath: path.relative(folderPath, fp), error: e.message, paths: [] };
      }
    });

    return {
      success: true,
      counts: {
        pmd: pmdFiles.length,
        mat: matFiles.length,
        tobj: tobjFiles.length,
        backups: bakFiles.length
      },
      pmdDetails
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:ConvertPmdPaths', async (event, folderPath, oldPrefix, newPrefix) => {
  try {
    if (!folderPath || !fs.existsSync(folderPath)) throw new Error('Папка не найдена.');
    const fromStr = String(oldPrefix || '').trim();
    const toStr = String(newPrefix || '').trim();
    if (!fromStr || !toStr) throw new Error('Укажите исходный префикс пути и новый путь (например /home/my_mod/).');

    const transformPath = (p) => p.includes(fromStr) ? p.split(fromStr).join(toStr) : p;

    let pmdUpdated = 0;
    let matUpdated = 0;
    let tobjUpdated = 0;

    for (const fp of walkFilesByExt(folderPath, ['.pmd'])) {
      const buf = fs.readFileSync(fp);
      const info = parsePmdMaterials(buf);
      const nextPaths = info.paths.map(transformPath);
      if (nextPaths.some((np, i) => np !== info.paths[i])) {
        if (!fs.existsSync(fp + '.alm_bak')) fs.copyFileSync(fp, fp + '.alm_bak');
        fs.writeFileSync(fp, rewritePmdMaterials(buf, nextPaths));
        pmdUpdated++;
      }
    }

    for (const fp of walkFilesByExt(folderPath, ['.mat'])) {
      const txt = fs.readFileSync(fp, 'utf8');
      if (txt.includes(fromStr)) {
        if (!fs.existsSync(fp + '.alm_bak')) fs.copyFileSync(fp, fp + '.alm_bak');
        fs.writeFileSync(fp, txt.split(fromStr).join(toStr), 'utf8');
        matUpdated++;
      }
    }

    for (const fp of walkFilesByExt(folderPath, ['.tobj'])) {
      const buf = fs.readFileSync(fp);
      const binRes = rewriteBinaryTobj(buf, transformPath);
      if (binRes) {
        if (!fs.existsSync(fp + '.alm_bak')) fs.copyFileSync(fp, fp + '.alm_bak');
        fs.writeFileSync(fp, binRes);
        tobjUpdated++;
      } else {
        const txt = buf.toString('utf8');
        if (txt.includes('map') && txt.includes(fromStr)) {
          if (!fs.existsSync(fp + '.alm_bak')) fs.copyFileSync(fp, fp + '.alm_bak');
          fs.writeFileSync(fp, txt.split(fromStr).join(toStr), 'utf8');
          tobjUpdated++;
        }
      }
    }

    notificationSuccess('Конвертация путей завершена', `PMD: ${pmdUpdated}, MAT: ${matUpdated}, TOBJ: ${tobjUpdated}`);
    return { success: true, pmdUpdated, matUpdated, tobjUpdated };
  } catch (err) {
    notificationError('Ошибка конвертации путей', err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:UndoPmdPaths', async (event, folderPath) => {
  try {
    const baks = walkFilesByExt(folderPath, ['.alm_bak']);
    let restored = 0;
    for (const bak of baks) {
      const orig = bak.slice(0, -'.alm_bak'.length);
      fs.copyFileSync(bak, orig);
      fs.unlinkSync(bak);
      restored++;
    }
    notificationSuccess('Откат путей выполнен', `Восстановлено файлов: ${restored}`);
    return { success: true, restored };
  } catch (err) {
    notificationError('Ошибка отката', err.message);
    return { success: false, error: err.message };
  }
});

// ============================================================================
// 3. Project-ALM ETS2 / ATS config.cfg Editor & Save Backup Rollback
// ============================================================================

function checkIfGameRunning() {
  try {
    const out = execSync('tasklist /FI "IMAGENAME eq eurotrucks2.exe" /NH', { encoding: 'utf8', windowsHide: true });
    const outAts = execSync('tasklist /FI "IMAGENAME eq amtrucks.exe" /NH', { encoding: 'utf8', windowsHide: true });
    return {
      ets2Running: /eurotrucks2\.exe/i.test(out),
      atsRunning: /amtrucks\.exe/i.test(outAts)
    };
  } catch (_) {
    return { ets2Running: false, atsRunning: false };
  }
}

const TRACKED_CVARS = [
  'g_developer',
  'g_console',
  'g_save_format',
  'g_flyspeed',
  'r_buffer_page_size',
  'g_traffic',
  'g_minicon',
  'g_fps'
];

ipcMain.handle('ALM:ReadGameConfig', async (event, game = 'ETS2') => {
  try {
    const running = checkIfGameRunning();
    const cfgPath = path.join(getGameDocumentsDir(game), 'config.cfg');
    if (!fs.existsSync(cfgPath)) {
      return {
        success: false,
        running,
        cfgPath,
        error: `Файл ${cfgPath} не найден.`
      };
    }

    const content = fs.readFileSync(cfgPath, 'utf8');
    const values = {};
    for (const cvar of TRACKED_CVARS) {
      const m = content.match(new RegExp(`uset\\s+${cvar}\\s+"([^"]*)"`));
      values[cvar] = m ? m[1] : null;
    }

    return {
      success: true,
      running,
      cfgPath,
      values
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:SaveGameConfig', async (event, game = 'ETS2', updates = {}) => {
  try {
    const running = checkIfGameRunning();
    if ((game === 'ETS2' && running.ets2Running) || (game === 'ATS' && running.atsRunning)) {
      notificationWarning('Игра запущена!', 'Закройте ETS2/ATS перед изменением config.cfg, иначе игра перезапишет настройки!');
      return { success: false, error: 'Игра запущена. Закройте игру перед редактированием config.cfg!' };
    }

    const cfgPath = path.join(getGameDocumentsDir(game), 'config.cfg');
    if (!fs.existsSync(cfgPath)) throw new Error(`Файл ${cfgPath} не найден.`);

    fs.copyFileSync(cfgPath, cfgPath + '.alm_bak');
    let content = fs.readFileSync(cfgPath, 'utf8');

    for (const [key, val] of Object.entries(updates)) {
      if (val === null || val === undefined) continue;
      const re = new RegExp(`(uset\\s+${key}\\s+)"[^"]*"`);
      if (re.test(content)) {
        content = content.replace(re, `$1"${val}"`);
      } else {
        content += `\r\nuset ${key} "${val}"`;
      }
    }

    fs.writeFileSync(cfgPath, content, 'utf8');
    notificationSuccess('Config.cfg сохранён', `Настройки ${game} успешно обновлены!`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка config.cfg', err.message);
    return { success: false, error: err.message };
  }
});

// List & Restore Save Backups
ipcMain.handle('ALM:ListSaveBackups', async (event, file) => {
  try {
    if (!file) return { success: true, backups: [] };
    const bakDir = path.join(path.dirname(file), 'alm_backups');
    if (!fs.existsSync(bakDir)) return { success: true, backups: [] };
    const backups = fs.readdirSync(bakDir)
      .filter(f => f.endsWith('.sii.bak'))
      .map(f => {
        const full = path.join(bakDir, f);
        const st = fs.statSync(full);
        return {
          name: f,
          path: full,
          size: st.size,
          mtime: st.mtime.toISOString()
        };
      })
      .sort((a, b) => b.mtime.localeCompare(a.mtime));
    return { success: true, backups };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('ALM:RestoreSaveBackup', async (event, file, backupPath) => {
  try {
    if (!file || !backupPath || !fs.existsSync(backupPath)) {
      throw new Error('Резервная копия не найдена.');
    }
    fs.copyFileSync(backupPath, file);
    notificationSuccess('Сохранение восстановлено', `Откат к ${path.basename(backupPath)} выполнен.`);
    return { success: true };
  } catch (err) {
    notificationError('Ошибка отката сохранения', err.message);
    return { success: false, error: err.message };
  }
});

// Combined Project-ALM ETS2 + ATS Engine & Transmission JSON Catalog
ipcMain.handle('ALM:GetAlmCatalogs', async () => {
  try {
    const dataDir = path.join(__dirname, '../../alm/data');
    const loadJson = (fn) => {
      const p = path.join(dataDir, fn);
      return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')) : {};
    };
    return {
      success: true,
      ets2Engines: loadJson('ETS2-Engines.json'),
      ets2Transmissions: loadJson('ETS2-Transmissions.json'),
      atsEngines: loadJson('ATS-Engines.json'),
      atsTransmissions: loadJson('ATS-Transmissions.json')
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});
