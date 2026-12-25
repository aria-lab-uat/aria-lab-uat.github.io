import { openZip } from "./read.js";
const NAME = /^(open\.json|guide\.json|icon\.svg|[wp]\d{2,3}\.[0-9a-f]{10}\.bin|f[0-9a-f]{8}\.[0-9a-f]{10}\.bin|voice\/(index\.json|[\w-]+\.[0-9a-f]{10}\.bin))$/;
const USES = ["r", "labs", "content", "tasks", "console", "model"], DAYS = "mon tue wed thu fri sat sun".split(" "), COLOUR = /^#[0-9a-f]{6}$/i;
const ENTRY = ["code", "title", "last", "exam_weeks", "open_after_exams", "time", "deadlines", "note", "bytes", "fbytes", "help_own"], VERSION = 'APP_VERSION = "([^"]+)"';
const text = (x, n = 200) => typeof x === "string" && x.length <= n, whole = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
export const CODE = /^(?=.*[a-z])[^<>=|$+"\\]{1,60}$/i;
const CARE = ["+65 6904 7041"];
const DUE = { "weeks!": ["i"], due: "i", "day!": "s", "text!": "s", time: "s" }, BYWEEK = [{ "weeks!": ["i"], "text!": "s" }], STEP = { "*": "sb" }, STAGES = { title: "s", menu: "s", hello: "s", stages: [{ name: "s", steps: [STEP] }] };
const PASSAGE = { "src!": "s", "sec!": "s", "text!": "s", cols: "c", w: "n", u: "i", alt: "s", only: "p", always: "b", tool: "s", task: { "name!": "s", weight: "n0", team: "s0", due: "s0", week: "i0", day: "s0" } };
const PIECE = { file: "s", type: "s", bytes: "n", at: "s", pic: "nb", task: "s", name: "s", weight: "n0", team: "s0", due: "s0", week: "i0", day: "s0", when: "s0", line: "s0", hand: "s0", dates: "s0", unit: "s0", on: "b", open: "bi", later: "bi", ticks: "b", "*": "?" };
const ENTRYS = { "id!": "s", "code!": "s", "title!": "s", "last!": "i", exam_weeks: "i", open_after_exams: "i", time: "s", "deadlines!": [DUE], note: "s", "bytes!": "i", fbytes: "i", help_own: ["s"], "uses!": ["s"], "*": "?" };
const OPENS = {
  "pack!": "s",
  labs: "s0",
  labskid: "s0",
  "course!": { "*": "s" },
  unit: "s",
  look: { navy: "s", accent: "s", answer: "s", paper: "s", text: "s", font: "s", groups: [{ "from!": "i", "to!": "i", "colour!": "s", name: "s" }] },
  synonyms: { "*": "s" },
  "always!": [PASSAGE],
  "weeks!": [{ "week!": "i", "kid!": "s", file: "s", page: "s", "title!": "s", name: "s", opens: "s", "vocab!": ["s"], passages: "i", n: "i", kind: "s", of: "i" }]
};
const GUIDES = {
  "guide!": { start: STAGES, project: STAGES, week: STAGES, last: STAGES, due: "s", due_weeks: { "*": "s" }, recess: "s", ended: "s", after: "s", starters: ["s"] },
  "calendar!": { first: "i", last: "i", open_after_exams: "i", exam_weeks: "i", recess: "i0", opens_ahead: "s", time: "s", deadlines: [DUE], note: "s", exams_note: "s", announced: "p", not_deadlines: "p", key_dates: "s", weekly: { "match!": "p", "weeks!": ["i"], ahead: "i", not_yet: "s", open: "s", closed: "s", ended: "s" }, named: [{ "match!": "p", not: "p", text: "s", src: "s", week: "i" }], say: { recess: "s", week: BYWEEK, answers: BYWEEK } },
  links: { lab: "s", lab_weeks: ["i"], frame_hide: "s", home_path: "p", credits: [{ "text!": "s", url: "s" }], work: ["s"], offline: { "worker!": "s", "scope!": "s", "cache_prefix!": "s", version: "s", "bytes!": "i", "parts!": [{ "name!": "s", "what!": "s", "match!": "p", "bytes!": "i", "files!": "i" }] } },
  care: { also: { "phone!": "s", "when!": "s", "url!": "s", "link!": "s" } },
  never: ["p"],
  words: { starts: ["s"], model: { idea: "s", rule: "s", file: "s" }, tools: { "*": "s" }, "*": "s" },
  rules: { terms: "p", parts: [{ "name!": "s", "match!": "p" }], part_words: ["s"], define: "p", which: { "ask!": "s", chips: ["s"] }, late: { "match!": "p", "unit!": "s", "each!": "n", "limit!": "n", within: "s", over: "s", source: "s" } }
};
class Say extends Error {
  constructor(say, why = "") {
    super(why || say);
    this.say = say;
  }
}
const SAYS = {
  not: "This is not a course file. A course file's name ends with .aria.",
  site: "This is the export from your course's site, not a course file. A course file's name ends with .aria.",
  damaged: "This course file is damaged or not complete. Get it again, then choose it once more.",
  newer: "This course file is for a newer Hey Aria. Open me with the internet on, then try again.",
  uat: "This course file is for the UAT copy only.",
  odd: "This course file holds something I don't accept, so I did not add it. Ask the person who gave it to you for a new one.",
  nosave: "This browser does not let me save anything, so I can't add the course."
};
const stop = (k, why) => {
  throw new Say(SAYS[k], why);
}, odd = (ok, why) => {
  if (!ok) stop("odd", why);
};
function plain(x, at = "") {
  if (typeof x === "string") odd(!/<([a-z/!?]|\s*$)/i.test(x), at + " holds HTML: " + x.slice(0, 60));
  else if (Array.isArray(x)) x.forEach((v) => plain(v, at));
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) {
    plain(k, at);
    plain(v, at + "." + k);
  }
}
const JOKER = 60, WORD = 8, SIGNS = [...Array(95)].map((_, i) => String.fromCharCode(32 + i)), TAKES = /* @__PURE__ */ new Map();
const takes = (u) => {
  if (!TAKES.has(u)) {
    const r = new RegExp(`^${u}$`, "i");
    TAKES.set(u, new Set(SIGNS.filter((c) => r.test(c))));
  }
  return TAKES.get(u);
}, meet = (x, y) => [...x].some((c) => y.has(c));
const UNIT = /\[(?:[^\]\\]|\\[^])*\]|\\(?:x[0-9a-f]{2}|u[0-9a-f]{4}|[^])|[^]/iy, REP = /(?:([*+?])|\{(\d+)(,?)(\d*)\})?\??/y, at1 = (r, p, i) => {
  r.lastIndex = i;
  return r.exec(p);
};
export function toil(p) {
  let i = 0, more = 0, deep = 0, held = false;
  const many = (n, m, k) => m === Infinity ? k : Math.min(m - n + 1, k > WORD ? 100 : k);
  const choice = () => {
    const L = [];
    let b2 = 1, lit = "", loose = null;
    const next = () => {
      L.push([b2, lit]);
      b2 = 1;
      lit = "";
      loose = null;
      if (deep === 1) held = false;
    };
    deep++;
    while (i < p.length && p[i] !== ")") {
      let g = null, set = null, u = p[i], first = !held && b2 === 1 && lit === "";
      if (u === "|") {
        i++;
        next();
        continue;
      }
      if (u === "^" || u === "$") {
        i++;
        lit = null;
        held = held || u === "^";
        continue;
      }
      if (u === "(") {
        const h = /^\((?:\?(?:[:=!]|<[=!]|<\w+>))?/.exec(p.slice(i))[0];
        i += h.length;
        g = choice();
        i++;
        if (/[=!]/.test(h)) {
          more += b2 * g[0];
          lit = null;
          continue;
        }
      } else {
        u = at1(UNIT, p, i)[0];
        i += u.length;
        if (/^\\[1-9k]/.test(u)) return [Infinity, false];
        if (/^\\b$/i.test(u)) {
          lit = null;
          continue;
        }
        set = takes(u);
      }
      const q = at1(REP, p, i);
      i += q[0].length;
      const n = q[2] ? +q[2] : !q[1] || q[1] === "+" ? 1 : 0, m = q[1] ? q[1] === "?" ? 1 : Infinity : !q[2] || q[4] ? +(q[4] || 1) : q[3] ? Infinity : n;
      if (n === 1 && m === 1) {
        loose = null;
        if (g) b2 *= g[0];
        lit = set && set.size < 3 && lit !== null ? lit + u : null;
        continue;
      }
      lit = null;
      const k = !set ? 0 : set.size < 3 ? 2 : set.has(" ") && set.has("a") ? JOKER : set.has("a") && set.size > 4 ? WORD : 3, y = !g && m > 1 && i < p.length && !/[()|^$]/.test(p[i]) ? at1(UNIT, p, i)[0] : "", z = y && !/^\\b$/i.test(y) && !/^([*?]|\{0)/.test(p.slice(i + y.length));
      if (set && m > n && m > 1) {
        const side = loose && meet(loose, set);
        if (first && k > 3) b2 *= 4;
        b2 *= side ? many(n, m, k > 3 ? JOKER : 6) : z && !meet(set, takes(y)) ? 1 : many(n, m, k);
        loose = loose && !n ? /* @__PURE__ */ new Set([...loose, ...set]) : set;
        continue;
      }
      if (n) loose = null;
      if (set) b2 *= m === n ? 1 : k < 3 ? 1.2 : 2;
      else if (g[1]) b2 *= m === 1 ? g[2] ? 2 : 1.5 : many(n, m, g[2] ? WORD : 3);
      else b2 *= m > 5 ? Infinity : m === 1 ? 1 + g[0] : (1 + g[0]) ** m;
    }
    next();
    deep--;
    const plain2 = L.every(([, x], k) => x && L.every(([, y], m) => m === k || !y || !y.startsWith(x)));
    return [plain2 ? 1 : L.reduce((n, x) => n + x[0], 0), plain2, plain2 && L.some((x) => x[1].length === 1)];
  };
  let [b] = choice();
  while (i < p.length) {
    i++;
    b += choice()[0];
  }
  return b + more;
}
const BUSY = /* @__PURE__ */ new Map(), calm = (p) => {
  if (typeof p !== "string" || p.length > 2500) return false;
  try {
    new RegExp(p, "i");
  } catch (e) {
    return false;
  }
  if (!BUSY.has(p)) BUSY.set(p, toil(p));
  return BUSY.get(p) <= 1e6 && [...BUSY.values()].reduce((a, b) => a + b, 0) <= 25e5;
};
const MOST = 4e3, list = (x, ok) => Array.isArray(x) && x.length <= MOST && x.every(ok), KIND = { s: (x) => typeof x === "string", p: calm, n: Number.isFinite, i: Number.isInteger, b: (x) => typeof x === "boolean", 0: (x) => x === null, c: (x) => Array.isArray(x) && x.length === 2 && list(x[0], (y) => list(y, KIND.s)) && list(x[1], Number.isInteger), "?": () => true };
function fit(x, S, at) {
  if (typeof S === "string") return odd([...S].some((k) => KIND[k](x)), `${at}: ${JSON.stringify(x) || ""}`.slice(0, 160));
  if (Array.isArray(S)) {
    odd(Array.isArray(x) && x.length <= MOST, at);
    return x.forEach((v) => fit(v, S[0], at));
  }
  odd(x && typeof x === "object" && !Array.isArray(x), at);
  for (const k of Object.keys(S)) if (k.endsWith("!")) odd(Object.hasOwn(x, k.slice(0, -1)), `${at}: no ${k.slice(0, -1)}`);
  for (const [k, v] of Object.entries(x)) {
    const n = [k, k + "!", "*"].find((n2) => Object.hasOwn(S, n2));
    odd(n, `${at}: ${k}`);
    fit(v, S[n], at + "." + k);
  }
}
const only = (o, keys, what) => {
  for (const k of Object.keys(o)) odd(keys.includes(k), `${what}: ${k}`);
};
function pieces(x, at, deep = 0) {
  odd(deep < 60, at + " goes too deep");
  if (x === null || typeof x === "string") return;
  if (Array.isArray(x)) return x.forEach((v) => pieces(v, at, deep + 1));
  fit(x, PIECE, at);
  if (x.body !== void 0) {
    odd(Array.isArray(x.body), at);
    pieces(x.body, at, deep + 1);
  }
}
function drawing(t) {
  const tag = /\s*<(\/?)(svg|g|title|path|rect|circle|ellipse|line|polyline|polygon)((?:\s+[a-zA-Z][a-zA-Z0-9-]*="[^"<>&]*")*)\s*(\/?)>/y;
  let at = 0, n = 0;
  odd(text(t, 2e4) && /^\s*<svg\s/.test(t), "its icon");
  for (let m; tag.lastIndex = at, m = tag.exec(t); n++) {
    at = tag.lastIndex;
    if (m[2] === "title" && !m[1] && !m[4]) at += /^[^<>&]*/.exec(t.slice(at))[0].length;
    for (const [, k, v] of m[3].matchAll(/([\w-]+)="([^"]*)"/g)) odd(k === "xmlns" ? v === "http://www.w3.org/2000/svg" : /^(viewBox|width|height|fill|fill-rule|clip-rule|fill-opacity|opacity|stroke|stroke-(width|linecap|linejoin|miterlimit|opacity)|d|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|points|transform)$/.test(k) && (/^(fill|stroke)$/.test(k) ? /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i : /^(?!.*(\d{5}|\de[+\d-]|url))[\w\s.,()+-]*$/i).test(v), "its icon: " + k);
  }
  odd(n && n <= 120 && !t.slice(at).trim(), "its icon: " + t.slice(at, at + 40));
  return t.trim();
}
function labs(L, here) {
  const o = L.offline || {}, m = /^\/([a-z0-9][a-z0-9-]{2,40})\/$/.exec(o.scope || "");
  odd(m, "the labs' folder");
  const f = m[1], own = location.pathname.split("/").slice(-2)[0], q = o.cache_prefix;
  odd(f !== own && L.lab === `/${f}/w{nn}/w{nn}.html` && o.worker === `/${f}/sw.js` && /^[a-z0-9-]{6,40}-$/.test(q) && q.startsWith(f.split("-")[0] + "-") && !q.startsWith("aria"), "the labs' address");
  odd(/^[\w\s.,#-]*$/.test(L.frame_hide || "") && (L.work || []).every((x) => /^[a-z0-9][\w:.-]{5,40}\*?$/.test(x) && !x.startsWith("aria")) && (L.lab_weeks || []).every((x) => whole(x, 1, 13)) && whole(o.bytes, 0, 1e9) && o.parts.every((p) => text(p.name) && text(p.what) && whole(p.bytes, 0, 1e9) && whole(p.files, 1, 1e5)), "the labs' settings");
  const at = new URL(`../${f}/`, location.href).pathname;
  odd(!here.some((c) => c.labs && (c.labs.cache_prefix === q ? c.labs.scope && c.labs.scope !== at : c.labs.scope === at || c.labs.cache_prefix.startsWith(q) || q.startsWith(c.labs.cache_prefix))), "labs under the same name as another course's");
  return { ...L, lab: at + "w{nn}/w{nn}.html", offline: { ...o, version: VERSION, scope: at, worker: at + "sw.js" } };
}
async function look(j, zip, A) {
  const e = j.entry, s = j.semester, b64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - t.length % 4) % 4)), (c2) => c2.charCodeAt(0));
  odd(e && s && j.private && /^[a-z][a-z0-9-]{1,30}$/.test(e.id) && !e.id.startsWith("x-") && text(j.private.key, 60), "its id or its key");
  const key = b64(j.private.key);
  odd(key.length === 32, "the length of its key");
  odd(A.realDate(s.w1) && (/* @__PURE__ */ new Date(s.w1 + "T00:00:00Z")).getUTCDay() === 1 && whole(s.recess, 1, 16) && text(s.name), "its semester");
  fit(e, ENTRYS, "its settings");
  odd(CODE.test(e.code) && text(e.title) && e.title && ["time", "note"].every((k) => text(e[k] || "", 600)) && whole(e.last, 1, 13) && e.exam_weeks === 3 && e.open_after_exams === 14 && whole(e.bytes, 0, 1e9) && whole(e.fbytes || 0, 0, 1e9), "its settings");
  odd(e.deadlines.every((d) => d.weeks.length === 2 && d.weeks.every((w) => whole(w, 1, 13)) && DAYS.includes(d.day) && text(d.text, 600)), "a deadline");
  odd(e.deadlines.length <= 200, "its deadlines");
  plain(e, "its settings");
  const json = async (n) => {
    try {
      return JSON.parse(await zip.text("pack/" + n));
    } catch (x) {
      stop("damaged", n);
    }
  }, O = await json("open.json"), G = await json("guide.json");
  if (G && G.care === null) delete G.care;
  fit(O, OPENS, "open.json");
  fit(G, GUIDES, "guide.json");
  plain({ ...O, always: 0, weeks: O.weeks.map((w) => ({ ...w, vocab: 0 })) }, "open.json");
  plain(G, "guide.json");
  const c = G.calendar;
  odd(O.course.code === e.code && O.weeks.length && O.weeks.length < 200 && /^[\w ]{0,30}$/.test(O.unit || ""), "open.json");
  odd((c.last || e.last) === e.last && (c.exam_weeks || 3) === 3 && (c.open_after_exams || 14) === 14 && whole(c.recess || 1, 1, 16), "its calendar");
  for (const [k, v] of Object.entries(O.look || {})) odd(k === "font" ? /^[\w\s,"'-]{1,200}$/.test(v) : k === "groups" ? v.every((g) => COLOUR.test(g.colour) && whole(g.from, 1, 99) && whole(g.to, 1, 99)) : COLOUR.test(v), "a colour");
  const care = G.care && G.care.also;
  if (care) odd(CARE.includes(care.phone) && /^https:\/\/www\.ntu\.edu\.sg\//.test(care.url) && text(care.when, 80) && text(care.link, 80), "care");
  odd(((G.links || {}).credits || []).every((c2) => text(c2.text, 600) && (!c2.url || /^https:\/\/[^\s"<>]+$/.test(c2.url))), "a source");
  const uses = USES.filter((u) => e.uses.includes(u));
  if (uses.includes("labs")) G.links = labs(G.links || {}, A.here.filter((c2) => (c2.of || c2.id) !== e.id));
  else only(G.links || {}, ["credits"], "links");
  return { e, s, key, O, G, uses };
}
export async function sweep(added) {
  try {
    const L = (await caches.keys()).filter((k) => k.startsWith("aria-course-") && !added.some((x) => x.box === k)), young = L.filter((k) => Date.now() - parseInt(k.slice(12), 36) <= 36e5);
    for (const k of L) if (!young.includes(k)) await caches.delete(k);
    if (young.length || !await caches.has("aria-voice")) return;
    const v = await caches.open("aria-voice"), at = new URL("packs/x-", location.href).href;
    for (const q of await v.keys()) if (q.url.startsWith(at) && !added.some((x) => q.url.startsWith(new URL(x.at, location.href).href))) await v.delete(q);
  } catch (e) {
  }
}
export async function openCourse(file, A, say = () => {
}) {
  const { store } = A, added = () => store.get("aria-added", []);
  let zip, j, box = "", kept = [];
  BUSY.clear();
  if (!A.dry) {
    try {
      localStorage.setItem("aria-try", "1");
      if (localStorage.getItem("aria-try") !== "1") throw 0;
      localStorage.removeItem("aria-try");
      await caches.keys();
    } catch (e2) {
      stop("nosave", String(e2));
    }
    await sweep(added());
  }
  try {
    zip = await openZip(file);
  } catch (e2) {
    const h = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    stop(h[0] === 80 && h[1] === 75 ? "damaged" : "not", "no list of files");
  }
  if (!zip.files.has("course.json")) stop([...zip.files.keys()].some((n) => /(^|\/)imsmanifest\.xml$/.test(n)) ? "site" : "not", "no course.json");
  try {
    j = JSON.parse(await zip.text("course.json"));
  } catch (e2) {
    stop("damaged", "course.json");
  }
  if (j.format !== "hey-aria-course/1") stop(/^hey-aria-course\//.test(j.format || "") ? "newer" : "not", "format");
  if (j.rights !== true && !(j.uat === true && A.uat)) stop(j.uat === true ? "uat" : "odd", "no right to share it");
  const names = [...zip.files.keys()].filter((n) => n !== "course.json").map((n) => {
    odd(n.startsWith("pack/") && NAME.test(n.slice(5)), "a file that does not belong: " + n);
    return n.slice(5);
  }), size = names.reduce((n, x) => n + zip.files.get("pack/" + x).size, 0);
  odd(size < 9e8, "over 900 MB");
  const { e, s, key, O, G, uses } = await look(j, zip, A), kid = [...new Uint8Array(await crypto.subtle.digest("SHA-256", key))].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 12);
  if (A.here.some((c) => !c.mine && c.id === e.id && A.weeks1(c).includes(s.w1))) throw new Say(`${e.code} is here already, from its Start Here page.`);
  if (!A.dry && navigator.storage && navigator.storage.estimate) {
    const q = await navigator.storage.estimate();
    if (q.quota && q.quota - q.usage < size * 1.1) throw new Say(`There is too little free space on this device: ${e.code} needs ${A.MBS(size)}.`);
  }
  let nolabs = false;
  if (!A.dry && uses.includes("labs") && navigator.onLine) {
    const r = await fetch(G.links.offline.worker, { method: "HEAD", cache: "no-store" }).catch(() => null);
    nolabs = !!r && r.status === 404;
    if (nolabs) {
      G.links = { credits: G.links.credits || [] };
      uses.splice(uses.indexOf("labs"), 1);
      if (uses.includes("r")) uses.splice(uses.indexOf("r"), 1);
    }
  }
  const w1 = (c) => (store.get(c.store + "cal", null) || {}).w1, was = added().find((c) => (c.of || c.id.slice(2)) === e.id && w1(c) === s.w1), id = was ? was.id : added().some((c) => c.id === "x-" + e.id) ? `x-${e.id}-${s.w1}` : "x-" + e.id, home = `packs/${id}/`, url = (n) => new URL(home + n, location.href).href, vurl = (n) => new URL(`${home}voice/${n}`, location.href).href;
  const lock = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]), used = /* @__PURE__ */ new Set(["open.json", "guide.json", "icon.svg"]);
  let done = 0;
  box = "aria-course-" + Date.now().toString(36);
  try {
    const none = { put: async () => {
    } }, c = A.dry ? none : await caches.open(box), put = (n, b, type = "application/octet-stream") => c.put(url(n), new Response(b, { headers: { "Content-Type": type } })), names1 = new Set(names);
    const take = async (n) => {
      if (!names1.has(n)) stop("damaged", n + " is missing");
      let b;
      try {
        b = await zip.bytes("pack/" + n);
      } catch (x) {
        stop("damaged", n);
      }
      if (b.length !== zip.files.get("pack/" + n).size) stop("damaged", n);
      used.add(n);
      done += b.length;
      say(done / size);
      return b;
    };
    const open1 = async (n, label) => {
      const b = await take(n);
      let p;
      try {
        p = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12), additionalData: new TextEncoder().encode(label) }, lock, b.slice(12)));
      } catch (x) {
        stop("damaged", n + " does not open");
      }
      await put(n, b);
      return p;
    };
    const list2 = async (n, label) => {
      const L = JSON.parse(new TextDecoder().decode(await open1(n, label)));
      if (label[0] === "w") fit(L, [PASSAGE], n);
      else {
        odd(Array.isArray(L), n);
        pieces(L, n);
      }
      return L;
    };
    const files = async (x) => {
      if (Array.isArray(x)) for (const v of x) await files(v);
      else if (x && typeof x === "object") {
        if (x.at && !used.has(x.at)) {
          odd(/^f[0-9a-f]{8}\.[0-9a-f]{10}\.bin$/.test(x.at), "a page names a file it may not");
          await open1(x.at, "file");
        }
        for (const v of Object.values(x)) if (v && typeof v === "object") await files(v);
      }
    };
    for (const w of O.weeks) {
      odd(whole(w.week, 1, 999) && w.kid === kid && /^(W\d\dR?)?$/.test(w.opens || "") && (w.file || w.page), "week " + w.week);
      const n = String(w.week).padStart(2, "0");
      if (w.file) await list2(w.file, "w" + n);
      if (w.page) await files(await list2(w.page, "p" + n));
    }
    const icon = drawing(new TextDecoder().decode(await take("icon.svg")));
    await put("open.json", JSON.stringify(O), "application/json");
    await put("guide.json", JSON.stringify(G), "application/json");
    if (names1.has("voice/index.json")) {
      const V = JSON.parse(new TextDecoder().decode(await take("voice/index.json"))), v = A.dry ? none : await caches.open("aria-voice");
      fit(V, { "packs!": [{ "id!": "s", "week!": "i", "files!": [{ "f!": "s", "b!": "i", "*": "?" }], "*": "?" }], "*": "?" }, "its voice");
      for (const p of V.packs) for (const f of p.files) {
        odd(p.id !== "own" && whole(p.week, 0, 999), "its voice");
        const b = await take("voice/" + f.f);
        if (b.length !== f.b) stop("damaged", f.f);
        if (f === p.files[0]) {
          const x = p.week ? new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12), additionalData: new TextEncoder().encode("v" + String(p.week).padStart(2, "0")) }, lock, b.slice(12)).catch(() => stop("damaged", f.f + " does not open"))) : b;
          try {
            JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(x.slice(4, 4 + new DataView(x.buffer, x.byteOffset).getUint32(0, true))));
          } catch (y) {
            stop("damaged", f.f + " is no recording");
          }
        }
        kept.push(vurl(f.f));
        await v.put(vurl(f.f), new Response(b, { headers: { "Content-Type": "application/octet-stream" } }));
      }
      kept.push(vurl("index.json"));
      await v.put(vurl("index.json"), new Response(JSON.stringify(V), { headers: { "Content-Type": "application/json" } }));
      uses.push("voice");
    }
    odd(names.every((n) => used.has(n)), "files that no page names");
    if (A.dry) return { id, code: e.code, nolabs };
    const cal = { w1: s.w1, recess: s.recess }, keys = { "00": j.private.key }, entry = {
      ...Object.fromEntries(ENTRY.filter((k) => e[k] !== void 0).map((k) => [k, e[k]])),
      id,
      of: e.id,
      file: true,
      at: home,
      store: `aria:${id}:`,
      box,
      uses,
      version: O.pack,
      sample: false,
      work: uses.includes("labs") ? G.links.work || [] : [],
      ...uses.includes("labs") ? { labs: { cache_prefix: G.links.offline.cache_prefix, scope: G.links.offline.scope, parts: G.links.offline.parts } } : {},
      icon: "data:image/svg+xml," + encodeURIComponent(icon)
    };
    store.set("aria-added", [...added().filter((x) => x.id !== id), entry]);
    if (!added().some((x) => x.box === box) || !(localStorage.getItem("aria-added") || "").includes(box)) stop("nosave");
    store.set(entry.store + "cal", cal);
    store.set(entry.store + "keys", keys);
    if (!was) store.set(entry.store + "mods", [{ cal, keys, as: null, jump: null, at: null }]);
    else store.set(entry.store + "mods", (store.get(entry.store + "mods", null) || [{}]).map((m) => ({ ...m, cal, keys })));
    if (was) {
      await caches.delete(was.box).catch(() => {
      });
      const v = await caches.open("aria-voice");
      for (const q of await v.keys()) if (q.url.startsWith(vurl("")) && !kept.includes(q.url)) await v.delete(q);
    }
    return { id, code: e.code, nolabs };
  } catch (x) {
    if (A.dry) throw x.say ? x : new Say(SAYS.damaged, String(x));
    await caches.delete(box).catch(() => {
    });
    if (!was) {
      const v = kept.length && await caches.open("aria-voice");
      for (const u of kept) await v.delete(u);
      if (added().some((y) => y.box === box)) store.set("aria-added", added().filter((y) => y.box !== box));
    }
    if (x.name === "SecurityError") throw new Say(SAYS.nosave, String(x));
    if (/quota/i.test(x.name + x.message)) throw new Say(`There is too little free space on this device: ${e.code} needs ${A.MBS(size)}.`);
    throw x.say ? x : new Say(SAYS.damaged, String(x));
  }
}
