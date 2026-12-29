const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron");
const path = require('path');
const fs = require('fs');
const decryptAndReadFile = require("../../middleware/decryptAndRead");
const {constructMutltiTrailerData} = require("../../middleware/ConstructAndDeploy");
const {notificationSuccess, notificationWarning, notificationError} = require('../../middleware/notifications');
const axios = require('axios');

const cargo = require('../../routes/saveEdits/cargo.json');

const DEFAULT_PAINT_COLOR = '1, 1, 1';

const getNewestLogSpawningFile = (logsPaths) => {
    const logFiles = [];

    for (const logsPath of logsPaths) {
        if (!fs.existsSync(logsPath)) {
            continue;
        }

        for (const fileName of fs.readdirSync(logsPath)) {
            if (!fileName.includes("log_spawning")) {
                continue;
            }

            const filePath = path.join(logsPath, fileName);
            logFiles.push({
                path: filePath,
                time: fs.statSync(filePath).mtime.getTime()
            });
        }
    }

    if (logFiles.length === 0) {
        return null;
    }

    logFiles.sort((a, b) => b.time - a.time);
    return logFiles[0].path;
};

const normalizePaintColor = (input) => {
    if (typeof input !== 'string') {
        return DEFAULT_PAINT_COLOR;
    }

    const values = input
        .replace(/[()]/g, '')
        .trim()
        .split(/\s*,\s*/)
        .filter(Boolean);

    if (values.length !== 3 || values.some((value) => Number.isNaN(Number(value)))) {
        return DEFAULT_PAINT_COLOR;
    }

    return values.join(', ');
};

const formatPaintColor = (input) => `(${normalizePaintColor(input)})`;

axios.get('https://www.nightstruckstyling.com/protected')
    .then(response => {
        protectedUsers = response.data;
    })
    .catch(error => {
        console.error(error);
});

const sendErrorReport = async (errorMessage) => {
    // try {
    //     const response = await axios.post('https://www.nightstruckstyling.com/app/errors', 
    //         { error: errorMessage },
    //         { headers: { 'Content-Type': 'application/json' } }
    //     );
    //     console.log("Error report sent successfully:", response.data); 
    // } catch (error) {
    //     console.error("Error sending error report:", error);
    // }
}

