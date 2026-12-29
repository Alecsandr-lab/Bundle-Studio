// Profile Save Edits
const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const util = require('util');
const decryptAndReadFile = require("../../middleware/decryptAndRead");
const { extractTrailerData, extractTruckData } = require("../../middleware/saveEditHelpers");
const {notificationSuccess, notificationError} = require('../../middleware/notifications');
const settingsStore = require('../../settingsStore');
const { default: axios } = require("axios");

ipcMain.handle("EditRepairTruck", (event, file, value, callback) => {
        decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "Fuel edit failed!");
                callback(err);
            }
            return;
        }

        const TruckDataFinder = extractTruckData(data);
        const TruckData = TruckDataFinder.data;

        const newTruckData = TruckData
        .replace(/engine_wear:(.*)/g, `engine_wear: 0`)
        .replace(/engine_wear_unfixable:(.*)/g, `engine_wear_unfixable: 0`)
        .replace(/transmission_wear:(.*)/g, `transmission_wear: 0`)
        .replace(/transmission_wear_unfixable:(.*)/g, `transmission_wear_unfixable: 0`)
        .replace(/cabin_wear:(.*)/g, `cabin_wear: 0`)
        .replace(/cabin_wear_unfixable:(.*)/g, `cabin_wear_unfixable: 0`)
        .replace(/chassis_wear:(.*)/g, `chassis_wear: 0`)
        .replace(/chassis_wear_unfixable:(.*)/g, `chassis_wear_unfixable: 0`)
        .replace(/wheels_wear:(.*)/g, `wheels_wear: 0`)
        .replace(/wheels_wear_unfixable:(.*)/g, `wheels_wear_unfixable: 0`)
        .replace(/wheels_wear\[(\d+)\]:.*/g, "wheels_wear[$1]: 0")
        .replace(/wheels_wear_unfixable\[(\d+)\]:.*/g, "wheels_wear_unfixable[$1]: 0");
        const result = data.replace(TruckData, newTruckData);
        fs.writeFile(file, result, "utf8", function (err) {
            if (err){
                notificationError("Edit Failed", "Vehicle repair failed!");
                if(callback) {
                    callback(err);
                }
                return;
            } else {
                notificationSuccess("Edit Successful", "Vehicle repair was successful!");
                if(callback) {
                    callback(null);
                }
            }
        });
    });
});

ipcMain.handle("EditRepairTrailer", (event, file, value, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "Trailer repair failed!");
                callback(err);
            }
            return;
        }

        const { indexSiiUnits, decodeTrailerChain } = require("../../alm/siiChainParser");
        const index = indexSiiUnits(data);
        const decoded = decodeTrailerChain(data, null);

        if (!decoded.selectedChain || !decoded.selectedChain.chainIds.length) {
            notificationError("Edit Failed", "No trailer data found");
            if(callback) {
                callback(new Error("No trailer data found"));
            }
            return;
        }

        // Repairs ALL 1, 2, or 3 linked trailers in double/triple/HTC chains!
        let result = data;
        for (const uid of decoded.selectedChain.chainIds) {
            const u = index.units.get(uid);
            if (!u) continue;
            const newBlock = u.fullText
                .replace(/cargo_damage:(.*)/g, `cargo_damage: 0`)
                .replace(/trailer_body_wear:(.*)/g, `trailer_body_wear: 0`)
                .replace(/trailer_body_wear_unfixable:(.*)/g, `trailer_body_wear_unfixable: 0`)
                .replace(/chassis_wear:(.*)/g, `chassis_wear: 0`)
                .replace(/chassis_wear_unfixable:(.*)/g, `chassis_wear_unfixable: 0`)
                .replace(/wheels_wear\[(\d+)\]:.*/g, "wheels_wear[$1]: 0")
                .replace(/wheels_wear_unfixable\[(\d+)\]:.*/g, "wheels_wear_unfixable[$1]: 0");
            result = result.replace(u.fullText, newBlock);
        }

    fs.writeFile(file, result, "utf8", function (err) {
        if (err){
            notificationError("Edit Failed", "Trailer repair failed!");
            if(callback) {
                callback(err);
            }
            return;
        } else {
            notificationSuccess("Edit Successful", `Repaired all ${decoded.selectedChain.chainIds.length} trailer unit(s)!`);
            if(callback) {
                callback(null);
            }
        }
    });
  }); 
});

ipcMain.handle("EditMoney", (event, file, value, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "Money edit failed!");
                callback(err);
            }
            return;
        }
        var result = data.replace(/money_account:(.*)/g, `money_account: ${value.toString()}`);
        fs.writeFile(file, result, "utf8", function (err) {
            if (err){
                notificationError("Edit Failed", "Money edit failed!");
                if(callback) {
                    callback(err);
                }
                return;
            } else {
                notificationSuccess("Edit Successful", "Money edit was successful!");
                if(callback) {
                    callback(null);
                }
            }
        });
    });
});

