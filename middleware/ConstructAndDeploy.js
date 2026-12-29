const {clipboard } = require("electron");
async function constructTruckData(data, plate, odometer) {

    const fullaccessory = /vehicle_(?:accessory|addon_accessory|wheel_accessory|paint_job_accessory|drv_plate_accessory)\s*:\s*_nameless\.[^\s]+\s*\{[^}]*\}/g;

    const fullaccessories = data.match(fullaccessory);

    const steeringWheelDataPath = /\/steering_w\//;
    let firstSteeringWheelFound = false;

    const filteredAccessories = fullaccessories.filter(accessory => {
        if (steeringWheelDataPath.test(accessory)) {
            if (!firstSteeringWheelFound) {
                firstSteeringWheelFound = true;
                return true;
            }
            return false;
        }
        return true;
    });

    let filteredData = data;
    fullaccessories.forEach((accessory, index) => {
        if (!filteredAccessories.includes(accessory)) {
            filteredData = filteredData.replace(accessory, '');
        }
    });
    if (!filteredAccessories.some(accessory => steeringWheelDataPath.test(accessory))) {
        const steeringWheelData = `
vehicle_addon_accessory : _nameless.bnd.a75d.2b41 {
 slot_name: 0
 slot_hookup: 0
 data_path: "/def/vehicle/truck/scania.s_2016/accessory/steering_w/v8.sii"
 refund: 2500
}`;
        filteredData = `${steeringWheelData}\n${filteredData}`;
    }

    const accessories = [];
    const findAccessories = /vehicle_(?:accessory|addon_accessory|wheel_accessory|paint_job_accessory|drv_plate_accessory|drv_plate_accessory)\s*:\s*(.*?)\s*\{/g;
    let match;
    while ((match = findAccessories.exec(filteredData)) !== null) {
        accessories.push(match[1]);
    }

    let accessoriesString = `accessories: ${accessories.length}\n`;
    accessories.forEach((accessory, index) => {
        accessoriesString += `accessories[${index}]: ${accessory}\n`;
    });

    const accessoryDataConstructed = `${accessoriesString.trim()}`;

    const newData = `
${accessoryDataConstructed}
odometer: ${odometer}
license_plate: ${plate}
}

${filteredData}
`.trim();

    return newData;
}

