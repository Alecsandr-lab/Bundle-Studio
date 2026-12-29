// Main Script File

let selectedFolderPath = null; // Stays scoped locally or converted if shared

// Ensure global selectedFilePath initialization
window.selectedFilePath = window.selectedFilePath || null;

document.addEventListener('DOMContentLoaded', () => {

    // --- Snow Effect ---
    const CheckSnow = localStorage.getItem('snowEffect');
    if (CheckSnow == 'true') {
        (function () {
            const SNOWFLAKE_COUNT = 67;
            const flakes = [];

            const style = document.createElement("style");
            style.innerHTML = `
                .snowflake {
                    position: fixed;
                    top: -10px;
                    color: white;
                    font-size: 12px;
                    pointer-events: none;
                    user-select: none;
                    z-index: 99999;
                    text-shadow: 0 0 5px rgba(255,255,255,0.8);
                }
            `;
            document.head.appendChild(style);

            for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
                const flake = document.createElement("div");
                flake.classList.add("snowflake");
                flake.innerHTML = "❄";

                flake.style.left = Math.random() * window.innerWidth + "px";
                flake.style.opacity = Math.random();
                flake.speed = 0.5 + Math.random() * 1;
                flake.size = 10 + Math.random() * 20;
                flake.rotationSpeed = (Math.random() - 0.5) * 4;
                flake.rotation = Math.random() * 360;
                flake.style.fontSize = flake.size + "px";

                document.body.appendChild(flake);
                flakes.push(flake);
            }

            function animate() {
                flakes.forEach(flake => {
                    const top = parseFloat(flake.style.top) || -flake.size;

                    if (top > window.innerHeight) {
                        flake.style.top = -flake.size + "px";
                        flake.style.left = Math.random() * window.innerWidth + "px";
                        flake.rotation = Math.random() * 360;
                    } else {
                        flake.style.top = top + flake.speed + "px";
                        flake.style.left = (parseFloat(flake.style.left) + Math.sin(top / 50) * 0.5) + "px";
                        flake.rotation += flake.rotationSpeed;
                        flake.style.transform = `rotate(${flake.rotation}deg)`;
                    }
                });

                requestAnimationFrame(animate);
            }

            animate();
        })();
    }

    // Restore File & Folder path from Local Storage
    const storedFilePath = localStorage.getItem('selectedFilePath');
    if (storedFilePath) {
        window.selectedFilePath = storedFilePath;
        const fileInput = document.getElementById('selectedFile');
        if (fileInput) fileInput.value = window.selectedFilePath;
    }

    const storedFolderPath = localStorage.getItem('selectedFolderPath');
    if (storedFolderPath) {
        selectedFolderPath = storedFolderPath;
        const folderInput = document.getElementById('selectedFolder');
        if (folderInput) folderInput.value = selectedFolderPath;
    }

    // Manual File Select Button Handler
    const selectBtn = document.getElementById('selectFileBtn');
    if (selectBtn) {
        selectBtn.addEventListener('click', async () => {
            const path = await window.indexBridge.selectFile();
            if (path) {
                window.selectedFilePath = path;
                const fileInput = document.getElementById('selectedFile');
                if (fileInput) fileInput.value = window.selectedFilePath;
                localStorage.setItem('selectedFilePath', window.selectedFilePath);

                if (typeof retrieveVehicles === 'function') {
                    retrieveVehicles();
                }
            }
        });
    }

    const selectFolderBtn = document.getElementById('selectFolderBtn');
    if (selectFolderBtn) {
        selectFolderBtn.addEventListener('click', async () => {
            selectedFolderPath = await window.indexBridge.selectFolder();
            if (selectedFolderPath) {
                const folderInput = document.getElementById('selectedFolder');
                if (folderInput) folderInput.value = selectedFolderPath;
                localStorage.setItem('selectedFolderPath', selectedFolderPath);
            }
        });
    }

    // Theme Management
    const themeClasses = [
        "lightmode",
        "midnight",
        "purplemode",
        "forestmode",
        "frostmode",
        "lavamode",
        "custommode"
    ];

    function removeThemes() {
        themeClasses.forEach(t => document.body.classList.remove(t));
    }

    function generateCustomTheme(hex) {
        if (!hex) return;

        const existingStyle = document.getElementById("customThemeStyle");
        if (existingStyle) existingStyle.remove();

        const style = document.createElement("style");
        style.id = "customThemeStyle";

        function shade(color, percent) {
            const num = parseInt(color.slice(1), 16);
            let r = (num >> 16) + percent;
            let g = ((num >> 8) & 0x00FF) + percent;
            let b = (num & 0x0000FF) + percent;

            r = Math.max(Math.min(255, r), 0);
            g = Math.max(Math.min(255, g), 0);
            b = Math.max(Math.min(255, b), 0);

            return `rgb(${r}, ${g}, ${b})`;
        }

        const bgPrimary = shade(hex, -70);
        const bgSecondary = shade(hex, -50);
        const bgTertiary = shade(hex, -30);
        const bgHover = shade(hex, 10);
        const accentAlt = shade(hex, -25);

        const brightness =
            (parseInt(hex.substr(1, 2), 16) * 299 +
                parseInt(hex.substr(3, 2), 16) * 587 +
                parseInt(hex.substr(5, 2), 16) * 114) / 1000;

        const textPrimary = brightness > 140 ? "#000000" : "#ffffff";
        const textSecondary = brightness > 140 ? "#202020" : "#e0e0e0";
        const textHoverFade = brightness > 140 ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.6)";
        const shadowInset = brightness > 140 ? "rgba(0,0,0,0.2)" : "rgba(0,0,0,0.6)";

        style.textContent = `
            body.custommode {
                --bg-primary: ${bgPrimary};
                --bg-secondary: ${bgSecondary};
                --bg-tertiary: ${bgTertiary};
                --bg-hover: ${bgHover};
                --accent-blue: ${hex};
                --accent-blue-alt: ${accentAlt};
                --text-primary: ${textPrimary};
                --text-secondary: ${textSecondary};
                --text-hover-fade: ${textHoverFade};
                --shadow-inset: ${shadowInset};
            }
        `;

        document.head.appendChild(style);
    }

    function applyTheme(theme) {
        removeThemes();

        switch (theme) {
            case "light":
                document.body.classList.add("lightmode");
                break;
            case "midnight":
                document.body.classList.add("midnight");
                break;
            case "purple":
                document.body.classList.add("purplemode");
                break;
            case "forest":
                document.body.classList.add("forestmode");
                break;
            case "frost":
                document.body.classList.add("frostmode");
                break;
            case "lava":
                document.body.classList.add("lavamode");
                break;
            case "custom":
                const savedColor = localStorage.getItem("customColor");
                generateCustomTheme(savedColor);
                document.body.classList.add("custommode");
                break;
            case "dark":
            default:
                break;
        }

        localStorage.setItem("theme", theme);
    }

    if (!localStorage.getItem("bundleGruvboxPaletteV1")) {
        localStorage.setItem("theme", "dark");
        localStorage.setItem("bundleGruvboxPaletteV1", "1");
    }
    const savedTheme = localStorage.getItem("theme") || "dark";
    applyTheme(savedTheme);

    document.querySelectorAll(".theme-btn").forEach(button => {
        button.addEventListener("click", () => {
            const selectedTheme = button.dataset.theme;
            applyTheme(selectedTheme);
        });
    });

});


