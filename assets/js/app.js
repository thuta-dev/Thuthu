"use strict";

const DEFAULT_SPLIT_COUNT = 10;
const MAX_SPLIT_COUNT = 200;

let imageFiles = [];
let generatedFiles = [];

const fileInput = document.getElementById("file-input");
const imageList = document.getElementById("image-list");
const emptyState = document.getElementById("empty-state");
const splitCountInput = document.getElementById("split-count");
const loadingOverlay = document.getElementById("loading-overlay");
const loadingProgress = document.getElementById("loading-progress");
const resultsSection = document.getElementById("results-section");
const resultsContainer = document.getElementById("results-container");
const clearBtn = document.getElementById("clear-btn");
const messageBox = document.getElementById("message-box");
const messageText = document.getElementById("message-text");
const downloadZipBtn = document.getElementById("download-zip-btn");

initializeSortable();
bindEvents();
exposeActions();

function initializeSortable() {
    new Sortable(imageList, {
        animation: 200,
        handle: ".drag-handle",
        ghostClass: "sortable-ghost",
        onEnd(evt) {
            const movedItem = imageFiles.splice(evt.oldIndex, 1)[0];
            imageFiles.splice(evt.newIndex, 0, movedItem);
            updateListUI();
        }
    });
}

function bindEvents() {
    fileInput.addEventListener("change", handleFileUpload);
    splitCountInput.addEventListener("change", () => {
        splitCountInput.value = sanitizeSplitCount(splitCountInput.value);
    });
}

function exposeActions() {
    window.changeSplitCount = changeSplitCount;
    window.clearAll = clearAll;
    window.closeMessage = closeMessage;
    window.combineImages = combineImages;
    window.deleteImage = deleteImage;
    window.downloadAllZip = downloadAllZip;
}

function showMessage(message) {
    messageText.innerText = message;
    messageBox.classList.replace("hidden", "flex");
}

function closeMessage() {
    messageBox.classList.replace("flex", "hidden");
}

function handleFileUpload(event) {
    const files = Array.from(event.target.files);
    if (files.length === 0) {
        return;
    }

    files.sort((a, b) => a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base"
    }));

    files.forEach((file) => {
        imageFiles.push({
            id: generateId(),
            file,
            url: URL.createObjectURL(file),
            name: file.name
        });
    });

    fileInput.value = "";
    hideResults();
    updateListUI();
}

