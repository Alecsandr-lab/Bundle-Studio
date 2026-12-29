let currentDecodedState = null;
let currentMarkdownReport = '';
let currentPresetsList = [];
let currentUnitFilter = 'all';
let currentRawOverride = null;
let activeModalPart = null; // { unitId, accId }
let activeSlotNumber = null;
let customTxtLibrary = [];

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadAndDecodeSave(preferredRootId = null) {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file && !currentRawOverride) {
    // Open simulator bar automatically with a default 3-trailer setup so user immediately sees 3 trailers decoded!
    await initDefaultPresetDemo();
    return;
  }

  const targetRoot = preferredRootId || document.getElementById('ownedChainSelect')?.value || null;
  const res = await window.electronAPI.ALM_DecodeThreeTrailers(file, targetRoot || null, currentRawOverride);
  if (!res || !res.success) {
    window.indexBridge?.Notification('Ошибка расшифровки', res?.error || 'Не удалось прочитать прицепы');
    return;
  }
  applyDecodedResponse(res);
}

async function initDefaultPresetDemo() {
  document.getElementById('presetSimBar').style.display = 'block';
  const res = await window.electronAPI.ALM_PreviewPresetThreeTrailers(
    ['SCS Front Box', 'SCS Dolly', 'Krone Coolliner'],
    '#E78A4E'
  );
  if (res && res.success) {
    currentRawOverride = res.combinedSii;
    applyDecodedResponse(res, true);
    populateSimulatorDropdowns(['SCS Front Box', 'SCS Dolly', 'Krone Coolliner']);
  }
}

function populateSimulatorDropdowns(selectedDefaults = []) {
  const ids = ['simSlot1', 'simSlot2', 'simSlot3'];
  const sortedPresets = [...currentPresetsList].sort((a, b) => {
    if (Boolean(a.isCustom) !== Boolean(b.isCustom)) return a.isCustom ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  ids.forEach((id, idx) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = selectedDefaults[idx] || sel.value || '';
    sel.innerHTML = `<option value="">${idx === 0 ? 'Звено 1 (Ведущий)...' : `Звено ${idx + 1} (пусто / выбрать)...`}</option>`;
    sortedPresets.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.textContent = `${p.isCustom ? '★ [МОЙ .TXT] ' : ''}${p.name}${p.isDolly ? ' [DOLLY]' : ''}`;
      if (p.name === prev) opt.selected = true;
      sel.appendChild(opt);
    });
  });

  const modalSel = document.getElementById('slotModalPresetSelect');
  if (modalSel) {
    modalSel.innerHTML = '';
    sortedPresets.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.textContent = `${p.isCustom ? '★ [МОЙ .TXT] ' : ''}${p.name}${p.isDolly ? ' [Тележка Dolly]' : ''}`;
      modalSel.appendChild(opt);
    });
  }
}

function togglePresetSimulator() {
  const bar = document.getElementById('presetSimBar');
  const next = bar.style.display === 'none' ? 'block' : 'none';
  bar.style.display = next;
  if (next === 'block' && currentPresetsList.length) {
    populateSimulatorDropdowns();
  }
}

function fillPresetExample(kind) {
  if (kind === 'htc') {
    populateSimulatorDropdowns(['SCS Front Box', 'Schmitz Dolly', 'Schmitz ZKO Fridge']);
  } else {
    populateSimulatorDropdowns(['SCS Front Box', 'SCS Box Hook', 'Krone Profiliner']);
  }
  runPresetThreeTrailerDecode();
}

async function runPresetThreeTrailerDecode() {
  const s1 = document.getElementById('simSlot1').value;
  const s2 = document.getElementById('simSlot2').value;
  const s3 = document.getElementById('simSlot3').value;
  const col = document.getElementById('simColor').value || '#E78A4E';
  const res = await window.electronAPI.ALM_PreviewPresetThreeTrailers([s1, s2, s3], col);
  if (!res || !res.success) {
    window.indexBridge?.Notification('Ошибка', res?.error || 'Не удалось собрать сцепку');
    return;
  }
  currentRawOverride = res.combinedSii;
  applyDecodedResponse(res, true);
}

function applyDecodedResponse(res, isSimulation = false) {
  currentDecodedState = res.decoded;
  currentMarkdownReport = res.markdown || '';
  if (Array.isArray(res.presets) && res.presets.length) {
    currentPresetsList = res.presets;
    populateSimulatorDropdowns();
  }

  // Populate owned chains dropdown
  const chainSel = document.getElementById('ownedChainSelect');
  if (chainSel && currentDecodedState) {
    chainSel.innerHTML = '';
    if (currentDecodedState.chains.length === 0) {
      chainSel.innerHTML = '<option value="">В этом сохранении нет купленных прицепов</option>';
    } else {
      currentDecodedState.chains.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.rootId;
        opt.textContent = `${c.isActive ? '★ [АКТИВЕН] ' : ''}${c.title}${c.garageCity ? ` (${c.garageCity})` : ''}`;
        if (currentDecodedState.selectedChain?.rootId === c.rootId) opt.selected = true;
        chainSel.appendChild(opt);
      });
    }
  }

  renderDecodedUI(isSimulation);
}