// --- Window / App Actions ---
function CloseApp() {
    window.indexBridge.close();
}

function MinimizeApp() {
    window.indexBridge.minimize();
}

function MaximizeApp() {
    window.indexBridge.maximize();
}

function external(url) {
    window.indexBridge.external(url);
}

function Uninstall() {
    window.indexBridge.Uninstall();
}

async function ToggleRPC() {
    await window.indexBridge.ToggleRPC();
    if (window.refreshSettingsToggles) {
        await window.refreshSettingsToggles();
    }
}

async function TQTP() {
    await window.indexBridge.ToggleQuickTeleport();
    if (window.refreshSettingsToggles) {
        await window.refreshSettingsToggles();
    }
}

async function ToggleNotifications() {
    await window.indexBridge.ToggleNotifications();
    if (window.refreshSettingsToggles) {
        await window.refreshSettingsToggles();
    }
}

document.addEventListener('DOMContentLoaded', function () {
    const titlebar = document.getElementById('titlebar');
    const konamiCode = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let konamiCodePosition = 0;
    let rainbowEffectEnabled = localStorage.getItem('rainbowEffectEnabled') === 'true';

    if (rainbowEffectEnabled) {
        activateRainbowEffect();
    }

    document.addEventListener('keydown', (event) => {
        if (event.key === konamiCode[konamiCodePosition]) {
            konamiCodePosition++;
            if (konamiCodePosition === konamiCode.length) {
                rainbowEffectEnabled = !rainbowEffectEnabled;
                localStorage.setItem('rainbowEffectEnabled', rainbowEffectEnabled);

                if (rainbowEffectEnabled) {
                    activateRainbowEffect();
                } else {
                    deactivateRainbowEffect();
                }
                konamiCodePosition = 0;
            }
        } else {
            konamiCodePosition = 0;
        }
    });

    function activateRainbowEffect() {
        const colors = ['#ff0000', '#ff7f00', '#ffff00', '#00ff00', '#0000ff', '#4b0082', '#9400d3'];
        let hue = 0;

        function changeColor() {
            if (!titlebar) return;
            titlebar.style.transition = 'background-color 3s ease-in-out';
            titlebar.style.backgroundColor = `hsl(${hue}, 100%, 50%)`;
            hue = (hue + 360 / colors.length) % 360;
        }

        changeColor();
        intervalId = setInterval(changeColor, 1000);
    }

    function deactivateRainbowEffect() {
        clearInterval(intervalId);
        if (titlebar) titlebar.style.backgroundColor = 'rgb(35, 35, 35)';
    }
});


