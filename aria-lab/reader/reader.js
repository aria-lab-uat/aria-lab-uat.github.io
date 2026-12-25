const STORE = "aria-reader";
export const R = { state: "idle", have: 0, want: 0 };
let C = null, T = null, tesT = 0, PDF = null, on = () => {
};
const at = (n) => new URL(`${C.dir}/${n}`, import.meta.url).href;
const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
async function config() {
  if (!C) {
    C = await (await fetch(new URL("reader.json", import.meta.url))).json();
    R.want = C.size;
  }
  return C;
}
export async function look(tell) {
  on = tell || on;
  await config();
  if (!("caches" in window)) return;
  const c = await caches.open(STORE);
  R.have = 0;
  for (const [n, f] of Object.entries(C.files)) if (await c.match(at(n))) R.have += f.b;
  R.state = R.have >= R.want ? "saved" : "idle";
  on();
}
export async function save() {
  await config();
  if (R.state === "saving" || R.state === "saved" || !("caches" in window)) return;
  R.state = "saving";
  const c = await caches.open(STORE), live = new Set(Object.keys(C.files).map(at)), mine = new URL("./", import.meta.url).href;
  R.have = 0;
  try {
    for (const [n, f] of Object.entries(C.files)) {
      if (!await c.match(at(n))) {
        const r = await fetch(at(n));
        if (!r.ok) throw new Error(n);
        const b = await r.clone().arrayBuffer();
        if (b.byteLength !== f.b || await hex(b) !== f.h) throw new Error(n);
        await c.put(at(n), new Response(b, { headers: { "Content-Type": r.headers.get("Content-Type") || "application/octet-stream" } }));
      }
      R.have += f.b;
      on();
    }
    for (const q of await c.keys()) if (q.url.startsWith(mine) && !live.has(q.url)) await c.delete(q);
    R.state = "saved";
  } catch (e) {
    R.state = "idle";
  }
  on();
}
const need = (e) => {
  throw new Error(navigator.onLine === false ? "offline" : "tool:" + (e && e.message || e));
};
async function tess() {
  clearTimeout(tesT);
  await config();
  if (!T) T = (async () => {
    const m = await import(at("tesseract.esm.min.js")), { createWorker } = m.default || m;
    const w = await createWorker("eng", 1, { workerPath: at("tesseract.worker.min.js"), workerBlobURL: false, corePath: at("tesseract-core-simd-lstm.wasm.js"), langPath: new URL(C.dir, import.meta.url).href, cacheMethod: "none", gzip: true, errorHandler: () => {
    } });
    await w.setParameters({ preserve_interword_spaces: "1", user_defined_dpi: "300" });
    return w;
  })();
  try {
    return await T;
  } catch (e) {
    T = null;
    need(e);
  }
}
const rest = () => {
  clearTimeout(tesT);
  tesT = setTimeout(async () => {
    const t = T;
    T = null;
    try {
      (await t).terminate();
    } catch (e) {
    }
  }, 6e4);
};
function ready(src, w, h) {
  const k = Math.max(w, h) > 3200 ? 3200 / Math.max(w, h) : Math.max(1, Math.min(3, 2400 / Math.max(w, h), 2.5)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  let sum = 0, n = 0;
  for (let i = 0; i < p.length; i += 4 * 97) {
    sum += 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    n++;
  }
  const dark = sum / n < 110, H = new Uint32Array(32);
  for (let i = 0; i < p.length; i += 4) {
    const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2], v = dark ? 255 - g : g;
    p[i] = p[i + 1] = p[i + 2] = v;
    H[v >> 3]++;
  }
  const m = 40, o = document.createElement("canvas");
  o.width = c.width + 2 * m;
  o.height = c.height + 2 * m;
  const y = o.getContext("2d");
  const bg = Math.min(255, H.indexOf(Math.max(...H)) * 8 + 4 + (H.indexOf(Math.max(...H)) === 31 ? 3 : 0));
  y.fillStyle = `rgb(${bg},${bg},${bg})`;
  y.fillRect(0, 0, o.width, o.height);
  x.putImageData(d, 0, 0);
  y.drawImage(c, m, m);
  return o;
}
const mend = (t) => t.replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/<\s?[-—–]*[—–][-—–]*|<--+|<\s-(?=\s)/g, "<-").replace(/^(\s*>?\s*[A-Za-z.][\w.$]*(?:\[[^\]\n]*\])?) <= (?=\S)/gm, "$1 <- ").replace(/^(\s*)(?:[{(|]\s?(\d+)\]|\[\s?(\d+)[)}|])(?=\s)/gm, (_, s, a, b) => `${s}[${a || b}]`).replace(/[ \t]+$/gm, "");
async function wordsIn(canvas) {
  const w = await tess();
  let r;
  try {
    r = await w.recognize(canvas, {}, { text: true, blocks: true });
  } finally {
    rest();
  }
  const out = [];
  let sum = 0, n = 0;
  for (const b of r.data.blocks || []) {
    for (const p of b.paragraphs) {
      for (const l of p.lines) {
        const ws = l.words.filter((x) => x.text.trim()), conf = ws.reduce((a, x) => a + x.confidence, 0) / (ws.length || 1);
        if (!ws.length || conf < 45 || !(/[A-Za-z0-9]/.test(l.text) || /^\s*[{}()\[\]]{1,3}\s*$/.test(l.text))) continue;
        out.push(l.text.replace(/\s+$/, ""));
        sum += conf * ws.length;
        n += ws.length;
      }
    }
    out.push("");
  }
  return { text: mend(out.join("\n").replace(/\n{3,}/g, "\n\n").trim()), conf: n ? sum / n : 0, words: n };
}
async function open(blob) {
  try {
    return await createImageBitmap(blob);
  } catch (e) {
  }
  const u = URL.createObjectURL(blob);
  try {
    const i = new Image();
    i.src = u;
    await i.decode();
    return i;
  } catch (e) {
    throw new Error("nopic");
  } finally {
    setTimeout(() => URL.revokeObjectURL(u), 1e3);
  }
}
export async function picture(blob) {
  const im = await open(blob), w = im.width || im.naturalWidth || 1e3, h = im.height || im.naturalHeight || 700;
  if (w * h > 12e7) throw new Error("big");
  const c = ready(im, w, h);
  if (im.close) im.close();
  return wordsIn(c);
}
async function pdfjs() {
  await config();
  if (!PDF) {
    try {
      PDF = await import(at("pdf.min.mjs"));
    } catch (e) {
      PDF = null;
      need(e);
    }
    PDF.GlobalWorkerOptions.workerSrc = at("pdf.worker.min.mjs");
  }
  return PDF;
}
const SCANS = 8;
export async function pdf(buf, max, tell = () => {
}, stop = () => false, last = Infinity, most = SCANS) {
  const P = await pdfjs();
  let doc;
  try {
    doc = await P.getDocument({ data: buf, isEvalSupported: false, wasmUrl: new URL(C.dir + "/", import.meta.url).href, useSystemFonts: true, verbosity: 0 }).promise;
  } catch (e) {
    if (/^(PasswordException|InvalidPDFException|FormatError|MissingPDFException)$/.test(e && e.name)) throw new Error("locked");
    need(e);
  }
  const out = [];
  let size = 0, scans = 0, left = 0, blank = 0, read = 0, cut = false;
  try {
    for (let i = 1; i <= Math.min(doc.numPages, last); i++) {
      if (stop()) throw new Error("stopped");
      if (size > max) {
        cut = true;
        break;
      }
      const pg = await doc.getPage(i), t = pageText(await pg.getTextContent());
      let words = t;
      if (t.replace(/\s/g, "").length < 12 && await hasPicture(P, pg)) {
        if (scans >= most) {
          left++;
          words = t;
        } else {
          scans++;
          tell(i, doc.numPages);
          const v0 = pg.getViewport({ scale: 1 }), k = Math.min(4, 2200 / Math.max(v0.width, v0.height)), v = pg.getViewport({ scale: k }), c = document.createElement("canvas");
          c.width = Math.round(v.width);
          c.height = Math.round(v.height);
          await pg.render({ canvas: c, viewport: v, background: "#fff" }).promise;
          words = (await wordsIn(ready(c, c.width, c.height))).text;
        }
      }
      if (words.trim()) {
        read++;
        out.push((doc.numPages > 1 ? `Page ${i}:
` : "") + words.trim());
        size += words.length;
      } else blank++;
      pg.cleanup();
    }
    return { text: out.join("\n\n"), pages: doc.numPages, scans, left, cut, read };
  } finally {
    doc.loadingTask.destroy().catch(() => {
    });
  }
}
async function hasPicture(P, pg) {
  const o = await pg.getOperatorList(), k = /* @__PURE__ */ new Set([P.OPS.paintImageXObject, P.OPS.paintInlineImageXObject, P.OPS.paintImageMaskXObject, P.OPS.paintInlineImageXObjectGroup]);
  return o.fnArray.some((f) => k.has(f));
}
function pageText(tc) {
  let o = "", last = null;
  for (const it of tc.items) {
    if (it.str === void 0) continue;
    const y = it.transform[5], x = it.transform[4], h = Math.abs(it.height) || Math.hypot(it.transform[2], it.transform[3]) || 10;
    if (last && it.str.trim()) {
      const dy = Math.abs(y - last.y);
      if (dy > Math.max(h, last.h) * 0.7) {
        if (!o.endsWith("\n")) o += "\n";
        if (dy > Math.max(h, last.h) * 2.1 && !o.endsWith("\n\n")) o += "\n";
      } else if (x - last.x1 > h * 0.18 && !/\s$/.test(o)) o += x - last.x1 > h * 1.6 ? "  " : " ";
    }
    o += it.str;
    if (it.str.trim()) last = { y, h, x1: x + it.width };
    if (it.hasEOL && !o.endsWith("\n")) o += "\n";
  }
  return o.normalize("NFKC").replace(/\u00AD/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}
