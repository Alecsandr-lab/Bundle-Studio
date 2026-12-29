let accessoriesState = {};

function dynamicStart() {
    if (!selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }

    const filePath = selectedFilePath;

    window.electronAPI.LiveEditRetrieve(filePath)
        .then(response => {
            const accessoryData = response.match(/vehicle_(?:accessory|addon_accessory|wheel_accessory|paint_job_accessory|drv_plate_accessory|drv_plate_accessory)\s:\s_nameless\.[^\s]+ \{[^}]*\}/g);

            if (!accessoryData) {
                console.warn('No accessory data found');
                return;
            }

            console.log('Accessories:', accessoryData);

            document.querySelector('.modifyModal').style.display = 'block';

            const select = document.getElementById('accessories');
            select.innerHTML = '';
            accessoriesState = {}; 

            const disabledOption = document.createElement('option');
            disabledOption.textContent = 'Select Part';
            disabledOption.value = '';
            disabledOption.disabled = true;
            disabledOption.selected = true;
            select.appendChild(disabledOption);

            const allAccessoriesOption = document.createElement('option');
            allAccessoriesOption.textContent = 'All Accessories';
            allAccessoriesOption.value = 'all';
            select.appendChild(allAccessoriesOption);

            accessoryData.forEach(accessory => {
                const accessoryName = accessory.match(/_nameless\.[^\s]+/)[0];
                accessoriesState[accessoryName] = accessory;

                const dataPathMatch = accessory.match(/data_path:\s*"([^"]+)"/);
                let category = '';
            
                if (dataPathMatch) {
                    const dataPath = dataPathMatch[1];

                    const categoryMatch = dataPath.match(/\/([^\/]+)\/[^\/]+$/);
                    if (categoryMatch) {
                        category = categoryMatch[1];
                    }
                }

                const option = document.createElement('option');
                option.textContent = category;
                option.value = accessoryName;
                option.title = accessory;
                select.appendChild(option);
            });

            select.addEventListener('change', () => {
                const selectedAccessory = select.value;
                if (selectedAccessory === 'all') {
                    const allAccessories = Object.values(accessoriesState).join('\n\n');
                    document.getElementById('modifybox').value = allAccessories;
                } else {
                    document.getElementById('modifybox').value = accessoriesState[selectedAccessory] || '';
                }
            });

            document.getElementById('RemovePart').onclick = () => {
                const selectedAccessory = select.value;
                if (selectedAccessory) {
                    delete accessoriesState[selectedAccessory];
                    select.remove(select.selectedIndex);
                    document.getElementById('modifybox').value = '';
                }
            };

            document.getElementById('SavePart').onclick = () => {
                const selectedAccessory = select.value;
                if (selectedAccessory) {
                    const textarea = document.getElementById('modifybox');
                    if (selectedAccessory === 'all') {
                        const allAccessories = textarea.value.split('\n\n');
                        allAccessories.forEach(accessory => {
                            const accessoryName = accessory.match(/_nameless\.[a-f0-9]{3}\.[a-f0-9]{4}\.[a-f0-9]{4}/)[0];
                            accessoriesState[accessoryName] = accessory;
                        });

                        // Console log the accessory were updating
                        console.log('Updating all accessories:', accessoriesState);
                    } else {
                        accessoriesState[selectedAccessory] = textarea.value;
                    }
                }
            };

        })
        .catch(err => {
            console.error('Failed to fetch profile folders:', err);
        });
}

function saveTruck() {
    if (!selectedFilePath) {
        window.indexBridge.Notification('Error', 'No file selected');
        return;
    }
    const value = Object.values(accessoriesState).join('\n\n');

    console.log('Final accessories to save:', value);
    
    document.querySelector('.modifyModal').style.display = 'none';

    window.indexBridge.ImportTruck(selectedFilePath, value);
}

document.addEventListener('DOMContentLoaded', () => {
var modal = document.querySelector('.modifyModal');
    var close = document.querySelector('.closeModal');

    close.onclick = function() {
        modal.style.display = "none";
    }

    window.onclick = function(event) {
        if (event.target == modal) {
            modal.style.display = "none";
        }
    }
});