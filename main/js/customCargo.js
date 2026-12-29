let customCargoes = [];
let stockCargoes = [];
let activeCargoTab = 'custom';
let chosenCargo = null;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function switchCargoAddMode(mode, btn) {
  btn.parentElement.querySelectorAll('.h-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('cargoAddFormPane').style.display = mode === 'form' ? 'block' : 'none';
  document.getElementById('cargoAddRawPane').style.display = mode === 'raw' ? 'block' : 'none';
}

function setCargoFilterTab(tab, btn) {
  activeCargoTab = tab;
  document.querySelectorAll('#cargoCatalogTabs .h-tab').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderCargoCatalogList();
}

async function loadCargoCatalog() {
  const res = await window.electronAPI.ALM_GetCargoCatalog();
  if (!res?.success) return;
  customCargoes = res.customCargoes || [];
  stockCargoes = res.stockCargoes || [];

  document.getElementById('customCargoCount').textContent = String(customCargoes.length);
  document.getElementById('allCargoCount').textContent = String(customCargoes.length + stockCargoes.length);

  if (customCargoes.length === 0 && activeCargoTab === 'custom') {
    activeCargoTab = 'all';
  }
  const tabs = document.querySelectorAll('#cargoCatalogTabs .h-tab');
  tabs[0]?.classList.toggle('active', activeCargoTab === 'custom');
  tabs[1]?.classList.toggle('active', activeCargoTab === 'all');

  if (!chosenCargo) {
    const first = customCargoes[0] || stockCargoes[0];
    if (first) selectCargoItem(first);
  }

  renderCargoCatalogList();
}

async function refreshCargoChains() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  const sel = document.getElementById('cargoTargetChainSelect');
  if (!file || !sel) return;
  const res = await window.electronAPI.ALM_DecodeThreeTrailers(file, null, null);
  if (!res?.success || !res.decoded?.chains?.length) {
    sel.innerHTML = '<option value="">В сохранении нет купленных прицепов</option>';
    return;
  }
  sel.innerHTML = res.decoded.chains.map(c =>
    `<option value="${esc(c.rootId)}" ${c.isActive ? 'selected' : ''}>${c.isActive ? '★ [АКТИВЕН] ' : ''}${esc(c.title)}</option>`
  ).join('');
}

function selectCargoItem(item) {
  chosenCargo = item;
  document.getElementById('selectedCargoTitle').textContent = item.name;
  document.getElementById('selectedCargoPath').textContent = item.data_path;
  document.getElementById('selectedCargoBadge').textContent = item.isCustom ? '★ МОЙ ГРУЗ' : 'БАЗА SCS';
  document.getElementById('applyCargoUnits').value = item.models_count || item.units_to_visualize || 1;
  document.getElementById('applyCargoMass').value = item.mass || 0;
  updateCargoPreviewBox();
}

function updateCargoPreviewBox() {
  const box = document.getElementById('cargoSiiPreview');
  if (!chosenCargo || !box) return;
  const count = Math.max(1, parseInt(document.getElementById('applyCargoUnits').value || '1', 10) || 1);
  const cData = chosenCargo.cargo_data || `cargo.${chosenCargo.cargo_folder || 'custom'}`;
  box.value = [
    `vehicle_cargo_accessory : _nameless.cargo.preview {`,
    ` cargo_data: ${cData}`,
    ` loading_method: ${chosenCargo.loading_method || 'area'}`,
    ` lashing_method: ${chosenCargo.lashing_method || 'none'} (${chosenCargo.lashing_gear_type || 'none'})`,
    ` units_to_visualize: ${count} | models_count: ${count}`,
    ` data_path: "${chosenCargo.data_path}"`,
    `}`
  ].join('\n');
}

