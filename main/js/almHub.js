let currentAlmModFolder = '';
let currentAlmModScan = null;
let cachedInstalledMods = [];
let currentPmdFolder = '';

// Truck Registration State
let truckPartsCatalog = null;
let currentTruckData = null;
let currentTruckGroupFilter = 'all';
let activeTruckModalAccId = null;

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function switchAlmTab(tabKey, btn) {
  document.querySelectorAll('#almMainTabs .h-tab').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.querySelectorAll('.alm-tab-pane').forEach(p => p.style.display = 'none');
  const pane = document.getElementById(`almTab_${tabKey}`);
  if (pane) pane.style.display = 'block';

  if (tabKey === 'trucks') loadTruckRegistration();
  if (tabKey === 'viewmods') loadInstalledMods();
  if (tabKey === 'config') {
    loadGameConfig();
    loadBackupsList();
  }
}

// ============================================================================
// TAB 1: ПРОПИСКА ГРУЗОВИКОВ (Truck Registration & Hybrid Coding)
// ============================================================================

async function initTruckCatalog() {
  if (truckPartsCatalog) return;
  const res = await window.electronAPI.ALM_GetTruckPartsCatalog();
  if (res?.success && res.catalog) {
    truckPartsCatalog = res.catalog;
    populateDonorTruckDropdown();
  }
}

function populateDonorTruckDropdown() {
  if (!truckPartsCatalog) return;
  const sel = document.getElementById('donorTruckSelect');
  const keys = Object.keys(truckPartsCatalog).sort((a, b) =>
    (truckPartsCatalog[a].brandLabel || a).localeCompare(truckPartsCatalog[b].brandLabel || b)
  );
  sel.innerHTML = keys.map(k =>
    `<option value="${escHtml(k)}" ${k === 'scania.s_2016' ? 'selected' : ''}>${escHtml(truckPartsCatalog[k].brandLabel)}</option>`
  ).join('');
  onDonorTruckChange();
}

function onDonorTruckChange() {
  if (!truckPartsCatalog) return;
  const truckKey = document.getElementById('donorTruckSelect').value;
  const catsObj = truckPartsCatalog[truckKey]?.categories || {};
  const catSel = document.getElementById('donorCategorySelect');
  const catKeys = Object.keys(catsObj).sort((a, b) =>
    (catsObj[a].labelRu || a).localeCompare(catsObj[b].labelRu || b)
  );
  catSel.innerHTML = catKeys.map(ck =>
    `<option value="${escHtml(ck)}" ${ck === 'b_grill' ? 'selected' : ''}>${escHtml(catsObj[ck].labelRu)} (${catsObj[ck].items.length})</option>`
  ).join('');
  onDonorCategoryChange();
}

function onDonorCategoryChange() {
  if (!truckPartsCatalog) return;
  const truckKey = document.getElementById('donorTruckSelect').value;
  const catKey = document.getElementById('donorCategorySelect').value;
  const items = truckPartsCatalog[truckKey]?.categories?.[catKey]?.items || [];
  const partSel = document.getElementById('donorPartSelect');
  partSel.innerHTML = items.map(it =>
    `<option value="${escHtml(it.dataPath)}" data-utype="${escHtml(it.unitType)}">${escHtml(it.name)} — ${escHtml(it.file)}</option>`
  ).join('');
  syncCustomDataPathPreview();
}

function syncCustomDataPathPreview() {
  const partSel = document.getElementById('donorPartSelect');
  const opt = partSel.options[partSel.selectedIndex];
  if (opt && opt.value) {
    document.getElementById('customDataPathInput').value = opt.value;
  }
}