// --- Profile Save Edits ---

function EditMoney() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const value = document.getElementById('MoneyXPVal').value;
    if (value == '') return;

    window.indexBridge.EditMoney(window.selectedFilePath, value);
}

function EditXP() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const value = document.getElementById('MoneyXPVal').value;
    if (value == '') return;

    window.indexBridge.EditXP(window.selectedFilePath, value);
}

function EditFuel() {
    const value = document.getElementById('MoneyXPVal').value;
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    if (!value) return;

    window.indexBridge.EditFuel(window.selectedFilePath, value);
}

function EditEngine() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const engines = document.getElementById('Engines');
    const value = engines.options[engines.selectedIndex].value;
    const engine = engines.options[engines.selectedIndex].getAttribute('data-code');

    if (engine == null) return;

    window.indexBridge.EditEngine(window.selectedFilePath, value, engine);
}

function EditTransmission() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const transmissions = document.getElementById('Transmissions');
    const value = transmissions.options[transmissions.selectedIndex].value;
    const transmission = transmissions.options[transmissions.selectedIndex].getAttribute('data-code');

    if (transmission == null) return;

    window.indexBridge.EditTransmission(window.selectedFilePath, value, transmission);
}

function ProfileEdits() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const tpcats = document.getElementById('TPCATS').checked;
    const tpcets = document.getElementById('TPCETS').checked;
    const clearCache = document.getElementById('clear-cache').checked;
    const unlockSkills = document.getElementById('unlock-skills').checked;
    const lpReset = document.getElementById('reset-lp').checked;
    const repairTruck = document.getElementById('repair-truck').checked;
    const repairTrailer = document.getElementById('repair-trailer').checked;
    const decrypt = document.getElementById('decrypt').checked;

    if (tpcats) {
        window.indexBridge.EditTPCATS(window.selectedFilePath);
    } else if (tpcets) {
        window.indexBridge.EditTPCETS(window.selectedFilePath);
    } else if (clearCache) {
        window.indexBridge.EditClearCache(window.selectedFilePath);
    } else if (unlockSkills) {
        window.indexBridge.EditUnlockSkills(window.selectedFilePath);
    } else if (lpReset) {
        window.indexBridge.EditLPReset(window.selectedFilePath);
    } else if (repairTruck) {
        window.indexBridge.EditRepairTruck(window.selectedFilePath);
    } else if (repairTrailer) {
        window.indexBridge.EditRepairTrailer(window.selectedFilePath);
    } else if (decrypt) {
        window.indexBridge.EditDecryptSave(window.selectedFilePath);
    }
}


