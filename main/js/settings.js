function TMFP() {
    if (localStorage.getItem('manualFile') == 'true'){
        localStorage.setItem('manualFile', 'false');
        window.indexBridge.Notification("Manual File", "Manual file mode disabled.");
    } else {
        localStorage.setItem('manualFile', 'true');
        window.indexBridge.Notification("Manual File", "Manual file mode enabled.");
    }

    refreshPreferenceToggles();
}

function ToggleSnow(){
    if (localStorage.getItem('snowEffect') == 'false'){
        localStorage.setItem('snowEffect', 'true');
        window.indexBridge.Notification("Snow Effect", "Snow effect enabled.");
        setTimeout(() => {
            location.reload();
        }, 500);
    } else {
        localStorage.setItem('snowEffect', 'false');
        window.indexBridge.Notification("Snow Effect", "Snow effect disabled.");
        setTimeout(() => {
            location.reload();
        }, 500);
    }
}

function setToggleState(toggleId, enabled) {
    const toggle = document.getElementById(toggleId);
    if (toggle) {
        toggle.checked = Boolean(enabled);
    }
}

function setInputValue(inputId, value) {
    const input = document.getElementById(inputId);
    if (input) {
        input.value = value || '';
    }
}

function getProfileSetting(game) {
    return game === 'ats' ? 'atsProfilePath' : 'ets2ProfilePath';
}

function getProfileMeta(game) {
    if (game === 'ats') {
        return {
            title: 'ATS Profile Path',
            description: 'Set a custom path for American Truck Simulator profiles. Leave blank to use the default Documents folder.',
            placeholder: 'Default: Documents\\American Truck Simulator\\profiles',
        };
    }

    return {
        title: 'ETS2 Profile Path',
        description: 'Set a custom path for Euro Truck Simulator 2 profiles. Leave blank to use the default Documents folder.',
        placeholder: 'Default: Documents\\Euro Truck Simulator 2\\profiles',
    };
}

let activeProfileGame = 'ets2';

function getActiveProfileInput() {
    return document.getElementById('profilePathInput');
}

function syncProfilePathModal(game) {
    activeProfileGame = game;

    const title = document.getElementById('profilePathTitle');
    const description = document.getElementById('profilePathDescription');
    const input = getActiveProfileInput();
    const activeKey = getProfileSetting(game);
    const meta = getProfileMeta(game);
    const settings = window.__savedSettingsSnapshot || null;

    document.querySelectorAll('.profile-path-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.profileGame === game);
    });

    if (title) title.textContent = meta.title;
    if (description) description.textContent = meta.description;
    if (input) {
        input.placeholder = meta.placeholder;
        const value = settings?.[activeKey] || '';
        input.value = value;
    }
}

function openProfilePathModal(game = 'ets2') {
    const modal = document.getElementById('profilePathModal');
    if (!modal) return;

    syncProfilePathModal(game);
    modal.classList.add('active');
}

function closeProfilePathModal() {
    const modal = document.getElementById('profilePathModal');
    if (!modal) return;

    modal.classList.remove('active');
}

async function persistProfilePath(settingKey, inputId, reset = false) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const value = reset ? '' : input.value.trim();

    if (!value) {
        await window.indexBridge?.ClearSetting?.(settingKey);
        window.__savedSettingsSnapshot = {
            ...(window.__savedSettingsSnapshot || {}),
            [settingKey]: ''
        };
        input.value = '';
        return;
    }

    await window.indexBridge?.SetSetting?.(settingKey, value);
    window.__savedSettingsSnapshot = {
        ...(window.__savedSettingsSnapshot || {}),
        [settingKey]: value
    };
    input.value = value;
}

async function pickProfilePath(settingKey, inputId) {
    const folderPath = await window.indexBridge?.selectFolder?.();
    if (!folderPath) return;

    const input = document.getElementById(inputId);
    if (input) {
        input.value = folderPath;
    }

    await window.indexBridge?.SetSetting?.(settingKey, folderPath);
    window.__savedSettingsSnapshot = {
        ...(window.__savedSettingsSnapshot || {}),
        [settingKey]: folderPath
    };
}

async function refreshPreferenceToggles() {
    const toggleSource = window.indexBridge?.GetSettings ? await window.indexBridge.GetSettings() : null;

    window.__savedSettingsSnapshot = toggleSource;

    if (toggleSource) {
        setToggleState('rpcToggle', toggleSource.discordRPC);
        setToggleState('quickTeleportToggle', toggleSource.quickTeleport);
        setToggleState('notificationToggle', toggleSource.notifications);
    }

    setToggleState('manualFileToggle', localStorage.getItem('manualFile') === 'true');
}

window.refreshSettingsToggles = refreshPreferenceToggles;

