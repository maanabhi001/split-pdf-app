// IDENTICAL BACKEND LIKE ILOVEPDF SPLIT PROCESS — MULTIPLE MODES

const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs/promises');
const fssync = require('fs');
const os = require('os');
const sanitize = require("sanitize-filename");
const archiver = require('archiver');
const { v4: uuid } = require('uuid');

const {
    splitPdfRanges,
    splitPdfEveryN,
    extractPages,
    getPdfPageCount
} = require('./utils/pdfUtils');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const uploadDir = path.join(os.tmpdir(), "ilove-split");
if (!fssync.existsSync(uploadDir)) fssync.mkdirSync(uploadDir);

// multer for file uploads
const upload = multer({
    storage: multer.diskStorage({
        destination: uploadDir,
        filename: (req, file, cb) => {
            const id = uuid();
            const safe = sanitize(file.originalname);
            cb(null, `${id}__${safe}`);
        }
    })
});

// ============= UPLOAD =============
app.post("/upload", upload.single("pdf"), async (req, res) => {
    try {
        const filePath = req.file.path;
        const pages = await getPdfPageCount(filePath);

        res.json({
            fileId: path.basename(filePath),
            filename: req.file.originalname,
            pages
        });
    } catch (err) {
        res.status(500).json({ error: String(err) });
    }
});

// ============= SPLIT =============
app.post("/split", async (req, res) => {
    const { fileId, mode, ranges, every, extractList } = req.body;
    const filePath = path.join(uploadDir, fileId);

    if (!fssync.existsSync(filePath)) {
        return res.status(404).json({ error: "File expired" });
    }

    const jobId = uuid();
    const outDir = path.join(uploadDir, "out-" + jobId);
    await fs.mkdir(outDir);

    let outputs = [];
    const base = fileId.split("__")[1];

    if (mode === "single") {
        const pageCount = await getPdfPageCount(filePath);
        const pageRanges = [];
        for (let p = 1; p <= pageCount; p++) pageRanges.push([p, p]);
        outputs = await splitPdfRanges(filePath, pageRanges, outDir, base);
    }

    else if (mode === "every") {
        outputs = await splitPdfEveryN(filePath, Number(every), outDir, base);
    }

    else if (mode === "ranges") {
        outputs = await splitPdfRanges(filePath, ranges, outDir, base);
    }

    else if (mode === "extract") {
        outputs = await extractPages(filePath, extractList, outDir, base);
    }

    // Single file → download directly
    if (outputs.length === 1) {
        const o = outputs[0];
        res.setHeader("Content-Disposition", `attachment; filename="${o.filename}"`);
        res.setHeader("Content-Type", "application/pdf");
        fssync.createReadStream(o.path).pipe(res);
        return;
    }

    // MULTIPLE FILES → ZIP
    res.setHeader("Content-Disposition", `attachment; filename="split.zip"`);
    res.setHeader("Content-Type", "application/zip");

    const arch = archiver("zip");
    arch.pipe(res);

    for (const f of outputs) arch.file(f.path, { name: f.filename });

    arch.finalize();
});

app.listen(3000, () =>
    console.log("iLovePDF Split clone running → http://localhost:3000")
);