// --- Truck Save Edits ---

function ImportTruck() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const value = document.getElementById('TruckData').innerText.trim();
    if (value === '') return;

    const modal = document.getElementById('importTruckModal');
    const select = document.getElementById('importTruckTarget');
    const okButton = document.getElementById('importTruckOk');
    const cancelButton = document.getElementById('importTruckCancel');
    const filePath = window.selectedFilePath;

    if (!modal || !select || !okButton || !cancelButton) {
        window.indexBridge.ImportTruck(filePath, value);
        return;
    }

    const close = () => {
        modal.style.display = 'none';
        okButton.removeEventListener('click', onOk);
        cancelButton.removeEventListener('click', close);
    };
    const onOk = () => {
        const target = select.value;
        close();
        window.indexBridge.ImportTruck(filePath, value, target);
    };

    window.electronAPI.LogTrucks(filePath)
        .then((trucks) => {
            select.innerHTML = trucks.map((truck) => {
                const odo = truck.Odometer && truck.Odometer !== 'unknown' ? parseFloat(truck.Odometer).toLocaleString() : 'unknown';
                return `<option value="${truck.truckNameless}">#${truck.truckNumber} - ${truck.brand || 'unknown'} - ${odo} km${truck.isActive ? ' (current)' : ''}</option>`;
            }).join('');
            const active = trucks.find((truck) => truck.isActive);
            if (active) select.value = active.truckNameless;
            okButton.addEventListener('click', onOk);
            cancelButton.addEventListener('click', close);
            modal.style.display = 'flex';
        })
        .catch(() => {
            window.indexBridge.Notification('Error', 'Could not read trucks from this save');
        });
}

function ExportTruck() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    window.indexBridge.ExportTruck(window.selectedFilePath);
}

function ImportTruckParts() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const value = document.getElementById('TruckData').innerText.trim();
    if (value == '') return;

    if (value.includes('<color')) {
        window.indexBridge.ImportTruckPlate(window.selectedFilePath, value);
    } else {
        window.indexBridge.ImportTruckParts(window.selectedFilePath, value);
        console.log('Parts');
    }
}

function SwapTruck() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const value = document.getElementById('TruckData').innerText.trim();
    if (value == '') return;

    window.indexBridge.SwapTruck(window.selectedFilePath, value);
}

