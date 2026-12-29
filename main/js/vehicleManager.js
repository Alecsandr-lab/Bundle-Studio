function isTrailerViewEnabled() {
    const toggle = document.getElementById("ToggleTrailerView");
    if (toggle && toggle.dataset.ready === "true") {
        return toggle.checked;
    }

    return localStorage.getItem("ToggleTrailerView") === "true";
}

function syncTrailerViewToggle() {
    const toggle = document.getElementById("ToggleTrailerView");
    if (!toggle) {
        return;
    }

    toggle.checked = localStorage.getItem("ToggleTrailerView") === "true";
    toggle.dataset.ready = "true";
}

function toggleTrailerView() {
    const enabled = isTrailerViewEnabled();
    localStorage.setItem("ToggleTrailerView", String(enabled));
    const toggle = document.getElementById("ToggleTrailerView");
    if (toggle) {
        toggle.dataset.ready = "true";
    }
    retrieveVehicles();
}

function getVehicleDisplayLabel(vehicle, trailerMode) {
    if (trailerMode) {
        const brand = vehicle.brand || "unknown";
        const configuration = vehicle.configuration || "unknown configuration";
        return `#${vehicle.trailerNumber} - ${brand} - ${configuration}`;
    }

    const brand = vehicle.brand || "unknown";
    const formattedOdometer = vehicle.Odometer ? parseFloat(vehicle.Odometer).toLocaleString() : "unknown";
    return `#${vehicle.truckNumber} - ${brand} - ${formattedOdometer} km`;
}

function retrieveVehicles() {
    const filePath = selectedFilePath;

    if (!filePath) {
        console.warn("No save file selected for vehicle retrieval");
        return;
    }

    syncTrailerViewToggle();

    const trailerMode = isTrailerViewEnabled();
    const vehicleLoader = trailerMode ? window.electronAPI.LogTrailers : window.electronAPI.LogTrucks;

    if (typeof vehicleLoader !== "function") {
        console.warn("No vehicle loader available for the current view");
        return;
    }

    vehicleLoader(filePath)
        .then((vehicles) => {
            console.log("Retrieved vehicles:", vehicles);

            const vehiclesList = document.getElementById("vehiclesList");
            if (!vehiclesList) {
                return;
            }

            vehiclesList.innerHTML = vehicles.map((vehicle) => {
                const value = trailerMode ? vehicle.trailerNameless : vehicle.truckNameless;
                const label = getVehicleDisplayLabel(vehicle, trailerMode);

                return `<label class="vehicle-option" data-value="${value}"><input type="checkbox" name="vehicle" value="${value}"><span>${label}</span></label>`;
            }).join("");
        })
        .catch((error) => {
            console.error("Error retrieving vehicles:", error);
        });
}

document.addEventListener("DOMContentLoaded", () => {
    syncTrailerViewToggle();
});