async function loadTruckRegistration(preferredTruckId = null) {
  await initTruckCatalog();
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  const passportBox = document.getElementById('truckPassportBox');
  const partsCard = document.getElementById('truckPartsCard');
  const ownedSel = document.getElementById('ownedTruckSelect');

  if (!file) {
    passportBox.style.display = 'none';
    partsCard.style.display = 'none';
    ownedSel.innerHTML = '<option value="">Сначала выберите профиль и сохранение сверху...</option>';
    return;
  }

  const targetId = preferredTruckId || ownedSel.value || null;
  const res = await window.electronAPI.ALM_DecodeTruckRegistration(file, targetId || null);
  if (!res || !res.success) {
    passportBox.style.display = 'none';
    partsCard.style.display = 'none';
    return;
  }

  const owned = res.ownedTrucks || [];
  currentTruckData = res.selectedTruck || null;

  if (owned.length === 0 || !currentTruckData) {
    ownedSel.innerHTML = '<option value="">В этом сохранении нет купленных грузовиков</option>';
    passportBox.style.display = 'none';
    partsCard.style.display = 'none';
    return;
  }

  ownedSel.innerHTML = owned.map(t =>
    `<option value="${escHtml(t.id)}" ${t.id === currentTruckData.id ? 'selected' : ''}>${escHtml(t.title)}</option>`
  ).join('');

  document.getElementById('btnSetActiveTruck').style.display = currentTruckData.isActive ? 'none' : 'inline-flex';
  document.getElementById('truckGlobalColorPicker').value = currentTruckData.primaryPaintHex || '#E78A4E';

  const s = currentTruckData.summary;
  passportBox.style.display = 'block';
  document.getElementById('truckKpiGrid').innerHTML = `
    <div class="kpi-box"><div class="kpi-label">Модель / База</div><div class="kpi-val" style="font-size:13.5px;">${escHtml(currentTruckData.brandLabel)}</div></div>
    <div class="kpi-box"><div class="kpi-label">Кабина / Шасси</div><div class="kpi-val" style="font-size:12.5px;">${escHtml(s.cabinName.split(' (')[0])} · ${escHtml(s.chassisName.split(' (')[0])}</div></div>
    <div class="kpi-box"><div class="kpi-label">Двигатель / КПП</div><div class="kpi-val" style="font-size:12.5px;">${escHtml(s.engineName.split(' (')[0])} · ${escHtml(s.transName.split(' (')[0])}</div></div>
    <div class="kpi-box"><div class="kpi-label">Госномер / Бак</div><div class="kpi-val" style="font-size:13.5px;">${escHtml(currentTruckData.plate.text)} · ${currentTruckData.fuelPct}%</div></div>
    <div class="kpi-box"><div class="kpi-label">Всего деталей</div><div class="kpi-val">${s.totalParts} шт.</div></div>
    <div class="kpi-box"><div class="kpi-label">Гибрид / ALM Моды</div><div class="kpi-val">${s.hybridPartsCount} гибр. · ${s.localModSlotsCount} ALM</div></div>
  `;

  partsCard.style.display = 'block';
  renderTruckPartsList();
}

function onOwnedTruckChange() {
  const tid = document.getElementById('ownedTruckSelect').value;
  if (tid) loadTruckRegistration(tid);
}

function setTruckGroupFilter(groupKey, btn) {
  currentTruckGroupFilter = groupKey;
  document.querySelectorAll('#truckGroupTabs .h-tab').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderTruckPartsList();
}

