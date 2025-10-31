const defaultConfigPath = "config/game-data.json";

const elements = {
    gameTitle: document.getElementById("gameTitle"),
    leftImage: document.getElementById("leftImage"),
    rightImage: document.getElementById("rightImage"),
    leftOverlay: document.getElementById("leftOverlay"),
    rightOverlay: document.getElementById("rightOverlay"),
    score: document.getElementById("score"),
    total: document.getElementById("totalDifferences"),
    levelIndicator: document.getElementById("levelIndicator"),
    message: document.getElementById("message"),
    timer: document.getElementById("timer"),
    settingsToggle: document.getElementById("settingsToggle"),
    settingsPanel: document.getElementById("settingsPanel"),
    closeSettings: document.getElementById("closeSettings"),
    settingsForm: document.getElementById("settingsForm"),
    settingsTitle: document.getElementById("settingsTitle"),
    settingsImage1: document.getElementById("settingsImage1"),
    settingsImage2: document.getElementById("settingsImage2"),
    settingsWidth: document.getElementById("settingsImageWidth"),
    settingsHeight: document.getElementById("settingsImageHeight"),
    differencesList: document.getElementById("differencesList"),
    addDifference: document.getElementById("addDifference"),
    importConfig: document.getElementById("importConfig"),
    exportConfig: document.getElementById("exportConfig"),
    summaryPanel: document.getElementById("summaryPanel"),
    summaryTitle: document.getElementById("summaryTitle"),
    summaryDescription: document.getElementById("summaryDescription"),
    summaryList: document.getElementById("summaryList"),
    summaryTotal: document.getElementById("summaryTotal"),
    restartButton: document.getElementById("restartButton"),
};

const state = {
    config: null,
    levels: [],
    currentLevelIndex: 0,
    found: new Set(),
    startTime: null,
    timerInterval: null,
    referenceSize: { width: 0, height: 0 },
    audioCtx: null,
    draftLevel: null,
    levelResults: [],
    currentStats: { misses: 0 },
};

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}

function init() {
    wireSettingsUI();
    wireSummaryUI();
    loadConfig(defaultConfigPath);
    attachOverlayListeners();
    window.addEventListener("resize", debounce(renderMarkers, 150));
}

async function loadConfig(path) {
    try {
        setMessage("Loading game data…");
        const response = await fetch(path);
        if (!response.ok) {
            throw new Error(`Unable to load configuration (${response.status})`);
        }
        const data = await response.json();
        applyConfig(data);
    } catch (error) {
        console.error(error);
        setMessage(error.message || "Failed to load configuration.", "error");
    }
}

function applyConfig(rawConfig) {
    const config = normalizeConfig(rawConfig);
    state.config = config;
    state.levels = config.levels.slice();
    state.levelResults = [];
    state.currentLevelIndex = 0;
    state.found.clear();
    state.referenceSize = { width: 0, height: 0 };
    state.draftLevel = null;
    state.currentStats = { misses: 0 };
    stopTimer();
    updateTimerDisplay(0);
    updateScore();
    hideSummary();

    if (state.levels.length === 0) {
        setMessage("No levels available in the configuration.", "error");
        return;
    }

    setMessage("Find all differences!");
    loadLevel(0);
}

function normalizeConfig(config) {
    if (!config || typeof config !== "object") {
        throw new Error("Configuration file is empty or malformed.");
    }

    const baseTitle = typeof config.gameTitle === "string" && config.gameTitle.trim()
        ? config.gameTitle.trim()
        : "Spot the Difference";
    const summaryTitle = typeof config.summaryTitle === "string" && config.summaryTitle.trim()
        ? config.summaryTitle.trim()
        : `${baseTitle} Summary`;
    const summaryDescription = typeof config.summaryDescription === "string" && config.summaryDescription.trim()
        ? config.summaryDescription.trim()
        : "Here is your performance across every level.";

    let rawLevels;
    if (Array.isArray(config.levels) && config.levels.length > 0) {
        rawLevels = config.levels;
    } else {
        rawLevels = [{
            id: config.id,
            title: config.levelTitle ?? config.gameTitle,
            images: config.images,
            imageSize: config.imageSize,
            differences: config.differences,
        }];
    }

    const normalizedLevels = rawLevels.map((level, index) => validateLevelConfig(level, index));

    return {
        gameTitle: baseTitle,
        summaryTitle,
        summaryDescription,
        levels: normalizedLevels,
    };
}

