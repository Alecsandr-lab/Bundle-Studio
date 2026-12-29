const { ipcMain, nativeImage, dialog, BrowserWindow, app, shell, clipboard } = require("electron")
const path = require('path');
const fs = require('fs');
const util = require('util');
const decryptAndReadFile = require("../../middleware/decryptAndRead");
const {notificationSuccess, notificationError} = require('../../middleware/notifications');

ipcMain.handle("LogTrucks", async (event, file) => {
    return new Promise((resolve, reject) => {
        decryptAndReadFile(file, (err, data) => {
            if (err) {
                notificationError("Read Failed", "Failed to read truck data!");
                reject(err);
                return;
            }

            const sectionRegex = /\btrucks:\s*\d+[\s\S]*?(?=\btruck_profit_logs:)/;
            const sectionMatch = data.match(sectionRegex);

            if (!sectionMatch) {
                notificationError("Read Failed", "Could not find a valid trucks data section.");
                reject(new Error("Truck section not found"));
                return;
            }

            const isolatedSection = sectionMatch[0];
            const truckRegex = /\btrucks\[(\d+)\]:\s*(\S+)/g;
            const vehicles = [];
            // Same lookup the truck export uses: the first "vehicle:" reference in the save is the player's current truck
            const activeTruck = ((data.match(/\bvehicle\s*:\s*(.*)/) || [])[1] || '').trim();
            let match;

            while ((match = truckRegex.exec(isolatedSection)) !== null) {
                const arrayIndex = parseInt(match[1], 10);
                const truckNameless = match[2];
                const truckNumber = arrayIndex + 1;

                const escapedNameless = truckNameless.replace(/\./g, "\\.");
                const truckFinderRegex = new RegExp(`vehicle\\s*:\\s*${escapedNameless}\\s*\\{([\\s\\S]*?)\\b(profit_log\\s*:\\s*_nameless|vehicle\\s*:\\s*_nameless)\\b`);
                const blockMatch = data.match(truckFinderRegex);

                let brand = "unknown";
                let Odometer = "unknown";

                if (blockMatch) {
                    const blockContent = blockMatch[1];
                    const dataPathRegex = /data_path:\s*"\/def\/vehicle\/truck\/([^/]+)/;
                    const pathMatch = blockContent.match(dataPathRegex);

                    const OdometerRegex = /odometer:\s*([\d.]+)/;
                    const odometerMatch = blockContent.match(OdometerRegex);

                    if (odometerMatch && odometerMatch[1]) {
                        Odometer = odometerMatch[1];
                    }

                    if (pathMatch && pathMatch[1]) {
                        const rawBrand = pathMatch[1];
                        brand = rawBrand.replace(/[._]/g, " ");
                    }
                }

                vehicles.push({ truckNumber, truckNameless, brand, Odometer, isActive: truckNameless === activeTruck });
            }

            resolve(vehicles);
        });
    });
});

// Log trailers

