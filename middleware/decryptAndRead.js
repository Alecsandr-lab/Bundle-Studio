const { SIIDecryptor, SignatureType, BSIIDecoder } = require("@trucky/sii-decrypt-ts");
const fs = require("fs");
const cargoData = require('../routes/saveEdits/cargo.json');

function decryptAndReadFile(file, callback) {
    process.nextTick(() => {
        try {
            const result = SIIDecryptor.decrypt(file, true);

            if (!result.success) {
                return callback(new Error("Failed to decrypt SII file"));
            }

            let data = result.string_content;
            let type = result.type;

            console.log("Decrypted file type:", type);

            if (type === "binary" && result.binary_content) {
                const binaryData = result.binary_content;
                if (binaryData.readUInt32LE(0) === SignatureType.Binary) {
                    const decoded = BSIIDecoder.decode(binaryData);
                    if (!decoded.success) {
                        console.error("Failed to decode binary SII file");
                    } else {
                        data = decoded.data.toString("utf-8");
                        console.log("Binary SII file decoded successfully");
                    }
                }
            }
            
            if (type === "binary") {
            let fixedData = data;

            const partTypeVehicleLineRegex = /^\s*part_type:\s*vehicle\s*$/gm;
            fixedData = fixedData.replace(partTypeVehicleLineRegex, (match) => {
                console.log("Removed line:", match.trim());
                return "";
            });

            const flareRegex = /^(flare_\w+\s*:\s*([_\.\w]+)\s*\{)([\s\S]*?)(^\})/gm;
            fixedData = fixedData.replace(flareRegex, (match, flareStart, flareName, flareContent, flareEnd) => {
                const modelMatch = /model:\s*"([^"]+)"/.exec(flareContent);
                const modelLine = modelMatch ? `  model: "${modelMatch[1]}"\n` : "";
                console.log(`Processed ${flareName}, keeping only model`);
                return `${flareStart}\n${modelLine}${flareEnd}`;
            });
            
            const cargoRegex = /vehicle_cargo_accessory\s*:\s*([_\.\w]+)\s*\{([\s\S]*?)^\}/gm;
            const issues = [];
            let match;
            while ((match = cargoRegex.exec(data)) !== null) {
                const fullMatch = match[0]; 
                const blockName = match[1];  
                const blockContent = match[2];

                const loadingMethodMatch = /loading_method:\s*(\S+)/.exec(blockContent);
                const lashingMethodMatch = /lashing_method:\s*(\S+)/.exec(blockContent);
                const lashingGearMatch = /lashing_gear_type:\s*(\S+)/.exec(blockContent);
                const dataPathMatch = /data_path:\s*"([^"]+)"/.exec(blockContent);

                const loading_method = loadingMethodMatch ? loadingMethodMatch[1] : null;
                const lashing_method = lashingMethodMatch ? lashingMethodMatch[1] : null;
                const lashing_gear_type = lashingGearMatch ? lashingGearMatch[1] : null;
                const data_path = dataPathMatch ? dataPathMatch[1] : null;

                let customCargoList = [];
                try {
                    const customPath = require('path').join(__dirname, '../CustomCargoes/custom_cargoes.json');
                    if (fs.existsSync(customPath)) {
                        customCargoList = JSON.parse(fs.readFileSync(customPath, 'utf8').replace(/^\uFEFF/, ''));
                    }
                } catch (_) {}
                const cargoJson = customCargoList.find(c => c.data_path === data_path) || cargoData.find(c => c.data_path === data_path);

                if (cargoJson) {
                    let modifiedBlock = blockContent;
                    let changed = false;

                    if (cargoJson.loading_method !== loading_method) {
                        modifiedBlock = modifiedBlock.replace(
                            /loading_method:\s*\S+/,
                            `loading_method: ${cargoJson.loading_method}`
                        );
                        changed = true;
                    }
                    if (cargoJson.lashing_method !== lashing_method) {
                        modifiedBlock = modifiedBlock.replace(
                            /lashing_method:\s*\S+/,
                            `lashing_method: ${cargoJson.lashing_method}`
                        );
                        changed = true;
                    }
                    if (cargoJson.lashing_gear_type !== lashing_gear_type) {
                        modifiedBlock = modifiedBlock.replace(
                            /lashing_gear_type:\s*\S+/,
                            `lashing_gear_type: ${cargoJson.lashing_gear_type}`
                        );
                        changed = true;
                    }

                    if (changed) {
                        const newBlock = `vehicle_cargo_accessory : ${blockName} {\n${modifiedBlock}\n}`;
                        fixedData = fixedData.replace(fullMatch, newBlock);

                        issues.push({
                            data_path,
                            expected: {
                                loading_method: cargoJson.loading_method,
                                lashing_method: cargoJson.lashing_method,
                                lashing_gear_type: cargoJson.lashing_gear_type
                            },
                            actual: { loading_method, lashing_method, lashing_gear_type }
                        });
                    }
                } else {
                    issues.push({ data_path, error: "No matching cargo in JSON" });
                }
            }

            if (issues.length > 0) {
                console.log("Found and fixed cargo issues:", issues);
            } else {
                console.log("All cargo blocks validated successfully!");
            }

            fs.writeFileSync(file, fixedData, "utf-8");
            console.log("SII file updated with corrected cargo blocks");

            data = fixedData;
        }

            callback(null, data);

        } catch (err) {
            callback(err);
        }
    });
}

module.exports = decryptAndReadFile;