function onChainSelectionChange() {
  const val = document.getElementById('ownedChainSelect').value;
  if (val) {
    loadAndDecodeSave(val);
  }
}

function setUnitFilter(filter, btnEl) {
  currentUnitFilter = filter;
  document.querySelectorAll('#viewTabsBar .h-tab').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderDecodedUI(Boolean(currentRawOverride));
}

function renderDecodedUI(isSimulation = false) {
  const overviewCard = document.getElementById('chainOverviewCard');
  const tabsBar = document.getElementById('viewTabsBar');
  const grid = document.getElementById('unitsGridContainer');
  const mdBox = document.getElementById('markdownReportBox');

  if (!currentDecodedState || !currentDecodedState.selectedChain) {
    overviewCard.style.display = 'none';
    tabsBar.style.display = 'none';
    mdBox.style.display = 'none';
    grid.innerHTML = `<div class="hybrid-card">В выбранном сохранении пока нет прицепов. Нажмите <b>«Собрать 3 прицепа из базы»</b> выше или создайте сцепку в Trailer Builder!</div>`;
    return;
  }

  overviewCard.style.display = 'block';
  tabsBar.style.display = 'flex';

  const sc = currentDecodedState.selectedChain;
  const units = currentDecodedState.units || [];
  const totals = currentDecodedState.totals || {};

  document.getElementById('chainMainTitle').innerHTML = `
    <i class="fi fi-rs-trailer"></i>
    ${esc(sc.configLabelRu)}
    ${isSimulation ? '<span class="alm-badge">СИМУЛЯЦИЯ / ПРЕСЕТ</span>' : (sc.isActive ? '<span class="hybrid-badge">АКТИВНАЯ СЦЕПКА</span>' : '')}
  `;
  document.getElementById('chainSubInfo').textContent =
    `Корневой блок: ${sc.rootId} | Звеньев в цепочке slave_trailer: ${units.length} из 3${sc.garageCity ? ` | Гараж приписки: ${sc.garageCity}` : ''}`;

  document.getElementById('btnSetAssigned').style.display = (!isSimulation && !sc.isActive) ? 'inline-flex' : 'none';

  // Render Road-Train Chain Flow (always showing 3 trailer slots!)
  const flowParts = [];
  for (let slot = 1; slot <= 3; slot++) {
    const u = units[slot - 1];
    if (slot > 1) {
      flowParts.push(`<div class="chain-arrow">➔</div>`);
    }
    if (u) {
      const selectedCls = currentUnitFilter === slot ? 'selected' : '';
      flowParts.push(`
        <div class="chain-node ${selectedCls}" onclick="setUnitFilter(${slot}, document.querySelectorAll('#viewTabsBar .h-tab')[${slot}])">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="chain-node-badge ${u.isDolly ? 'dolly' : ''}">ЗВЕНО №${slot}${u.isDolly ? ' · DOLLY' : ''}</span>
            <span class="swatch-dot" style="background:${esc(u.primaryColorHex)};" title="Цвет: ${esc(u.primaryColorHex)}"></span>
          </div>
          <div class="chain-node-title">${esc(u.fullTitle)}</div>
          <div class="chain-node-meta">
            ID: <code>${esc(u.id)}</code><br>
            Осей: <b>${u.counts.axles}</b> · Деталей: <b>${u.counts.totalAccessories}</b> · Номер: <b>${esc(u.plate.text)}</b>
          </div>
          ${(!isSimulation && slot >= 2) ? `<div style="margin-top:6px;"><button class="h-btn h-btn-sm" onclick="event.stopPropagation(); openSlotModal(${slot});">Заменить / Отцепить</button></div>` : ''}
        </div>
      `);
    } else {
      const canAttach = !isSimulation && (slot === 2 || units.length >= 2);
      flowParts.push(`
        <div class="chain-node empty-slot" ${canAttach ? `onclick="openSlotModal(${slot})"` : ''}>
          <span class="chain-node-badge" style="background:#475569;">ЗВЕНО №${slot} · СВОБОДНО</span>
          <div class="chain-node-title" style="opacity:0.8;">Прицеп №${slot} не прицеплен</div>
          <div class="chain-node-meta">
            ${canAttach ? 'Нажмите, чтобы прицепить звено из базы (100+ моделей) и получить сцепку из 3 прицепов!' : 'Доступно после добавления Прицепа №2'}
          </div>
        </div>
      `);
    }
  }
  document.getElementById('chainFlowDiagram').innerHTML = flowParts.join('');

  // Render KPI summary
  document.getElementById('chainKpiGrid').innerHTML = `
    <div class="kpi-box"><div class="kpi-label">Звеньев в сцепке</div><div class="kpi-val">${totals.unitCount} / 3</div></div>
    <div class="kpi-box"><div class="kpi-label">Всего осей</div><div class="kpi-val">${totals.totalAxles} ос. (${totals.totalWheelParts} узлов)</div></div>
    <div class="kpi-box"><div class="kpi-label">Всего аксессуаров</div><div class="kpi-val">${totals.totalAccessories} блоков</div></div>
    <div class="kpi-box"><div class="kpi-label">Обвес / Аддоны</div><div class="kpi-val">${totals.totalAddons} шт.</div></div>
    <div class="kpi-box"><div class="kpi-label">Слотов Hookup / ALM</div><div class="kpi-val">${totals.totalHookupSlots} (Лок: ${totals.totalLocalModSlots})</div></div>
    <div class="kpi-box"><div class="kpi-label">Масса груза</div><div class="kpi-val">${totals.totalCargoMassKg} кг</div></div>
  `;

  // Render trailer_def technical passport
  const td = currentDecodedState.trailerDef;
  if (td) {
    document.getElementById('trailerDefSection').innerHTML = `
      <div class="unit-section" style="margin-top:6px;">
        <div class="unit-section-title">
          <span>Техпаспорт сцепки — <code>trailer_def : ${esc(td.id)}</code></span>
          <span style="color:var(--text-secondary); font-weight:600;">${esc(td.sourceName || '')}</span>
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:6px; font-size:12px;">
          <div><b>Тип кузова:</b> ${esc(td.bodyTypeRu)}</div>
          <div><b>Тип сцепки:</b> ${esc(td.chainTypeRu)}</div>
          <div><b>Допустимая полная масса:</b> ${td.grossWeightLimitKg ? td.grossWeightLimitKg + ' кг' : 'Штатная SCS'}</div>
          <div><b>Снаряжённая масса:</b> ${td.totalTareMassKg ? `${td.totalTareMassKg} кг (шасси ${td.chassisMassKg} + кузов ${td.bodyMassKg})` : '—'}</div>
          <div><b>Габаритная длина (IEEE-754):</b> ${td.lengthM ? td.lengthM + ' м' : '—'}</div>
          <div><b>Объём / Оси по паспорту:</b> ${td.volumeM3 ? td.volumeM3 + ' м³' : '—'} / ${td.axles || '—'} ос.</div>
        </div>
      </div>
    `;
  } else {
    document.getElementById('trailerDefSection').innerHTML = '';
  }

  // Markdown view vs Visual Cards view
  if (currentUnitFilter === 'markdown') {
    grid.style.display = 'none';
    mdBox.style.display = 'block';
    document.getElementById('markdownTextarea').value = currentMarkdownReport;
    return;
  }

  mdBox.style.display = 'none';
  grid.style.display = 'grid';
  grid.classList.toggle('single-focus', currentUnitFilter !== 'all');

  const visibleUnits = currentUnitFilter === 'all'
    ? units
    : units.filter(u => u.unitNumber === currentUnitFilter);

  if (visibleUnits.length === 0) {
    grid.innerHTML = `<div class="hybrid-card">Прицеп №${currentUnitFilter} ещё не добавлен к этой сцепке. ${!isSimulation ? `<button class="h-btn h-btn-primary" onclick="openSlotModal(${currentUnitFilter})">Прицепить Прицеп №${currentUnitFilter}</button>` : ''}</div>`;
    return;
  }

  grid.innerHTML = visibleUnits.map(u => renderSingleUnitCard(u, isSimulation)).join('');
}