function validateLevelConfig(level, index) {
    if (!level || typeof level !== "object") {
        throw new Error(`Level ${index + 1} is malformed.`);
    }

    const id = typeof level.id === "string" && level.id.trim()
        ? level.id.trim()
        : `level-${index + 1}`;

    const titleSource = level.title ?? level.levelTitle ?? level.gameTitle;
    const title = typeof titleSource === "string" && titleSource.trim()
        ? titleSource.trim()
        : `Level ${index + 1}`;

    if (!level.images || typeof level.images !== "object" || !level.images.image1 || !level.images.image2) {
        throw new Error(`Level "${title}" is missing image paths.`);
    }

    if (!Array.isArray(level.differences) || level.differences.length === 0) {
        throw new Error(`Level "${title}" must include at least one difference.`);
    }

    const cleanDifferences = level.differences.map((diff, diffIndex) => {
        if (!diff || typeof diff !== "object") {
            throw new Error(`Difference ${diffIndex + 1} in "${title}" is invalid.`);
        }
        const requiredKeys = ["x", "y", "width", "height"];
        for (const key of requiredKeys) {
            if (typeof diff[key] !== "number" || Number.isNaN(diff[key])) {
                throw new Error(`Difference ${diffIndex + 1} in "${title}" has an invalid "${key}".`);
            }
        }
        return {
            id: typeof diff.id === "string" && diff.id.trim() ? diff.id.trim() : `${id}-diff-${diffIndex + 1}`,
            x: diff.x,
            y: diff.y,
            width: diff.width,
            height: diff.height,
        };
    });

    let imageSize = null;
    if (level.imageSize && typeof level.imageSize === "object") {
        const { width, height } = level.imageSize;
        if (typeof width === "number" && !Number.isNaN(width) && typeof height === "number" && !Number.isNaN(height)) {
            imageSize = { width, height };
        }
    }

    return {
        id,
        title,
        images: {
            image1: level.images.image1,
            image2: level.images.image2,
        },
        imageSize,
        differences: cleanDifferences,
    };
}

function loadLevel(index) {
    const level = state.levels[index];
    if (!level) {
        showSummary();
        return;
    }

    state.currentLevelIndex = index;
    state.found.clear();
    state.referenceSize = { width: 0, height: 0 };
    state.currentStats = { misses: 0 };
    stopTimer();
    updateTimerDisplay(0);
    updateScore();
    updateLevelIndicator();
    hideSummary();
    renderMarkers();

    const levelLabel = `Level ${index + 1}: ${level.title}`;
    elements.gameTitle.textContent = `${state.config.gameTitle} - ${level.title}`;
    setMessage(`${levelLabel}. Find all differences!`);

    elements.leftImage.src = level.images.image1;
    elements.rightImage.src = level.images.image2;

    Promise.all([
        loadImage(elements.leftImage),
        loadImage(elements.rightImage),
    ]).then(([leftDimensions]) => {
        const referenceWidth = level.imageSize?.width || leftDimensions.naturalWidth;
        const referenceHeight = level.imageSize?.height || leftDimensions.naturalHeight;
        state.referenceSize = { width: referenceWidth, height: referenceHeight };
        renderMarkers();
        startTimer();
    }).catch((error) => {
        console.error(error);
        setMessage("One or more images failed to load.", "error");
    });
}

function getCurrentLevel() {
    return state.levels[state.currentLevelIndex] || null;
}

function updateLevelIndicator() {
    if (!elements.levelIndicator) {
        return;
    }
    const total = state.levels.length;
    if (!total) {
        elements.levelIndicator.textContent = "-";
        return;
    }
    const current = Math.min(state.currentLevelIndex + 1, total);
    elements.levelIndicator.textContent = `${current}/${total}`;
}

function hideSummary() {
    if (!elements.summaryPanel) {
        return;
    }
    elements.summaryPanel.classList.add("hidden");
}

function showSummary() {
    stopTimer();
    if (!elements.summaryPanel) {
        return;
    }

    elements.summaryTitle.textContent = state.config.summaryTitle;
    elements.summaryDescription.textContent = state.config.summaryDescription;

    const list = elements.summaryList;
    list.innerHTML = "";
    let totalTime = 0;
    let totalMisses = 0;

    if (state.levelResults.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.textContent = "No levels completed yet.";
        list.appendChild(emptyItem);
    } else {
        state.levelResults.forEach((result, index) => {
            totalTime += result.timeMs;
            totalMisses += result.misses;

            const item = document.createElement("li");
            const row = document.createElement("div");
            row.className = "summary-level";

            const title = document.createElement("span");
            title.className = "summary-level-title";
            title.textContent = `${index + 1}. ${result.title}`;

            const time = document.createElement("span");
            time.className = "summary-level-time";
            time.textContent = formatElapsed(result.timeMs);

            const misses = document.createElement("span");
            misses.className = "summary-level-misses";
            const missLabel = result.misses === 1 ? "miss" : "misses";
            misses.textContent = `${result.misses} ${missLabel}`;

            row.append(title, time, misses);
            item.appendChild(row);
            list.appendChild(item);
        });
    }

    const totalTimeLabel = formatElapsed(totalTime);
    const totalMissLabel = totalMisses === 1 ? "miss" : "misses";
    elements.summaryTotal.textContent = `Total time: ${totalTimeLabel} | ${totalMisses} ${totalMissLabel}`;
    elements.summaryPanel.classList.remove("hidden");
    setMessage("You completed every level!", "success");
}