async function constructTailerData(data, plate, odometer) {

    const accessories = [];

    const findAccessories = /vehicle_(?:accessory|addon_accessory|wheel_accessory|paint_job_accessory|cargo_accessory)\s*:\s*(.*?)\s*\{/g;
    let match;
    while ((match = findAccessories.exec(data)) !== null) {
        accessories.push(match[1]);
    }

    let accessoriesString = `accessories: ${accessories.length}\n`;
    accessories.forEach((accessory, index) => {
        accessoriesString += `accessories[${index}]: ${accessory}\n`;
    });

    const accessoryDataConstructed = `${accessoriesString.trim()}`;

    const newData = `
${accessoryDataConstructed}
odometer: ${odometer}
license_plate: ${plate}
}

${data}
`.trim();

    return newData;
}

async function constructMutltiTrailerData(data) {
    const trailerBlocks = [];
    const trailerRegex = /vehicle_accessory\s*:\s*(_nameless\.[^\s]+)\s*\{[^}]*data_path:\s*"(\/def\/vehicle\/[^"/]+\/[^"/]+\/(data|chassis|mixer|chassis_2x20|chassis_20|chassis_40|e_trailer|chassis_double|chassis_loadcarrier|chassis_floor|chassis_glass|chassis_wall|chassis_2axle|chassis_aero|chassis_bd|chassis_ca|chassis_hook|chassis_open|chassis_open_side|chassis_stw|chassis_event|red|flatbed|chassis_a|black40|clack220|blue20|blue40|red20|ch_3|ch_4|ch_4_1|ch_7_3|ch_2_ext|ch_4_2|ch_4_2_ext|ch_4_ext)\.sii|\/def\/vehicle\/[^"/]+\/[^"/]+\/(boxliner|coolliner|dryliner|ecooliner|edryliner|profiliner|profiliner_bm|profiliner_hd|curtain_sider|curtain_sider_event|dry_van|dry_van_event|insulated|moving_floor|reefer|fuel_cistern)\/(data|chassis|mixer|chassis_2x20|chassis_20|chassis_40|e_trailer|chassis_double|chassis_loadcarrier|chassis_floor|chassis_glass|chassis_wall|chassis_2axle|chassis_aero|chassis_bd|chassis_ca|chassis_hook|chassis_open|chassis_open_side|chassis_stw|chassis_event|red|flatbed|chassis_a|black40|clack220|blue20|blue40|red20|ch_3|ch_4|ch_4_1|ch_7_3|ch_2_ext|ch_4_2|ch_4_2_ext|ch_4_ext)\.sii)"[^}]*\}([\s\S]*?)(?=(vehicle_accessory\s*:\s*_nameless\.[^\s]+\s*\{[^}]*data_path:\s*"(\/def\/vehicle\/[^"/]+\/[^"/]+\/(data|chassis|mixer|chassis_2x20|chassis_20|chassis_40|e_trailer|chassis_double|chassis_loadcarrier|chassis_floor|chassis_glass|chassis_wall|chassis_2axle|chassis_aero|chassis_bd|chassis_ca|chassis_hook|chassis_open|chassis_open_side|chassis_stw|chassis_event|red|flatbed|chassis_a|black40|clack220|blue20|blue40|red20|ch_3|ch_4|ch_4_1|ch_7_3|ch_2_ext|ch_4_2|ch_4_2_ext|ch_4_ext)\.sii|\/def\/vehicle\/[^"/]+\/[^"/]+\/(boxliner|coolliner|dryliner|ecooliner|edryliner|profiliner|profiliner_bm|profiliner_hd|curtain_sider|curtain_sider_event|dry_van|dry_van_event|insulated|moving_floor|reefer|fuel_cistern)\/(data|chassis|mixer|chassis_2x20|chassis_20|chassis_40|e_trailer|chassis_double|chassis_loadcarrier|chassis_floor|chassis_glass|chassis_wall|chassis_2axle|chassis_aero|chassis_bd|chassis_ca|chassis_hook|chassis_open|chassis_open_side|chassis_stw|chassis_event|red|flatbed|chassis_a|black40|clack220|blue20|blue40|red20|ch_3|ch_4|ch_4_1|ch_7_3|ch_2_ext|ch_4_2|ch_4_2_ext|ch_4_ext)\.sii)"|$))/g;

    let match;
    while ((match = trailerRegex.exec(data)) !== null) {
        const trailerName = match[1];
        const trailerBlock = match[0];
        const namelessId = `_nameless.bnd.${Math.random().toString(16).slice(6, 10)}.${Math.random().toString(16).slice(6, 10)}`;
        trailerBlocks.push({ name: trailerName, block: trailerBlock, namelessId: namelessId, });
    }

    let fullOutput = "";

    for (let i = 0; i < trailerBlocks.length; i++) {
        const { name, block, namelessId } = trailerBlocks[i];
        const nextTrailer = trailerBlocks[i + 1];
        const slave = nextTrailer ? nextTrailer.name : "null";

        const namelessIdOfNextTrailer = nextTrailer ? nextTrailer.namelessId : "null";

        const accessories = [];
        const findAccessories = /vehicle_(?:accessory|addon_accessory|wheel_accessory|paint_job_accessory|cargo_accessory)\s*:\s*(_nameless\.[^\s]+)\s*\{/g;
        let accMatch;
        while ((accMatch = findAccessories.exec(block)) !== null) {
            accessories.push(accMatch[1]);
        }

        let accessoriesString = `accessories: ${accessories.length}`;
        accessories.forEach((acc, index) => {
            accessoriesString += `\naccessories[${index}]: ${acc}`;
        });

        const output = `
trailer : ${namelessId} {
cargo_damage: 0
virtual_rear_wheels_offset: 0
slave_trailer: ${namelessIdOfNextTrailer}
is_private: false
trailer_body_wear: 0
${accessoriesString}
license_plate: "<color value=FF000000><margin left=-15><img src=/material/ui/white.mat xscale=stretch yscale=stretch><ret><margin left=0><align hstyle=center vstyle=center><font xscale=1 yscale=1><color value=FFE78A4E>BUNDLE</align></font></margin>|uk"
}
${block}
`.trim();

        fullOutput += output + "\n\n";
    }


    const lines = fullOutput.split("\n");
    const linesToRemove = 6;
    const modifiedOutput = lines.slice(linesToRemove).join("\n");
    fullOutput = modifiedOutput;

    console.log('Full trailer', fullOutput);

    clipboard.writeText(fullOutput); 
}



async function constructBusJobLogData(data){

    const accessories = [];
    const findAccessories = /(?:accessory_(?:hookup_int|hookup|hookup_int_ui|horn_hookup)_data|flare_vehicle|flare_blink|animated_hookup)\s*:\s*(.*?)\s*{[^}]*}/gs;
    let match;
    while ((match = findAccessories.exec(data)) !== null) {
        accessories.push(match[1]);
    }

    let accessoriesString = ` entries: ${accessories.length}\n`;
    accessories.forEach((accessory, index) => {
        accessoriesString += ` entries[${index}]: ${accessory}\n`;
    });

    const accessoryDataConstructed = `${accessoriesString.trim()}`;

    const newData = `
 version: 0
 ${accessoryDataConstructed}
}
${data}
`.trim();

    return newData;
}

module.exports = {
    constructTruckData,
    constructTailerData,
    constructMutltiTrailerData,
    constructBusJobLogData
};