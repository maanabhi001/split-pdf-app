const fs = require("fs/promises");
const path = require("path");
const { PDFDocument } = require("pdf-lib");

async function getPdfPageCount(filePath) {
    const bytes = await fs.readFile(filePath);
    const pdf = await PDFDocument.load(bytes);
    return pdf.getPageCount();
}

async function splitPdfRanges(filePath, ranges, outDir, base) {
    const bytes = await fs.readFile(filePath);
    const pdf = await PDFDocument.load(bytes);
    const outputs = [];

    for (const [start, end] of ranges) {
        const newPdf = await PDFDocument.create();
        const pages = await newPdf.copyPages(
            pdf,
            Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i)
        );

        pages.forEach(p => newPdf.addPage(p));

        const data = await newPdf.save();
        const fname = `${path.basename(base, ".pdf")}-${start}-${end}.pdf`;
        const out = path.join(outDir, fname);

        await fs.writeFile(out, data);

        outputs.push({ filename: fname, path: out });
    }

    return outputs;
}

async function splitPdfEveryN(filePath, n, outDir, base) {
    const pages = await getPdfPageCount(filePath);
    const ranges = [];

    for (let p = 1; p <= pages; p += n) {
        ranges.push([p, Math.min(p + n - 1, pages)]);
    }

    return splitPdfRanges(filePath, ranges, outDir, base);
}

async function extractPages(filePath, list, outDir, base) {
    const ranges = list.map(p => [p, p]);
    return splitPdfRanges(filePath, ranges, outDir, base);
}

module.exports = { splitPdfRanges, splitPdfEveryN, extractPages, getPdfPageCount };