ipcMain.handle("EditFuel", (event, file, value, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "Fuel edit failed!");
                callback(err);
            }
            return;
        }

        const TruckDataFinder = extractTruckData(data);
        const TruckData = TruckDataFinder.data;

        const FuelFinder = /fuel_relative:(.*)/g;
        const NewFuel = `fuel_relative: ${value.toString()}`;
        const newTruckData = TruckData.replace(FuelFinder, NewFuel);

        const result = data.replace(TruckData, newTruckData);

        fs.writeFile(file, result, "utf8", function (err) {
            if (err){
                notificationError("Edit Failed", "Fuel edit failed!");
                if(callback) {
                    callback(err);
                }
                return;
            } else {
                notificationSuccess("Edit Successful", "Fuel edit was successful!");
                if(callback) {
                    callback(null);
                }
            }
        });
    });
});

ipcMain.handle("EditXP", (event, file, value, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "XP edit failed!");
                callback(err);
            }
            return;
        }
        var result = data.replace(/experience_points:(.*)/g, `experience_points: ${value.toString()}`);
        fs.writeFile(file, result, "utf8", function (err) {
            if (err){
                  notificationError("Edit Failed", "XP edit failed!");
                if(callback) {
                    callback(err);
                }
                return;
            } else {
                notificationSuccess("Edit Successful", "XP edit was successful!")
                if(callback) {
                    callback(null);
                }
            }
        });
    });
});

ipcMain.handle("EditEngine", (event, file, value, engine, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "Engine edit failed!");
                callback(err);
            }
            return;
        }

        const TruckDataFinder = extractTruckData(data);
        const TruckData = TruckDataFinder.data;

        const EngineFinder = /data_path: ".*\/engine\/.*"/g;
        const NewEngine = `data_path: "${engine.toString()}"`;
        const newTruckData = TruckData.replace(EngineFinder, NewEngine);

        const result = data.replace(TruckData, newTruckData);

        fs.writeFile(file, result, "utf8", function (err) {
            if (err){
                notificationError("Edit Failed", "Engine edit failed!");
                if(callback) {
                    callback(err);
                }
                return;
            } else {
                notificationSuccess("Edit Successful", "Engine edit was successful!");
                if(callback) {
                    callback(null);
                }
            }
        });
    });
});

ipcMain.handle("EditTransmission", (event, file, value, transmission, callback) => {
    decryptAndReadFile(file
        , (err, data) => {
            if (err) {
                if(callback) {
                    notificationError("Edit Failed", "Transmission edit failed!");
                    callback(err);
                }
                return;
            }

            const TruckDataFinder = extractTruckData(data);
            const TruckData = TruckDataFinder.data;

            const TransmissionFinder = /data_path: ".*\/transmission\/.*"/g;
            const NewTransmission = `data_path: "${transmission.toString()}"`;
            const newTruckData = TruckData.replace(TransmissionFinder, NewTransmission);

            const result = data.replace(TruckData, newTruckData);

            fs.writeFile(file, result, "utf8", function (err) {
                if (err){
                    notificationError("Edit Failed", "Transmission edit failed!");
                    if(callback) {
                        callback(err);
                    }
                    return;
                } else {
                    notificationSuccess("Edit Successful", "Transmission edit was successful!");
                    if(callback) {
                        callback(null);
                    }
                }
            });
        });
});

ipcMain.handle("generatePlate", (event, file, plate, callback) => {
    decryptAndReadFile(file, (err, data) => {
            if (err) {
                if(callback) {
                    notificationError("Edit Failed", "Number Plate edit failed!");
                    callback(err);
                }
                return;
            }

            const TruckDataFinder = extractTruckData(data);
            const TruckData = TruckDataFinder.data;

            const PlateFinder = /license_plate: "(.*)"/g;
            const NewPlate = `license_plate: "${plate.toString()}"`;
            const newTruckData = TruckData.replace(PlateFinder, NewPlate);

            const result = data.replace(TruckData, newTruckData);
            fs.writeFile(file, result, "utf8", function (err) {
                if (err){
                    notificationError("Edit Failed", "Number Plate edit failed!");
                    if(callback) {
                        callback(err);
                    }
                    return;
                } else {
                    notificationSuccess("Edit Successful", "Number Plate edit was successful!");
                    if(callback) {
                        callback(null);
                    }
                }
            });
        });
});

ipcMain.handle("generatePlateAll", (event, file, plate, callback) => {
    decryptAndReadFile(file, (err, data) => {
            if (err) {
                if(callback) {
                    notificationError("Edit Failed", "Number Plate edit failed!");
                    callback(err);
                }
                return;
            }

            const PlateFinder = /license_plate: "(.*)"/g;
            const NewPlate = `license_plate: "${plate.toString()}"`;

            const result = data.replace(PlateFinder, NewPlate);
            fs.writeFile(file, result, "utf8", function (err) {
                if (err){
                    notificationError("Edit Failed", "Number Plate edit failed!");
                    if(callback) {
                        callback(err);
                    }
                    return;
                } else {
                    notificationSuccess("Edit Successful", "Number Plate successfully applied to all Trucks & Trailers!");
                    if(callback) {
                        callback(null);
                    }
                }
            });
        });
});