function generateId() {
    if (window.crypto?.randomUUID) {
        return window.crypto.randomUUID();
    }

    return `img-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function deleteImage(id) {
    const index = imageFiles.findIndex((img) => img.id === id);
    if (index === -1) {
        return;
    }

    URL.revokeObjectURL(imageFiles[index].url);
    imageFiles.splice(index, 1);
    hideResults();
    updateListUI();
}

function clearAll() {
    imageFiles.forEach((img) => URL.revokeObjectURL(img.url));
    imageFiles = [];
    cleanupGeneratedFiles();
    hideResults();
    updateListUI();
}

function cleanupGeneratedFiles() {
    generatedFiles.forEach((file) => URL.revokeObjectURL(file.url));
    generatedFiles = [];
    resultsContainer.innerHTML = "";
}

function hideResults() {
    resultsSection.classList.add("hidden");
}

function changeSplitCount(delta) {
    const nextValue = Number.parseInt(splitCountInput.value, 10) + delta;
    splitCountInput.value = sanitizeSplitCount(nextValue);
}

function sanitizeSplitCount(value) {
    const parsed = Number.parseInt(value, 10);

    if (Number.isNaN(parsed) || parsed < 1) {
        return 1;
    }

    return Math.min(parsed, MAX_SPLIT_COUNT);
}

function updateListUI() {
    if (imageFiles.length === 0) {
        imageList.innerHTML = "";
        imageList.appendChild(emptyState);
        clearBtn.classList.add("hidden");
        return;
    }

    clearBtn.classList.remove("hidden");
    imageList.innerHTML = "";

    imageFiles.forEach((img, index) => {
        const li = document.createElement("li");
        li.className = "brutal-card p-2 flex items-center gap-3 bg-white";
        li.innerHTML = `
            <div class="drag-handle p-2 bg-gray-100 brutal-border rounded hover:bg-[#fef08a] transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="8" x2="20" y2="8"/><line x1="4" y1="16" x2="20" y2="16"/></svg>
            </div>
            <div class="w-12 h-12 brutal-border rounded overflow-hidden shrink-0 bg-gray-200">
                <img src="${img.url}" class="w-full h-full object-cover" loading="lazy">
            </div>
            <div class="flex-1 min-w-0">
                <p class="font-bold text-sm truncate">${img.name}</p>
                <p class="text-xs text-gray-500">#${index + 1}</p>
            </div>
            <button onclick="deleteImage('${img.id}')" class="p-2 brutal-border bg-red-400 text-white rounded brutal-shadow hover:bg-red-500 active:translate-y-1 active:translate-x-1 active:shadow-none transition-all">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
            </button>
        `;
        imageList.appendChild(li);
    });
}

async function combineImages() {
    if (imageFiles.length === 0) {
        showMessage("Please upload images first.");
        return;
    }

    cleanupGeneratedFiles();
    hideResults();

    loadingOverlay.classList.replace("hidden", "flex");
    loadingProgress.innerText = "Initializing...";

    try {
        const splitSize = sanitizeSplitCount(splitCountInput.value) || DEFAULT_SPLIT_COUNT;
        splitCountInput.value = splitSize;
        const chunks = [];

        for (let i = 0; i < imageFiles.length; i += splitSize) {
            chunks.push(imageFiles.slice(i, i + splitSize));
        }

        for (let i = 0; i < chunks.length; i += 1) {
            loadingProgress.innerText = `Merging Part ${i + 1} of ${chunks.length}...`;

            const blob = await createWebtoonStrip(chunks[i]);
            const filename = `web-${i + 1}.jpg`;
            const url = URL.createObjectURL(blob);

            generatedFiles.push({ filename, blob, url });
            resultsContainer.appendChild(createResultCard(filename, url));
        }

        resultsSection.classList.remove("hidden");
        setTimeout(() => {
            resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 100);
    } catch (error) {
        console.error(error);
        showMessage("An error occurred. Images might be too large for device memory.");
    } finally {
        loadingOverlay.classList.replace("flex", "hidden");
    }
}

function createResultCard(filename, url) {
    const card = document.createElement("div");
    card.className = "brutal-card p-4 bg-white flex flex-col gap-3";
    card.innerHTML = `
        <div class="flex justify-between items-center">
            <h3 class="font-black text-xl bg-gray-100 px-3 py-1 rounded brutal-border">${filename}</h3>
            <a href="${url}" download="${filename}" class="brutal-btn bg-[#67e8f9] px-4 py-2 rounded-lg font-bold flex items-center gap-2 text-sm">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                Save
            </a>
        </div>
        <div class="w-full h-48 overflow-y-auto brutal-border bg-gray-200 rounded relative">
            <div class="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded-full backdrop-blur-sm pointer-events-none">Scroll to preview</div>
            <img src="${url}" class="w-full h-auto object-cover" loading="lazy">
        </div>
    `;
    return card;
}

async function downloadAllZip() {
    if (generatedFiles.length === 0) {
        return;
    }

    const originalText = downloadZipBtn.innerHTML;
    downloadZipBtn.innerHTML = "Zipping... Please wait";
    downloadZipBtn.classList.add("opacity-75", "pointer-events-none");

    try {
        const zip = new JSZip();
        generatedFiles.forEach((file) => {
            zip.file(file.filename, file.blob);
        });

        const zipBlob = await zip.generateAsync({ type: "blob" });
        const downloadLink = document.createElement("a");
        downloadLink.href = URL.createObjectURL(zipBlob);
        downloadLink.download = "ThuThu_Webtoon_All.zip";
        downloadLink.click();

        setTimeout(() => URL.revokeObjectURL(downloadLink.href), 5000);
    } catch (error) {
        console.error(error);
        showMessage("Failed to create ZIP.");
    } finally {
        downloadZipBtn.innerHTML = originalText;
        downloadZipBtn.classList.remove("opacity-75", "pointer-events-none");
    }
}

async function createWebtoonStrip(chunk) {
    const loadedImages = await Promise.all(chunk.map(loadImage));
    const targetWidth = loadedImages[0].width;
    let totalHeight = 0;

    const dimensions = loadedImages.map((img) => {
        const scaleRatio = targetWidth / img.width;
        const scaledHeight = Math.round(img.height * scaleRatio);
        totalHeight += scaledHeight;
        return { img, width: targetWidth, height: scaledHeight };
    });

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = totalHeight;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let currentY = 0;
    dimensions.forEach(({ img, width, height }) => {
        ctx.drawImage(img, 0, currentY, width, height);
        currentY += height;
    });

    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) {
                resolve(blob);
                return;
            }

            reject(new Error("Canvas to Blob failed"));
        }, "image/jpeg", 0.9);
    });
}

function loadImage(imgData) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = imgData.url;
    });
}