function renderTruckPartsList() {
  if (!currentTruckData) return;
  const container = document.getElementById('truckPartsListContainer');
  const q = (document.getElementById('truckPartSearch')?.value || '').toLowerCase().trim();

  const filtered = (currentTruckData.parts || []).filter(p => {
    if (currentTruckGroupFilter === 'hybrid' && !p.isHybrid) return false;
    else if (currentTruckGroupFilter === 'hookups' && p.slots.length === 0) return false;
    else if (currentTruckGroupFilter !== 'all' && currentTruckGroupFilter !== 'hybrid' && currentTruckGroupFilter !== 'hookups') {
      if (p.baseGroup !== currentTruckGroupFilter) return false;
    }

    if (!q) return true;
    return (
      p.categoryRu.toLowerCase().includes(q) ||
      p.partName.toLowerCase().includes(q) ||
      p.dataPath.toLowerCase().includes(q) ||
      p.donorBrand.toLowerCase().includes(q) ||
      p.slots.some(s => s.hookup.toLowerCase().includes(q) || (s.friendlyName || '').toLowerCase().includes(q))
    );
  });

  document.getElementById('truckPartsHeading').innerHTML =
    `<i class="fi fi-rs-list"></i> Прописка узлов тягача (${filtered.length} из ${currentTruckData.parts.length})`;

  if (filtered.length === 0) {
    container.innerHTML = '<div class="hybrid-subtitle" style="padding:12px;">В выбранной категории деталей не найдено.</div>';
    return;
  }

  container.innerHTML = filtered.map(p => {
    const slotsHtml = (p.slots || []).map(sl => `
      <span class="slot-pill ${sl.isLocalMod ? 'local-mod' : ''}">
        [${sl.index}] ${escHtml(sl.friendlyName ? `${sl.friendlyName} (${sl.hookup})` : sl.hookup)}
        ${sl.isLocalMod ? ' ★ ALM' : ''}
      </span>
    `).join('');

    return `
      <div class="part-row" style="align-items:center;">
        <div class="part-main">
          <div class="part-cat">
            ${escHtml(p.categoryRu)}:
            <span style="color:var(--accent-blue);">${escHtml(p.partName)}</span>
            <span class="hybrid-subtitle" style="margin-left:6px;">(${escHtml(p.donorBrand)}${p.offset !== null ? ` · ось offset ${p.offset}` : ''})</span>
            ${p.isHybrid ? '<span class="alm-badge" style="margin-left:6px;">ГИБРИД</span>' : ''}
          </div>
          <div class="part-path">${escHtml(p.dataPath)} <span style="opacity:0.6;">[${escHtml(p.id)}]</span></div>
          ${slotsHtml ? `<div style="margin-top:4px;">${slotsHtml}</div>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
          ${p.colorHex ? `<input type="color" value="${escHtml(p.colorHex)}" onchange="repaintCurrentTruck('${escHtml(p.id)}', this.value)" title="Цвет детали: ${escHtml(p.colorHex)}" style="width:24px; height:22px; border:none; background:none; cursor:pointer;">` : ''}
          <button class="h-btn h-btn-sm" onclick="openTruckPartRawModal('${escHtml(p.id)}')">Прописка / Код</button>
          <button class="h-btn h-btn-sm h-btn-danger" onclick="quickDeleteTruckPart('${escHtml(p.id)}')" title="Удалить узел">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

async function setSelectedTruckActive() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file || !currentTruckData) return;
  const res = await window.electronAPI.ALM_SetAssignedTruck(file, currentTruckData.id);
  if (res?.success) loadTruckRegistration(currentTruckData.id);
}

async function registerChosenPartOnTruck() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file || !currentTruckData) {
    window.indexBridge.Notification('Внимание', 'Сначала выберите сохранение сверху!');
    return;
  }
  const dataPath = document.getElementById('customDataPathInput').value.trim();
  if (!dataPath) {
    window.indexBridge.Notification('Внимание', 'Выберите деталь или введите путь data_path!');
    return;
  }
  const partSel = document.getElementById('donorPartSelect');
  const selOpt = partSel.options[partSel.selectedIndex];
  const isEngineOrTrans = /\/(engine|transmission|cabin|chassis|interior|head_light|data)\//.test(dataPath) || /\/data\.sii$/.test(dataPath);
  const unitType = isEngineOrTrans ? 'vehicle_accessory' : (selOpt?.dataset?.utype || 'vehicle_addon_accessory');
  const hexColor = document.getElementById('registerPartColor').value || '#FFFFFF';
  const mode = document.getElementById('registerModeSelect').value;

  const res = await window.electronAPI.ALM_RegisterTruckPart({
    file,
    truckId: currentTruckData.id,
    dataPath,
    unitType,
    hexColor,
    mode
  });
  if (res?.success) loadTruckRegistration(currentTruckData.id);
}

async function repaintCurrentTruck(accIdOrAll, hexColor) {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file || !currentTruckData) return;
  const res = await window.electronAPI.ALM_RepaintTruckOrPart(file, currentTruckData.id, accIdOrAll, hexColor);
  if (res?.success) loadTruckRegistration(currentTruckData.id);
}