ipcMain.handle("EditLPReset", (event, file, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "License Plate reset failed!");
                callback(err);
            }
            return;
        }
        const result = data.replace(/license_plate: "(.*)"/g, `license_plate: ""`);
        fs.writeFile(file, result, "utf8", function (err) {
            if (err){
                notificationError("Edit Failed", "License Plate reset failed!");
                if(callback) {
                    callback(err);
                }
                return;
            } else {
                notificationSuccess("Edit Successful", "License Plate reset was successful!");
                if(callback) {
                    callback(null);
                }
            }
        });
    });
});

ipcMain.handle("EditDecryptSave", (event, file, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "Save decryption failed!");
                callback(err);
            }
            return;
        }
        fs.writeFile(file, data, "utf8", function (err) {
            if (err){
                notificationError("Edit Failed", "Save decryption failed!");
                if(callback) {
                    callback(err);
                }
                
                return;
            } else {
                notificationSuccess("Edit Successful", "Save decryption was successful!");
                if(callback) {
                    callback(null);
                }
            }
        });
    });
});

ipcMain.handle("EditTPCATS", (event, file, callback) => {
    axios.get("https://www.nightstruckstyling.com/app/locked")
    .then(response => {
      const locked = response.data.locked;
  
      if (locked) {
        notificationError("Edit Failed", "TPC is currently disabled, check back later!");
        return;
      }
    const documentsPath = app.getPath('documents');
    const ATSCams = path.join(documentsPath, "American Truck Simulator", "cams.txt");
    fs.readFile(ATSCams, "utf8", function (err, data) {
        if (err){
            notificationError("Edit Failed", "TPC edit failed!");
            if(callback) {
                callback(err);
            }
            return;
        }

        const lines = data.trim().split('\n');
        const lastLine = lines[lines.length - 1].trim();

        const formattedCords = lastLine.replace(/;/g, ",").replace(/ /g, "");
        const formattedResult = formattedCords.replace(/,\s*/g, ",");
        const fullyFormattedCords = formattedResult.replace(/,/g, ", ");
        const finalResult = fullyFormattedCords
        .replace(/,\s*/, "(")
        .replace(/, 60$/, ")");
        const finalResult2 = finalResult.replace(/,\s*(?=([^,]*,[^,]*,[^,]*,[^,]*$))/g, ") (");
        const finalResult3 = finalResult2.replace(/((?:[^,]*,){2}[^,]*),/,
          function (match, capture) {
            return capture + ";";
          }
        ).replace(/(\(-?[\d.]+;\s*)-?[\d.]+/, '$10.00');

        decryptAndReadFile(file, (err, data) => {
            if (err) {
                if(callback) {
                    notificationError("Edit Failed", "TPC edit failed!");
                    callback(err);
                }
                return;
            }

            const result = data
              .replace(/my_truck_placement:(.*)/g, `my_truck_placement: ${finalResult3}`)
              .replace(/truck_placement:(.*)/g, `truck_placement: ${finalResult3}`)
              .replace(/stored_trailer_placements\[(\d+)\]:\s*.*$/gm, `stored_trailer_placements[$1]: ${finalResult3}`)
              .replace(/trailer_placement: (.*)/g, `trailer_placement: ${finalResult3}`)
              .replace(/slave_trailer_placements\[(\d)+\]: .*/g, `slave_trailer_placements[$1]: ${finalResult3}`)
              .replace(/assigned_trailer_connected: (.*)/g,`assigned_trailer_connected: true`)
              .replace(/stored_vehicle_placement: (.*)/g, `stored_vehicle_placement: ${finalResult3}`);
            fs.writeFile(file, result, "utf8", function (err) {
                if (err){
                    notificationError("Edit Failed", "TPC edit failed!");
                    if(callback) {
                        callback(err);
                    }
                    return;
                } else {
                    if (!SuccessNotification) {
                        notificationSuccess("Edit Successful", "TPC edit was successful!");
                    }
                    if(callback) {
                        callback(null);
                    }
                }
            });
        });
    });
   })
   .catch(error => {
     console.error("Failed to fetch lock status:", error);
     notificationError("Error", "Unable to check TPC status.");
   });
});

function runEditTPCETS(file, callback, SuccessNotification = false) {
    axios.get("https://www.nightstruckstyling.com/app/locked")
    .then(response => {
      const locked = response.data.locked;
  
      if (locked) {
        notificationError("Edit Failed", "TPC is currently disabled, check back later!");
        return;
      }
    const documentsPath = app.getPath('documents');
    const ETSCams = path.join(documentsPath, "Euro Truck Simulator 2", "cams.txt");
    fs.readFile(ETSCams, "utf8", function (err, data) {
        if (err){
            notificationError("Edit Failed", "TPC edit failed!");
            if(callback) {
                callback(err);
            }
            return;
        }
        const lines = data.trim().split('\n');
        const lastLine = lines[lines.length - 1].trim();
        console.log("Last line from cams.txt:", lastLine);

        const formattedCords = lastLine.replace(/;/g, ",").replace(/ /g, "");
        console.log("After replacing semicolons and spaces:", formattedCords);
        
        const formattedResult = formattedCords.replace(/,\s*/g, ",");
        console.log("After cleaning up comma spacing:", formattedResult);
        
        const fullyFormattedCords = formattedResult.replace(/,/g, ", ");
        console.log("After adding spaces after commas:", fullyFormattedCords);
        
        const finalResult = fullyFormattedCords
        .replace(/,\s*/, "(")
        .replace(/, 60$/, ")");
        console.log("After adding parentheses:", finalResult);
        
        const finalResult2 = finalResult.replace(/,\s*(?=([^,]*,[^,]*,[^,]*,[^,]*$))/g, ") (");
        console.log("After adding separator parentheses:", finalResult2);
        
        const finalResult3 = finalResult2.replace(/((?:[^,]*,){2}[^,]*),/,
          function (match, capture) {
            return capture + ";";
          }
        ).replace(/(\(-?[\d.]+;\s*)-?[\d.]+/, '$10.00');
        console.log("Final formatted result:", finalResult3);

        decryptAndReadFile(file, (err, data) => {
            if (err) {
                if(callback) {
                    notificationError("Edit Failed", "TPC edit failed!");
                    callback(err);
                }
                return;
            }

            console.log(finalResult3);
            
            const result = data
              .replace(/my_truck_placement:(.*)/g, `my_truck_placement: ${finalResult3}`)
              .replace(/truck_placement:(.*)/g, `truck_placement: ${finalResult3}`)
              .replace(/stored_trailer_placements\[(\d+)\]:\s*.*$/gm, `stored_trailer_placements[$1]: ${finalResult3}`)
              .replace(/trailer_placement: (.*)/g, `trailer_placement: ${finalResult3}`)
              .replace(/slave_trailer_placements\[(\d)+\]: .*/g, `slave_trailer_placements[$1]: ${finalResult3}`)
              .replace(/assigned_trailer_connected: (.*)/g,`assigned_trailer_connected: true`)
              .replace(/stored_vehicle_placement: (.*)/g, `stored_vehicle_placement: ${finalResult3}`);
            fs.writeFile(file, result, "utf8", function (err) {
                if (err){
                    notificationError("Edit Failed", "TPC edit failed!");
                    if(callback) {
                        callback(err);
                    }
                    return;
                } else {
                    if (!SuccessNotification) {
                        notificationSuccess("Edit Successful", "TPC edit was successful!");
                    }
                    if(callback) {
                        callback(null);
                    }
                }
            });
        });
    });
   })
   .catch(error => {
     console.error("Failed to fetch lock status:", error);
     notificationError("Error", "Unable to check TPC status.");
   });
}

ipcMain.handle("EditTPCETS", (event, file, callback) => {
        runEditTPCETS(file, callback);
});

ipcMain.handle("EditClearCache", (event, file, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "Clearing cache failed!");
                callback(err);
            }
            return;
        }
        const result = data
        .replace(/ cached_discovery:(.*)/g, ` cached_discovery: 0`)
        .replace(/(\s*)cached_discovery\[(\d+)\]:.*/g, "");
        fs.writeFile(file, result, "utf8", function (err) {
            if (err){
                console.log(err);
                if(callback) {
                    callback(err);
                }
                return;
            } else {
                notificationSuccess("Edit Successful", "Clearing cache was successful!")
                if(callback) {
                    callback(null);
                }
            }
        });
    });
})

