let almCatalogs = null;

function requireSaveSelected() {
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file) {
    window.indexBridge.Notification('Внимание', 'Сначала выберите профиль и сохранение сверху!');
    return null;
  }
  return file;
}

// 1. Деньги и Опыт
async function applySimpleMoney() {
  const file = requireSaveSelected();
  if (!file) return;
  const val = parseInt(document.getElementById('simpleMoneyInput').value, 10);
  if (!Number.isFinite(val) || val < 0) {
    window.indexBridge.Notification('Ошибка', 'Введите корректную сумму денег.');
    return;
  }
  await window.indexBridge.EditMoney(file, val);
}

function quickMoney(amount) {
  document.getElementById('simpleMoneyInput').value = amount;
  applySimpleMoney();
}

async function applySimpleXP() {
  const file = requireSaveSelected();
  if (!file) return;
  const val = parseInt(document.getElementById('simpleXpInput').value, 10);
  if (!Number.isFinite(val) || val < 0) {
    window.indexBridge.Notification('Ошибка', 'Введите корректное количество XP.');
    return;
  }
  await window.indexBridge.EditXP(file, val);
}

function quickXP(amount) {
  document.getElementById('simpleXpInput').value = amount;
  applySimpleXP();
}

// 2. Быстрые действия в 1 клик
async function oneClickRepairAndFuel() {
  const file = requireSaveSelected();
  if (!file) return;
  await window.indexBridge.EditRepairTruck(file);
  await window.indexBridge.EditFuel(file, 1);
  await window.electronAPI.ALM_RepairTrailerChain(file, null);
}

async function oneClickSuperFuel() {
  const file = requireSaveSelected();
  if (!file) return;
  await window.indexBridge.EditFuel(file, 5);
}

async function oneClickUnlockSkills() {
  const file = requireSaveSelected();
  if (!file) return;
  await window.indexBridge.EditUnlockSkills(file);
}

async function oneClickDiscoverMap() {
  const file = requireSaveSelected();
  if (!file) return;
  if (/American Truck Simulator/i.test(file)) {
    await window.indexBridge.EditTPCATS(file);
  } else {
    await window.indexBridge.EditTPCETS(file);
  }
}

async function oneClickDecryptSave() {
  const file = requireSaveSelected();
  if (!file) return;
  await window.indexBridge.EditDecryptSave(file);
}

// 3. Двигатели и КПП из базы Project: ALM
function formatTruckBrandLabel(key) {
  return key
    .replace(/\./g, ' ')
    .replace(/_/g, ' ')
    .replace(/\b([a-z])/g, c => c.toUpperCase());
}

async function initEngineGearboxCatalogs() {
  try {
    const res = await window.electronAPI.ALM_GetAlmCatalogs();
    if (res?.success) {
      almCatalogs = res;
      populateSimpleTruckBrands();
    }
  } catch (e) {
    console.error('Failed to load engine/transmission catalogs:', e);
  }
}

function populateSimpleTruckBrands() {
  if (!almCatalogs) return;
  const game = document.getElementById('simpleGameCatalog').value;
  const engObj = game === 'ATS' ? almCatalogs.atsEngines : almCatalogs.ets2Engines;
  const brandSel = document.getElementById('simpleBrandSelect');
  const keys = Object.keys(engObj || {}).sort();

  brandSel.innerHTML = keys.map(k =>
    `<option value="${k}" ${k === 'scania.s_2016' ? 'selected' : ''}>${formatTruckBrandLabel(k)}</option>`
  ).join('');

  populateEnginesAndGearboxes();
}

function populateEnginesAndGearboxes() {
  if (!almCatalogs) return;
  const game = document.getElementById('simpleGameCatalog').value;
  const brand = document.getElementById('simpleBrandSelect').value;
  const engines = (game === 'ATS' ? almCatalogs.atsEngines : almCatalogs.ets2Engines)?.[brand] || [];
  const trans = (game === 'ATS' ? almCatalogs.atsTransmissions : almCatalogs.ets2Transmissions)?.[brand] || [];

  const engSel = document.getElementById('simpleEngineSelect');
  engSel.innerHTML = engines.map(e =>
    `<option value="${e.path}" data-name="${e.name}">${e.name}</option>`
  ).join('') || '<option value="">Нет двигателей</option>';

  const trSel = document.getElementById('simpleTransSelect');
  trSel.innerHTML = trans.map(t =>
    `<option value="${t.path}" data-name="${t.name}">${t.name}</option>`
  ).join('') || '<option value="">Нет КПП</option>';
}

async function applySimpleEngine() {
  const file = requireSaveSelected();
  if (!file) return;
  const sel = document.getElementById('simpleEngineSelect');
  const opt = sel.options[sel.selectedIndex];
  if (!opt || !opt.value) return;
  await window.indexBridge.EditEngine(file, opt.dataset.name || 'Engine', opt.value);
}

async function applySimpleTransmission() {
  const file = requireSaveSelected();
  if (!file) return;
  const sel = document.getElementById('simpleTransSelect');
  const opt = sel.options[sel.selectedIndex];
  if (!opt || !opt.value) return;
  await window.indexBridge.EditTransmission(file, opt.dataset.name || 'Transmission', opt.value);
}

// 4. Экспорт / Импорт / Клонирование
async function simpleExportTruck() {
  const file = requireSaveSelected();
  if (!file) return;
  await window.indexBridge.ExportTruck(file);
}

async function simpleExportTrailer() {
  const file = requireSaveSelected();
  if (!file) return;
  await window.indexBridge.ExportTrailer(file);
}

function toggleSimpleImportBox() {
  const box = document.getElementById('simpleImportArea');
  box.style.display = box.style.display === 'none' ? 'block' : 'none';
}

async function simpleRunImport(kind) {
  const file = requireSaveSelected();
  if (!file) return;
  const code = document.getElementById('simpleCodeBox').value.trim();
  if (!code) {
    window.indexBridge.Notification('Внимание', 'Сначала вставьте SII-код в текстовое поле!');
    return;
  }
  if (kind === 'truck') {
    await window.indexBridge.ImportTruck(file, code);
  } else if (kind === 'trailer') {
    await window.indexBridge.ImportTrailer(file, code);
  } else if (kind === 'truck_part') {
    await window.indexBridge.ImportTruckParts(file, code);
  }
}

async function simpleCloneByTmpId(target) {
  const file = requireSaveSelected();
  if (!file) return;
  const tmpId = prompt('Введите игровой ID игрока рядом с вами в TruckersMP (из лога log_spawning):');
  if (!tmpId || !tmpId.trim()) return;
  if (target === 'truck') {
    await window.indexBridge.StealTruck(tmpId.trim(), file, '1, 1, 1', '1, 1, 1', '1, 1, 1');
  } else {
    await window.indexBridge.StealTrailer(tmpId.trim(), file, '1, 1, 1', '1, 1, 1', '1, 1, 1');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initEngineGearboxCatalogs();
});
