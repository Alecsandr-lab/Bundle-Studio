function openMenu(page, target){
    document.querySelectorAll('.menu-button').forEach(button => {
        button.classList.toggle('active', button === target);
    });

    document.querySelectorAll('.menu-page').forEach(menuPage => {
        menuPage.classList.remove('active');
    });

    const nextPage = document.querySelector(`.menu-page.${page}`);
    if (nextPage) {
        nextPage.classList.add('active');
    }

    if (page === 'vehicles' && typeof retrieveVehicles === 'function') {
        retrieveVehicles();
    }
}

function getVehicleCheckboxes() {
    return Array.from(document.querySelectorAll('#vehiclesList input[type="checkbox"]'));
}

function isTrailerVehicleView() {
    return typeof isTrailerViewEnabled === 'function' && isTrailerViewEnabled();
}

function selectAllVehicles() {
    getVehicleCheckboxes().forEach(checkbox => {
        checkbox.checked = true;
    });
}

function deleteSelectedVehicles() {
    const selectedVehicleValues = getVehicleCheckboxes()
        .filter(checkbox => checkbox.checked)
        .map(checkbox => checkbox.closest('.vehicle-option')?.dataset.value)
        .filter(Boolean);

    const deleteHandler = isTrailerVehicleView()
        ? window.indexBridge.DeleteTrailers
        : window.indexBridge.DeleteVehicles;

    deleteHandler(selectedFilePath, selectedVehicleValues);
    setTimeout(() => retrieveVehicles(), 5000);
}

function deleteAllVehicles() {
    const allVehicleValues = Array.from(document.querySelectorAll('#vehiclesList .vehicle-option'))
        .map(option => option.dataset.value)
        .filter(Boolean);

        const confirmation = confirm('Are you sure you want to sell all vehicles?');

        if (!confirmation) {
            return;
        }

        const deleteHandler = isTrailerVehicleView()
            ? window.indexBridge.DeleteTrailers
            : window.indexBridge.DeleteVehicles;

        deleteHandler(selectedFilePath, allVehicleValues);
        setTimeout(() => retrieveVehicles(), 25000);
}

function exportSelectedVehicles() {
    const selectedVehicles = getVehicleCheckboxes()
        .filter(checkbox => checkbox.checked)
        .map(checkbox => checkbox.closest('.vehicle-option')?.dataset.value)
        .filter(Boolean);

    if (!selectedVehicles.length) {
        alert('No vehicles selected');
        return;
    }

    const exportHandler = isTrailerVehicleView()
        ? window.indexBridge.ExportTrailers
        : window.indexBridge.ExportVehicles;

    exportHandler(selectedFilePath, selectedVehicles);

    console.log('Export selected vehicle data-values:', selectedVehicles);
}

function reloadVehicleList() {
    retrieveVehicles();
}