ipcMain.handle("EditUnlockSkills", (event, file, callback) => {
    decryptAndReadFile(file, (err, data) => {
        if (err) {
            if(callback) {
                notificationError("Edit Failed", "Unlocking skills failed!");
                callback(err);
            }
            return;
        }
        const result = data
          .replace(/adr: (.*)/g, `adr: 63`)
          .replace(/long_dist: (.*)/g, `long_dist: 6`)
          .replace(/heavy: (.*)/g, `heavy: 6`)
          .replace(/fragile: (.*)/g, `fragile: 6`)
          .replace(/urgent: (.*)/g, `urgent: 6`)
          .replace(/mechanical: (.*)/g, `mechanical: 6`);
        fs.writeFile(file, result, "utf8", function (err) {
            if (err){
                notificationError("Edit Failed", "Unlocking skills failed!");
                if(callback) {
                    callback(err);
                }
                return;
            } else {
                notificationSuccess("Edit Successful", "Unlocking skills was successful!")
                if(callback) {
                    callback(null);
                }
            }
        });
    });
});

const readdir = util.promisify(fs.readdir);
const stat = util.promisify(fs.stat);
const access = util.promisify(fs.access);
const readFile = util.promisify(fs.readFile);
const mkdir = util.promisify(fs.mkdir);
const writeFile = util.promisify(fs.writeFile);