function openTruckPartRawModal(accId) {
  if (!currentTruckData) {
    window.indexBridge.Notification('Внимание', 'Сначала загрузите сохранение с тягачом!');
    return;
  }
  activeTruckModalAccId = accId;
  if (accId) {
    const part = currentTruckData.parts.find(p => p.id === accId);
    if (!part) return;
    document.getElementById('truckPartModalTitle').textContent = `Прописка узла: ${part.categoryRu}`;
    document.getElementById('truckPartModalSub').textContent = `Тягач ${currentTruckData.id} · Блок ${part.id}`;
    document.getElementById('truckPartRawTextarea').value = part.raw || '';
    document.getElementById('btnDeleteTruckPart').style.display = 'inline-flex';
  } else {
    document.getElementById('truckPartModalTitle').textContent = 'Добавить свой SII-блок на тягач';
    document.getElementById('truckPartModalSub').textContent = `Тягач ${currentTruckData.id}`;
    document.getElementById('truckPartRawTextarea').value =
`vehicle_addon_accessory : _nameless.alm.5000.6000 {
 slot_name: 0
 slot_hookup: 0
 paint_color: (1, 1, 1)
 data_path: "/def/vehicle/truck/scania.s_2016/accessory/b_grill/shape1_p.sii"
 refund: 1200
}`;
    document.getElementById('btnDeleteTruckPart').style.display = 'none';
  }
  document.getElementById('truckPartModal').classList.add('open');
}

function closeTruckPartModal() {
  document.getElementById('truckPartModal').classList.remove('open');
  activeTruckModalAccId = null;
}

async function saveCurrentTruckPartRaw() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file || !currentTruckData) return;
  const raw = document.getElementById('truckPartRawTextarea').value;
  const res = await window.electronAPI.ALM_SaveTruckAccessoryRaw(file, currentTruckData.id, activeTruckModalAccId, raw);
  if (res?.success) {
    closeTruckPartModal();
    loadTruckRegistration(currentTruckData.id);
  }
}

async function deleteCurrentTruckPart() {
  if (!activeTruckModalAccId) return;
  await quickDeleteTruckPart(activeTruckModalAccId);
  closeTruckPartModal();
}

async function quickDeleteTruckPart(accId) {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file || !currentTruckData) return;
  if (!confirm(`Удалить деталь ${accId} из прописки тягача?`)) return;
  const res = await window.electronAPI.ALM_DeleteTruckAccessory(file, currentTruckData.id, accId);
  if (res?.success) loadTruckRegistration(currentTruckData.id);
}

async function exportCurrentTruck(toFile) {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file || !currentTruckData) return;
  await window.electronAPI.ALM_ExportFullTruckSii(file, currentTruckData.id, toFile);
}

function openFullTruckImportModal() {
  document.getElementById('fullTruckImportModal').classList.add('open');
}

function closeFullTruckImportModal() {
  document.getElementById('fullTruckImportModal').classList.remove('open');
}

async function executeFullTruckImport() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file || !currentTruckData) {
    window.indexBridge.Notification('Внимание', 'Выберите сохранение сверху!');
    return;
  }
  const code = document.getElementById('fullTruckImportTextarea').value.trim();
  if (!code) return;
  await window.indexBridge.ImportTruck(file, code, currentTruckData.id);
  closeFullTruckImportModal();
  setTimeout(() => loadTruckRegistration(currentTruckData.id), 350);
}

// ============================================================================
// TAB 2: Smart Local Mod Installer
// ============================================================================