ipcMain.handle("StealTruck", async (event, tmpid, file, accessoryColor, wheelColor, tireColor) => {
    console.log("[StealTruck] Handler called with tmpid:", tmpid, "file:", file);
    axios.get("https://www.nightstruckstyling.com/app/locked")
    .then(response => {
      const locked = response.data.locked;
      console.log("[StealTruck] Lock status:", locked);
      
      if (locked) {
        console.log("[StealTruck] Cloning is disabled");
        notificationError("Clone Failed", "Vehicle cloning is currently disabled, check back later!");
        return;
      }
    let newestFile = null;
    try {
    if (file){ 
        console.log("[StealTruck] Using provided file:", file);
        newestFile = file;
    } else {
    console.log("[StealTruck] Searching for log files...");
    const documentsPath = app.getPath("documents");
    const logsPathETS2 = path.join(documentsPath, "ETS2MP", "logs");
    const logsPathATS = path.join(documentsPath, "ATSMP", "logs");

    console.log("[StealTruck] Documents path:", documentsPath);
    console.log("[StealTruck] ETS2 logs path:", logsPathETS2);
    sendErrorReport(documentsPath)
    sendErrorReport(logsPathETS2);

    if (!documentsPath) {
        console.log("[StealTruck] Documents path not found.");
        notificationWarning("Error", "Documents path not found.");
        sendErrorReport("Documents path not found.");
        return;
    }

    if (!fs.existsSync(logsPathETS2) && !fs.existsSync(logsPathATS)) {
        console.log("[StealTruck] No log_spawning files found.");
        notificationWarning("Error", "No log_spawning files found.");
        sendErrorReport("No log_spawning files found.");
        return;
    }
    const latestLogFile = getNewestLogSpawningFile([logsPathETS2, logsPathATS]);

    if (!latestLogFile) {
        console.log("[StealTruck] No log_spawning files found.");
        sendErrorReport("No log_spawning files found.");
        return;
    }
    newestFile = latestLogFile;
    console.log("[StealTruck] Newest file selected:", newestFile);
    }
    console.log("[StealTruck] Reading file data...");
    const data = fs.readFileSync(newestFile, "utf8");
    const lines = data.split("\n");
    console.log("[StealTruck] Total lines in file:", lines.length);
    
    let found = false;
    let result = [];
    let formattedOutput = [];
    console.log("[StealTruck] Searching for tmpid:", tmpid);
    for (let i = 0; i < lines.length; i++) {
        const regex = new RegExp(`\\([^)]*${tmpid}\\)`);
        if (regex.test(lines[i]) && lines[i].includes("GameTruck")) {
        console.log("[StealTruck] Found GameTruck with tmpid at line:", i);
        found = true;
        result = [];
        }
        if (found) {
        if (lines[i].includes("------------End------------")) {
            console.log("[StealTruck] Found end marker at line:", i);
            result = [...result];
            found = false;
        } else {
            result.push(lines[i]);
        }
        }
    }
    console.log("[StealTruck] Result lines collected:", result.length);
    
    if (result.some(line => line.includes("protected")) || protectedUsers.some(id => result.some(line => line.includes(id)))) {
        console.log("[StealTruck] Data is protected");
        notificationWarning("Error", "Data is protected, cannot clone truck.");
        return null;
    }
    if (result.length === 0) {
        console.log("[StealTruck] tmpid not found or no relevant data");
        sendErrorReport(`tmpid ${tmpid} not found or no relevant data.`);
        notificationError(`Error`, `tmpid ${tmpid} not found or no relevant data.`);
        return null;
    } 
    console.log("[StealTruck] Processing result lines...");
    const requestedAccessoryColor = formatPaintColor(accessoryColor);
    const requestedWheelColor = formatPaintColor(wheelColor || accessoryColor);
    const requestedTireColor = formatPaintColor(tireColor || wheelColor || accessoryColor);
    let addonBuffer = null;
    let paintBuffer = null;
    result.forEach((line, index) => {
        if (line.includes("GameAccessory:")) {
        console.log("[StealTruck] Processing GameAccessory at line:", index);
        const dataPath = line.match(/"([^"]+)"/)[1];
        const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;

        formattedOutput.push(
            `vehicle_accessory : ${namelessId} {\n data_path: "${dataPath}"\n refund: 0\n}`
        );
        } else if (line.includes("GameDrvPlateAccessory")) {
        console.log("[StealTruck] Processing GameDrvPlateAccessory at line:", index);
        const dataPath = line.match(/"([^"]+)"/)[1];
        const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;
        formattedOutput.push(
            `vehicle_drv_plate_accessory : ${namelessId} {\n` +
            ` text: ""\n` +
            ` slot_name: 0\n` +
            ` slot_hookup: 0\n` +
            ` paint_color: ${requestedAccessoryColor}\n` +
            ` data_path: "${dataPath}"\n` +
            ` refund: 450\n` +
            `}`
        );
        } else if (line.includes("GameAddonAccessory:")) {
        console.log("[StealTruck] Processing GameAddonAccessory at line:", index);
        const match = line.match(/"([^"]+)" - Slots\((\d+)\) - Hookups\((\d+)\)/);
        if (match) {
        const dataPath = match[1];
        const slots = parseInt(match[2]);
        const hookups = parseInt(match[3]);
        console.log("[StealTruck] Addon - dataPath:", dataPath, "slots:", slots, "hookups:", hookups);
        const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;
        addonBuffer = {
            id: namelessId,
            dataPath,
            slots: slots > 0 ? [] : null,
            hookups: hookups > 0 ? [] : null
        }
        if (slots === 0 && hookups === 0) {
            console.log("[StealTruck] Addon has no slots or hookups, writing immediately");
            formattedOutput.push(
            `vehicle_addon_accessory : ${addonBuffer.id} {\n` +
            ` slot_name: 0\n` +
            ` slot_hookup: 0\n` +
            ` paint_color: ${requestedAccessoryColor}\n` +
            ` data_path: "${addonBuffer.dataPath}"\n` +
            ` refund: 1800\n` +
            `}`
            );
            addonBuffer = null;
        }
        }
    } else if (addonBuffer) {
        const slotMatch = line.match(/Slot\[(\d+)\] - "([^"]+)"/);
        const hookupMatch = line.match(/Hookup\[(\d+)\] - "([^"]+)"/);

        if (slotMatch) {
        console.log("[StealTruck] Adding slot:", slotMatch[2]);
        addonBuffer.slots.push(slotMatch[2]);
        } else if (hookupMatch) {
        console.log("[StealTruck] Adding hookup:", hookupMatch[2]);
        addonBuffer.hookups.push(hookupMatch[2]);
        } else if (line.includes("}")) {
        console.log("[StealTruck] Finalizing addon accessory");
        formattedOutput.push(
            `vehicle_addon_accessory : ${addonBuffer.id} {\n` +
            ` slot_name: ${addonBuffer.slots ? addonBuffer.slots.length : 0}\n` +
            (addonBuffer.slots ? ` ${addonBuffer.slots.map((s, i) => `slot_name[${i}]: "${s}"`).join("\n ")}\n` : "") +
            ` slot_hookup: ${addonBuffer.hookups ? addonBuffer.hookups.length : 0}\n` +
            (addonBuffer.hookups ? ` ${addonBuffer.hookups.map((h, i) => `slot_hookup[${i}]: "${h}"`).join("\n ")}\n` : "") +
            ` paint_color: ${requestedAccessoryColor}\n` +
            ` data_path: "${addonBuffer.dataPath}"\n` +
            ` refund: 1800\n` +
            `}`
        );
        addonBuffer = null;
        }
        } else if (line.includes("GameWheelAccessory:")) {
        console.log("[StealTruck] Processing GameWheelAccessory at line:", index);
        const dataPath = line.match(/"([^"]+)"/)[1];
        const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;
        const wheelPaintColor = /tire/i.test(dataPath) ? requestedTireColor : requestedWheelColor;
        formattedOutput.push(
            `vehicle_wheel_accessory : ${namelessId} {\n` +
            ` offset: 0\n` +
            ` paint_color: ${wheelPaintColor}\n` +
            ` data_path: "${dataPath}"\n` +
            ` refund: 5260\n` +
            `}`
        );
        } 
        else if (line.includes("GamePaintJobAccessory:")) {
        console.log("[StealTruck] Processing GamePaintJobAccessory at line:", index);
        const dataPath = line.match(/"([^"]+)"/)[1];
        const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;
        paintBuffer = {
            id: namelessId,
            dataPath,
            mask_r: [],
            mask_g: [],
            mask_b: [],
            flake: [],
            flip: [],
            base: []
        };
        } 
        else if (paintBuffer && line.includes("=")) {
        const values = line.split("=")[1].trim();
        if (line.includes("mask_r")) {
            console.log("[StealTruck] Setting mask_r:", values);
            paintBuffer.mask_r = values;
        }
        else if (line.includes("mask_g")) {
            console.log("[StealTruck] Setting mask_g:", values);
            paintBuffer.mask_g = values;
        }
        else if (line.includes("mask_b")) {
            console.log("[StealTruck] Setting mask_b:", values);
            paintBuffer.mask_b = values;
        }
        else if (line.includes("flake")) {
            console.log("[StealTruck] Setting flake:", values);
            paintBuffer.flake = values;
        }
        else if (line.includes("flip")) {
            console.log("[StealTruck] Setting flip:", values);
            paintBuffer.flip = values;
        }
        else if (line.includes("base")) {
            console.log("[StealTruck] Setting base:", values);
            paintBuffer.base = values;
        }
        } 
        else if (paintBuffer && line.includes("}")) {
        console.log("[StealTruck] Finalizing paint job accessory");
        paintBuffer.mask_r = paintBuffer.mask_r.replace(/;/g, ",");
        paintBuffer.mask_g = paintBuffer.mask_g.replace(/;/g, ",");
        paintBuffer.mask_b = paintBuffer.mask_b.replace(/;/g, ",");
        paintBuffer.flake = paintBuffer.flake.replace(/;/g, ",");
        paintBuffer.flip = paintBuffer.flip.replace(/;/g, ",");
        paintBuffer.base = paintBuffer.base.replace(/;/g, ",");
        formattedOutput.push(
            `vehicle_paint_job_accessory : ${paintBuffer.id} {\n` +
            ` mask_r_color: (${paintBuffer.mask_r})\n` +
            ` mask_g_color: (${paintBuffer.mask_g})\n` +
            ` mask_b_color: (${paintBuffer.mask_b})\n` +
            ` flake_color: (${paintBuffer.flake})\n` +
            ` flip_color: (${paintBuffer.flip})\n` +
            ` base_color: (${paintBuffer.base})\n` +
            ` data_path: "${paintBuffer.dataPath}"\n` +
            ` refund: 12000\n` +
            `}`
        );
        paintBuffer = null;
        } 
    });
    console.log("[StealTruck] Total formatted output items:", formattedOutput.length);
    console.log("[StealTruck] Copying to clipboard...");
    clipboard.writeText(formattedOutput.join("\n\n"));
    console.log("[StealTruck] Success! Data copied to clipboard");
    notificationSuccess("Truck Cloned", "The truck data has been copied to your clipboard.");
    return formattedOutput.join("\n\n");
    } catch (err) {
    console.error("[StealTruck] Error occurred:", err);
    sendErrorReport(err);
    return null;
    }
  })
});