ipcMain.handle("generatejson", async (event, defFolderPath) => {
    let jsonData = [];

    try {
        const folderStat = await stat(defFolderPath);
        if (!folderStat.isDirectory()) {
            defFolderPath = path.dirname(defFolderPath);
        }
    } catch (err) {
        console.error("Invalid def folder:", err);
        return null;
    }

    const cargoVehicleFolder = path.join(defFolderPath, "vehicle", "cargo");
    const cargoInfoFolder = path.join(defFolderPath, "cargo");
    const outputFolder = path.join(defFolderPath, "output");

    async function findCargoSuiFile(cargoFolder) {
        try {
            const files = await readdir(cargoInfoFolder);

            const match = files.find(f =>
                f.startsWith(cargoFolder + ".") && f.endsWith(".sui")
            );

            if (!match) return null;

            return path.join(cargoInfoFolder, match);
        } catch (err) {
            console.error("Error scanning cargo folder:", err);
            return null;
        }
    }

    async function scanFolder(directory) {
        try {
            const files = await readdir(directory, { withFileTypes: true });

            for (const file of files) {
                const fullPath = path.join(directory, file.name);

                if (file.isDirectory()) {
                    await scanFolder(fullPath);
                    continue;
                }

                const isCargoSii =
                    file.name.endsWith(".sii") &&
                    (file.name.includes("area") ||
                     file.name.includes("custom") ||
                     file.name.includes("model_auxiliary") ||
                     file.name.includes("accessory"));

                if (!isCargoSii) continue;

                const fileData = await processSiiFile(fullPath);
                if (!fileData) continue;

                if (!fileData.cargo_folder) continue;

                const suiPath = await findCargoSuiFile(fileData.cargo_folder);

                if (!suiPath) {
                    console.log(`❌ No .sui found for ${fileData.cargo_folder} → skipping`);
                    continue;
                }

                const cargoData = await readCargoSui(suiPath);

                if (!cargoData || !cargoData.name) {
                    console.log(`❌ No name found in ${suiPath} → skipping`);
                    continue;
                }

                Object.assign(fileData, cargoData);

                jsonData.push(fileData);
            }
        } catch (err) {
            console.error("Failed scanning folder:", directory, err);
        }
    }

    async function processSiiFile(filePath) {
        try {
            const content = await readFile(filePath, "utf-8");
            return parseSiiFile(content);
        } catch (err) {
            console.error("Error reading .sii:", err);
            return null;
        }
    }

    function parseSiiFile(content) {
        const data = {};

        const dataPathMatch = content.match(/data_path\[\]:\s*"([^"]+)"/);

        if (dataPathMatch) {
            const fullPath = dataPathMatch[1];
            data.data_path = fullPath;

            const parts = fullPath.split("/");
            const cargoFolder = parts[parts.indexOf("cargo") + 1];

            if (cargoFolder) data.cargo_folder = cargoFolder;
        }

        const dims = content.match(/dimensions:\s*\(([^)]+)\)/);
        if (dims) data.dimensions = `(${dims[1]})`;

        const uvf = content.match(/unit_volume_factor:\s*([\d.]+)/);
        if (uvf) data.unit_volume_factor = parseFloat(uvf[1]);

        const loadMethod = content.match(/loading_method:\s*(\S+)/);
        if (loadMethod) data.loading_method = loadMethod[1];

        const lashMethod = content.match(/lashing_method:\s*(\S+)/);
        if (lashMethod) data.lashing_method = lashMethod[1];

        const gearType = content.match(/lashing_gear_type:\s*(\S+)/);
        if (gearType) data.lashing_gear_type = gearType[1];

        const hookAngle = content.match(/lashing_hook_angle_constraints:\s*\(([^)]+)\)/);
        if (hookAngle) data.lashing_hook_angle_constraints = `(${hookAngle[1]})`;

        return Object.keys(data).length ? data : null;
    }

    async function readCargoSui(filePath) {
        try {
            const content = await readFile(filePath, "utf-8");
            const cargo = {};

            const nameMatch = content.match(/name:\s*"@@([^@]+)@@"/);

            if (nameMatch) {
                let extracted = nameMatch[1];

                extracted = extracted.replace(/^[a-z]{2}_/, "");

                extracted = extracted.replace(/_/g, " ");

                cargo.name = extracted.trim();
            }

            const mass = content.match(/mass:\s*([\d.]+)/);
            if (mass) cargo.mass = parseFloat(mass[1]);

            const frag = content.match(/fragility:\s*([\d.]+)/);
            if (frag) cargo.fragility = parseFloat(frag[1]);

            const volume = content.match(/volume:\s*([\d.]+)/);
            if (volume) cargo.volume = parseFloat(volume[1]);

            return cargo;
        } catch (err) {
            console.error("Error reading cargo .sui:", err);
            return null;
        }
    }

    await scanFolder(cargoVehicleFolder);

    try {
        await mkdir(outputFolder, { recursive: true });
        const outputPath = path.join(outputFolder, "extracted_data.json");
        await writeFile(outputPath, JSON.stringify(jsonData, null, 2), "utf-8");
        return outputPath;
    } catch (err) {
        console.error("Error writing JSON output:", err);
        return null;
    }
});