function loadImage(imageElement) {
    return new Promise((resolve, reject) => {
        if (imageElement.complete && imageElement.naturalWidth) {
            resolve({
                naturalWidth: imageElement.naturalWidth,
                naturalHeight: imageElement.naturalHeight,
            });
            return;
        }
        const onLoad = () => {
            cleanup();
            resolve({
                naturalWidth: imageElement.naturalWidth,
                naturalHeight: imageElement.naturalHeight,
            });
        };
        const onError = () => {
            cleanup();
            reject(new Error(`Failed to load image: ${imageElement.src}`));
        };
        const cleanup = () => {
            imageElement.removeEventListener("load", onLoad);
            imageElement.removeEventListener("error", onError);
        };
        imageElement.addEventListener("load", onLoad, { once: true });
        imageElement.addEventListener("error", onError, { once: true });
    });
}

function attachOverlayListeners() {
    elements.leftOverlay.addEventListener("click", (event) => handleGuess(event, elements.leftOverlay));
    elements.rightOverlay.addEventListener("click", (event) => handleGuess(event, elements.rightOverlay));
}

function handleGuess(event, overlay) {
    const level = getCurrentLevel();
    if (!level) {
        return;
    }
    const { width, height } = state.referenceSize;
    if (!width || !height) {
        return;
    }

    const rect = overlay.getBoundingClientRect();
    const relativeX = (event.clientX - rect.left) * (width / rect.width);
    const relativeY = (event.clientY - rect.top) * (height / rect.height);

    const hitIndex = level.differences.findIndex((diff, index) => {
        if (state.found.has(index)) {
            return false;
        }
        return relativeX >= diff.x && relativeX <= diff.x + diff.width &&
               relativeY >= diff.y && relativeY <= diff.y + diff.height;
    });

    if (hitIndex === -1) {
        flashMiss(overlay, event.clientX - rect.left, event.clientY - rect.top);
        setMessage("Keep looking…");
        return;
    }

    state.found.add(hitIndex);
    renderMarkers();
    updateScore();
    playChime();

    if (state.found.size === level.differences.length) {
        stopTimer();
        const elapsed = Date.now() - state.startTime;
        const timeText = formatElapsed(elapsed);
        state.levelResults[state.currentLevelIndex] = {
            id: level.id,
            title: level.title,
            timeMs: elapsed,
            misses: state.currentStats.misses,
        };

        if (state.currentLevelIndex === state.levels.length - 1) {
            setMessage(`Level complete! Time: ${timeText}`, "success");
            showSummary();
        } else {
            const nextLevelIndex = state.currentLevelIndex + 1;
            setMessage(`Level complete! Time: ${timeText}. Preparing next level…`, "success");
            setTimeout(() => loadLevel(nextLevelIndex), 1500);
        }
    } else {
        setMessage(`Great spot! ${state.found.size} of ${level.differences.length} found.`);
    }
}

function renderMarkers() {
    [elements.leftOverlay, elements.rightOverlay].forEach((overlay) => {
        overlay.querySelectorAll(".difference-marker").forEach((marker) => marker.remove());
    });

    const level = getCurrentLevel();
    if (!level) {
        return;
    }

    const { width, height } = state.referenceSize;
    if (!width || !height) {
        return;
    }

    state.found.forEach((index) => {
        const diff = level.differences[index];
        if (!diff) {
            return;
        }
        [elements.leftOverlay, elements.rightOverlay].forEach((overlay) => {
            const rect = overlay.getBoundingClientRect();
            const scaleX = rect.width / width;
            const scaleY = rect.height / height;
            const marker = document.createElement("div");
            marker.className = "difference-marker";
            marker.style.width = `${diff.width * scaleX}px`;
            marker.style.height = `${diff.height * scaleY}px`;
            marker.style.left = `${diff.x * scaleX}px`;
            marker.style.top = `${diff.y * scaleY}px`;
            overlay.appendChild(marker);
        });
    });
}

