async function refreshHomeTelemetry() {
  const profilesEl = document.getElementById('statProfilesCount');
  const chainEl = document.getElementById('statTrailerChain');
  const modsEl = document.getElementById('statLocalMods');
  const heroBadge = document.getElementById('heroSaveBadge');

  // 1. Update profiles & saves count
  try {
    const profiles = await window.electronAPI.RetrieveSaves();
    if (Array.isArray(profiles) && profiles.length > 0) {
      const totalSaves = profiles.reduce((sum, p) => sum + (p.profile?.saves?.length || 0), 0);
      profilesEl.textContent = `${profiles.length} проф. · ${totalSaves} сохр.`;
    } else {
      profilesEl.textContent = '0 профилей (свой .sii)';
    }
  } catch (_) {
    profilesEl.textContent = 'Автономный режим';
  }

  // 2. Inspect currently selected save file if available
  const file = window.selectedFilePath || localStorage.getItem('selectedFilePath');
  if (!file) {
    chainEl.textContent = 'Симулятор 3 прицепов готов';
    modsEl.textContent = 'Выберите сохранение';
    heroBadge.textContent = 'Готов к работе';
    return;
  }

  const parts = file.replace(/\\/g, '/').split('/');
  const saveFolder = parts.length >= 2 ? parts[parts.length - 2] : 'game.sii';
  heroBadge.textContent = `Сохранение: ${saveFolder}`;

  try {
    const decRes = await window.electronAPI.ALM_DecodeThreeTrailers(file, null, null);
    if (decRes?.success && decRes.decoded?.selectedChain) {
      const sc = decRes.decoded.selectedChain;
      const totalOwned = decRes.decoded.chains?.length || 1;
      chainEl.textContent = `${sc.unitCount} зв. · всего ${totalOwned} сцеп.`;
    } else {
      chainEl.textContent = 'Нет прицепов в гараже';
    }
  } catch (_) {
    chainEl.textContent = 'Не удалось прочитать';
  }

  try {
    const modRes = await window.electronAPI.ALM_ListInstalledLocalMods(file);
    if (modRes?.success && Array.isArray(modRes.mods)) {
      modsEl.textContent = `${modRes.mods.length} активн. в bus_job_log`;
    } else {
      modsEl.textContent = '0 записей';
    }
  } catch (_) {
    modsEl.textContent = '—';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const saveSelect = document.getElementById('saveSelect');
  if (saveSelect) {
    saveSelect.addEventListener('change', () => {
      setTimeout(refreshHomeTelemetry, 180);
    });
  }

  const manualBtn = document.getElementById('selectFileBtn');
  if (manualBtn) {
    manualBtn.addEventListener('click', () => {
      setTimeout(refreshHomeTelemetry, 450);
    });
  }

  setTimeout(refreshHomeTelemetry, 320);
});