// Generate truck parts .json
// Selected folder is "def", we should then read truck and every folder within there, for example daf.euro6 and within that we should oen the "accessory" folder and read all the folder names i.e f_bumper with
// We should then log truck, part type, file within part type
ipcMain.handle("generatetruckpartsjson", async (_, folderPath) => {
    console.log("Generating truck parts JSON from folder:", folderPath);
    try {
        const folderStat = await stat(folderPath);

        if (!folderStat.isDirectory()) {
            console.warn("Provided path is a file, using its parent directory instead.");
            folderPath = path.dirname(folderPath);
        }

        const vehiclePath = path.join(folderPath, "vehicle");
        const truckPath = path.join(vehiclePath, "truck");

        await access(vehiclePath);
        await access(truckPath);

        const truckEntries = await readdir(truckPath, { withFileTypes: true });
        const truckFolders = truckEntries.filter(e => e.isDirectory()).map(e => e.name);

        const truckData = {};

        // Keywords to exclude if found in icon path
        const excludedIconKeywords = ["interior_decors", "pillow", "dashbrd", "glass_set", "gps.dlc_toys", "flag", "dash_set", "mug_gy"];

        for (const truck of truckFolders) {
            const accessoryPath = path.join(truckPath, truck, "accessory");
            truckData[truck] = {};

            try {
                const accessoryEntries = await readdir(accessoryPath, { withFileTypes: true });

                for (const entry of accessoryEntries) {
                    if (!entry.isDirectory()) continue;

                    // Skip entire folder if name contains "toy"
                    if (entry.name.toLowerCase().includes("toy") || entry.name.toLowerCase().includes("dash_set")) continue;

                    if (entry.name.toLowerCase().includes("gps.dlc_toys") || entry.name.toLowerCase().includes("flag")) continue;

                    const partPath = path.join(accessoryPath, entry.name);
                    const files = await readdir(partPath);
                    const siiFiles = files.filter(f => f.endsWith(".sii"));

                    const validParts = [];

                    for (const siiFile of siiFiles) {
                        const filePath = path.join(partPath, siiFile);
                        console.log("Processing file:", filePath);
                        const content = await readFile(filePath, "utf-8");

                        const iconMatch = content.match(/icon\s*:\s*"(.+?)"/);
                        const icon = iconMatch ? iconMatch[1] : null;

                        // Skip if icon is missing or contains excluded keywords
                        if (
                            !icon ||
                            excludedIconKeywords.some(keyword => icon.includes(keyword))
                        ) continue;

                        const partName = content.match(/name\s*:\s*"(.+?)"/);
                        const partn = partName ? partName[1] : siiFile.replace(".sii", "");

                        validParts.push({
                            file: siiFile,
                            icon,
                            name: partn
                        });
                    }

                    // Only add non-empty arrays
                    if (validParts.length > 0) {
                        truckData[truck][entry.name] = validParts;
                    }
                }
            } catch (err) {
                console.warn(`No accessory folder found for ${truck}`);
            }
        }

        // Write JSON output
        const outputFolder = path.join(folderPath, "output");
        if (!fs.existsSync(outputFolder)) fs.mkdirSync(outputFolder);
        const outputPath = path.join(outputFolder, "truck_parts_with_icons.json");
        fs.writeFileSync(outputPath, JSON.stringify(truckData, null, 2));

        console.log("✅ Truck parts JSON with icons created at:", outputPath);
        return { success: true, outputPath, truckData };

    } catch (err) {
        console.error("Error generating truck parts JSON with icons:", err);
        return { success: false, error: err.message };
    }
});