function promptForPaintColors() {
    const modal = document.getElementById('paintColorModal');
    const accessoryInput = document.getElementById('paintAccessoryInput');
    const wheelInput = document.getElementById('paintWheelInput');
    const tireInput = document.getElementById('paintTireInput');
    const accessoryPreview = document.getElementById('paintAccessoryPreview');
    const wheelPreview = document.getElementById('paintWheelPreview');
    const tirePreview = document.getElementById('paintTirePreview');
    const okButton = document.getElementById('paintColorOk');
    const cancelButton = document.getElementById('paintColorCancel');

    if (!modal || !accessoryInput || !wheelInput || !tireInput || !okButton || !cancelButton) {
        return Promise.resolve({
            accessoryColor: '1, 1, 1',
            wheelColor: '1, 1, 1',
            tireColor: '1, 1, 1'
        });
    }

    const hexToPaintColor = (hex) => {
        const normalizedHex = hex.replace('#', '').trim();

        if (!/^[0-9a-fA-F]{6}$/.test(normalizedHex)) {
            return '1, 1, 1';
        }

        const toLinear = (channel) => {
            const normalized = channel / 255;
            if (normalized <= 0.04045) {
                return normalized / 12.92;
            }
            return Math.pow((normalized + 0.055) / 1.055, 2.4);
        };

        const red = toLinear(parseInt(normalizedHex.slice(0, 2), 16));
        const green = toLinear(parseInt(normalizedHex.slice(2, 4), 16));
        const blue = toLinear(parseInt(normalizedHex.slice(4, 6), 16));

        return `${red.toFixed(4)}, ${green.toFixed(4)}, ${blue.toFixed(4)}`;
    };

    const updatePreview = () => {
        if (accessoryPreview) accessoryPreview.textContent = hexToPaintColor(accessoryInput.value);
        if (wheelPreview) wheelPreview.textContent = hexToPaintColor(wheelInput.value);
        if (tirePreview) tirePreview.textContent = hexToPaintColor(tireInput.value);
    };

    return new Promise((resolve) => {
        const cleanup = () => {
            modal.style.display = 'none';
            okButton.removeEventListener('click', handleOk);
            cancelButton.removeEventListener('click', handleCancel);
            accessoryInput.removeEventListener('keydown', handleKeydown);
            wheelInput.removeEventListener('keydown', handleKeydown);
            tireInput.removeEventListener('keydown', handleKeydown);
            accessoryInput.removeEventListener('input', updatePreview);
            wheelInput.removeEventListener('input', updatePreview);
            tireInput.removeEventListener('input', updatePreview);
            modal.removeEventListener('click', handleBackdropClick);
        };

        const handleOk = () => {
            cleanup();
            resolve({
                accessoryColor: hexToPaintColor(accessoryInput.value),
                wheelColor: hexToPaintColor(wheelInput.value),
                tireColor: hexToPaintColor(tireInput.value)
            });
        };

        const handleCancel = () => {
            cleanup();
            resolve(null);
        };

        const handleKeydown = (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                handleOk();
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                handleCancel();
            }
        };

        const handleBackdropClick = (event) => {
            if (event.target === modal) handleCancel();
        };

        accessoryInput.value = '#ffffff';
        wheelInput.value = '#000000';
        tireInput.value = '#000000';
        updatePreview();
        modal.style.display = 'flex';
        accessoryInput.focus();

        okButton.addEventListener('click', handleOk);
        cancelButton.addEventListener('click', handleCancel);
        accessoryInput.addEventListener('keydown', handleKeydown);
        wheelInput.addEventListener('keydown', handleKeydown);
        tireInput.addEventListener('keydown', handleKeydown);
        accessoryInput.addEventListener('input', updatePreview);
        wheelInput.addEventListener('input', updatePreview);
        tireInput.addEventListener('input', updatePreview);
        modal.addEventListener('click', handleBackdropClick);
    });
}

async function StealTruck() {
    const tmpid = document.getElementById('TruckData').innerText.trim();
    if (tmpid === '') return;

    const paintColors = await promptForPaintColors();
    if (paintColors === null) return;

    const manualFilePath = (window.selectedFilePath && window.selectedFilePath.endsWith('.txt'))
        ? window.selectedFilePath
        : undefined;

    window.indexBridge.StealTruck(
        tmpid,
        manualFilePath,
        paintColors.accessoryColor,
        paintColors.wheelColor,
        paintColors.tireColor
    );
}


// --- Trailer Save Edits ---

async function StealTrailer() {
    const tmpid = document.getElementById('TrailerData').innerText.trim();
    if (tmpid === '') return;

    const paintColors = await promptForPaintColors();
    if (paintColors === null) return;

    const manualFilePath = (window.selectedFilePath && window.selectedFilePath.endsWith('.txt'))
        ? window.selectedFilePath
        : undefined;

    window.indexBridge.StealTrailer(
        tmpid,
        manualFilePath,
        paintColors.accessoryColor,
        paintColors.wheelColor,
        paintColors.tireColor
    );
}

function ImportTrailer() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const value = document.getElementById('TrailerData').innerText.trim();
    if (value === '') return;

    window.indexBridge.ImportTrailer(window.selectedFilePath, value);
}

function ExportTrailer() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    window.indexBridge.ExportTrailer(window.selectedFilePath);
}

function ImportTrailerParts() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const value = document.getElementById('TrailerData').innerText.trim();
    if (value === '') return;

    if (value.includes('<color')) {
        window.indexBridge.ImportTrailerPlate(window.selectedFilePath, value);
        console.log('Plate');
    } else {
        console.log('Parts');
        window.indexBridge.ImportTrailerParts(window.selectedFilePath, value);
    }
}