function renderSingleUnitCard(u, isSimulation) {
  const baseRows = u.baseAndChassis.map(b => `
    <div class="part-row">
      <div class="part-main">
        <div class="part-cat">${esc(b.categoryRu)}: <span style="color:var(--accent-blue);">${esc(b.partName)}</span></div>
        <div class="part-path">${esc(b.dataPath)}</div>
      </div>
      ${!isSimulation ? `<button class="h-btn h-btn-sm" onclick="openPartEditor('${esc(u.id)}', '${esc(b.id)}')">Код</button>` : ''}
    </div>
  `).join('') || '<div class="hybrid-subtitle">Нет базовых блоков</div>';

  const paintRows = u.paintJobs.map(pj => {
    const colorChips = Object.entries(pj.colors || {}).map(([ck, cv]) => {
      if (!cv) return '';
      return `
        <span class="swatch-chip" title="Linear: (${cv.linear.join(', ')}) | Raw: ${esc(cv.raw)}">
          <span class="swatch-dot" style="background:${esc(cv.hex)};"></span>
          ${esc(ck.replace('_color', ''))}: <b>${esc(cv.hex)}</b>
        </span>
      `;
    }).join(' ');
    return `
      <div class="part-row" style="flex-direction:column;">
        <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
          <div class="part-cat">${esc(pj.partName)} ${pj.isCustomColor ? '<span class="hybrid-badge">CUSTOM RGB</span>' : ''}</div>
          <div style="display:flex; gap:6px; align-items:center;">
            ${!isSimulation ? `<input type="color" value="${esc(u.primaryColorHex)}" onchange="repaintTarget('${esc(u.id)}', this.value)" title="Перекрасить это звено" style="width:24px;height:22px;border:none;background:none;cursor:pointer;">` : ''}
            ${!isSimulation ? `<button class="h-btn h-btn-sm" onclick="openPartEditor('${esc(u.id)}', '${esc(pj.id)}')">Код</button>` : ''}
          </div>
        </div>
        <div class="part-path">${esc(pj.dataPath)}</div>
        <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:6px;">${colorChips}</div>
      </div>
    `;
  }).join('') || '<div class="hybrid-subtitle">Нет блока покраски (например, тележка Dolly)</div>';

  const axleRows = u.axles.map(ax => {
    const wItems = ax.parts.map(wp => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:3px 0; border-bottom:1px dashed rgba(255,255,255,0.06);">
        <span><b>${esc(wp.categoryRu.replace('Колёсный ', '').replace('Шина прицепа', 'Шина'))}:</b> ${esc(wp.readableWheel)}</span>
        <span style="display:flex; align-items:center; gap:5px;">
          ${wp.paintColor ? `<span class="swatch-dot" style="background:${esc(wp.paintColor.hex)};" title="${esc(wp.paintColor.hex)}"></span>` : ''}
          ${!isSimulation ? `<button class="h-btn h-btn-sm" onclick="openPartEditor('${esc(u.id)}', '${esc(wp.id)}')">✎</button>` : ''}
        </span>
      </div>
    `).join('');
    return `
      <div class="part-row" style="flex-direction:column;">
        <div style="display:flex; justify-content:space-between; width:100%; font-weight:700; color:var(--accent-blue); margin-bottom:4px;">
          <span>Ось №${ax.axleNumber} (offset: ${ax.offset})</span>
          <span>Износ: ${ax.wearPct}%</span>
        </div>
        <div style="width:100%;">${wItems}</div>
      </div>
    `;
  }).join('') || '<div class="hybrid-subtitle">Оси не найдены</div>';

  const addonRows = u.addons.map(ad => {
    const slotsHtml = (ad.slots || []).map(sl => `
      <span class="slot-pill ${sl.isLocalMod ? 'local-mod' : ''}" title="${esc(sl.localModModel || sl.slotName)}">
        [${sl.slotIndex}] ${esc(sl.friendlyName ? `${sl.friendlyName} (${sl.hookup})` : sl.hookup)}
        ${sl.isLocalMod ? ' ★ ALM' : ''}
      </span>
    `).join('');
    return `
      <div class="part-row">
        <div class="part-main">
          <div class="part-cat">
            ${esc(ad.categoryRu)}: <span style="color:var(--accent-blue);">${esc(ad.partName)}</span>
            ${ad.paintColor ? `<span class="swatch-dot" style="background:${esc(ad.paintColor.hex)}; vertical-align:middle; margin-left:4px;" title="Цвет: ${esc(ad.paintColor.hex)}"></span>` : ''}
          </div>
          <div class="part-path">${esc(ad.dataPath)}</div>
          ${slotsHtml ? `<div style="margin-top:4px;">${slotsHtml}</div>` : ''}
        </div>
        ${!isSimulation ? `<button class="h-btn h-btn-sm" onclick="openPartEditor('${esc(u.id)}', '${esc(ad.id)}')">Код</button>` : ''}
      </div>
    `;
  }).join('') || '<div class="hybrid-subtitle">Дополнительный обвес отсутствует</div>';

  const cargoRows = u.cargos.map(cg => `
    <div class="part-row">
      <div class="part-main">
        <div class="part-cat">${esc(cg.cargoName)}</div>
        <div class="part-path">${esc(cg.dataPath)}</div>
        <div class="hybrid-subtitle" style="margin-top:3px;">
          Погрузка: <code>${esc(cg.loadingMethod)}</code> · Крепление: <code>${esc(cg.lashingMethod)}</code> (<code>${esc(cg.lashingGearType)}</code>)
        </div>
      </div>
      ${!isSimulation ? `<button class="h-btn h-btn-sm" onclick="openPartEditor('${esc(u.id)}', '${esc(cg.id)}')">Код</button>` : ''}
    </div>
  `).join('');

  return `
    <div class="trailer-unit-card ${u.isDolly ? 'dolly-card' : ''}">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div>
          <div style="font-size:11px; font-weight:800; color:${u.isDolly ? '#f59e0b' : 'var(--accent-blue)'}; text-transform:uppercase;">
            ${esc(u.roleRu)}
          </div>
          <div style="font-size:17px; font-weight:800; margin-top:2px;">${esc(u.fullTitle)}</div>
          <div class="hybrid-subtitle">Unit: <code>${esc(u.id)}</code> ➔ Slave: <code>${esc(u.slaveTrailerId || 'null')}</code></div>
        </div>
        <span class="plate-badge" style="background:${esc(u.plate.bgHex)}; color:${esc(u.plate.fgHex)};" title="Страна: ${esc(u.plate.country)}">
          ${esc(u.plate.text)} ${u.plate.country ? `<small style="opacity:0.75;">${esc(u.plate.country)}</small>` : ''}
        </span>
      </div>

      <!-- Telemetry & Passport -->
      <div class="unit-section">
        <div class="unit-section-title">
          <span>1. Паспорт и Телеметрия звена №${u.unitNumber}</span>
          ${!isSimulation ? `<button class="h-btn h-btn-sm" onclick="promptUnitPlate('${esc(u.id)}', '${esc(u.plate.text)}')">Сменить номер</button>` : ''}
        </div>
        <table class="kv-table">
          <tr><td>Бренд / Серия</td><td>${esc(u.brand)} / ${esc(u.series)}</td></tr>
          <tr><td>Рама (Chassis)</td><td>${esc(u.chassisSummary)}</td></tr>
          <tr><td>Кузов (Body)</td><td>${esc(u.bodySummary)}</td></tr>
          <tr><td>Пробег (Odometer)</td><td>${u.telemetry.odometerKm} км</td></tr>
          <tr><td>Износ кузова / рамы</td><td>${u.telemetry.bodyWearPct}% / ${u.telemetry.chassisWearPct}%</td></tr>
          <tr><td>Масса груза / Урон</td><td>${u.telemetry.cargoMassKg} кг / ${u.telemetry.cargoDamagePct}%</td></tr>
          <tr><td>Сдвиг осей / Негабарит</td><td>offset ${u.telemetry.slidingAxleOffset} / ${u.telemetry.oversize ? 'Да' : 'Нет'}</td></tr>
        </table>
      </div>

      <!-- Base & Chassis -->
      <div class="unit-section">
        <div class="unit-section-title"><span>2. База, Шасси и Кузов (${u.baseAndChassis.length})</span></div>
        ${baseRows}
      </div>

      <!-- Paintjob -->
      <div class="unit-section">
        <div class="unit-section-title"><span>3. Покраска и Цвета (${u.paintJobs.length})</span></div>
        ${paintRows}
      </div>

      <!-- Axles & Wheels -->
      <div class="unit-section">
        <div class="unit-section-title"><span>4. Оси и Колёса (${u.counts.axles} осей / ${u.counts.wheelParts} деталей)</span></div>
        ${axleRows}
      </div>

      <!-- Addons & Local Mod Slots -->
      <div class="unit-section">
        <div class="unit-section-title">
          <span>5. Обвес и Слоты Тюнинга (${u.addons.length})</span>
          ${!isSimulation ? `<button class="h-btn h-btn-sm h-btn-primary" onclick="openAddNewPart('${esc(u.id)}')">+ Добавить деталь</button>` : ''}
        </div>
        ${addonRows}
      </div>

      ${u.cargos.length ? `
      <div class="unit-section">
        <div class="unit-section-title"><span>6. Груз звена (${u.cargos.length})</span></div>
        ${cargoRows}
      </div>` : ''}
    </div>
  `;
}

// ============================================================================
// Interactive Actions on 3 Trailers
// ============================================================================

async function setAsActiveTrailer() {
  const file = window.selectedFilePath;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  if (!file || !rootId) return;
  const res = await window.electronAPI.ALM_SetAssignedTrailer(file, rootId);
  if (res?.success) loadAndDecodeSave(rootId);
}

async function repairAllUnits() {
  const file = window.selectedFilePath;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  if (!file || currentRawOverride) {
    window.indexBridge?.Notification('Подсказка', 'Выберите реальное сохранение ETS2/ATS сверху, чтобы применить ремонт.');
    return;
  }
  const res = await window.electronAPI.ALM_RepairTrailerChain(file, rootId);
  if (res?.success) loadAndDecodeSave(rootId);
}

async function repaintTarget(unitIdOrAll, hexColor) {
  const file = window.selectedFilePath;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  if (!file || currentRawOverride) return;
  const res = await window.electronAPI.ALM_RepaintTrailerChain(file, rootId, unitIdOrAll, hexColor);
  if (res?.success) loadAndDecodeSave(rootId);
}

async function promptUnitPlate(unitId, currentText) {
  const file = window.selectedFilePath;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  if (!file || currentRawOverride) return;
  const next = prompt('Введите новый текст госномера (например: BUNDLE 777|russia или BND 001|uk):', `${currentText}|uk`);
  if (!next) return;
  const res = await window.electronAPI.ALM_UpdateTrailerChainPlate(file, rootId, unitId, next);
  if (res?.success) loadAndDecodeSave(rootId);
}

function openPartEditor(unitId, accId) {
  const unit = currentDecodedState?.units?.find(u => u.id === unitId);
  const acc = unit?.allAccessories?.find(a => a.id === accId);
  if (!unit || !acc) return;

  activeModalPart = { unitId, accId };
  document.getElementById('partModalTitle').textContent = `Редактирование детали: ${acc.categoryRu} (${acc.partName})`;
  document.getElementById('partModalSubtitle').textContent = `Звено №${unit.unitNumber} (${unit.id}) · Блок ${acc.id}`;
  document.getElementById('partSiiTextarea').value = acc.raw || '';
  document.getElementById('btnDeletePart').style.display = 'inline-flex';
  document.getElementById('partEditorModal').classList.add('open');
}

function openAddNewPart(unitId) {
  const unit = currentDecodedState?.units?.find(u => u.id === unitId);
  if (!unit) return;
  activeModalPart = { unitId, accId: null };
  document.getElementById('partModalTitle').textContent = `Добавить аксессуар на Прицеп №${unit.unitNumber}`;
  document.getElementById('partModalSubtitle').textContent = `Вставьте SII-блок vehicle_addon_accessory / vehicle_accessory для ${unit.id}`;
  document.getElementById('partSiiTextarea').value =
`vehicle_addon_accessory : _nameless.alm.1000.2000 {
 slot_name: 0
 slot_hookup: 0
 paint_color: (1, 1, 1)
 data_path: "/def/vehicle/trailer_owned/scs.box/accessory/markers/simple.sii"
 refund: 120
}`;
  document.getElementById('btnDeletePart').style.display = 'none';
  document.getElementById('partEditorModal').classList.add('open');
}

function closePartModal() {
  document.getElementById('partEditorModal').classList.remove('open');
  activeModalPart = null;
}

async function saveCurrentModalPart() {
  if (!activeModalPart || !window.selectedFilePath) return;
  const sii = document.getElementById('partSiiTextarea').value;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  const res = await window.electronAPI.ALM_SaveTrailerUnitAccessory(
    window.selectedFilePath,
    activeModalPart.unitId,
    activeModalPart.accId,
    sii
  );
  if (res?.success) {
    closePartModal();
    loadAndDecodeSave(rootId);
  }
}

async function deleteCurrentModalPart() {
  if (!activeModalPart?.accId || !window.selectedFilePath) return;
  if (!confirm(`Удалить деталь ${activeModalPart.accId} с прицепа?`)) return;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  const res = await window.electronAPI.ALM_DeleteTrailerUnitAccessory(
    window.selectedFilePath,
    activeModalPart.unitId,
    activeModalPart.accId
  );
  if (res?.success) {
    closePartModal();
    loadAndDecodeSave(rootId);
  }
}

function openSlotModal(slotNum) {
  activeSlotNumber = slotNum;
  document.getElementById('slotModalTitle').textContent = `Настройка Звена №${slotNum} в сцепке`;
  document.getElementById('slotAttachModal').classList.add('open');
}

function closeSlotModal() {
  document.getElementById('slotAttachModal').classList.remove('open');
  activeSlotNumber = null;
}

async function applySlotPreset() {
  const file = window.selectedFilePath;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  const preset = document.getElementById('slotModalPresetSelect').value;
  const color = document.getElementById('slotModalColor').value;
  if (!file || !rootId || !activeSlotNumber || !preset) return;
  const res = await window.electronAPI.ALM_ModifyChainSlot(file, rootId, activeSlotNumber, preset, color);
  if (res?.success) {
    closeSlotModal();
    loadAndDecodeSave(rootId);
  }
}

async function detachCurrentSlot() {
  const file = window.selectedFilePath;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  if (!file || !rootId || !activeSlotNumber) return;
  if (!confirm(`Отцепить и удалить Прицеп №${activeSlotNumber} из сцепки?`)) return;
  const res = await window.electronAPI.ALM_ModifyChainSlot(file, rootId, activeSlotNumber, null);
  if (res?.success) {
    closeSlotModal();
    loadAndDecodeSave(rootId);
  }
}

function openRawPasteModal(focusName = false) {
  document.getElementById('rawPasteModal').classList.add('open');
  if (focusName) {
    setTimeout(() => document.getElementById('rawPasteCustomName')?.focus(), 60);
  }
}

function closeRawPasteModal() {
  document.getElementById('rawPasteModal').classList.remove('open');
}

async function decodeFromPastedRaw() {
  const raw = document.getElementById('rawPasteTextarea').value.trim();
  if (!raw) return;
  currentRawOverride = raw;
  closeRawPasteModal();
  const res = await window.electronAPI.ALM_DecodeThreeTrailers(null, null, raw);
  if (res?.success) applyDecodedResponse(res, true);
}

async function savePastedAsCustomTxt() {
  const raw = document.getElementById('rawPasteTextarea').value.trim();
  if (!raw) {
    window.indexBridge?.Notification('Внимание', 'Вставьте код прицепа!');
    return;
  }
  const name = document.getElementById('rawPasteCustomName').value.trim() || `Мой прицеп ${customTxtLibrary.length + 1}`;
  const res = await window.electronAPI.ALM_ImportCustomTrailerText(name, raw);
  if (res?.success) {
    closeRawPasteModal();
    await refreshCustomTxtLibrary(true);
    if (res.imported?.[0]?.name) {
      await decodeCustomTxtByName(res.imported[0].name);
    }
  }
}

// ============================================================================
// Custom .TXT Trailers Library & Drag-and-Drop
// ============================================================================

function toggleCustomLibraryPanel() {
  const panel = document.getElementById('customTxtLibraryPanel');
  const next = panel.style.display === 'none' ? 'block' : 'none';
  panel.style.display = next;
  if (next === 'block') refreshCustomTxtLibrary();
}

async function refreshCustomTxtLibrary(openPanel = false) {
  const res = await window.electronAPI.ALM_ListCustomTrailers();
  customTxtLibrary = res?.trailers || [];
  const badge = document.getElementById('customTxtCountBadge');
  if (badge) badge.textContent = String(customTxtLibrary.length);
  if (openPanel) {
    document.getElementById('customTxtLibraryPanel').style.display = 'block';
  }
  renderCustomTxtLibrary();
}

function renderCustomTxtLibrary() {
  const grid = document.getElementById('customTxtListGrid');
  if (!grid) return;
  if (!customTxtLibrary.length) {
    grid.innerHTML = '<div class="hybrid-subtitle" style="padding:4px 2px;">Пока нет загруженных .TXT прицепов. Нажмите «Выбрать .TXT файлы» или перетащите .txt файл в пунктирную зону выше.</div>';
    return;
  }

  grid.innerHTML = customTxtLibrary.map(item => `
    <div class="unit-section" style="display:flex; flex-direction:column; gap:7px;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px;">
        <div>
          <div style="font-weight:800; font-size:13px; color:var(--text-primary);">
            ${esc(item.name)}
            ${item.isDolly ? '<span class="alm-badge">DOLLY</span>' : ''}
            ${item.unitCount > 1 ? `<span class="hybrid-badge">${item.unitCount} ПРИЦЕПА</span>` : ''}
          </div>
          <div class="hybrid-subtitle" style="font-size:11px;">
            База: ${esc(item.brandHint)} · Звеньев: <b>${item.unitCount}</b> · Аксессуаров: <b>${item.accessories}</b>
          </div>
        </div>
        <button class="h-btn h-btn-sm h-btn-danger" onclick="removeCustomTxt('${esc(item.name.replace(/'/g, "\\'"))}')" title="Удалить из библиотеки">✕</button>
      </div>
      <div class="hybrid-toolbar">
        <button class="h-btn h-btn-sm h-btn-primary" onclick="decodeCustomTxtByName('${esc(item.name.replace(/'/g, "\\'"))}')">Расшифровать</button>
        <button class="h-btn h-btn-sm h-btn-amber" onclick="addCustomTxtToSaveGarage('${esc(item.name.replace(/'/g, "\\'"))}', true)">В гараж + Актив</button>
        <button class="h-btn h-btn-sm" onclick="replaceCurrentSaveChainWithTxt('${esc(item.name.replace(/'/g, "\\'"))}')">Заменить текущий</button>
      </div>
    </div>
  `).join('');
}

async function uploadCustomTxtFiles() {
  const res = await window.electronAPI.ALM_ImportCustomTrailerFiles();
  if (res?.success) {
    await refreshCustomTxtLibrary(true);
    // Refresh preset list and auto-decode the newly uploaded .txt trailer!
    if (res.imported?.[0]?.name) {
      await decodeCustomTxtByName(res.imported[0].name);
    }
  }
}

async function decodeCustomTxtByName(name) {
  const rawRes = await window.electronAPI.ALM_GetCustomTrailerRaw(name);
  if (!rawRes?.success) return;
  currentRawOverride = rawRes.text;
  const decRes = await window.electronAPI.ALM_DecodeThreeTrailers(null, null, rawRes.text);
  if (decRes?.success) {
    applyDecodedResponse(decRes, true);
  }
}

async function addCustomTxtToSaveGarage(name, makeActive = true) {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file) {
    window.indexBridge?.Notification('Внимание', 'Сначала выберите профиль и сохранение ETS2/ATS сверху!');
    return;
  }
  const res = await window.electronAPI.ALM_AddCustomTrailerToGarage(file, name, null, makeActive);
  if (res?.success) {
    currentRawOverride = null;
    await loadAndDecodeSave(res.trailerId);
  }
}

async function replaceCurrentSaveChainWithTxt(name) {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file) {
    window.indexBridge?.Notification('Внимание', 'Сначала выберите профиль и сохранение ETS2/ATS сверху!');
    return;
  }
  const rootId = (!currentRawOverride && currentDecodedState?.selectedChain?.rootId) ? currentDecodedState.selectedChain.rootId : null;
  const res = await window.electronAPI.ALM_ReplaceChainWithCustomTrailer(file, rootId, name, null);
  if (res?.success) {
    currentRawOverride = null;
    await loadAndDecodeSave(res.rootId);
  }
}

async function removeCustomTxt(name) {
  if (!confirm(`Удалить "${name}.txt" из библиотеки своих прицепов?`)) return;
  await window.electronAPI.ALM_DeleteCustomTrailer(name);
  await refreshCustomTxtLibrary();
}

function setupTxtDragAndDrop() {
  const handleDropFiles = async (fileList) => {
    const txtFiles = Array.from(fileList || []).filter(f => /\.(txt|sii)$/i.test(f.name));
    if (!txtFiles.length) return;
    let firstImported = null;
    for (const f of txtFiles) {
      const content = await f.text();
      const base = f.name.replace(/\.(txt|sii)$/i, '');
      const res = await window.electronAPI.ALM_ImportCustomTrailerText(base, content);
      if (res?.success && !firstImported && res.imported?.[0]?.name) {
        firstImported = res.imported[0].name;
      }
    }
    await refreshCustomTxtLibrary(true);
    if (firstImported) await decodeCustomTxtByName(firstImported);
  };

  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    const dz = document.getElementById('txtDropZone');
    if (dz) dz.style.background = 'rgba(245,158,11,0.18)';
  });
  window.addEventListener('dragleave', () => {
    const dz = document.getElementById('txtDropZone');
    if (dz) dz.style.background = 'rgba(245,158,11,0.05)';
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    const dz = document.getElementById('txtDropZone');
    if (dz) dz.style.background = 'rgba(245,158,11,0.05)';
    if (e.dataTransfer?.files?.length) {
      handleDropFiles(e.dataTransfer.files);
    }
  });
}

async function exportDecoded(mode) {
  const file = window.selectedFilePath;
  const rootId = currentDecodedState?.selectedChain?.rootId;
  await window.electronAPI.ALM_ExportThreeTrailerData(file, rootId, mode, currentRawOverride);
}

document.addEventListener('DOMContentLoaded', () => {
  refreshCustomTxtLibrary();
  setupTxtDragAndDrop();
  const saveSelect = document.getElementById('saveSelect');
  if (saveSelect) {
    saveSelect.addEventListener('change', () => {
      currentRawOverride = null;
      document.getElementById('ownedChainSelect').value = '';
      setTimeout(() => loadAndDecodeSave(), 150);
    });
  }

  const manualFileBtn = document.getElementById('selectFileBtn');
  if (manualFileBtn) {
    manualFileBtn.addEventListener('click', () => {
      setTimeout(() => {
        if (window.selectedFilePath) {
          currentRawOverride = null;
          loadAndDecodeSave();
        }
      }, 400);
    });
  }

  setTimeout(() => {
    const stored = window.selectedFilePath || localStorage.getItem('selectedFilePath');
    if (stored) {
      window.selectedFilePath = stored;
      loadAndDecodeSave();
    } else {
      initDefaultPresetDemo();
    }
  }, 300);
});