async function pickAlmModFolder() {
  const folder = await window.indexBridge.selectFolder();
  if (!folder) return;
  currentAlmModFolder = folder;
  document.getElementById('almModFolderInput').value = folder;

  const res = await window.electronAPI.ALM_InspectModFolder(folder);
  const box = document.getElementById('almModAnalysisBox');
  box.style.display = 'block';

  if (!res || !res.success) {
    box.innerHTML = `<span style="color:#ef4444;">Ошибка анализа папки: ${escHtml(res?.error)}</span>`;
    return;
  }

  currentAlmModScan = res.info;
  const info = res.info;
  const modeSel = document.getElementById('almInstallMode');
  if (info.detectedMode === 'truck') modeSel.value = 'truck';
  else if (info.detectedMode === 'trailer') modeSel.value = 'trailer_1';
  else if (info.detectedMode === 'addon_slot') modeSel.value = 'addon_slot';
  else modeSel.value = 'paste_only';

  onAlmInstallModeChange();

  box.innerHTML = `
    <div class="unit-section-title"><span>Результат анализа мода: ${escHtml(info.modName)}</span></div>
    <div style="font-size:12px; line-height:1.6;">
      <div>• Папка ресурсов для Документов: <b>${info.copySourceDir ? `${escHtml(info.copySubfolders.join(', ') || 'Найдена')}` : 'Не требуется / Нет copy_to_docs'}</b></div>
      <div>• Найдено определений <code>bus_job_log</code> (Hookups/Flares): <b>${info.hookupIds.length}</b> ${info.autoConvertedCount ? `<span class="alm-badge">АВТО-КОНВЕРТИРОВАНО В ALM: ${info.autoConvertedCount}</span>` : ''}</div>
      <div>• Найдено готовых блоков аксессуаров (<code>vehicle_*_accessory</code>): <b>${info.accessoryCount}</b></div>
      ${info.hookupIds.length ? `<div style="margin-top:4px;">ID элементов: <code>${escHtml(info.hookupIds.slice(0, 8).join(', '))}${info.hookupIds.length > 8 ? '...' : ''}</code></div>` : ''}
    </div>
  `;
}

function onAlmInstallModeChange() {
  const mode = document.getElementById('almInstallMode').value;
  const wrap = document.getElementById('almHookupSlotWrap');
  if (mode === 'addon_slot') {
    wrap.style.display = 'block';
    loadTargetHookupSlots();
  } else {
    wrap.style.display = 'none';
  }
}

async function loadTargetHookupSlots() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  const sel = document.getElementById('almHookupSlotSelect');
  if (!file) {
    sel.innerHTML = '<option value="">Сначала выберите сохранение сверху...</option>';
    return;
  }
  const ownerType = document.getElementById('almSlotOwnerType').value;
  const res = await window.electronAPI.ALM_GetTargetHookupSlots(file, ownerType, null);
  if (!res || !res.success || !res.slots.length) {
    sel.innerHTML = '<option value="">Подходящие слоты slot_hookup не найдены</option>';
    return;
  }
  sel.innerHTML = res.slots.map((sl, i) =>
    `<option value="${i}" data-acc="${escHtml(sl.accessoryId)}" data-idx="${sl.hookupIndex}">${escHtml(sl.displayLabel)}</option>`
  ).join('');
}

async function executeAlmModInstall() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file) {
    window.indexBridge.Notification('Ошибка', 'Выберите файл сохранения!');
    return;
  }
  if (!currentAlmModFolder) {
    window.indexBridge.Notification('Ошибка', 'Выберите папку локального мода!');
    return;
  }

  const installMode = document.getElementById('almInstallMode').value;
  let slotTarget = null;
  if (installMode === 'addon_slot') {
    const sel = document.getElementById('almHookupSlotSelect');
    const opt = sel.options[sel.selectedIndex];
    if (!opt || !opt.dataset.acc) {
      window.indexBridge.Notification('Ошибка', 'Выберите целевой слот для замены!');
      return;
    }
    slotTarget = {
      accessoryId: opt.dataset.acc,
      hookupIndex: parseInt(opt.dataset.idx, 10),
      chosenHookupId: currentAlmModScan?.hookupIds?.[0] || null
    };
  }

  await window.electronAPI.ALM_InstallLocalMod({
    file,
    modFolder: currentAlmModFolder,
    installMode,
    targetRootTrailerId: null,
    slotTarget
  });
}

// ============================================================================
// TAB 3: Installed Local Mods Viewer & Uninstaller
// ============================================================================

