// ------- DOM ELEMENTS -------
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");

const previewSection = document.getElementById("previewSection");
const thumbs = document.getElementById("thumbs");

const toolbar = document.getElementById("toolbar");
const splitBtn = document.getElementById("splitBtn");

// Backend file tracking
let uploadedFileId = null;
let totalPages = 0;


// ----------- BASIC HELPERS -----------
function showToolbar() {
    toolbar.classList.remove("hidden");
}

function hideToolbar() {
    toolbar.classList.add("hidden");
}

function showPreview() {
    previewSection.classList.remove("hidden");
}


// ----------- DRAG & DROP -----------
dropzone.onclick = () => fileInput.click();

dropzone.ondragover = (e) => {
    e.preventDefault();
    dropzone.classList.add("hover");
};

dropzone.ondragleave = () => dropzone.classList.remove("hover");

dropzone.ondrop = (e) => {
    e.preventDefault();
    dropzone.classList.remove("hover");
    handleFile(e.dataTransfer.files[0]);
};

browseBtn.onclick = () => fileInput.click();

fileInput.onchange = () => handleFile(fileInput.files[0]);



// ----------- MAIN FILE HANDLER -----------
async function handleFile(file) {

    if (!file || !file.type.includes("pdf")) {
        alert("Please select a PDF file!");
        return;
    }

    // Upload to backend
    const fd = new FormData();
    fd.append("pdf", file);

    const uploadRes = await fetch("/upload", {
        method: "POST",
        body: fd
    });

    const info = await uploadRes.json();

    uploadedFileId = info.fileId;
    totalPages = info.pages;

    // Show UI
    showPreview();
    showToolbar();

    // Generate thumbnails
    await renderThumbnails(file);
}



// ----------- RENDER THUMBNAILS (pdf.js) -----------
async function renderThumbnails(file) {

    thumbs.innerHTML = ""; // Clear old

    const loadingTask = pdfjsLib.getDocument(URL.createObjectURL(file));
    const pdf = await loadingTask.promise;

    for (let i = 1; i <= pdf.numPages; i++) {

        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 0.35 });

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        await page.render({ canvasContext: ctx, viewport }).promise;

        const thumbBox = document.createElement("div");
        thumbBox.className = "thumb";
        thumbBox.appendChild(canvas);

        thumbs.appendChild(thumbBox);
    }
}



// ----------- SPLIT BUTTON ACTION -----------
splitBtn.onclick = async () => {

    if (!uploadedFileId) {
        alert("Upload a PDF first!");
        return;
    }

    const mode = document.querySelector("input[name='mode']:checked").value;

    const payload = {
        fileId: uploadedFileId,
        mode
    };

    if (mode === "every") {
        payload.every = Number(document.getElementById("everyInput").value);
    }

    if (mode === "ranges") {
        const v = document.getElementById("rangesInput").value.trim();
        payload.ranges = v.split(",").map(r => {
            const [a, b] = r.split("-").map(x => Number(x));
            return [a, b];
        });
    }

    if (mode === "extract") {
        const v = document.getElementById("extractInput").value.trim();
        payload.extractList = v.split(",").map(x => Number(x));
    }

    // Send request to backend
    const response = await fetch("/split", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);

    // Auto download
    const a = document.createElement("a");
    a.href = url;

    const type = response.headers.get("Content-Type");

    if (type.includes("zip")) {
        a.download = "split.zip";
    } else {
        a.download = "output.pdf";
    }

    a.click();
    URL.revokeObjectURL(url);
};
