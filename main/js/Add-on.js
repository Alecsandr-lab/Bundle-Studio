async function AddonAccessoriesRetrieve() {
    if (!selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const filePath = selectedFilePath;

    try {
        console.log("Sending file path to IPC:", filePath);
        const accessories = await window.electronAPI.AddonAccessoriesRetrieve(filePath);
        console.log("✅ Resolved Accessories Data:", accessories);

        const modal = document.getElementById('accessoryModal');
        const accessorySelect = document.getElementById('accessorySelect');
        const closeBtn = document.querySelector('.close-btn');

        accessorySelect.innerHTML = '';

        accessories.forEach((accessory) => {
            const namelessMatch = accessory.match(/_nameless\.[^ ]+/);
            const nameless = namelessMatch ? namelessMatch[0] : 'Unknown';

            const dataPathMatch = accessory.match(/data_path\s*:\s*"([^"]+)"/);
            const dataPath = dataPathMatch ? dataPathMatch[1] : 'Unknown';

            const hookupMatches = [...accessory.matchAll(/slot_hookup\[\d+\]:\s*"?([^"\r\n]+)"?/g)].filter(match => match[1].length > 0);

            const dataPathOption = document.createElement('option');
            dataPathOption.value = ''; 
            dataPathOption.disabled = true;
            dataPathOption.innerHTML = `Data Path: ${dataPath}`;
            accessorySelect.appendChild(dataPathOption);

            hookupMatches.forEach((match, index) => {

                if (match[1].length < 2) {
                    return;
                }
                const option = document.createElement('option');
                option.value = match[1]; 
                option.dataset.nameless = nameless; 
                option.dataset.hookupIndex = index; 
                option.innerHTML = match[1];
                accessorySelect.appendChild(option);
            });
        });

        modal.style.display = 'block';

        closeBtn.onclick = () => {
            modal.style.display = 'none';
        };

        window.onclick = (event) => {
            if (event.target === modal) {
                modal.style.display = 'none';
            }
        };

    } catch (error) {
        console.error("❌ Error retrieving accessories:", error);
    }
}

function SendSelected() {

    console.log("Preparing to send selected accessory...");

        const select = document.getElementById('accessorySelect');
        const selectedOption = select.options[select.selectedIndex];

        console.log("Selected option from dropdown:");

        if (!selectedOption) return;

        const selectedHookup = selectedOption.value;
        const nameless = selectedOption.dataset.nameless;
        const hookupIndex = selectedOption.dataset.hookupIndex;

        console.log(`Selected Hookup: ${selectedHookup}, Nameless: ${nameless}, Hookup Number: ${hookupIndex}`);

        const file = selectedFilePath;
        const modFolder = selectedFolderPath;

        if (!modFolder) {
            window.indexBridge.Notification('Error', 'No mod folder selected');
            return;
        }
        if (!file) {
            window.indexBridge.Notification('Error', 'No file selected');
            return;
        }

        window.indexBridge.ImportAddonMod(file, modFolder, selectedHookup, nameless, hookupIndex);

        setTimeout(() => {
            AddonAccessoriesRetrieve();
        }, 1000);
}





// Mod uninstaller

async function RetrieveBusJobLogs() {

    if (!selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const filePath = selectedFilePath;

    try {
        console.log("Retrieving Bus Job Logs...");
        
        const BusJobLogs = await window.electronAPI.RetrieveBusJobLogs(filePath);

        console.log("✅ Retrieved Bus Job Logs:", BusJobLogs);

        if (!BusJobLogs || !BusJobLogs.length) {
            console.warn("No logs found.");
            return;
        }

        const busJobLogModal = document.getElementById('busJobLogModal');
        const busJobLogSelect = document.getElementById('busJobLogSelect');

        busJobLogSelect.innerHTML = '';

        BusJobLogs.forEach((busJobLog) => {
            const opt = document.createElement('option');
            opt.value = busJobLog;
            opt.innerHTML = busJobLog;
            busJobLogSelect.appendChild(opt);
        });

        busJobLogModal.style.display = 'block';

        sendBusJobLogsBtn();  

        // Close button
        const closeBtn = document.querySelector('.close-btn');
        closeBtn.onclick = () => {
            busJobLogModal.style.display = 'none';
        };

        window.onclick = (event) => {
            if (event.target === busJobLogModal) {
                busJobLogModal.style.display = 'none';
            }
        };

    } catch (error) {
        console.error("❌ Error retrieving Bus Job Logs:", error);
    }
}



function sendBusJobLogsBtn() {

    const btn = document.getElementById('sendBusJobBtn');

    btn.onclick = () => {
        const select = document.getElementById('busJobLogSelect');
        const selectedOption = select.options[select.selectedIndex];

        if (!selectedOption) {
            console.warn("No log selected");
            return;
        }

        const selectedBusJobLog = selectedOption.value;

        console.log(`Selected Bus Job Log: ${selectedBusJobLog}`);

        const file = selectedFilePath;
        if (!file) {
            console.error("No file path available.");
            return;
        }

        window.indexBridge.UninstallBusJobLogs(file, selectedBusJobLog);

        setTimeout(() => {
            RetrieveBusJobLogs();
        }, 1000);
    };
}



function closemodal() {
    document.querySelectorAll('.modal').forEach(modal => {
        modal.style.display = 'none';
    });
}
