document.addEventListener('DOMContentLoaded', () => {
    if (!window.location.pathname.toLowerCase().includes('trailerbuilder.html')) return;

    const trailerTypeRadios = Array.from(document.querySelectorAll('input[name="trailerType"]'));
    const trailerTypeOptions = Array.from(document.querySelectorAll('.trailer-type-option'));
    const trailerDropdowns = Array.from(document.querySelectorAll('.trailer-dropdown-select'));
    const trailerPreviewColorInput = document.getElementById('trailerPreviewColor');
    const previewRow = document.getElementById('trailerPreviewRow');
    const previewVibrance = 1.9;

    const trailerDropdownCountByType = { double: 2, 'double-htc': 3, triple: 3, 'free-triple': 3 };
    const brandColors = {
        '★ Мои .TXT прицепы': '#E78A4E',
        SCS: '#E78A4E', Schwarzmuller: '#ea6962', Krone: '#D4BE98', Kogel: '#ea6962',
        Tirsan: '#7daea3', Schmitz: '#E78A4E', Weilton: '#d8a657', Feldbinder: '#E78A4E', Kassbohrer: '#ea6962'
    };

    const CUSTOM_TRAILER_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="90" viewBox="0 0 240 90">' +
        '<rect x="18" y="14" width="198" height="52" rx="5" fill="#25292b" stroke="#E78A4E" stroke-width="2"/>' +
        '<text x="117" y="44" font-family="Segoe UI,Arial" font-size="13" font-weight="bold" fill="#D4BE98" text-anchor="middle">CUSTOM .TXT</text>' +
        '</svg>'
    );

    let trailerOptionsConfig = {}, currentDropdownOrderingType = null, previewColorUpdateTimer = null;
    const previewImageCache = new Map();

    async function loadTrailerOptions() {
        let baseJson = {};
        try {
            const res = await fetch('../json/trailers.json');
            if (!res.ok) throw new Error(`Status: ${res.status}`);
            baseJson = await res.json();
        } catch (e) {
            console.error('Unable to load trailer options from JSON:', e);
        }

        const merged = {};
        try {
            if (window.electronAPI?.ALM_ListCustomTrailers) {
                const customRes = await window.electronAPI.ALM_ListCustomTrailers();
                for (const ct of (customRes?.trailers || [])) {
                    merged[ct.name] = {
                        isCustomTxt: true,
                        imgSrc: CUSTOM_TRAILER_SVG,
                        offsetX: -85,
                        offsetY: 0,
                        permitted: ct.isDolly ? [1, 2, 3, 4, 20] : [1, 2, 3, 4, 5, 6],
                        wheelSize: 10,
                        wheels: ct.isDolly ? [{ x: 110, y: 74 }, { x: 128, y: 74 }] : [{ x: 145, y: 74 }, { x: 162, y: 74 }, { x: 179, y: 74 }]
                    };
                }
            }
        } catch (err) {
            console.warn('Could not load custom .txt trailers:', err);
        }

        trailerOptionsConfig = Object.assign(merged, baseJson);
    }

    function getOrderedTrailerOptionNames(dropdown, selectedType) {
        const names = Object.keys(trailerOptionsConfig);
        if (selectedType !== 'triple' || dropdown.id !== 'trailerSlot2') return names;

        return names.sort((a, b) => {
            const cA = trailerOptionsConfig[a] || {}, cB = trailerOptionsConfig[b] || {};
            const aLead = cA.permitted?.includes(1), bLead = cB.permitted?.includes(1);
            const aCont = cA.permitted?.includes(4), bCont = cB.permitted?.includes(4);

            if (aLead !== bLead) return aLead ? -1 : 1;
            if (aCont === bCont) return a.localeCompare(b);
            return aCont ? -1 : 1;
        });
    }

    const getTrailerBrandName = name => trailerOptionsConfig[name]?.isCustomTxt ? '★ Мои .TXT прицепы' : (name.split(' ')[0] || 'Other');
    const getTrailerOptionColor = name => /^Schwarzmuller .*Box/i.test(name) ? '#CF2E2E' : '';
    const getTrailerBrandSeparatorColor = brand => brandColors[brand] || 'var(--text-primary)';

    function createBrandSeparatorOption(brand) {
        const sep = document.createElement('option');
        Object.assign(sep, { value: '', disabled: true, textContent: brand });
        sep.dataset.brand = brand;
        sep.classList.add('trailer-brand-separator');
        Object.assign(sep.style, { fontWeight: '700', color: getTrailerBrandSeparatorColor(brand) });
        return sep;
    }

    function populateDropdownOptions(selectedType = 'double', preservedValues = []) {
        currentDropdownOrderingType = selectedType;
        trailerDropdowns.forEach((dropdown, idx) => {
            const preserveValue = preservedValues[idx] || '';
            const placeholder = dropdown.querySelector('option[disabled]');
            dropdown.innerHTML = '';
            
            if (placeholder) {
                placeholder.value = '';
                dropdown.appendChild(placeholder);
            } else {
                dropdown.appendChild(new Option('Select option', '', true, true)).disabled = true;
            }

            getOrderedTrailerOptionNames(dropdown, selectedType).forEach(optionName => {
                const brandName = getTrailerBrandName(optionName);
                if (!dropdown.lastElementChild || dropdown.lastElementChild.dataset.brand !== brandName) {
                    dropdown.appendChild(createBrandSeparatorOption(brandName));
                }
                const opt = new Option(optionName, optionName);
                opt.dataset.brand = brandName;
                const optColor = getTrailerOptionColor(optionName);
                if (optColor) opt.style.color = optColor;
                dropdown.appendChild(opt);
            });

            if (preserveValue && Array.from(dropdown.options).some(o => o.value === preserveValue)) {
                dropdown.value = preserveValue;
            }
        });
    }

    function removeBackgroundColor(src, tolerance = 20, newColor = { r: 0, g: 102, b: 255 }, vibrance = 1, maskSrc = null, isLowDetection = false) {
        return new Promise(resolve => {
            const img = new Image();
            img.crossOrigin = "Anonymous";
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                canvas.width = img.width; 
                canvas.height = img.height;
                ctx.drawImage(img, 0, 0);
                
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const data = imgData.data;
                const [bgR, bgG, bgB] = [data[0], data[1], data[2]];

                const processImageData = (maskData = null) => {
                    for (let i = 0; i < data.length; i += 4) {
                        const [r, g, b] = [data[i], data[i+1], data[i+2]];
                        
                        if (Math.sqrt((r-bgR)**2 + (g-bgG)**2 + (b-bgB)**2) < tolerance) {
                            data[i + 3] = 0;
                            continue;
                        }

                        let isPaintableArea = true;
                        if (maskData) {
                            isPaintableArea = maskData[i] > 128;
                        }

                        if (newColor && isPaintableArea) {
                            const [rN, gN, bN] = [r/255, g/255, b/255];
                            const max = Math.max(rN, gN, bN), min = Math.min(rN, gN, bN), delta = max - min;
                            let h = 0;
                            if (delta > 0) {
                                h = max === rN ? ((gN - bN) / delta) % 6 : max === gN ? (bN - rN) / delta + 2 : (rN - gN) / delta + 4;
                                h = Math.round(h * 60);
                                if (h < 0) h += 360;
                            }
                            const s = max === 0 ? 0 : delta / max;
                            const v = max;

                            let isRed = false;
                            let isBlue = false;

                            if (isLowDetection) {
                                isBlue = (h >= 280 && h <= 330) && (s >= 0.25) && (v >= 0.10);
                            } else {
                                isRed = (h >= 325 || h <= 35) && (s >= (v > 0.85 ? 0.02 : v > 0.6 ? 0.05 : 0.12)) && (v > 0.04);
                                isBlue = (h >= 175 && h <= 265) && (s >= (v > 0.85 ? 0.03 : v > 0.6 ? 0.07 : 0.15)) && (v > 0.05);
                            }

                            if (isRed || isBlue) {
                                const factor = Math.min(1, Math.max(0, v * (Number.isFinite(vibrance) ? Math.max(0, vibrance) : 1)));
                                data[i]     = Math.min(255, newColor.r * factor);
                                data[i + 1] = Math.min(255, newColor.g * factor);
                                data[i + 2] = Math.min(255, newColor.b * factor);
                            }
                        }
                    }
                    ctx.putImageData(imgData, 0, 0);
                    resolve(canvas.toDataURL('image/png'));
                };

                if (maskSrc) {
                    const maskImg = new Image();
                    maskImg.crossOrigin = "Anonymous";
                    maskImg.onload = () => {
                        const maskCanvas = document.createElement('canvas');
                        const maskCtx = maskCanvas.getContext('2d');
                        maskCanvas.width = canvas.width;
                        maskCanvas.height = canvas.height;
                        maskCtx.drawImage(maskImg, 0, 0, canvas.width, canvas.height);
                        const maskData = maskCtx.getImageData(0, 0, canvas.width, canvas.height).data;
                        processImageData(maskData);
                    };
                    maskImg.onerror = () => processImageData(null);
                    maskImg.src = maskSrc;
                } else {
                    processImageData(null);
                }
            };
            img.onerror = () => resolve(src);
            img.src = src;
        });
    }

    function hexToRgb(hex) {
        const norm = hex.replace('#', '').trim();
        return norm.length === 6 ? {
            r: parseInt(norm.slice(0, 2), 16),
            g: parseInt(norm.slice(2, 4), 16),
            b: parseInt(norm.slice(4, 6), 16)
        } : { r: 0, g: 102, b: 255 };
    }

    const getPreviewColor = () => hexToRgb(trailerPreviewColorInput?.value || '#0066ff');

    function scheduleTrailerPreviewUpdate(delayMs = 350) {
        if (previewColorUpdateTimer) window.clearTimeout(previewColorUpdateTimer);
        previewColorUpdateTimer = window.setTimeout(() => {
            previewColorUpdateTimer = null;
            updateTrailerPreview();
        }, delayMs);
    }

    function syncFullscreenPreviewState() {
        document.body.classList.toggle('is-window-fullscreen', Boolean(document.fullscreenElement) || (Math.abs(window.innerWidth - window.screen.availWidth) <= 12 && Math.abs(window.innerHeight - window.screen.availHeight) <= 12));
    }

    function applyCombinationRules() {
        const selectedType = trailerTypeRadios.find(r => r.checked)?.value || 'double';
        
        trailerDropdowns.forEach((dropdown, slotIndex) => {
            const slotNumber = slotIndex + 1;
            const previousConfig = trailerOptionsConfig[trailerDropdowns[slotIndex - 1]?.value || null];
            const priorSlotsFilled = trailerDropdowns.slice(0, slotIndex).every(d => d.selectedIndex > 0 && !d.disabled);

            if (!priorSlotsFilled) {
                dropdown.disabled = true;
                dropdown.selectedIndex = 0;
                Array.from(dropdown.options).forEach(opt => opt.style.display = opt.value === "" ? '' : 'none');
                return;
            }
            
            dropdown.disabled = false;

            Array.from(dropdown.options).forEach(opt => {
                const config = trailerOptionsConfig[opt.value];
                if (!config) return;

                if (selectedType === 'free-triple') {
                    opt.style.display = '';
                    return;
                }

                if (config.permitted?.includes(20) && selectedType !== 'double-htc') {
                    opt.style.display = 'none';
                    if (dropdown.value === opt.value) dropdown.selectedIndex = 0;
                    return;
                }

                let isAllowed = false;
                if (selectedType === 'triple') {
                    const perm = config.permitted || [];
                    const hasAll = (...arr) => arr.every(val => perm.includes(val));
                    isAllowed = slotNumber === 1 ? hasAll(1, 2, 3, 4) : slotNumber === 2 ? (hasAll(1, 2, 3, 4) || hasAll(1, 2, 5)) : (perm.includes(15) ? slotNumber === 1 : perm.includes(slotNumber) || perm.includes(1));
                } else if (selectedType === 'double-htc' && slotNumber === 1) {
                    isAllowed = config.permitted.includes(1) && config.permitted.includes(2) && config.permitted.includes(5) && !config.permitted.includes(4);
                } else {
                    isAllowed = config.permitted.includes(15) ? slotNumber === 1 : config.permitted.includes(slotNumber) || config.permitted.includes(1);
                }

                if (isAllowed && previousConfig) {
                    const currentIsDolly = config.permitted.includes(20);
                    const previousIsDolly = previousConfig.permitted.includes(20);

                    if (previousIsDolly ? false : previousConfig.permitted.includes(10) && !config.permitted.includes(10) && !currentIsDolly) {
                        isAllowed = false;
                    } else {
                        const prevReqFollow = previousConfig.permitted.includes(5);
                        if (selectedType === 'double-htc' && slotNumber === 2) isAllowed = currentIsDolly && prevReqFollow;
                        else if (prevReqFollow) isAllowed = config.permitted.includes(6) || currentIsDolly;
                        else if (currentIsDolly) isAllowed = prevReqFollow;
                        else if (previousIsDolly) isAllowed = config.permitted.includes(4);
                        else if (config.permitted.includes(5)) isAllowed = previousConfig.permitted.includes(1);
                        else if (config.permitted.includes(6)) isAllowed = false;
                        else if (config.permitted.includes(4)) isAllowed = previousConfig.permitted.includes(1);
                        else isAllowed = previousConfig.permitted.includes(4);
                    }
                }

                opt.style.display = isAllowed ? '' : 'none';
                if (!isAllowed && dropdown.value === opt.value) dropdown.selectedIndex = 0;
            });

            let currentSeparator = null, hasVisible = false;
            Array.from(dropdown.options).forEach(opt => {
                if (opt.classList.contains('trailer-brand-separator')) {
                    if (currentSeparator) currentSeparator.style.display = hasVisible ? '' : 'none';
                    currentSeparator = opt;
                    hasVisible = false;
                } else if (opt.value !== '' && opt.style.display !== 'none') {
                    hasVisible = true;
                }
            });
            if (currentSeparator) currentSeparator.style.display = hasVisible ? '' : 'none';
        });
    }

    function getVisibleTrailerOptions(dropdown) {
        return Array.from(dropdown.options).filter(option => option.value && option.style.display !== 'none');
    }

    function createRandomTrailerColor() {
        const hue = Math.random() * 360;
        const saturation = 0.7;
        const lightness = 0.52;
        const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
        const hueSegment = hue / 60;
        const secondComponent = chroma * (1 - Math.abs((hueSegment % 2) - 1));
        const [red, green, blue] = hueSegment < 1 ? [chroma, secondComponent, 0]
            : hueSegment < 2 ? [secondComponent, chroma, 0]
                : hueSegment < 3 ? [0, chroma, secondComponent]
                    : hueSegment < 4 ? [0, secondComponent, chroma]
                        : hueSegment < 5 ? [secondComponent, 0, chroma]
                            : [chroma, 0, secondComponent];
        const match = lightness - chroma / 2;
        const toHex = value => Math.round((value + match) * 255).toString(16).padStart(2, '0');
        return `#${toHex(red)}${toHex(green)}${toHex(blue)}`;
    }

    function randomizeTrailer() {
        const selectedType = trailerTypeRadios.find(r => r.checked)?.value || 'double';
        const visibleCount = trailerDropdownCountByType[selectedType] || 2;

        trailerDropdowns.forEach(dropdown => {
            dropdown.value = '';
        });

        for (let index = 0; index < visibleCount; index++) {
            applyCombinationRules();
            const options = getVisibleTrailerOptions(trailerDropdowns[index]);
            if (options.length === 0) return;

            const randomOption = options[Math.floor(Math.random() * options.length)];
            trailerDropdowns[index].value = randomOption.value;
        }

        trailerPreviewColorInput.value = createRandomTrailerColor();
        applyCombinationRules();
        updateTrailerPreview();
    }

    async function updateTrailerPreview() {
        previewRow.innerHTML = '';
        const selectedType = trailerTypeRadios.find(r => r.checked)?.value || 'double';
        const visibleCount = trailerDropdownCountByType[selectedType] || 2;
        const activeOptions = trailerDropdowns.slice(0, visibleCount).map(d => d.value).filter(v => Boolean(v));

        if (activeOptions.length === 0) {
            previewRow.innerHTML = '<span class="preview-heading">Select options below to preview</span>';
            return;
        }

        const assemblyWrapper = document.createElement('div');
        assemblyWrapper.classList.add('trailer-assembly');
        previewRow.appendChild(assemblyWrapper);

        let accumulatedOffsetX = 0;

        for (let idx = 0; idx < activeOptions.length; idx++) {
            const optionName = activeOptions[idx];
            const config = trailerOptionsConfig[optionName];
            if (!config) continue;

            const segmentDiv = document.createElement('div');
            segmentDiv.classList.add('preview-segment');
            if (idx > 0) {
                segmentDiv.style.setProperty('--offset-x', `${config.offsetX + accumulatedOffsetX}px`);
                segmentDiv.style.setProperty('--offset-y', `${config.offsetY}px`);
                segmentDiv.style.zIndex = idx;
            } else {
                segmentDiv.style.setProperty('--offset-x', '0px');
                segmentDiv.style.setProperty('--offset-y', '0px');
            }

            const wheelsContainer = document.createElement('div');
            Object.assign(wheelsContainer.style, { opacity: '0', transition: 'opacity 0.15s ease-in-out' });

            (config.wheels || []).forEach(w => {
                const wheelDiv = document.createElement('div');
                wheelDiv.classList.add('trailer-wheel');
                wheelDiv.style.setProperty('--wheel-x', w.x);
                wheelDiv.style.setProperty('--wheel-y', w.y);
                wheelDiv.style.setProperty('--custom-wheel-size', `${typeof config.wheelSize === 'number' ? config.wheelSize : 10}px`);
                wheelsContainer.appendChild(wheelDiv);
            });

            segmentDiv.appendChild(wheelsContainer);

            const img = document.createElement('img');
            Object.assign(img, { alt: '' });
            img.setAttribute('aria-label', optionName);
            Object.assign(img.style, { opacity: '0', transition: 'opacity 0.15s ease-in-out' });
            segmentDiv.appendChild(img);

            if (config.cargoImgSrc) {
                const cargoImg = document.createElement('img');
                cargoImg.src = config.cargoImgSrc;
                cargoImg.alt = '';
                cargoImg.classList.add('trailer-cargo-layer');
                Object.assign(cargoImg.style, {
                    position: 'absolute',
                    top: '0',
                    left: '0',
                    width: '100%',
                    height: '100%',
                    pointerEvents: 'none',
                    zIndex: '2'
                });
                segmentDiv.appendChild(cargoImg);
            }

            assemblyWrapper.appendChild(segmentDiv);

            const isLowDetection = config.Detection?.toLowerCase() === 'low';
            const targetColor = config.color === false ? null : getPreviewColor();
            const cacheKey = `${optionName}|${targetColor ? `${targetColor.r},${targetColor.g},${targetColor.b}` : 'no-color'}|${previewVibrance}|${config.maskSrc || 'nomask'}|${isLowDetection}`;

            const applySource = (src) => {
                const onLoad = () => requestAnimationFrame(() => img.style.opacity = wheelsContainer.style.opacity = '1');
                img.addEventListener('load', onLoad, { once: true });
                img.src = src;
                if (img.complete) onLoad();
            };

            if (previewImageCache.has(cacheKey)) {
                applySource(previewImageCache.get(cacheKey));
            } else {
                removeBackgroundColor(config.imgSrc, 20, targetColor, previewVibrance, config.maskSrc, isLowDetection).then(transparentSrc => {
                    previewImageCache.set(cacheKey, transparentSrc);
                    applySource(transparentSrc);
                });
            }

            if (typeof config.nextOffsetX === 'number') accumulatedOffsetX += config.nextOffsetX;
        }
    }

    function syncTrailerBuilderControls() {
        const selectedType = trailerTypeRadios.find(r => r.checked)?.value || 'double';
        const visibleCount = trailerDropdownCountByType[selectedType] || 2;

        if (currentDropdownOrderingType !== selectedType) {
            populateDropdownOptions(selectedType, trailerDropdowns.map(d => d.value));
        }

        trailerDropdowns.forEach((d, i) => d.classList.toggle('is-hidden', i >= visibleCount));
        trailerTypeOptions.forEach(opt => opt.classList.toggle('active', Boolean(opt.querySelector('input[type="radio"]')?.checked)));

        applyCombinationRules();
        updateTrailerPreview();
    }

    async function initializeTrailerBuilder() {
        await loadTrailerOptions();
        populateDropdownOptions();

        trailerTypeRadios.forEach(r => r.addEventListener('change', syncTrailerBuilderControls));
        trailerTypeOptions.forEach(opt => opt.addEventListener('click', () => {
            const radio = opt.querySelector('input[type="radio"]');
            if (radio) { radio.checked = true; syncTrailerBuilderControls(); }
        }));

        trailerDropdowns.forEach(d => d.addEventListener('change', () => {
            applyCombinationRules();
            updateTrailerPreview();
        }));

        document.getElementById('randomizeTrailerBtn')?.addEventListener('click', randomizeTrailer);

        document.getElementById('uploadCustomTxtInBuilderBtn')?.addEventListener('click', async () => {
            if (!window.electronAPI?.ALM_ImportCustomTrailerFiles) return;
            const res = await window.electronAPI.ALM_ImportCustomTrailerFiles();
            if (res?.success) {
                const preserved = trailerDropdowns.map(d => d.value);
                await loadTrailerOptions();
                currentDropdownOrderingType = null;
                const freeRadio = document.getElementById('FreeTriple');
                if (freeRadio && res.imported?.length) freeRadio.checked = true;
                syncTrailerBuilderControls();
                if (res.imported?.[0]?.name && !preserved[0]) {
                    trailerDropdowns[0].value = res.imported[0].name;
                    applyCombinationRules();
                    updateTrailerPreview();
                }
            }
        });

        if (trailerPreviewColorInput) {
            trailerPreviewColorInput.addEventListener('input', () => scheduleTrailerPreviewUpdate(350));
            trailerPreviewColorInput.addEventListener('change', () => scheduleTrailerPreviewUpdate(0));
        }

        window.addEventListener('resize', syncFullscreenPreviewState);
        document.addEventListener('fullscreenchange', syncFullscreenPreviewState);

        syncFullscreenPreviewState();
        syncTrailerBuilderControls();
    }

    initializeTrailerBuilder();
});