async function loadInstalledMods() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  const tbody = document.getElementById('installedModsTbody');
  if (!file) {
    tbody.innerHTML = '<tr><td colspan="5">Сначала выберите сохранение ETS2/ATS сверху.</td></tr>';
    return;
  }
  const res = await window.electronAPI.ALM_ListInstalledLocalMods(file);
  if (!res || !res.success) {
    tbody.innerHTML = `<tr><td colspan="5">Ошибка: ${escHtml(res?.error)}</td></tr>`;
    return;
  }
  cachedInstalledMods = res.mods || [];
  renderInstalledModsTable();
}

function renderInstalledModsTable() {
  const tbody = document.getElementById('installedModsTbody');
  const q = (document.getElementById('almModSearch')?.value || '').toLowerCase().trim();
  const filtered = cachedInstalledMods.filter(m =>
    !q || m.id.toLowerCase().includes(q) || m.model.toLowerCase().includes(q) || m.type.toLowerCase().includes(q)
  );

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">В выбранном сохранении локальных модов не обнаружено.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(m => `
    <tr>
      <td><input type="checkbox" class="alm-mod-chk" value="${escHtml(m.id)}"></td>
      <td><b>${escHtml(m.id)}</b></td>
      <td><code>${escHtml(m.type)}</code></td>
      <td style="font-family:Consolas,monospace;">${escHtml(m.model)}</td>
      <td>${m.usageCount > 0 ? `<span class="hybrid-badge">${m.usageCount} слот(ов)</span>` : '0'}</td>
    </tr>
  `).join('');
}

function toggleAllInstalledCheckboxes(checked) {
  document.querySelectorAll('.alm-mod-chk').forEach(c => c.checked = checked);
}

async function uninstallSelectedMods() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  const ids = Array.from(document.querySelectorAll('.alm-mod-chk:checked')).map(c => c.value);
  if (!file || ids.length === 0) {
    window.indexBridge.Notification('Внимание', 'Отметьте хотя бы один мод для удаления.');
    return;
  }
  if (!confirm(`Удалить выбранные локальные модификации (${ids.length} шт.) из сохранения?`)) return;
  const res = await window.electronAPI.ALM_UninstallLocalMods(file, ids);
  if (res?.success) loadInstalledMods();
}

// ============================================================================
// TAB 4: PMD / MAT / TOBJ Path Converter
// ============================================================================

async function pickPmdFolder() {
  const folder = await window.indexBridge.selectFolder();
  if (!folder) return;
  currentPmdFolder = folder;
  document.getElementById('pmdFolderInput').value = folder;
  await scanPmdDir();
}

async function scanPmdDir() {
  if (!currentPmdFolder) return;
  const res = await window.electronAPI.ALM_ScanPmdFolder(currentPmdFolder);
  const sumEl = document.getElementById('pmdScanSummary');
  const listEl = document.getElementById('pmdDetailsList');

  if (!res || !res.success) {
    sumEl.textContent = `Ошибка: ${res?.error}`;
    return;
  }

  sumEl.innerHTML = `Найдено файлов — <b>PMD:</b> ${res.counts.pmd} · <b>MAT:</b> ${res.counts.mat} · <b>TOBJ:</b> ${res.counts.tobj} · <b>Резервных копий (.alm_bak):</b> ${res.counts.backups}`;
  listEl.innerHTML = (res.pmdDetails || []).map(d => `
    <div class="unit-section" style="margin-bottom:8px;">
      <div class="unit-section-title">
        <span>${escHtml(d.relPath)}</span>
        <span>Looks: ${d.looks || 0} · Materials: ${d.materialsPerLook || 0}</span>
      </div>
      ${d.error
        ? `<div style="color:#ef4444; font-size:12px;">${escHtml(d.error)}</div>`
        : `<div style="font-family:Consolas,monospace; font-size:11px; line-height:1.5;">${d.paths.map(p => escHtml(p)).join('<br>')}</div>`}
    </div>
  `).join('');
}

async function runPmdConversion() {
  if (!currentPmdFolder) {
    window.indexBridge.Notification('Ошибка', 'Сначала выберите папку с PMD файлами!');
    return;
  }
  const oldP = document.getElementById('pmdOldPrefix').value;
  const newP = document.getElementById('pmdNewPrefix').value;
  const res = await window.electronAPI.ALM_ConvertPmdPaths(currentPmdFolder, oldP, newP);
  if (res?.success) scanPmdDir();
}

async function undoPmdConversion() {
  if (!currentPmdFolder) return;
  const res = await window.electronAPI.ALM_UndoPmdPaths(currentPmdFolder);
  if (res?.success) scanPmdDir();
}

// ============================================================================
// TAB 5: Config.cfg Editor & Save Backups
// ============================================================================

async function loadGameConfig() {
  const game = document.getElementById('cfgGameSelect').value;
  const res = await window.electronAPI.ALM_ReadGameConfig(game);
  const banner = document.getElementById('cfgRunningBanner');

  if (!res || !res.success) {
    banner.innerHTML = `<span style="color:#f59e0b;">${escHtml(res?.error || 'config.cfg не найден')}</span>`;
    return;
  }

  const isOpen = (game === 'ETS2' && res.running?.ets2Running) || (game === 'ATS' && res.running?.atsRunning);
  banner.innerHTML = isOpen
    ? `<span style="color:#ef4444; font-weight:700;">⚠ Внимание: Игра сейчас запущена! Закройте игру перед сохранением config.cfg.</span>`
    : `<span style="color:#22c55e;">✓ Файл загружен: <code>${escHtml(res.cfgPath)}</code></span>`;

  for (const [k, v] of Object.entries(res.values || {})) {
    const el = document.getElementById(`cfg_${k}`);
    if (el && v !== null) el.value = v;
  }
}

async function saveGameConfig() {
  const game = document.getElementById('cfgGameSelect').value;
  const keys = ['g_developer', 'g_console', 'g_save_format', 'r_buffer_page_size', 'g_flyspeed', 'g_traffic'];
  const updates = {};
  for (const k of keys) {
    const el = document.getElementById(`cfg_${k}`);
    if (el) updates[k] = el.value;
  }
  await window.electronAPI.ALM_SaveGameConfig(game, updates);
  loadGameConfig();
}

async function loadBackupsList() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  const box = document.getElementById('backupsListBox');
  if (!file) {
    box.innerHTML = '<div class="hybrid-subtitle">Выберите сохранение сверху, чтобы увидеть его резервные копии.</div>';
    return;
  }
  const res = await window.electronAPI.ALM_ListSaveBackups(file);
  const list = res?.backups || [];
  if (!list.length) {
    box.innerHTML = '<div class="hybrid-subtitle">Резервных копий для этого сохранения пока нет.</div>';
    return;
  }
  box.innerHTML = list.map(b => `
    <div class="part-row" style="align-items:center;">
      <div class="part-main">
        <div class="part-cat">${escHtml(b.name)}</div>
        <div class="part-path">${new Date(b.mtime).toLocaleString()} · ${(b.size / 1024).toFixed(1)} КБ</div>
      </div>
      <button class="h-btn h-btn-sm h-btn-amber" onclick="restoreBackup('${escHtml(b.path.replace(/\\/g, '\\\\'))}')">Откатить</button>
    </div>
  `).join('');
}

async function restoreBackup(bakPath) {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file) return;
  if (!confirm('Восстановить это сохранение из выбранной резервной копии?')) return;
  await window.electronAPI.ALM_RestoreSaveBackup(file, bakPath);
}

document.addEventListener('DOMContentLoaded', () => {
  initTruckCatalog();

  const saveSelect = document.getElementById('saveSelect');
  if (saveSelect) {
    saveSelect.addEventListener('change', () => {
      document.getElementById('ownedTruckSelect').value = '';
      setTimeout(() => {
        loadTruckRegistration();
        loadInstalledMods();
        loadBackupsList();
      }, 160);
    });
  }

  const manualBtn = document.getElementById('selectFileBtn');
  if (manualBtn) {
    manualBtn.addEventListener('click', () => {
      setTimeout(() => {
        if (window.selectedFilePath) {
          document.getElementById('ownedTruckSelect').value = '';
          loadTruckRegistration();
        }
      }, 400);
    });
  }

  setTimeout(() => {
    loadTruckRegistration();
  }, 300);
});