function updateScore() {
    elements.score.textContent = state.found.size.toString();
    const level = getCurrentLevel();
    if (level) {
        elements.total.textContent = level.differences.length.toString();
    } else {
        elements.total.textContent = "0";
    }
}

function setMessage(text, type) {
    const messageEl = elements.message;
    messageEl.textContent = text;
    messageEl.classList.toggle("success", type === "success");
    messageEl.classList.toggle("error", type === "error");
}

function startTimer() {
    state.startTime = Date.now();
    if (state.timerInterval) {
        clearInterval(state.timerInterval);
    }
    state.timerInterval = setInterval(() => {
        const elapsed = Date.now() - state.startTime;
        updateTimerDisplay(elapsed);
    }, 1000);
    updateTimerDisplay(0);
}

function stopTimer() {
    if (state.timerInterval) {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
    }
}

function updateTimerDisplay(elapsed) {
    elements.timer.textContent = formatElapsed(elapsed);
}

function formatElapsed(ms) {
    const secondsTotal = Math.floor(ms / 1000);
    const minutes = String(Math.floor(secondsTotal / 60)).padStart(2, "0");
    const seconds = String(secondsTotal % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
}

function flashMiss(overlay, x, y) {
    const indicator = document.createElement("div");
    indicator.className = "miss-indicator";
    indicator.style.left = `${x - 11}px`;
    indicator.style.top = `${y - 11}px`;
    overlay.appendChild(indicator);
    setTimeout(() => indicator.remove(), 450);
    if (state.currentStats) {
        state.currentStats.misses += 1;
    }
}

function playChime() {
    try {
        if (!state.audioCtx) {
            state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (state.audioCtx.state === "suspended") {
            state.audioCtx.resume().catch(() => {});
        }
        const now = state.audioCtx.currentTime;
        const osc = state.audioCtx.createOscillator();
        const gain = state.audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(660, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.00001, now + 0.4);
        osc.connect(gain);
        gain.connect(state.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.45);
    } catch (error) {
        console.warn("Unable to play chime", error);
    }
}

function wireSettingsUI() {
    elements.settingsToggle.addEventListener("click", () => toggleSettings(true));
    elements.closeSettings.addEventListener("click", () => toggleSettings(false));
    elements.settingsPanel.addEventListener("click", (event) => {
        if (event.target === elements.settingsPanel) {
            toggleSettings(false);
        }
    });
    elements.addDifference.addEventListener("click", () => {
        if (!state.draftLevel) {
            return;
        }
        const nextIndex = (state.draftLevel.differences?.length || 0) + 1;
        const defaultBox = {
            id: `${state.draftLevel.id || "diff"}-${nextIndex}`,
            x: 10,
            y: 10,
            width: 50,
            height: 50,
        };
        state.draftLevel.differences.push(defaultBox);
        renderDifferenceEditor(state.draftLevel.differences);
    });
    elements.settingsForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!state.draftLevel) {
            return;
        }
        const updatedLevel = collectSettingsForm();
        if (!updatedLevel) {
            return;
        }
        toggleSettings(false);
        state.levels[state.currentLevelIndex] = updatedLevel;
        if (state.config?.levels) {
            state.config.levels[state.currentLevelIndex] = updatedLevel;
        }
        // Drop any recorded results for this and later levels so the summary reflects the new layout.
        state.levelResults = state.levelResults.slice(0, state.currentLevelIndex);
        loadLevel(state.currentLevelIndex);
    });
    elements.importConfig.addEventListener("change", handleConfigImport);
    elements.exportConfig.addEventListener("click", handleConfigExport);
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !elements.settingsPanel.classList.contains("hidden")) {
            toggleSettings(false);
        }
    });
}

function wireSummaryUI() {
    if (!elements.restartButton) {
        return;
    }
    elements.restartButton.addEventListener("click", () => {
        if (!state.config) {
            return;
        }
        state.levelResults = [];
        loadLevel(0);
    });
}

function toggleSettings(shouldOpen) {
    elements.settingsPanel.classList.toggle("hidden", !shouldOpen);
    elements.settingsPanel.setAttribute("aria-hidden", shouldOpen ? "false" : "true");
    if (shouldOpen) {
        const level = getCurrentLevel();
        if (level) {
            state.draftLevel = cloneLevel(level);
            populateSettingsForm(state.draftLevel);
        }
    } else {
        state.draftLevel = null;
    }
}