ipcMain.handle("LogTrailers", async (event, file) => {
    return new Promise((resolve, reject) => {
        decryptAndReadFile(file, (err, data) => {
            if (err) {
                notificationError("Read Failed", "Failed to read trailer data!");
                reject(err);
                return;
            }

            const blockMap = new Map();
            const blockRegex = /\b(\w+)\s*:\s*(_nameless\.[^\s{]+)\s*\{([\s\S]*?)\}/g;
            let blockMatch;
            
            while ((blockMatch = blockRegex.exec(data)) !== null) {
                blockMap.set(blockMatch[2], blockMatch[3]);
            }

            const sectionRegex = /\btrailers:\s*\d+[\s\S]*?(?=\btrailer_utilization_logs:)/;
            const sectionMatch = data.match(sectionRegex);

            if (!sectionMatch) {
                notificationError("Read Failed", "Could not find a valid trailers data section.");
                reject(new Error("Trailer section not found"));
                return;
            }

            const isolatedSection = sectionMatch[0];
            const trailerRegex = /\btrailers\[(\d+)\]:\s*(\S+)/g;
            const trailers = [];
            let match;

            const extractBrandFromText = (text) => {
                const dataPathRegex = /data_path:\s*"\/def\/vehicle\/trailer(?:_owned)?\/([^/]+)/;
                const pathMatch = text.match(dataPathRegex);
                return pathMatch && pathMatch[1] ? pathMatch[1].replace(/[._]/g, " ") : null;
            };

            const findBrandForTrailer = (namelessId) => {
                const blockContent = blockMap.get(namelessId);
                if (!blockContent) return "unknown";

                let brand = extractBrandFromText(blockContent);
                if (brand) return brand;

                const accessoryRegex = /accessories\[\d+\]:\s*([^\s\n]+)/g;
                let accMatch;
                
                while ((accMatch = accessoryRegex.exec(blockContent)) !== null) {
                    const accId = accMatch[1];
                    const accBlock = blockMap.get(accId); 
                    
                    if (accBlock) {
                        brand = extractBrandFromText(accBlock);
                        if (brand) return brand;
                    }
                }

                return "unknown";
            };

            const getSlaveTrailers = (currentNamelessId) => {
                const blockContent = blockMap.get(currentNamelessId);
                if (!blockContent) return [];

                const slaveMatch = blockContent.match(/slave_trailer:\s*([^\s\n]+)/);
                if (slaveMatch && slaveMatch[1] && slaveMatch[1] !== "null") {
                    const slaveId = slaveMatch[1];
                    const slaveBrand = findBrandForTrailer(slaveId); 

                    return [
                        { namelessId: slaveId, brand: slaveBrand },
                        ...getSlaveTrailers(slaveId)
                    ];
                }
                return [];
            };

            const getConfigLabel = (slaveCount) => {
                switch (slaveCount) {
                    case 0: return "Single";
                    case 1: return "Double";
                    case 2: return "Triple";
                    default: return `Multi-Trailer (${slaveCount + 1} units)`;
                }
            };

            while ((match = trailerRegex.exec(isolatedSection)) !== null) {
                const arrayIndex = parseInt(match[1], 10);
                const primaryNameless = match[2];
                const trailerNumber = arrayIndex + 1;

                const brand = findBrandForTrailer(primaryNameless);
                const slavesInfo = getSlaveTrailers(primaryNameless);

                trailers.push({
                    trailerNumber,
                    trailerNameless: primaryNameless,
                    brand: brand,
                    configuration: getConfigLabel(slavesInfo.length),
                    isMultiTrailer: slavesInfo.length > 0,
                    subTrailers: slavesInfo 
                });
            }

            resolve(trailers);
        });
    });
});

// Delete selected vehicles

ipcMain.handle("DeleteVehicles", async (event, file, selectedVehicles) => {
    return new Promise((resolve, reject) => {
        decryptAndReadFile(file, (err, data) => {
            if (err) {
                notificationError("Delete Failed", "Failed to read truck data!");
                reject(err);
                return;
            }

            try {
                let modifiedData = data;

                let finalSelectedVehicles = selectedVehicles.filter(truckNameless => {
                    const escapedNameless = truckNameless.replace(/\./g, "\\.");
                    
                    const parentVehicleRegex = new RegExp(`\\bvehicle\\s*:\\s*${escapedNameless}\\s*$`, 'm');
                    if (parentVehicleRegex.test(modifiedData)) {
                        console.log(`Excluding vehicle ${truckNameless} because it is assigned as an attribute.`);
                        return false; 
                    }

                    const garageRegex = /garage\s*:\s*[\w.]+\s*\{[\s\S]*?\}/g;
                    let matches;
                    let hasDriver = false;

                    while ((matches = garageRegex.exec(modifiedData)) !== null) {
                        const garageBlock = matches[0];
                        
                        if (garageBlock.includes(truckNameless)) {
                            const vehicleIdxRegex = new RegExp(`vehicles\\[(\\d+)\\]:\\s*${escapedNameless}\\b`);
                            const vehicleMatch = garageBlock.match(vehicleIdxRegex);

                            if (vehicleMatch) {
                                const index = vehicleMatch[1];
                                const driverIdxRegex = new RegExp(`drivers\\[${index}\\]:\\s*(\\S+)`);
                                const driverMatch = garageBlock.match(driverIdxRegex);

                                if (driverMatch && driverMatch[1] !== "null") {
                                    console.log(`Excluding vehicle ${truckNameless} because it is assigned to driver ${driverMatch[1]} in a garage.`);
                                    notificationError("Delete Failed", `Cannot delete vehicle ${truckNameless} because it is assigned to a driver.`);
                                    hasDriver = true;
                                    break;
                                }
                            }
                        }
                    }

                    if (hasDriver) return false;
                    return true; 
                });

                if (finalSelectedVehicles.length === 0) {
                    resolve(true);
                    return;
                }

                const PRICE_PER_TRUCK = 23500;
                const moneyRegex = /\bmoney\s*:\s*(\d+)/;
                const moneyMatch = modifiedData.match(moneyRegex);

                if (moneyMatch) {
                    const currentMoney = parseInt(moneyMatch[1], 10);
                    const totalEarned = finalSelectedVehicles.length * PRICE_PER_TRUCK;
                    const newMoney = currentMoney + totalEarned;

                    modifiedData = modifiedData.replace(moneyRegex, `money: ${newMoney}`);
                    console.log(`Updated money from ${currentMoney} to ${newMoney} (+${totalEarned})`);
                } else {
                    console.warn("Could not find 'money:' field in the save file.");
                }

                const sectionRegex = /(\btrucks:\s*\d+)([\s\S]*?)(?=\btruck_profit_logs:)/;
                const sectionMatch = modifiedData.match(sectionRegex);

                if (sectionMatch) {
                    const fullSection = sectionMatch[0];
                    const truckRegex = /\btrucks\[(\d+)\]:\s*(\S+)/g;
                    const currentTrucks = [];
                    let match;

                    while ((match = truckRegex.exec(fullSection)) !== null) {
                        currentTrucks.push(match[2]);
                    }

                    const remainingTrucks = currentTrucks.filter(truck => !finalSelectedVehicles.includes(truck));

                    let newTrucksSection = `trucks: ${remainingTrucks.length}\r\n`;
                    remainingTrucks.forEach((truckNameless, index) => {
                        newTrucksSection += ` trucks[${index}]: ${truckNameless}\r\n`;
                    });

                    modifiedData = modifiedData.replace(sectionRegex, newTrucksSection);
                }

                finalSelectedVehicles.forEach(truckNameless => {
                    const escapedNameless = truckNameless.replace(/\./g, "\\.");
                    const truckBlockRegex = new RegExp(
                        `vehicle\\s*:\\s*${escapedNameless}\\s*\\{[\\s\\S]*?\\b(profit_log\\s*:\\s*_nameless|vehicle\\s*:\\s*_nameless)\\b`,
                        'g'
                    );
                    modifiedData = modifiedData.replace(truckBlockRegex, (matchedText, boundaryKey) => {
                        return boundaryKey;
                    });
                });

                finalSelectedVehicles.forEach(truckNameless => {
                    const escapedNameless = truckNameless.replace(/\./g, "\\.");
                    const assignmentRegex = new RegExp(`\\b(assigned_truck|adopted_truck)\\s*:\\s*${escapedNameless}\\b`, 'g');
                    modifiedData = modifiedData.replace(assignmentRegex, "$1: null");
                });

                const garageRegex = /garage\s*:\s*[\w.]+\s*\{[\s\S]*?\}/g;
                modifiedData = modifiedData.replace(garageRegex, (garageBlock) => {
                    let containsTarget = finalSelectedVehicles.some(truck => garageBlock.includes(truck));
                    if (!containsTarget) return garageBlock;

                    let lines = garageBlock.split(/\r?\n/);
                    
                    lines = lines.map(line => {
                        const vehicleMatch = line.match(/vehicles\[(\d+)\]:\s*(\S+)/);
                        if (vehicleMatch) {
                            const namelessId = vehicleMatch[2];
                            if (finalSelectedVehicles.includes(namelessId)) {
                                return line.replace(namelessId, "null");
                            }
                        }
                        return line;
                    });

                    return lines.join("\r\n");
                });

                fs.writeFile(file, modifiedData, 'utf8', (writeErr) => {
                    if (writeErr) {
                        notificationError("Save Failed", "Failed to write updated data to file.");
                        reject(writeErr);
                        return;
                    }

                    notificationSuccess("Success", `Successfully deleted ${finalSelectedVehicles.length} vehicle(s) and credited account.`);
                    resolve(true);
                });

            } catch (processingError) {
                notificationError("Delete Failed", "An error occurred while processing the file modification.");
                reject(processingError);
            }
        });
    });
});

// Delete selected trailers

ipcMain.handle("DeleteTrailers", async (event, file, selectedTrailers) => {
    return new Promise((resolve, reject) => {
        decryptAndReadFile(file, (err, data) => {
            if (err) {
                notificationError("Delete Failed", "Failed to read trailer data!");
                reject(err);
                return;
            }

            try {
                let modifiedData = data;
                
                let finalSelectedTrailers = selectedTrailers.filter(trailerNameless => {
                    const escapedNameless = trailerNameless.replace(/\./g, "\\.");
                    const parentCheckRegex = new RegExp(`\\btrailer\\s*:\\s*${escapedNameless}\\s*$`, 'm');
                    
                    if (parentCheckRegex.test(modifiedData)) {
                        console.log(`Excluding trailer ${trailerNameless} because it is assigned as an active attribute.`);
                        return false; 
                    }
                    return true; 
                });

                if (finalSelectedTrailers.length === 0) {
                    resolve(true);
                    return;
                }

                const blockMap = new Map();
                const blockRegex = /\b([\w_]+)\s*:\s*(_nameless\.[^\s{]+)\s*\{([\s\S]*?)\}/g;
                let blockMatch;
                while ((blockMatch = blockRegex.exec(data)) !== null) {
                    blockMap.set(blockMatch[2], {
                        header: blockMatch[1],
                        fullText: blockMatch[0],
                        content: blockMatch[3]
                    });
                }

                const allBlocksToDrop = new Set();
                const gatherTrailerChainAndAccessories = (namelessId) => {
                    if (allBlocksToDrop.has(namelessId)) return;
                    
                    const block = blockMap.get(namelessId);
                    if (block && block.header === "trailer") {
                        allBlocksToDrop.add(namelessId);

                        const accessoryRegex = /accessories\[\d+\]:\s*([^\s\n]+)/g;
                        let accMatch;
                        while ((accMatch = accessoryRegex.exec(block.content)) !== null) {
                            const accId = accMatch[1];
                            if (blockMap.has(accId)) {
                                allBlocksToDrop.add(accId);
                            }
                        }

                        const slaveMatch = block.content.match(/slave_trailer:\s*([^\s\n]+)/);
                        if (slaveMatch && slaveMatch[1] && slaveMatch[1] !== "null") {
                            gatherTrailerChainAndAccessories(slaveMatch[1]);
                        }
                    }
                };

                finalSelectedTrailers.forEach(id => {
                    gatherTrailerChainAndAccessories(id);
                });

                const PRICE_PER_UNIT = 22000; 
                const moneyRegex = /\bmoney\s*:\s*(\d+)/;
                const moneyMatch = modifiedData.match(moneyRegex);

                if (moneyMatch) {
                    const currentMoney = parseInt(moneyMatch[1], 10);
                    const totalEarned = finalSelectedTrailers.length * PRICE_PER_UNIT;
                    const newMoney = currentMoney + totalEarned;
                    modifiedData = modifiedData.replace(moneyRegex, `money: ${newMoney}`);
                }

                const sectionRegex = /(\btrailers:\s*\d+)([\s\S]*?)(?=\btrailer_utilization_logs:)/;
                const sectionMatch = modifiedData.match(sectionRegex);

                if (sectionMatch) {
                    const fullSection = sectionMatch[0];
                    const listRegex = /\btrailers\[(\d+)\]:\s*(\S+)/g;
                    const currentTrailersList = [];
                    let tMatch;

                    while ((tMatch = listRegex.exec(fullSection)) !== null) {
                        currentTrailersList.push(tMatch[2]);
                    }

                    const remainingTrailers = currentTrailersList.filter(t => !finalSelectedTrailers.includes(t));

                    let newTrailersSection = `trailers: ${remainingTrailers.length}\r\n`;
                    remainingTrailers.forEach((trailerId, index) => {
                        newTrailersSection += ` trailers[${index}]: ${trailerId}\r\n`;
                    });

                    modifiedData = modifiedData.replace(sectionRegex, newTrailersSection);
                }

                if (allBlocksToDrop.size > 0) {
                    const escapedIds = Array.from(allBlocksToDrop).map(id => id.replace(/\./g, "\\."));
                    
                    const joinedIds = escapedIds.join("|");
                    
                    const singlePassDeleteRegex = new RegExp(`\\b[\\w_]+\\s*:\\s*(?:${joinedIds})\\s*\\{[\\s\\S]*?\\}\\r?\\n?\\s*`, 'g');
                    
                    modifiedData = modifiedData.replace(singlePassDeleteRegex, "");
                }
                finalSelectedTrailers.forEach(trailerId => {
                    const escapedId = trailerId.replace(/\./g, "\\.");
                    const assignmentRegex = new RegExp(`\\b(assigned_trailer)\\s*:\\s*${escapedId}\\b`, 'g');
                    modifiedData = modifiedData.replace(assignmentRegex, "$1: null");
                });

                const garageRegex = /garage\s*:\s*[\w.]+\s*\{[\s\S]*?\}/g;
                modifiedData = modifiedData.replace(garageRegex, (garageBlock) => {
                    let containsTarget = finalSelectedTrailers.some(trailer => garageBlock.includes(trailer));
                    if (!containsTarget) return garageBlock;

                    let lines = garageBlock.split(/\r?\n/);
                    lines = lines.map(line => {
                        const trailerMatch = line.match(/trailers\[\d+\]:\s*(\S+)/);
                        if (trailerMatch) {
                            const namelessId = trailerMatch[1];
                            if (finalSelectedTrailers.includes(namelessId)) {
                                return line.replace(namelessId, "null"); 
                            }
                        }
                        return line;
                    });

                    return lines.join("\r\n");
                });

                fs.writeFile(file, modifiedData, 'utf8', (writeErr) => {
                    if (writeErr) {
                        notificationError("Save Failed", "Failed to write updated data to file.");
                        reject(writeErr);
                        return;
                    }

                    notificationSuccess("Success", `Successfully deleted ${finalSelectedTrailers.length} trailer configuration(s) cleanly.`);
                    resolve(true);
                });

            } catch (processingError) {
                console.error(processingError);
                notificationError("Delete Failed", "An error occurred while processing the file modification.");
                reject(processingError);
            }
        });
    });
});

// Export selected vehicles

ipcMain.handle("ExportVehicles", async (event, file, selectedVehicles) => {
    return new Promise((resolve, reject) => {
        decryptAndReadFile(file, (err, data) => {
            if (err) {
                notificationError("Export Failed", "Failed to read truck data!");
                reject(err);
                return;
            }

            try {
                const downloadsPath = app.getPath('downloads');
                
                const now = new Date();
                const day = String(now.getDate()).padStart(2, '0');
                const month = String(now.getMonth() + 1).padStart(2, '0'); 
                const year = now.getFullYear();
                const hours = String(now.getHours()).padStart(2, '0');
                const minutes = String(now.getMinutes()).padStart(2, '0');

                const folderTimestamp = `${day}-${month}-${year} - ${hours}.${minutes}`;
                const exportDir = path.join(downloadsPath, `Exported Trucks (${folderTimestamp})`);

                if (!fs.existsSync(exportDir)) {
                    fs.mkdirSync(exportDir, { recursive: true });
                }

                let exportedCount = 0;

                selectedVehicles.forEach(truckNameless => {
                    const escapedNameless = truckNameless.replace(/\./g, "\\.");
                    
                    const truckBlockRegex = new RegExp(
                        `vehicle\\s*:\\s*${escapedNameless}\\s*\\{[\\s\\S]*?\\b(profit_log\\s*:\\s*_nameless|vehicle\\s*:\\s*_nameless)\\b`,
                        'g'
                    );

                    const match = data.match(truckBlockRegex);

                    if (match && match[0]) {
                        let truckBlockContent = match[0].trim();
                        truckBlockContent = truckBlockContent.replace(/\b(profit_log\\s*:\\s*_nameless|vehicle\\s*:\\s*_nameless)$/, '').trim();

                        let brand = "unknown";
                        let odometer = "0";

                        const dataPathRegex = /data_path:\s*"\/def\/vehicle\/truck\/([^/]+)/;
                        const pathMatch = truckBlockContent.match(dataPathRegex);

                        const odometerRegex = /odometer:\s*([\d.]+)/;
                        const odometerMatch = truckBlockContent.match(odometerRegex);

                        if (pathMatch && pathMatch[1]) {
                            brand = pathMatch[1].replace(/[._]/g, " ");
                        }

                        if (odometerMatch && odometerMatch[1]) {
                            odometer = Math.round(parseFloat(odometerMatch[1])).toString();
                        }

                        let customFileName = `${brand} - ${odometer}km`;
                        customFileName = customFileName.replace(/[^a-zA-Z0-9_\-\s]/g, '');
                        
                        const filePath = path.join(exportDir, `${customFileName}.txt`);

                        const lines = truckBlockContent.split(/\r?\n/);
                        if (lines.length > 0) {
                            lines.pop();
                        }

                        truckBlockContent = lines.join("\r\n").trim();

                        fs.writeFileSync(filePath, truckBlockContent, 'utf8');
                        exportedCount++;
                    } else {
                        console.warn(`Could not find data block for vehicle: ${truckNameless}`);
                    }
                });

                if (exportedCount > 0) {
                    notificationSuccess("Success", `Successfully exported ${exportedCount} vehicle(s) to ${exportDir}`);
                    resolve(true);
                } else {
                    notificationError("Export Failed", "No matching vehicle data found to export.");
                    resolve(false);
                }

            } catch (processingError) {
                notificationError("Export Failed", "An error occurred while exporting the vehicle data.");
                reject(processingError);
            }
        });
    });
});

// Export selected trailers

ipcMain.handle("ExportTrailers", async (event, file, selectedTrailers) => {
    return new Promise((resolve, reject) => {
        decryptAndReadFile(file, (err, data) => {
            if (err) {
                notificationError("Export Failed", "Failed to read trailer data!");
                reject(err);
                return;
            }

            try {
                const downloadsPath = app.getPath('downloads');
                const now = new Date();
                const day = String(now.getDate()).padStart(2, '0');
                const month = String(now.getMonth() + 1).padStart(2, '0'); 
                const year = now.getFullYear();
                const hours = String(now.getHours()).padStart(2, '0');
                const minutes = String(now.getMinutes()).padStart(2, '0');
                const folderTimestamp = `${day}-${month}-${year} - ${hours}.${minutes}`;
                const exportDir = path.join(downloadsPath, `Exported Trailers (${folderTimestamp})`);

                if (!fs.existsSync(exportDir)) {
                    fs.mkdirSync(exportDir, { recursive: true });
                }

                const blockMap = new Map();
                const blockRegex = /\b(\w+)\s*:\s*(_nameless\.[^\s{]+)\s*\{([\s\S]*?)\}/g;
                let blockMatch;
                while ((blockMatch = blockRegex.exec(data)) !== null) {
                    blockMap.set(blockMatch[2], {
                        fullText: blockMatch[0],
                        content: blockMatch[3]
                    });
                }

                const getTargetBlocksForExport = (namelessId, resultSet = new Set()) => {
                    if (resultSet.has(namelessId)) return resultSet;
                    
                    const block = blockMap.get(namelessId);
                    if (block) {
                        if (block.fullText.trim().startsWith("trailer_def")) {
                            return resultSet;
                        }

                        resultSet.add(namelessId);

                        const nestedRegex = /_nameless\.[^\s{]+/g;
                        let nestedMatch;
                        while ((nestedMatch = nestedRegex.exec(block.content)) !== null) {
                            getTargetBlocksForExport(nestedMatch[0], resultSet);
                        }
                    }
                    return resultSet;
                };

                const findBrand = (namelessId, checked = new Set()) => {
                    if (checked.has(namelessId)) return null;
                    checked.add(namelessId);

                    const block = blockMap.get(namelessId);
                    if (!block) return null;

                    const dataPathRegex = /data_path:\s*"\/def\/vehicle\/trailer(?:_owned)?\/([^/]+)/;
                    let match = block.content.match(dataPathRegex);
                    if (match && match[1]) return match[1].replace(/[._]/g, " ");

                    const nestedRegex = /_nameless\.[^\s{]+/g;
                    let nestedMatch;
                    while ((nestedMatch = nestedRegex.exec(block.content)) !== null) {
                        const found = findBrand(nestedMatch[0], checked);
                        if (found) return found;
                    }
                    return null;
                };

                let configExportedCount = 0;

                selectedTrailers.forEach(trailerNameless => {
                    const allBlocksToExport = getTargetBlocksForExport(trailerNameless);
                    let combinedContent = '';

                    allBlocksToExport.forEach(namelessId => {
                        const blockData = blockMap.get(namelessId);
                        if (blockData) {
                            let blockContent = blockData.fullText.trim();
                            blockContent = blockContent.replace(/\b(profit_log\s*:\s*_nameless|vehicle\s*:\s*_nameless)$/, '').trim();
                            combinedContent += blockContent + "\r\n\r\n";
                        }
                    });

                    const brand = findBrand(trailerNameless) || "unknown";

                    const count = combinedContent.split(/\r?\n/).filter(line => line.trim().startsWith("trailer ")).length;

                    let trailerCountLabel;
                    switch (count) {
                        case 1:
                            trailerCountLabel = "Single Trailer";
                            break;
                        case 2:
                            trailerCountLabel = "Double";
                            break;
                        case 3:
                            trailerCountLabel = "Triple";
                            break;
                        default:
                            trailerCountLabel = count > 3 ? `Multi-Trailer (${count} units)` : "Unknown Configuration";
                    }

                    let customFileName = `${brand} - ${trailerNameless} - ${trailerCountLabel}`;
                    customFileName = customFileName.replace(/[^a-zA-Z0-9_\-\s]/g, '');
                    const filePath = path.join(exportDir, `${customFileName}.txt`);

                    if (combinedContent.trim().length > 0) {
                        fs.writeFileSync(filePath, combinedContent.trim(), 'utf8');
                        configExportedCount++; 
                    }
                });

                if (configExportedCount > 0) {
                    notificationSuccess("Success", `Successfully exported ${configExportedCount} trailer configuration(s) to ${exportDir}`);
                    resolve(true);
                } else {
                    notificationError("Export Failed", "No matching trailer data found to export.");
                    resolve(false);
                }
            } catch (processingError) {
                notificationError("Export Failed", "An error occurred while exporting the trailer data.");
                reject(processingError);
            }
        });
    });
});