// Read def/vehicle/truck/<truck>/engine and list all the .sii files with the "name" from the file content along with the file name
ipcMain.handle("generateenginesjson", async (_, folderPath) => {
    console.log("Generating engines JSON + HTML from folder:", folderPath);
    try {
        const folderStat = await stat(folderPath);
        if (!folderStat.isDirectory()) {
            console.warn("Provided path is a file, using its parent directory instead.");
            folderPath = path.dirname(folderPath);
        }

        const vehiclePath = path.join(folderPath, "vehicle");
        const truckPath = path.join(vehiclePath, "truck");

        await access(vehiclePath);
        await access(truckPath);

        const truckEntries = await readdir(truckPath, { withFileTypes: true });
        const truckFolders = truckEntries.filter(e => e.isDirectory()).map(e => e.name);

        const enginesData = {};
        let htmlOutput = "";

        // Helper: format truck names (e.g. renault.premium → Renault Premium)
        const formatTruckName = (truck) => {
            return truck
                .split(".")
                .map(part => part.charAt(0).toUpperCase() + part.slice(1))
                .join(" ");
        };

        for (const truck of truckFolders) {
            const enginePath = path.join(truckPath, truck, "engine");
            enginesData[truck] = [];
            const truckDisplayName = formatTruckName(truck);

            try {
                const engineFiles = await readdir(enginePath);
                const siiFiles = engineFiles.filter(f => f.endsWith(".sii"));

                if (siiFiles.length > 0) {
                    htmlOutput += `\n<option disabled>${truckDisplayName}</option>\n`;
                }

                for (const siiFile of siiFiles) {
                    const filePath = path.join(enginePath, siiFile);
                    const content = await readFile(filePath, "utf-8");

                    // Extract engine name
                    const nameMatch = content.match(/name\s*:\s*"(.+?)"/);
                    const name = nameMatch ? nameMatch[1] : siiFile.replace(".sii", "");

                    // Extract horsepower (from info[]: "360 @@hp@@")
                    const hpMatch = content.match(/"(\d+)\s*@@hp@@/);
                    const hp = hpMatch ? `${hpMatch[1]} hp` : "Unknown hp";

                    // Extract torque (optional, if available)
                    const torqueMatch = content.match(/torque\s*:\s*(\d+)/);
                    const torque = torqueMatch ? `${torqueMatch[1]} Nm` : null;

                    const definition = `/def/vehicle/truck/${truck}/engine/${siiFile}`;

                    enginesData[truck].push({
                        file: siiFile,
                        name: name,
                        hp: hp,
                        torque: torque,
                        definition: definition,
                    });

                    // HTML output line
                    const displayText = torque
                        ? `${truckDisplayName} | ${hp} / ${torque}`
                        : `${truckDisplayName} | ${hp}`;

                    htmlOutput += `  <option data-code="${definition}" value="${name}">${displayText}</option>\n`;
                }
            } catch (err) {
                console.warn(`No engine folder found for ${truck}`);
            }
        }

        // Write output files
        const outputFolder = path.join(folderPath, "output");
        if (!fs.existsSync(outputFolder)) fs.mkdirSync(outputFolder);

        const outputPathJSON = path.join(outputFolder, "truck_engines.json");
        const outputPathHTML = path.join(outputFolder, "truck_engines.html");

        fs.writeFileSync(outputPathJSON, JSON.stringify(enginesData, null, 2));
        fs.writeFileSync(outputPathHTML, htmlOutput.trim());

        console.log("✅ Truck engines JSON created at:", outputPathJSON);
        console.log("✅ Truck engines HTML created at:", outputPathHTML);

        return { success: true, outputPathJSON, outputPathHTML, enginesData };

    } catch (err) {
        console.error("Error generating truck engines JSON + HTML:", err);
        return { success: false, error: err.message };
    }
});


// Transmission JSON generator
ipcMain.handle("generatetransmissionsjson", async (_, folderPath) => {
    console.log("Generating transmissions JSON from folder:", folderPath);
    try {
        const folderStat = await stat(folderPath);
        if (!folderStat.isDirectory()) {
            console.warn("Provided path is a file, using its parent directory instead.");
            folderPath = path.dirname(folderPath);
        }

        const vehiclePath = path.join(folderPath, "vehicle");
        const truckPath = path.join(vehiclePath, "truck");
        await access(vehiclePath);
        await access(truckPath);

        const truckEntries = await readdir(truckPath, { withFileTypes: true });
        const truckFolders = truckEntries.filter(e => e.isDirectory()).map(e => e.name);

        const transmissionsData = {};
        let htmlOutput = "";

        const formatTruckName = (truck) => {
            return truck
                .split(".")
                .map(part => part.charAt(0).toUpperCase() + part.slice(1))
                .join(" ");
        };

        for (const truck of truckFolders) {
            const transmissionPath = path.join(truckPath, truck, "transmission");
            transmissionsData[truck] = [];
            const truckDisplayName = formatTruckName(truck);

            try {
                const transmissionFiles = await readdir(transmissionPath);
                const siiFiles = transmissionFiles.filter(f => f.endsWith(".sii"));

                if (siiFiles.length > 0) {
                    htmlOutput += `\n<option disabled>${truckDisplayName}</option>\n`;
                }

                for (const siiFile of siiFiles) {
                    const filePath = path.join(transmissionPath, siiFile);
                    console.log("Processing file:", filePath);

                    const content = await readFile(filePath, "utf-8");
                    const nameMatch = content.match(/name\s*:\s*"(.+?)"/);
                    let name = nameMatch ? nameMatch[1] : siiFile.replace(".sii", "");

                    if (name.startsWith("@@") && name.endsWith("@@")) {
                        name = name
                            .slice(2, -2)                   
                            .replace(/^transmission_/, "")    
                            .replace(/_/g, " ")              
                            .replace(/\b\w/g, c => c.toUpperCase()); 
                    }

                    const forwardGears = (content.match(/ratios_forward\[\d+\]/g) || []).length;
                    const reverseGears = (content.match(/ratios_reverse\[\d+\]/g) || []).length;

                    let gearCountStr = "";
                    if (forwardGears > 0 && reverseGears > 0) {
                        gearCountStr = `${forwardGears}+${reverseGears}`;
                    } else if (forwardGears > 0) {
                        gearCountStr = `${forwardGears}`;
                    }

                    const displayNameWithGears = gearCountStr ? `${name} (${gearCountStr})` : name;
                    const definition = `/def/vehicle/truck/${truck}/transmission/${siiFile}`;

                    transmissionsData[truck].push({
                        file: siiFile,
                        name: name,
                        forwardGears: forwardGears,
                        reverseGears: reverseGears,
                        gearString: gearCountStr,
                        definition: definition,
                    });

                    htmlOutput += `  <option data-code="${definition}" value="${name}">${truckDisplayName} | ${displayNameWithGears}</option>\n`;
                }
            } catch (err) {
                console.warn(`No transmission folder found for ${truck}`);
            }
        }

        const outputFolder = path.join(folderPath, "output");
        if (!fs.existsSync(outputFolder)) fs.mkdirSync(outputFolder);

        const outputPathJSON = path.join(outputFolder, "truck_transmissions.json");
        const outputPathHTML = path.join(outputFolder, "truck_transmissions.html");

        fs.writeFileSync(outputPathJSON, JSON.stringify(transmissionsData, null, 2));
        fs.writeFileSync(outputPathHTML, htmlOutput.trim());

        console.log("✅ Truck transmissions JSON created at:", outputPathJSON);
        console.log("✅ Truck transmissions HTML created at:", outputPathHTML);

        return {
            success: true,
            outputPathJSON,
            outputPathHTML,
            transmissionsData
        };

    } catch (err) {
        console.error("Error generating truck transmissions JSON/HTML:", err);
        return { success: false, error: err.message };
    }
});

// Auto TP Below

const say = require('say');

// say.speak("I got that, skibidy toilet rizz with the.. 6. 7 ohio guy-at", 'Microsoft Zira Desktop', 1.0)

const DocumentsPath = app.getPath('documents');
const camsFilePath = path.join(DocumentsPath, "Euro Truck Simulator 2", "cams.txt");

let lastModifiedTime = null;
let lastCamSaveTime = null;   
let waitingForQuicksave = false;

function TPCETS2(saveFilePath) {
    runEditTPCETS(saveFilePath, null, true);
}

function watchCamsFileETS() {
    fs.stat(camsFilePath, (err, stats) => {
        if (err) {
            if (err.code === 'ENOENT') return;
            console.error("Error getting file stats:", err);
            return;
        }
        
        const modifiedTime = stats.mtimeMs; 

        if (lastModifiedTime === null) {
            lastModifiedTime = modifiedTime;
            return;
        }

        if (modifiedTime > lastModifiedTime) {
            lastModifiedTime = modifiedTime;
            lastCamSaveTime = Date.now();
            waitingForQuicksave = true;  
            
            console.log("Location Set");
            say.stop();
            say.speak("Location Set, make a quicksave.", 'Microsoft Zira Desktop', 1.0);
        }
    });
}

function getMostRecentProfile() {
    const DocumentsPath = app.getPath('documents');
    const profilesPath = path.join(DocumentsPath, "Euro Truck Simulator 2", "profiles");
    let mostRecentProfile = null;
    let mostRecentTime = 0;

    try {
        if (!fs.existsSync(profilesPath)) return null;

        const profiles = fs.readdirSync(profilesPath, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory());

        for (const profile of profiles) {
            const profilePath = path.join(profilesPath, profile.name);
            const stats = fs.statSync(profilePath);
            if (stats.mtimeMs > mostRecentTime) {
                mostRecentTime = stats.mtimeMs;
                mostRecentProfile = profilePath;
            }
        }
    } catch (err) {
        console.error("Error getting most recent profile:", err);
    }

    return mostRecentProfile;
}

function checkQuicksaveUpdate() {
    if (!waitingForQuicksave || !lastCamSaveTime) return;

    if (Date.now() - lastCamSaveTime > 120000) {
        console.log("Quicksave timeout reached. Teleport cancelled.");
        waitingForQuicksave = false;
        lastCamSaveTime = null;
        return;
    }

    const mostRecentProfile = getMostRecentProfile();
    if (!mostRecentProfile) return;

    const quicksaveFilePath = path.join(mostRecentProfile, "save", "quicksave", "game.sii");

    fs.stat(quicksaveFilePath, (err, stats) => {
        if (err) {
            if (err.code === 'ENOENT') return;
            console.error("Error checking quicksave stats:", err);
            return;
        }

        if (stats.mtimeMs > lastCamSaveTime) {
            console.log("New quicksave detected!");
            say.stop();
            say.speak("Load quicksave to Teleport.", 'Microsoft Zira Desktop', 1.0);
            waitingForQuicksave = false;
            
            TPCETS2(quicksaveFilePath);
        }
    });
}

function checkSettingsAndRun() {
    if (settingsStore.getBooleanSetting('quickTeleport')) {
        watchCamsFileETS();
        checkQuicksaveUpdate();
    } else {
        lastModifiedTime = null;
        waitingForQuicksave = false;
        lastCamSaveTime = null;
    }
}

setInterval(checkSettingsAndRun, 2000);