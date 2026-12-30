import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.min.mjs";
import { parseLines } from "./pdfParse.js";

const MAX_PAGES = 12;

/** Clean text: split ligatures, turn Word's symbol-font bullets into real ones, drop icon glyphs. */
const LIGATURES = { ﬀ: "ff", ﬁ: "fi", ﬂ: "fl", ﬃ: "ffi", ﬄ: "ffl", ﬅ: "ft", ﬆ: "st" };
const clean = (s) => s
    .replace(/[ﬀ-ﬆ]/g, (c) => LIGATURES[c])
    .replace(/[\uf0b7\uf0a7\uf0d8]/g, "•")
    .replace(/[\ue000-\uf8ff\u00ad\u200b-\u200d\ufeff]/g, "")
    .replace(/\s/g, " ");

async function readPage(page) {
    const { width, height } = page.getViewport({ scale: 1 });
    // Font names, which say whether text is bold, only load along with the drawing instructions.
    const [content, annotations] = await Promise.all([
        page.getTextContent(),
        page.getAnnotations().catch(() => []),
        page.getOperatorList().catch(() => null),
    ]);
    const bold = {};
    const isBold = (id) => {
        if (!(id in bold)) {
            const font = page.commonObjs.has(id) ? page.commonObjs.get(id) : null;
            bold[id] = Boolean(font && (font.bold || font.black || /bold|black|heavy|semibold|CMBX/i.test(font.name ?? "")));
        }
        return bold[id];
    };
    const items = content.items
        .filter((i) => typeof i.str === "string")
        .map((i) => ({
            text: clean(i.str),
            x: i.transform[4],
            y: height - i.transform[5],
            width: i.width,
            size: Math.hypot(i.transform[2], i.transform[3]),
            bold: isBold(i.fontName),
        }))
        .filter((i) => i.text.trim() && i.size > 0);
    return { width, height, items, links: annotations.map((a) => a.url).filter(Boolean) };
}

/** Read a resume PDF. Returns { data, leftovers }, or throws an Error with a `reason`. */
export async function readPdf(bytes, workerSrc) {
    if (workerSrc) GlobalWorkerOptions.workerSrc = workerSrc;
    const task = getDocument({ data: bytes, isEvalSupported: false, verbosity: 0 });
    const fail = (reason) => Object.assign(new Error(reason), { reason });
    try {
        const doc = await task.promise.catch((e) => {
            throw fail(e?.name === "PasswordException" ? "locked" : "unreadable");
        });
        const pages = [];
        for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n += 1) pages.push(await readPage(await doc.getPage(n)));
        if (pages.flatMap((p) => p.items).map((i) => i.text).join("").trim().length < 20) throw fail("scanned");
        const parsed = parseLines(pages);
        if (!parsed) throw fail("empty");
        return parsed;
    } finally {
        task.destroy();
    }
}