// Trailer stealer

ipcMain.handle("StealTrailer", async (event, tmpid, file, accessoryColor, wheelColor, tireColor) => {
        axios.get("https://www.nightstruckstyling.com/app/locked")
        .then(response => {
          const locked = response.data.locked;
      
          if (locked) {
            notificationError("Clone Failed", "Vehicle cloning is currently disabled, check back later!");
            return;
          }
    let newestFile = null;
    let result = [];
    try {
        if (file){ 
            newestFile = file;
        } else {
        const documentsPath = app.getPath("documents");
        const logsPathETS2 = path.join(documentsPath, "ETS2MP", "logs");
        const logsPathATS = path.join(documentsPath, "ATSMP", "logs");

        sendErrorReport(documentsPath)
        sendErrorReport(logsPathETS2);

        if (!documentsPath) {
            console.log("Documents path not found.");
            sendErrorReport("Documents path not found.");
            notificationWarning("Error", "Documents path not found.");
            return;
        }

        if (!fs.existsSync(logsPathETS2) && !fs.existsSync(logsPathATS)) {
            console.log("No log_spawning files found.");
            sendErrorReport("No log_spawning files found.");
            notificationWarning("Error", "No log_spawning files found.");
            return;
        }

        const latestLogFile = getNewestLogSpawningFile([logsPathETS2, logsPathATS]);

        if (!latestLogFile) {
            console.log("No log_spawning files found.");
            sendErrorReport("No log_spawning files found.");
            return;
        }
        newestFile = latestLogFile;
    }
        const data = fs.readFileSync(newestFile, "utf8");
        const lines = data.split("\n");
        let found = false;
        let formattedOutput = [];
        for (let i = 0; i < lines.length; i++) {
            const regex = new RegExp(`\\([^)]*${tmpid}\\)`);
            if (regex.test(lines[i]) && lines[i].includes("GameTrailer")) {
                found = true;
                result = [];
            }
            if (found) {
                if (lines[i].includes("------------End------------")) {
                    result = [...result];
                    found = false;
                } else {
                    result.push(lines[i]);
                }
            }
        }
        console.log(result)
        if (result.some(line => line.includes("protected")) || protectedUsers.some(id => result.some(line => line.includes(id)))) {
            notificationWarning("Error", "Data is protected, cannot clone trailer.");
            return null;
        }
        if (result.length === 0) {
            console.log(`tmpid ${tmpid} not found or no relevant data.`);
            sendErrorReport(`tmpid ${tmpid} not found or no relevant data.`);
            notificationError(`Error`, `tmpid ${tmpid} not found or no relevant data.`);
            return null;
        } 

            const requestedAccessoryColor = formatPaintColor(accessoryColor);
            const requestedWheelColor = formatPaintColor(wheelColor || accessoryColor);
            const requestedTireColor = formatPaintColor(tireColor || wheelColor || accessoryColor);
        let addonBuffer = null;
        let paintBuffer = null;
        result.forEach((line) => {
            if (line.includes("GameAccessory:")) {
                const dataPath = line.match(/"([^"]+)"/)[1];
                const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;

                formattedOutput.push(
                    `vehicle_accessory : ${namelessId} {\n data_path: "${dataPath}"\n refund: 0\n}`
                );
            } else if (line.includes("GameAddonAccessory:")) {
            const match = line.match(/"([^"]+)" - Slots\((\d+)\) - Hookups\((\d+)\)/);
            if (match) {
                const dataPath = match[1];
                const slots = parseInt(match[2]);
                const hookups = parseInt(match[3]);
                const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;
                addonBuffer = {
                    id: namelessId,
                    dataPath,
                    slots: slots > 0 ? [] : null,
                    hookups: hookups > 0 ? [] : null
                };
                if (slots === 0 && hookups === 0) {
                    formattedOutput.push(
                        `vehicle_addon_accessory : ${addonBuffer.id} {\n` +
                        ` slot_name: 0\n` +
                        ` slot_hookup: 0\n` +
                            ` paint_color: ${requestedAccessoryColor}\n` +
                        ` data_path: "${addonBuffer.dataPath}"\n` +
                        ` refund: 1800\n` +
                        `}`
                    );
                    addonBuffer = null;
                }
            }
        } else if (addonBuffer) {
            const slotMatch = line.match(/Slot\[(\d+)\] - "([^"]+)"/);
            const hookupMatch = line.match(/Hookup\[(\d+)\] - "([^"]+)"/);

            if (slotMatch) {
                addonBuffer.slots.push(slotMatch[2]);
            } else if (hookupMatch) {
                addonBuffer.hookups.push(hookupMatch[2]);
            } else if (line.includes("}")) {
                formattedOutput.push(
                    `vehicle_addon_accessory : ${addonBuffer.id} {\n` +
                    ` slot_name: ${addonBuffer.slots ? addonBuffer.slots.length : 0}\n` +
                    (addonBuffer.slots ? ` ${addonBuffer.slots.map((s, i) => `slot_name[${i}]: "${s}"`).join("\n ")}\n` : "") +
                    ` slot_hookup: ${addonBuffer.hookups ? addonBuffer.hookups.length : 0}\n` +
                    (addonBuffer.hookups ? ` ${addonBuffer.hookups.map((h, i) => `slot_hookup[${i}]: "${h}"`).join("\n ")}\n` : "") +
                    ` paint_color: ${requestedAccessoryColor}\n` +
                    ` data_path: "${addonBuffer.dataPath}"\n` +
                    ` refund: 1800\n` +
                    `}`
                );
                addonBuffer = null;
            }
            } else if (line.includes("GameWheelAccessory:")) {
                const dataPath = line.match(/"([^"]+)"/)[1];
                const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;
                const wheelPaintColor = /tire/i.test(dataPath) ? requestedTireColor : requestedWheelColor;
                formattedOutput.push(
                    `vehicle_wheel_accessory : ${namelessId} {\n` +
                    ` offset: 0\n` +
                        ` paint_color: ${wheelPaintColor}\n` +
                    ` data_path: "${dataPath}"\n` +
                    ` refund: 5260\n` +
                    `}`
                );
            } else if (line.includes("GameCargoAccessory")) {
                const dataPath = line.match(/"([^"]+)"/)[1];
                const seed = line.match(/Seed\((\d+)\)/);
                const count = line.match(/Count\((\d+)\)/);

                const cargoObject = Object.values(cargo).find(obj => obj.data_path === dataPath);
                if (!cargoObject) {
                    console.log(`Cargo object not found for data path: ${dataPath}`);
                    return;
                }
                const dimensions = cargoObject.dimensions;
                const loadingMethod = cargoObject.loading_method;
                const lashingMethod = cargoObject.lashing_method;
                const lashingGearType = cargoObject.lashing_gear_type;

                let hookCode = "";

                if (cargoObject.lashing_hook_angle_constraints) {
                    const lashingHookAngleConstraints = cargoObject.lashing_hook_angle_constraints;
                    hookCode = ` lashing_hook_angle_constraints: ${lashingHookAngleConstraints}\n`
                }         

                let unitvol = "";

                if (cargoObject.unit_volume_factor) {
                    const unit_volume_factor = cargoObject.unit_volume_factor;
                    unitvol = ` unit_volume_factor: ${unit_volume_factor}\n`
                }

                const cargoType = dataPath.split("cargo/")[1].split("/accessory")[0];

                const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;

                formattedOutput.push(
                    `vehicle_cargo_accessory : ${namelessId} {\n` +
                    ` cargo_data: cargo.${cargoType}\n` +
                    `${unitvol}` +
                    ` loading_method: ${loadingMethod}\n` +
                    ` lashing_method: ${lashingMethod}\n` +
                    ` lashing_gear_type: ${lashingGearType}\n` +
                    `${hookCode}` +
                    ` model_seed: ${seed ? seed[1] : 0}\n` +
                    ` units_to_visualize: ${count ? count[1] : 0}\n` +
                    ` models_count: ${count ? count[1] : 0}\n` +
                    ` model_dimensions: ${dimensions}\n` +
                    ` data_path: "${dataPath}"\n` +
                    ` refund: 0\n}`
                );

            } else if (line.includes("GamePaintJobAccessory:")) {
                const dataPath = line.match(/"([^"]+)"/)[1];
                const namelessId = `_nameless.NTS.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;
                paintBuffer = {
                    id: namelessId,
                    dataPath,
                    mask_r: [],
                    mask_g: [],
                    mask_b: [],
                    flake: [],
                    flip: [],
                    base: []
                };
            } 
            else if (paintBuffer && line.includes("=")) {
                const values = line.split("=")[1].trim();
                if (line.includes("mask_r")) paintBuffer.mask_r = values;
                else if (line.includes("mask_g")) paintBuffer.mask_g = values;
                else if (line.includes("mask_b")) paintBuffer.mask_b = values;
                else if (line.includes("flake")) paintBuffer.flake = values;
                else if (line.includes("flip")) paintBuffer.flip = values;
                else if (line.includes("base")) paintBuffer.base = values;
            } 
            else if (paintBuffer && line.includes("}")) {
                paintBuffer.mask_r = paintBuffer.mask_r.replace(/;/g, ",");
                paintBuffer.mask_g = paintBuffer.mask_g.replace(/;/g, ",");
                paintBuffer.mask_b = paintBuffer.mask_b.replace(/;/g, ",");
                paintBuffer.flake = paintBuffer.flake.replace(/;/g, ",");
                paintBuffer.flip = paintBuffer.flip.replace(/;/g, ",");
                paintBuffer.base = paintBuffer.base.replace(/;/g, ",");
                formattedOutput.push(
                    `vehicle_paint_job_accessory : ${paintBuffer.id} {\n` +
                    ` mask_r_color: (${paintBuffer.mask_r})\n` +
                    ` mask_g_color: (${paintBuffer.mask_g})\n` +
                    ` mask_b_color: (${paintBuffer.mask_b})\n` +
                    ` flake_color: (${paintBuffer.flake})\n` +
                    ` flip_color: (${paintBuffer.flip})\n` +
                    ` base_color: (${paintBuffer.base})\n` +
                    ` data_path: "${paintBuffer.dataPath}"\n` +
                    ` refund: 12000\n` +
                    `}`
                );
                paintBuffer = null;
            } 
        });
        constructMutltiTrailerData(formattedOutput.join("\n\n"))
        notificationSuccess("Trailer Cloned", "The trailer data has been copied to your clipboard.");
    } catch (err) {
        console.error("Error:", err);
        sendErrorReport(err);
        return null;
    }
  })
});