// LP Start
if (window.location.pathname.includes('licensePlate.html')) {
    let plate = '';

    document.addEventListener('DOMContentLoaded', () => {
        const form = document.querySelector('.plate-builder');
        form.addEventListener('submit', (e) => {
            e.preventDefault();
        });

        const textarea = document.querySelector('.prvSide textarea');

        function autoResize(element) {
            element.style.height = 'auto';
            element.style.height = element.scrollHeight + 'px';
        }

        textarea.addEventListener('input', function() {
            autoResize(this);
        });

        window.preview = function() {
            const text = document.getElementById('plateText').value.toUpperCase();
            const backGround = document.getElementById('primaryColor').value;
            const textColor = document.getElementById('secondaryColor').value;
            const previewBox = document.getElementById('codePreview');
            const previewPlate = document.getElementById('platePreview');
            const backGroundReverse = backGround.split('').reverse().join('').replace('#', '');
            const textColorReverse = textColor.split('').reverse().join('').replace('#', '');
            const textSize = document.getElementById('textSize').value;
            const textPosition = document.getElementById('textPosition').value;
            if (text) {
                plate = `<color value=FF${backGroundReverse}><margin left=-15><img src=/material/ui/white.mat xscale=stretch yscale=stretch><ret><margin left=0><align hstyle=${textPosition} vstyle=center><font xscale=${textSize} yscale=${textSize}><color value=FF${textColorReverse}>${text}</align></font></margin>|uk`;

                previewBox.value = plate;
                autoResize(previewBox);

                let fontSize = '45px';
                switch (textSize) {
                    case '1':
                        fontSize = '45px';
                        break;
                    case '2':
                        fontSize = '90px';
                        break;
                    case '0.5':
                        fontSize = '20px';
                        break;
                }

                previewPlate.style.justifyContent = textPosition;
                previewPlate.style.fontSize = `${fontSize}`;
                previewPlate.style.backgroundColor = `${backGround}`;
                previewPlate.style.color = `${textColor}`;
                previewPlate.textContent = text;
            }

        };
    });


    function generateUUID() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
            var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    }

    function SaveCode() {
        if (document.getElementById('plateText').value === '') {
            return;
        }
        const plate = {}
        const plateToSave = {
            id: generateUUID(),
            plate: plate,
            fontSize: document.getElementById('textSize').value,
            fontPosition: document.getElementById('textPosition').value,
            backgroundColor: document.getElementById('primaryColor').value,
            textColor: document.getElementById('secondaryColor').value,
            text: document.getElementById('plateText').value,
            saveName: document.getElementById('plateText').value,
        };

        let plates = JSON.parse(localStorage.getItem('plates')) || [];
        let saveName = document.getElementById('plateText').value;
        let saveNumber = 1;
        let newSaveName = saveName;

        while (plates.some(item => JSON.parse(item).saveName === newSaveName)) {
            newSaveName = `${saveName} (${saveNumber})`;
            saveNumber++;
        }
        plateToSave.saveName = newSaveName;

        const plateToSaveString = JSON.stringify(plateToSave);

        if (plates.some(item => JSON.stringify(item) === plateToSaveString)) {
            alert('Plate already exists');
            return;
        } else {
            plates.push(plateToSaveString);
            localStorage.setItem('plates', JSON.stringify(plates));
            loadPlates();
        }
    }

    function DeleteCode() {
        const plateId = document.getElementById('LoadPlate').value;

        let plates = JSON.parse(localStorage.getItem('plates')) || [];

        if (!plates.some(item => JSON.parse(item).id === plateId)) {
            return
        }

        plates = plates.filter(item => JSON.parse(item).id !== plateId);
        localStorage.setItem('plates', JSON.stringify(plates));
        loadPlates()
    }

    function loadPlates(){
            const plates = JSON.parse(localStorage.getItem('plates')) || [];
            const select = document.getElementById('LoadPlate');
            select.innerHTML = '';

            const defaultOption = document.createElement('option');
            defaultOption.value = '';
            defaultOption.textContent = 'Load Plate';
            defaultOption.disabled = true;
            defaultOption.selected = true;
            select.appendChild(defaultOption);

            plates.forEach((plate, index) => {
                const parsedPlate = JSON.parse(plate);
                const option = document.createElement('option');
                option.value = parsedPlate.id;
                option.textContent = parsedPlate.saveName;
                select.appendChild(option);
            });

            select.addEventListener('change', () => {
                const plateId = select.value;
                const plate = JSON.parse(plates.find(item => JSON.parse(item).id === plateId));
                document.getElementById('plateText').value = plate.text;
                document.getElementById('primaryColor').value = plate.backgroundColor;
                document.getElementById('secondaryColor').value = plate.textColor;
                document.getElementById('textSize').value = plate.fontSize;
                document.getElementById('textPosition').value = plate.fontPosition;
                preview();
            });
    }

    document.addEventListener('DOMContentLoaded', () => {
        loadPlates();
    });

    function ResetBuilder(){
        window.location.reload();
    }
}
// LP End


document.addEventListener("DOMContentLoaded", () => {
let imported = sessionStorage.getItem("importedFullTruck");

if (imported && window.location.hash.includes("TruckImporter")) {

    try { imported = decodeURIComponent(imported); } catch (e) {}

    imported = imported
        .replace(/\r\n/g, "\n")
        .replace(/\n{2,}/g, "\n");

    const truckBox = document.getElementById("TruckData");
    
    if (truckBox) truckBox.textContent = imported; 

    sessionStorage.removeItem("importedFullTruck");

    setTimeout(() => {
         window.indexBridge.Notification('Success', 'Truck data is ready to be imported! Click \'Import Truck\' to proceed');
    }, 10);
}

    let importedFullTrailer = sessionStorage.getItem("importedFullTrailer");

    if (importedFullTrailer && window.location.hash.includes("TrailerImporter")) {

        try { importedFullTrailer = decodeURIComponent(importedFullTrailer); } catch (e) {}

        importedFullTrailer = importedFullTrailer
            .replace(/\r\n/g, "\n")
            .replace(/\n{2,}/g, "\n");

        const trailerBox = document.getElementById("TrailerData");
        
        if (trailerBox) trailerBox.textContent = importedFullTrailer;

        sessionStorage.removeItem("importedFullTrailer");
        
        setTimeout(() => {
         window.indexBridge.Notification('Success', 'Trailer data is ready to be imported! Click \'Import Trailer\' to proceed');
        }, 10);
    }
});