function populateSettingsForm(level) {
    if (!level) {
        return;
    }
    elements.settingsTitle.value = level.title;
    elements.settingsImage1.value = level.images.image1;
    elements.settingsImage2.value = level.images.image2;
    if (level.imageSize) {
        elements.settingsWidth.value = level.imageSize.width;
        elements.settingsHeight.value = level.imageSize.height;
    } else {
        elements.settingsWidth.value = state.referenceSize.width || "";
        elements.settingsHeight.value = state.referenceSize.height || "";
    }
    renderDifferenceEditor(level.differences);
}

function renderDifferenceEditor(differences) {
    elements.differencesList.innerHTML = "";
    differences.forEach((diff, index) => {
        const row = document.createElement("div");
        row.className = "difference-row";
        row.dataset.index = index.toString();

        ["x", "y", "width", "height"].forEach((field) => {
            const label = document.createElement("label");
            label.textContent = field.toUpperCase();
            const input = document.createElement("input");
            input.type = "number";
            input.required = true;
            input.step = "1";
            input.min = "0";
            input.value = Number(diff[field]).toString();
            input.dataset.field = field;
            label.appendChild(input);
            row.appendChild(label);
        });

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "remove-diff";
        removeButton.textContent = "Remove";
        removeButton.addEventListener("click", () => {
            if (!state.draftLevel) {
                return;
            }
            state.draftLevel.differences.splice(index, 1);
            renderDifferenceEditor(state.draftLevel.differences);
        });
        row.appendChild(removeButton);
        elements.differencesList.appendChild(row);
    });
}

function collectSettingsForm() {
    try {
        const width = Number(elements.settingsWidth.value);
        const height = Number(elements.settingsHeight.value);
        if (!width || !height) {
            throw new Error("Image width and height must be provided.");
        }
        if (width <= 0 || height <= 0) {
            throw new Error("Image width and height must be positive numbers.");
        }
        const image1 = elements.settingsImage1.value.trim();
        const image2 = elements.settingsImage2.value.trim();
        if (!image1 || !image2) {
            throw new Error("Both image paths are required.");
        }
        const differences = Array.from(elements.differencesList.querySelectorAll(".difference-row")).map((row, index) => {
            const values = {};
            row.querySelectorAll("input").forEach((input) => {
                values[input.dataset.field] = Number(input.value);
            });
            const keys = ["x", "y", "width", "height"];
            keys.forEach((key) => {
                if (!Number.isFinite(values[key])) {
                    throw new Error(`Difference ${index + 1} has an invalid ${key}.`);
                }
            });
            return {
                id: state.draftLevel?.differences[index]?.id || `diff-${index + 1}`,
                x: values.x,
                y: values.y,
                width: values.width,
                height: values.height,
            };
        });
        if (differences.length === 0) {
            throw new Error("Add at least one difference before applying changes.");
        }
        return {
            id: state.draftLevel?.id || `level-${state.currentLevelIndex + 1}`,
            title: elements.settingsTitle.value.trim() || `Level ${state.currentLevelIndex + 1}`,
            images: {
                image1,
                image2,
            },
            imageSize: { width, height },
            differences,
        };
    } catch (error) {
        setMessage(error.message || "Settings are invalid.", "error");
        return null;
    }
}

function handleConfigImport(event) {
    const file = event.target.files?.[0];
    if (!file) {
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const data = JSON.parse(reader.result);
            toggleSettings(false);
            applyConfig(data);
            const levelCount = state.levels.length;
            const levelLabel = levelCount === 1 ? "level" : "levels";
            setMessage(`Loaded configuration from ${file.name} (${levelCount} ${levelLabel}).`);
        } catch (error) {
            setMessage("Selected file is not valid JSON.", "error");
        }
        elements.importConfig.value = "";
    };
    reader.readAsText(file);
}

function handleConfigExport() {
    if (!state.config) {
        return;
    }
    const payload = {
        gameTitle: state.config.gameTitle,
        summaryTitle: state.config.summaryTitle,
        summaryDescription: state.config.summaryDescription,
        levels: state.levels,
    };
    const data = JSON.stringify(payload, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    const safeTitle = state.config.gameTitle.replace(/\s+/g, "-").toLowerCase() || "spot-the-difference";
    anchor.download = `${safeTitle}-config.json`;
    anchor.click();
    URL.revokeObjectURL(url);
}

function cloneLevel(level) {
    return JSON.parse(JSON.stringify(level));
}

function debounce(fn, delay) {
    let timeoutId;
    return function debounced(...args) {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }
        timeoutId = setTimeout(() => fn.apply(this, args), delay);
    };
}
