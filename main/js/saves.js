let cachedSaveData = [];

window.selectedFilePath = window.selectedFilePath || null;

async function retrieveSaves() {
  const profileSelect = document.getElementById("profileSelect");
  const saveSelect = document.getElementById("saveSelect");

  if (!profileSelect || !saveSelect) {
    console.warn("Select elements not found in DOM");
    return;
  }

  const saveLoader = window.electronAPI?.RetrieveSaves || window.api?.RetrieveSaves;

  if (typeof saveLoader !== "function") {
    console.warn("RetrieveSaves function is not available on window.electronAPI");
    return;
  }

  try {
    const rawData = await saveLoader();
    console.log("Retrieved save profiles:", rawData);

    cachedSaveData = Array.isArray(rawData) ? rawData : [];

    profileSelect.innerHTML = '<option value="">Select a Profile</option>';
    saveSelect.innerHTML = '<option value="">Select a Save</option>';

    if (cachedSaveData.length === 0) {
      console.warn("No profiles returned");
      return;
    }

    const optionsHtml = cachedSaveData.map((item, index) => {
      const profile = item.profile;
      const label = `${profile.name.trim()} (${profile.game})`;
      return `<option value="${index}">${escapeHtml(label)}</option>`;
    }).join("");

    profileSelect.innerHTML += optionsHtml;

    const storedPath = localStorage.getItem("selectedFilePath");
    if (storedPath) {
      let foundProfileIndex = -1;
      let foundSavePath = null;

      cachedSaveData.forEach((item, pIndex) => {
        if (item.profile?.saves) {
          const match = item.profile.saves.find((s) => s.path === storedPath);
          if (match) {
            foundProfileIndex = pIndex;
            foundSavePath = match.path;
          }
        }
      });

      if (foundProfileIndex !== -1 && foundSavePath) {
        profileSelect.value = foundProfileIndex;
        populateSavesDropdown(foundProfileIndex);
        saveSelect.value = foundSavePath;

        window.selectedFilePath = foundSavePath;

        if (typeof retrieveVehicles === "function") {
          retrieveVehicles();
        }
      } else {
        console.warn("Stored path is invalid or missing on disk. Clearing localStorage.");
        localStorage.removeItem("selectedFilePath");
        window.selectedFilePath = null;
      }
    }

  } catch (error) {
    console.error("Error retrieving saves:", error);
  }
}

function populateSavesDropdown(profileIndex) {
  const saveSelect = document.getElementById("saveSelect");
  if (!saveSelect) return;

  saveSelect.innerHTML = '<option value="">Select a Save</option>';

  if (profileIndex !== "" && cachedSaveData[profileIndex]) {
    const selectedProfile = cachedSaveData[profileIndex].profile;

    if (Array.isArray(selectedProfile.saves)) {
      const saveOptionsHtml = selectedProfile.saves.map((save) => {
        const saveName = save["save name"];
        const savePath = save.path;
        return `<option value="${escapeHtml(savePath)}">${escapeHtml(saveName)}</option>`;
      }).join("");

      saveSelect.innerHTML += saveOptionsHtml;
    }
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function refreshSaves() {
  console.log("Refreshing saves list...");
  await retrieveSaves();
}

window.refreshSaves = refreshSaves;

document.addEventListener("DOMContentLoaded", () => {
  const profileSelect = document.getElementById("profileSelect");
  const saveSelect = document.getElementById("saveSelect");

  if (profileSelect && saveSelect) {
    profileSelect.addEventListener("change", (event) => {
      const selectedIndex = event.target.value;
      populateSavesDropdown(selectedIndex);
    });

    saveSelect.addEventListener("change", (event) => {
      const savePath = event.target.value;

      if (savePath) {
        window.selectedFilePath = savePath;
        localStorage.setItem("selectedFilePath", savePath);

        if (typeof retrieveVehicles === "function") {
          retrieveVehicles();
        }
      } else {
        window.selectedFilePath = null;
        localStorage.removeItem("selectedFilePath");
      }
    });
  }

  retrieveSaves();
});