function renderCargoCatalogList() {
  const grid = document.getElementById('cargoCatalogGrid');
  const q = (document.getElementById('cargoSearchInput')?.value || '').toLowerCase().trim();
  const pool = activeCargoTab === 'custom' ? customCargoes : [...customCargoes, ...stockCargoes];

  const filtered = pool.filter(c =>
    !q || (c.name || '').toLowerCase().includes(q) || (c.data_path || '').toLowerCase().includes(q)
  );

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="hybrid-subtitle" style="padding:12px;">${activeCargoTab === 'custom' ? 'У вас пока нет сохранённых своих грузов. Добавьте свой груз через форму, SII-код или залейте .TXT файл слева!' : 'По вашему запросу грузы не найдены.'}</div>`;
    return;
  }

  grid.innerHTML = filtered.slice(0, 250).map((c, idx) => `
    <div class="part-row" style="align-items:center; cursor:pointer;" onclick="selectCargoById('${esc(c.id)}')">
      <div class="part-main">
        <div class="part-cat">
          ${c.isCustom ? '<span class="hybrid-badge" style="margin-right:6px;">МОЙ ГРУЗ</span>' : ''}
          ${esc(c.name)}
          <span class="hybrid-subtitle" style="margin-left:8px;">
            [${esc(c.loading_method || 'area')} · ${esc(c.lashing_gear_type || 'none')}${c.mass ? ` · ${c.mass} кг` : ''}]
          </span>
        </div>
        <div class="part-path">${esc(c.data_path)}</div>
      </div>
      <div style="display:flex; gap:6px; flex-shrink:0;">
        ${!c.isCustom ? `<button class="h-btn h-btn-sm" onclick="event.stopPropagation(); cloneStockToCustom('${esc(c.id)}')" title="Сохранить копию в Мои грузы">+ В Мои</button>` : ''}
        <button class="h-btn h-btn-sm h-btn-primary" onclick="event.stopPropagation(); selectCargoById('${esc(c.id)}')">Выбрать</button>
        ${c.isCustom ? `<button class="h-btn h-btn-sm h-btn-danger" onclick="event.stopPropagation(); deleteCustomCargo('${esc(c.id)}')">✕</button>` : ''}
      </div>
    </div>
  `).join('');
}

function selectCargoById(id) {
  const item = customCargoes.find(c => c.id === id) || stockCargoes.find(c => c.id === id);
  if (item) selectCargoItem(item);
}

async function cloneStockToCustom(stockId) {
  const item = stockCargoes.find(c => c.id === stockId);
  if (!item) return;
  const customName = prompt('Название для сохранения в «Мои грузы»:', `Мой ${item.name}`);
  if (!customName) return;
  const res = await window.electronAPI.ALM_SaveCustomCargo({
    ...item,
    id: null,
    name: customName
  });
  if (res?.success) {
    activeCargoTab = 'custom';
    await loadCargoCatalog();
    if (res.added?.[0]) selectCargoItem(res.added[0]);
  }
}

async function saveNewCustomCargoFromForm() {
  const name = document.getElementById('newCargoName').value.trim();
  const data_path = document.getElementById('newCargoPath').value.trim();
  if (!data_path) {
    window.indexBridge?.Notification('Внимание', 'Укажите путь data_path груза!');
    return;
  }
  const res = await window.electronAPI.ALM_SaveCustomCargo({
    name: name || 'Мой кастомный груз',
    data_path,
    loading_method: document.getElementById('newCargoLoading').value,
    lashing_method: document.getElementById('newCargoLashing').value,
    lashing_gear_type: document.getElementById('newCargoGear').value,
    models_count: parseInt(document.getElementById('newCargoCount').value || '1', 10) || 1,
    dimensions: document.getElementById('newCargoDims').value.trim() || '(&3c23d70a, &3c23d70a, &3c23d70a)',
    mass: Number(document.getElementById('newCargoMass').value || 0)
  });
  if (res?.success) {
    activeCargoTab = 'custom';
    await loadCargoCatalog();
    if (res.added?.[0]) selectCargoItem(res.added[0]);
  }
}

async function saveNewCustomCargoFromRaw() {
  const rawText = document.getElementById('rawCargoSiiBox').value.trim();
  const name = document.getElementById('rawCargoName').value.trim() || 'Свой груз из SII';
  if (!rawText) {
    window.indexBridge?.Notification('Внимание', 'Вставьте SII-код груза!');
    return;
  }
  const res = await window.electronAPI.ALM_SaveCustomCargo({ name, rawText });
  if (res?.success) {
    document.getElementById('rawCargoSiiBox').value = '';
    activeCargoTab = 'custom';
    await loadCargoCatalog();
    if (res.added?.[0]) selectCargoItem(res.added[0]);
  }
}

async function importCargoTxtFiles() {
  const res = await window.electronAPI.ALM_ImportCustomCargoFiles();
  if (res?.success) {
    activeCargoTab = 'custom';
    await loadCargoCatalog();
    if (res.added?.[0]) selectCargoItem(res.added[0]);
  }
}

async function deleteCustomCargo(id) {
  if (!confirm('Удалить этот груз из «Мои грузы»?')) return;
  await window.electronAPI.ALM_DeleteCustomCargo(id);
  if (chosenCargo?.id === id) chosenCargo = null;
  await loadCargoCatalog();
}

async function applySelectedCargoNow() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file) {
    window.indexBridge?.Notification('Внимание', 'Сначала выберите сохранение ETS2/ATS сверху!');
    return;
  }
  if (!chosenCargo) {
    window.indexBridge?.Notification('Внимание', 'Выберите груз из списка!');
    return;
  }

  await window.electronAPI.ALM_ApplyCargoToTrailers({
    file,
    targetRootId: document.getElementById('cargoTargetChainSelect').value || null,
    targetSlot: document.getElementById('applyCargoTargetSlot').value,
    cargoEntry: chosenCargo,
    unitsCount: parseInt(document.getElementById('applyCargoUnits').value || '1', 10) || 1,
    cargoMassKg: Number(document.getElementById('applyCargoMass').value || 0)
  });
}

async function removeCargoNow() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file) {
    window.indexBridge?.Notification('Внимание', 'Сначала выберите сохранение сверху!');
    return;
  }
  await window.electronAPI.ALM_RemoveCargoFromTrailers(
    file,
    document.getElementById('cargoTargetChainSelect').value || null,
    document.getElementById('applyCargoTargetSlot').value
  );
}

function setupCargoDragDrop() {
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', async e => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files || []).filter(f => /\.(txt|sii)$/i.test(f.name));
    if (!files.length) return;
    let firstAdded = null;
    for (const f of files) {
      const text = await f.text();
      const base = f.name.replace(/\.(txt|sii)$/i, '');
      const res = await window.electronAPI.ALM_SaveCustomCargo({ name: base, rawText: text });
      if (res?.success && !firstAdded && res.added?.[0]) firstAdded = res.added[0];
    }
    activeCargoTab = 'custom';
    await loadCargoCatalog();
    if (firstAdded) selectCargoItem(firstAdded);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadCargoCatalog();
  setupCargoDragDrop();

  document.getElementById('applyCargoUnits')?.addEventListener('input', updateCargoPreviewBox);

  const saveSelect = document.getElementById('saveSelect');
  if (saveSelect) {
    saveSelect.addEventListener('change', () => setTimeout(refreshCargoChains, 180));
  }
  setTimeout(refreshCargoChains, 350);
});