function RemoveTrailerParts() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const value = document.getElementById('TrailerData').innerText.trim();
    if (value === '') return;

    window.indexBridge.RemoveTrailerParts(window.selectedFilePath, value);
}

function SwapTrailer() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const value = document.getElementById('TrailerData').innerText.trim();
    if (value === '') return;

    window.indexBridge.SwapTrailer(window.selectedFilePath, value);
}

function generatePlate() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const text = document.getElementById('plateText').value.toUpperCase();
    const backGround = document.getElementById('primaryColor').value;
    const textColor = document.getElementById('secondaryColor').value;
    const backGroundReverse = backGround.split('').reverse().join('').replace('#', '');
    const textColorReverse = textColor.split('').reverse().join('').replace('#', '');
    const textSize = document.getElementById('textSize').value;
    const textPosition = document.getElementById('textPosition').value;

    const plate = `<color value=FF${backGroundReverse}><margin left=-15><img src=/material/ui/white.mat xscale=stretch yscale=stretch><ret><margin left=0><align hstyle=${textPosition} vstyle=center><font xscale=${textSize} yscale=${textSize}><color value=FF${textColorReverse}>${text}</align></font></margin>|uk`;

    const AllOrCurrent = document.getElementById('applyAllVehicles').checked;

    if (AllOrCurrent) {
        window.indexBridge.generatePlateAll(window.selectedFilePath, plate);
    } else {
        window.indexBridge.generatePlate(window.selectedFilePath, plate);
    }
}


// --- Local Mods ---

function ImportTruckMod() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    if (!selectedFolderPath) {
        window.indexBridge.Notification('Error', 'No folder selected');
        return;
    }

    window.indexBridge.ImportTruckMod(window.selectedFilePath, selectedFolderPath);
}

function RemoveTruckMod() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    if (!selectedFolderPath) {
        window.indexBridge.Notification('Error', 'No folder selected');
        return;
    }

    window.indexBridge.RemoveTruckMod(window.selectedFilePath, selectedFolderPath);
}

function ImportTrailerMod() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    if (!selectedFolderPath) {
        window.indexBridge.Notification('Error', 'No folder selected');
        return;
    }

    window.indexBridge.ImportTrailerMod(window.selectedFilePath, selectedFolderPath);
}

function RemoveTrailerMod() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    if (!selectedFolderPath) {
        window.indexBridge.Notification('Error', 'No folder selected');
        return;
    }

    window.indexBridge.RemoveTrailerMod(window.selectedFilePath, selectedFolderPath);
}

function generatejson() {
    if (!selectedFolderPath) {
        window.indexBridge.Notification('Error', 'No folder selected');
        return;
    }

    window.indexBridge.generatejson(selectedFolderPath);
}

function GenerateTrailer() {
    if (!window.selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const trailerType = document.querySelector('input[name="trailerType"]:checked').value;
    const trailerColor = document.getElementById('trailerPreviewColor').value;

    const TrailerSlot1 = document.getElementById('trailerSlot1').value;
    const TrailerSlot2 = document.getElementById('trailerSlot2').value;
    const TrailerSlot3 = document.getElementById('trailerSlot3').value;

    if (trailerType === "double") {
        if (TrailerSlot1 === "" || TrailerSlot2 === "") {
            window.indexBridge.Notification('Error', 'Please select trailers for both slots.');
            return;
        }
        window.indexBridge.GenerateTrailer(window.selectedFilePath, trailerType, trailerColor, TrailerSlot1, TrailerSlot2);
    } else if (trailerType === "triple" || trailerType === "double-htc" || trailerType === "free-triple") {
        if (TrailerSlot1 === "" || TrailerSlot2 === "" || TrailerSlot3 === "") {
            window.indexBridge.Notification('Error', 'Please select trailers for all three slots.');
            return;
        }
        window.indexBridge.GenerateTrailer(window.selectedFilePath, trailerType, trailerColor, TrailerSlot1, TrailerSlot2, TrailerSlot3);
    }
}