document.addEventListener("DOMContentLoaded", () => {

    const body = document.body;
    const buttons = document.querySelectorAll(".theme-btn");

    const modal = document.getElementById("colorModal");
    const closeBtn = document.getElementById("closeColorModal");
    const profilePathModal = document.getElementById("profilePathModal");
    const openProfilePathModalBtn = document.getElementById("openProfilePathModal");
    const closeProfilePathModalBtn = document.getElementById("closeProfilePathModal");
    const profilePathInput = document.getElementById("profilePathInput");
    const profilePathBrowse = document.getElementById("profilePathBrowse");
    const profilePathSave = document.getElementById("profilePathSave");
    const profilePathReset = document.getElementById("profilePathReset");
    const ets2ProfileTab = document.getElementById("ets2ProfileTab");
    const atsProfileTab = document.getElementById("atsProfileTab");

    const manualHexInput = document.getElementById("manualHexInput");
    const applyHexBtn = document.getElementById("applyHexBtn");
    const saveColorBtn = document.getElementById("saveColorBtn");
    const loadColorBtn = document.getElementById("loadColorBtn");

    const presetSlots = document.querySelectorAll(".preset-slot");

    const wheel = document.getElementById("colorWheel");
    const cursor = document.getElementById("wheelCursor");
    const preview = document.getElementById("colorPreview");
    const brightnessSlider = document.getElementById("brightnessSlider");

    let currentColor = localStorage.getItem("customColor") || "#3498db";
    let selectedSlot = null;
    let isDragging = false;

    let currentHue = 200;
    let currentSaturation = 100;
    let currentLightness = 50;

    refreshPreferenceToggles();

    const themes = [
        "lightmode",
        "midnight",
        "purplemode",
        "forestmode",
        "frostmode",
        "lavamode",
        "custommode"
    ];

    function removeThemes() {
        themes.forEach(t => body.classList.remove(t));
        buttons.forEach(btn => btn.classList.remove("active-theme"));
    }

    function setTheme(theme) {
        removeThemes();

        switch(theme) {
            case "light": body.classList.add("lightmode"); break;
            case "midnight": body.classList.add("midnight"); break;
            case "purple": body.classList.add("purplemode"); break;
            case "forest": body.classList.add("forestmode"); break;
            case "frost": body.classList.add("frostmode"); break;
            case "lava": body.classList.add("lavamode"); break;
            case "custom": body.classList.add("custommode"); break;
        }

        document
            .querySelector(`.theme-btn[data-theme="${theme}"]`)
            ?.classList.add("active-theme");

        localStorage.setItem("theme", theme);
    }

    function hslToHex(h, s, l) {
        s /= 100; l /= 100;

        const k = n => (n + h / 30) % 12;
        const a = s * Math.min(l, 1 - l);

        const f = n =>
            Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));

        return `#${[f(0), f(8), f(4)]
            .map(x => x.toString(16).padStart(2,"0"))
            .join("")}`;
    }

    function hexToHSL(hex) {
        const r = parseInt(hex.substr(1,2),16)/255;
        const g = parseInt(hex.substr(3,2),16)/255;
        const b = parseInt(hex.substr(5,2),16)/255;

        const max = Math.max(r,g,b);
        const min = Math.min(r,g,b);
        let h, s, l = (max + min)/2;

        if(max === min){
            h = s = 0;
        } else {
            const d = max - min;
            s = l > 0.5 ? d/(2 - max - min) : d/(max + min);
            switch(max){
                case r: h = (g - b)/d + (g < b ? 6 : 0); break;
                case g: h = (b - r)/d + 2; break;
                case b: h = (r - g)/d + 4; break;
            }
            h /= 6;
        }

        return {
            h: h * 360,
            s: s * 100,
            l: l * 100
        };
    }

    function positionWheelCursor() {
        const rect = wheel.getBoundingClientRect();
        const radius = rect.width / 2;

        const rad = currentHue * (Math.PI / 180);
        const adjustedRadius = radius - 35;

        const x = radius + adjustedRadius * Math.cos(rad);
        const y = radius + adjustedRadius * Math.sin(rad);

        cursor.style.left = x + "px";
        cursor.style.top = y + "px";
    }

    function generateCustomTheme(hex) {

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

        const bgPrimary   = shade(hex, -70);
        const bgSecondary = shade(hex, -50);
        const bgTertiary  = shade(hex, -30);
        const bgHover     = shade(hex, 10);
        const accentAlt   = shade(hex, -25);

        const brightness =
            (parseInt(hex.substr(1,2),16)*299 +
             parseInt(hex.substr(3,2),16)*587 +
             parseInt(hex.substr(5,2),16)*114) / 1000;

        const textPrimary   = brightness > 140 ? "#000000" : "#ffffff";
        const textSecondary = brightness > 140 ? "#202020" : "#e0e0e0";
        const textHoverFade = brightness > 140 ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.6)";
        const shadowInset   = brightness > 140 ? "rgba(0,0,0,0.2)" : "rgba(0,0,0,0.6)";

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

        currentColor = hex;
        manualHexInput.value = hex;
        preview.style.background = hex;

        localStorage.setItem("customColor", hex);
    }

    function updateWheel(e) {
        const rect = wheel.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const dx = e.clientX - centerX;
        const dy = e.clientY - centerY;

        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        currentHue = (angle + 360) % 360;
        currentSaturation = 100;

        const hex = hslToHex(currentHue, currentSaturation, currentLightness);

        positionWheelCursor();
        updateBrightnessGradient();
        generateCustomTheme(hex);
        setTheme("custom");
    }

    function updateBrightnessGradient() {
        const fullColor = hslToHex(currentHue, currentSaturation, 50);
        brightnessSlider.style.background =
            `linear-gradient(to top, #000000 0%, ${fullColor} 50%, #ffffff 100%)`;
    }

    wheel.addEventListener("mousedown", e => { isDragging = true; updateWheel(e); });
    document.addEventListener("mousemove", e => { if(isDragging) updateWheel(e); });
    document.addEventListener("mouseup", () => { isDragging = false; });

    brightnessSlider.addEventListener("input", () => {
        currentLightness = brightnessSlider.value;
        const hex = hslToHex(currentHue, currentSaturation, currentLightness);
        generateCustomTheme(hex);
        setTheme("custom");
    });

    function isValidHex(hex) {
        return /^#([0-9A-F]{3}){1,2}$/i.test(hex);
    }

    applyHexBtn.addEventListener("click", () => {
        let hex = manualHexInput.value.trim();
        if(!hex.startsWith("#")) hex = "#" + hex;

        if(isValidHex(hex)){

            const hsl = hexToHSL(hex);

            currentHue = hsl.h;
            currentLightness = hsl.l;
            currentSaturation = 100;

            brightnessSlider.value = currentLightness;

            positionWheelCursor();
            updateBrightnessGradient();

            generateCustomTheme(hex);
            setTheme("custom");

        } else {
            alert("Invalid HEX code");
        }
    });

    function updatePresetUI() {
        presetSlots.forEach(slot => {
            const saved = localStorage.getItem("preset_" + slot.dataset.slot);
            if(saved) slot.style.background = saved;
        });
    }

    presetSlots.forEach(slot => {
        slot.addEventListener("click", () => {
            presetSlots.forEach(s => s.classList.remove("selected"));
            slot.classList.add("selected");
            selectedSlot = slot.dataset.slot;
        });
    });

    saveColorBtn.addEventListener("click", () => {
        if(selectedSlot === null){
            window.indexBridge?.Notification('Error','Select a preset slot first.');
            return;
        }
        localStorage.setItem("preset_" + selectedSlot, currentColor);
        updatePresetUI();
    });

    loadColorBtn.addEventListener("click", () => {
        if(selectedSlot === null){
            window.indexBridge?.Notification('Error','Select a preset slot first.');
            return;
        }

        const saved = localStorage.getItem("preset_" + selectedSlot);
        if(saved){

            const hsl = hexToHSL(saved);

            currentHue = hsl.h;
            currentLightness = hsl.l;
            currentSaturation = 100;

            brightnessSlider.value = currentLightness;

            positionWheelCursor();
            updateBrightnessGradient();

            generateCustomTheme(saved);
            setTheme("custom");
        }
    });

    openProfilePathModalBtn?.addEventListener("click", () => openProfilePathModal('ets2'));
    closeProfilePathModalBtn?.addEventListener("click", closeProfilePathModal);

    ets2ProfileTab?.addEventListener("click", () => syncProfilePathModal('ets2'));
    atsProfileTab?.addEventListener("click", () => syncProfilePathModal('ats'));

    profilePathBrowse?.addEventListener("click", async () => {
        const settingKey = getProfileSetting(activeProfileGame);
        await pickProfilePath(settingKey, 'profilePathInput');
        syncProfilePathModal(activeProfileGame);
    });

    profilePathSave?.addEventListener("click", async () => {
        const settingKey = getProfileSetting(activeProfileGame);
        await persistProfilePath(settingKey, 'profilePathInput');
        refreshPreferenceToggles();
    });

    profilePathReset?.addEventListener("click", async () => {
        const settingKey = getProfileSetting(activeProfileGame);
        await persistProfilePath(settingKey, 'profilePathInput', true);
        syncProfilePathModal(activeProfileGame);
        refreshPreferenceToggles();
    });

    profilePathModal?.addEventListener("click", e => {
        if (e.target === profilePathModal) {
            closeProfilePathModal();
        }
    });

    updatePresetUI();

    buttons.forEach(btn => {
        btn.addEventListener("click", () => {
            const theme = btn.dataset.theme;
            if(theme === "custom") {
                modal.classList.add("active");
            } else {
                setTheme(theme);
            }
        });
    });

    closeBtn.addEventListener("click", () => {
        modal.classList.remove("active");
    });

    modal.addEventListener("click", e => {
        if(e.target === modal) {
            modal.classList.remove("active");
        }
    });

    const savedTheme = localStorage.getItem("theme") || "midnight";
    const savedColor = localStorage.getItem("customColor");

    if(savedTheme === "custom" && savedColor){

        const hsl = hexToHSL(savedColor);

        currentHue = hsl.h;
        currentLightness = hsl.l;
        currentSaturation = 100;

        brightnessSlider.value = currentLightness;

        positionWheelCursor();
        updateBrightnessGradient();

        generateCustomTheme(savedColor);
    }

    setTheme(savedTheme);
});