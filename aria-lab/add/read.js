export async function openZip(blob) {
  const cut = async (a, b) => new DataView(await blob.slice(a, b).arrayBuffer()), bad = () => {
    throw new Error("nozip");
  }, big = (v2, p2) => Number(v2.getBigUint64(p2, true));
  const t0 = Math.max(0, blob.size - 66e3), tail = await cut(t0, blob.size);
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 101010256) e--;
  if (e < 0) bad();
  let n = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true);
  if (at === 4294967295 || n === 65535 || size === 4294967295) {
    if (e < 20 || tail.getUint32(e - 20, true) !== 117853008) bad();
    const p2 = big(tail, e - 12), h = await cut(p2, p2 + 56);
    if (h.getUint32(0, true) !== 101075792) bad();
    n = big(h, 32);
    size = big(h, 40);
    at = big(h, 48);
  }
  const v = await cut(at, at + size), files = /* @__PURE__ */ new Map();
  let p = 0;
  for (let i = 0; i < n && p + 46 <= v.byteLength && v.getUint32(p, true) === 33639248; i++) {
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), f = { locked: v.getUint16(p + 8, true) & 1, how: v.getUint16(p + 10, true), packed: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) };
    const name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, nl));
    for (let x = p + 46 + nl, end = x + xl; x + 4 <= end; x += 4 + v.getUint16(x + 2, true)) if (v.getUint16(x, true) === 1) {
      let y = x + 4;
      for (const k of ["size", "packed", "at"]) if (f[k] === 4294967295) {
        f[k] = big(v, y);
        y += 8;
      }
    }
    files.set(name, f);
    p += 46 + nl + xl + cl;
  }
  const raw = async (name) => {
    const f = files.get(name);
    if (!f || f.locked) throw new Error("file");
    const h = await cut(f.at, f.at + 30), a = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = blob.slice(a, a + f.packed);
    return [f, b];
  };
  const bytes = async (name) => {
    const [f, b] = await raw(name);
    if (f.how === 0) return new Uint8Array(await b.arrayBuffer());
    if (f.how !== 8) throw new Error("file");
    return new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  };
  return { size: blob.size, files, bytes, text: async (name) => new TextDecoder().decode(await bytes(name)) };
}
const xml1 = (t) => new DOMParser().parseFromString(t, "text/xml"), broken = (d) => d.getElementsByTagName("parsererror").length > 0;
const xml = (t) => {
  const d = xml1(t);
  return broken(d) ? xml1(t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|&#(x0*([0-8bcef]|1[0-9a-f])|0*([0-8]|1[124-9]|2\d|3[01]));/gi, "")) : d;
};
const page = (t) => new DOMParser().parseFromString(t, "text/html");
const val = (d, tag2) => {
  const e = d.getElementsByTagName(tag2)[0];
  return e ? e.getAttribute("value") ?? "" : "";
};
const KIND = { "resource/x-bb-document": "page", "course/x-bb-coursesetting": "course", "course/x-bb-availability-rule": "rule", "course/x-bb-gradebook": "dates", "assessment/x-bb-qti-test": "task", "course/x-bb-courseassessment": "", "resource/x-bb-link": "" };
const SAY = { announcement: "announcements", group: "student groups", groupcontent: "student groups", availgrouptool: "student groups", discussionboard: "discussions", conference: "discussions", coursemessage: "messages", rubrics: "marking rubrics", user: "people", attempt: "students' work", attemptfiles: "students' work", staffinfo: "staff details" };
const ACTIVITY = /x-bb-(user|qti-attempt|attemptfiles|attendance|trackingevent)$|^membership\//;
export async function readExport(zip, tell = () => {
}) {
  if (!zip.files.has("imsmanifest.xml")) throw new Error(/\.dat$/.test([...zip.files.keys()].join("\n")) ? "nozip" : "noexport");
  const M = xml(await zip.text("imsmanifest.xml")), R = /* @__PURE__ */ new Map(), counted = {};
  let activity = false;
  for (const r of M.getElementsByTagName("resource")) {
    const type = r.getAttribute("type") || "";
    if (ACTIVITY.test(type)) activity = true;
    R.set(r.getAttribute("identifier"), { type, kind: KIND[type], title: r.getAttribute("bb:title") || "", file: r.getAttribute("bb:file") || r.getAttribute("identifier") + ".dat" });
    if (KIND[type] === void 0) {
      const k2 = SAY[type.replace(/^.*x-bb-/, "")];
      if (k2) counted[k2] = (counted[k2] || 0) + 1;
    }
  }
  if (![...R.values()].some((r) => r.kind === "course")) throw new Error("noexport");
  if (activity) throw new Error("activity");
  const D = async (r) => xml(await zip.text(r.file)), out = { name: "", key: "", tree: [], files: /* @__PURE__ */ new Map(), counted, priv: {} };
  {
    const d = await D([...R.values()].find((r) => r.kind === "course"));
    out.name = val(d, "TITLE");
    out.key = val(d, "COURSEID");
  }
  const opens = {}, some = {}, due = {};
  for (const r of R.values()) if (r.kind === "rule") {
    const d = await D(r), c = val(d, "CONTENT_ID"), l = d.getElementsByTagName("CRITERIA_LIST")[0], L = l ? [...l.children] : [];
    if (!L.length || broken(d) || L.some((x) => x.localName !== "DATE_RANGE_CRITERIA" || val(x, "NEGATED") === "true")) {
      some[c] = some[c] || "some";
      continue;
    }
    if (L.some((x) => val(x, "END_DATE"))) {
      some[c] = "time";
      continue;
    }
    const from = L.map((x) => val(x, "START_DATE")).sort().pop();
    if (opens[c] === void 0 || from < opens[c]) opens[c] = from;
  }
  for (const c of Object.keys(some)) if (opens[c] !== void 0) delete some[c];
  for (const r of R.values()) if (r.kind === "dates") for (const o of (await D(r)).getElementsByTagName("OUTCOMEDEFINITION")) {
    const c = val(o, "CONTENTID");
    if (c) due[c] = { due: val(o, "DUE"), test: val(o, "ASIDATAID") };
  }
  for (const n of zip.files.keys()) {
    const m = /^csfiles\/home_dir\/(?:.*\/)?__xid-(\d+_\d+)(\.[^/.]+)?$/.exec(n);
    if (m) out.files.set(m[1], { id: m[1], at: n, size: zip.files.get(n).size, name: "" });
  }
  const naming = [...out.files.values()].filter((f) => zip.files.has(f.at + ".xml"));
  let k = 0;
  for (const f of naming) {
    if (!(k++ % 40)) tell(k / naming.length);
    const x = (await zip.text(f.at + ".xml")).match(/<(?:\w+:)?identifier>([^<]*)</);
    if (x) f.name = clean(unesc(x[1]).split("/").pop());
  }
  const org = M.getElementsByTagName("organization")[0], kids = (e) => [...e.children].filter((x) => x.localName === "item");
  const node = async (e) => {
    const id = e.getAttribute("identifierref"), r = R.get(id), t = [...e.children].find((x) => x.localName === "title"), n = { id, title: scrub((t ? t.textContent : "").replace(/\s+/g, " "), out.priv).trim(), kind: "", hidden: !!some[id], why: some[id] === "time" ? "Students see it only for a time." : some[id] ? "Only some students can see it." : "", opens: opens[id] || "", due: due[id] ? due[id].due : "", body: "", kids: [] };
    if (r && r.kind === "page") {
      const d = await D(r);
      if (!/^(ROOT|--TOP--)$/.test(n.title)) {
        if (broken(d)) {
          n.hidden = true;
          n.why = "I could not read it.";
        } else if (val(d, "ISAVAILABLE") === "false") {
          n.hidden = true;
          n.why = "";
        }
      }
      n.handler = val(d, "CONTENTHANDLER").replace(/^resource\/x-(bb-)?/, "");
      n.page = val(d, "FOLDERTYPE") === "BB_PAGE";
      n.url = val(d, "URL");
      const b = d.getElementsByTagName("TEXT")[0];
      n.body = b ? b.textContent : "";
      if (!n.body && n.handler === "file") n.body = [...d.getElementsByTagName("FILE")].map((f) => (val(f, "NAME") || f.textContent).match(/xid-(\d+_\d+)/)).filter(Boolean).map((m) => `<a href="xid-${m[1]}"></a>`).join("");
      const q = due[id] && R.get(due[id].test);
      if (q && q.kind === "task") {
        const x = await zip.text(q.file);
        n.test = !/<bbmd_assessment_subtype>Assignment</.test(x.slice(0, 4e3));
        if (!n.test) n.body = [...xml(x.replace(/<section>[\s\S]*<\/section>/, "")).querySelectorAll("rubric mat_formattedtext, presentation_material mat_formattedtext")].map((y) => y.textContent).join("\n");
      } else if (/^asmt-test/.test(n.handler)) n.test = true;
    }
    for (const c of kids(e)) n.kids.push(await node(c));
    if (some[id] === "time" && n.why && (n.test !== void 0 || /^asmt-/.test(n.handler || "") || weightIn(plainTitle(n.title)) !== null)) {
      const d = n.kids.map((k2) => k2.due).filter(Boolean);
      Object.assign(n, { hidden: false, why: "", timed: true, body: "", url: "", kids: [], opens: "", due: n.due || (new Set(d).size === 1 ? d[0] : ""), test: n.test !== void 0 ? n.test : (n.kids.find((k2) => k2.test !== void 0) || {}).test });
    }
    return n;
  };
  tell(1);
  for (const e of kids(org)) {
    if (/^(INTERACTIVE|INDIRECT)$/.test((e.firstElementChild || {}).textContent || "")) continue;
    const n = await node(e);
    out.tree.push(.../^(ROOT|--TOP--)$/.test(n.title) ? n.kids.flatMap((x) => x.title === "--TOP--" ? x.kids : [x]) : [n]);
  }
  if (out.tree.length === 1 && out.tree[0].title === "--TOP--") out.tree = out.tree[0].kids;
  const down = (n, o) => {
    if (o > n.opens) n.opens = o;
    n.kids.forEach((k2) => down(k2, n.opens));
  };
  out.tree.forEach((n) => down(n, ""));
  return out;
}
const unesc = (s) => page("<!doctype html><body>" + s.replace(/</g, "&lt;")).body.textContent;
const clean = (s) => {
  try {
    s = decodeURIComponent(s);
  } catch (e) {
  }
  return s.replace(/[\u0000-\u001f]/g, "").replace(/\((\d+)\)(?=\.[^.]+$)/, "").replace(/\s+(?=\.[^.]+$)/, "").trim();
};
const ext = (n) => (/\.([a-z0-9]{1,8})$/i.exec(n) || [, ""])[1].toLowerCase(), base = (n) => n.replace(/\.[a-z0-9]{1,8}$/i, "");
const UNIT = /^\W*(week|day|topic|session|lecture|seminar|module|unit|chapter|class|lesson|part)\s*0*(\d{1,2})\b\s*/i, cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plainTitle = (s) => s.replace(/<\/?[a-z][^>]*>|<(?=[a-z\/!])/gi, "").replace(/\p{Extended_Pictographic}|[▶▼▲🟨]|\uFE0F/gu, "").replace(/\s+/g, " ").trim();
const WORK = /\b(assignments?|assess(ed|ments?)|submissions?|homework|coursework)\b/i;
const TAG = { P: "p", H1: "h3", H2: "h3", H3: "h3", H4: "h4", H5: "h4", H6: "h4", UL: "ul", OL: "ol", LI: "li", STRONG: "b", B: "b", EM: "i", I: "i", TABLE: "table", TR: "tr", TD: "td", TH: "th", PRE: "pre", CODE: "code", BLOCKQUOTE: "blockquote", SUB: "sub", SUP: "sup", BR: "br" };
const MATH = new Set("math mrow mi mo mn mtext msqrt mroot mfrac msub msup msubsup mover munder munderover mtable mtr mtd".split(" "));
const GONE = new Set("SCRIPT STYLE IFRAME OBJECT EMBED FORM INPUT BUTTON SVG TEMPLATE NOSCRIPT VIDEO AUDIO HEAD TITLE LINK META".split(" ")), BLOCK = new Set("P H1 H2 H3 H4 H5 H6 UL OL TABLE PRE BLOCKQUOTE DIV SECTION ARTICLE MAIN".split(" "));
const CODES = "\\b(?:pass ?code|meeting (?:id|number)|access code)", web = (h) => {
  try {
    const u = new URL(h.trim());
    return /^https?:$/.test(u.protocol) && u.host.includes(".") ? u.href : "";
  } catch (e) {
    return "";
  }
};
const PRIVATE = [["meet", /(https?:\/\/)?[\w.-]*\b(zoom\.us|teams\.(microsoft|live)\.com|meet\.google\.com|webex\.com)\/[^\s<>"]*/gi], ["pass", new RegExp("(?:" + CODES + "|\\b(?:pw|pwd))\\s*[:：]\\s*(\\d[\\d ]{5,}\\d|\\S+)", "gi")], ["pass", new RegExp(CODES + "\\W{1,4}(is\\W{1,3})?(\\d[\\d ]{5,}\\d|(?=[\\w-]*\\d)[\\w-]{4,})", "gi")], ["pass", /\bpassword[\s:：]{1,4}(is[\s:：]{1,3})?(?=[^\s()]*\d)[^\s()]{4,}/gi], ["mail", /[\w.+-]+@[\w-]+(\.[\w-]+)+/g], ["phone", /(\(?\+65\)?[\s-]*\d{4}[\s-]?\d{4}\b)|((tel|phone|mobile|hp|whatsapp)\b[\s:.]*\d{4}[\s-]?\d{4})/gi], ["matric", /\b[A-Z]\d{7}[A-Z]\b/g]];
const HOT = ["pass", /\b(?:pass ?code|password|pwd?)(\s*[:：]\s*|\s+is\s+)[^\s<>]+/gi], meets = (s) => s.search(PRIVATE[0][1]) >= 0 || /\bmeeting (id|number)\b/i.test(s);
const scrub = (t, n, hot) => {
  for (const [k, x] of hot ? [...PRIVATE, HOT] : PRIVATE) t = t.replace(x, () => {
    n[k] = (n[k] || 0) + 1;
    return "";
  });
  return t;
};
const clear = (b, n, hot) => {
  if (typeof b === "string") return b;
  b = b.map((x) => clear(x, n, hot)).filter((x) => x !== null);
  if (!/^(p|li|tr|h3|h4|pre|blockquote)$/.test(b[0])) return b;
  const list = b.filter((x) => Array.isArray(x) && /^(ul|ol|table)$/.test(x[0])), t = words(b.filter((x) => !list.includes(x))).replace(/\s+/g, " ");
  if (![...PRIVATE.slice(0, 4), ...hot ? [HOT] : []].some(([, x]) => t.search(x) >= 0)) return b;
  n.pass = (n.pass || 0) + 1;
  return list.length ? [b[0], ...list] : null;
};
const LABEL = /^\W*((zoom|meeting|class|tutorial|lecture|consultation|teams|webex) )*(meeting (id|number)|pass ?code|password|access code)\W*$/i, CODE1 = /^\W*(\d[\d ]{5,}\d|(?=\S*\d)\S{4,})\W*$/;
const pairs = (L, n) => {
  for (let i = 0; i + 1 < L.length; i++) if (!L[i].file && !L[i + 1].file && LABEL.test(words(L[i])) && CODE1.test(words(L[i + 1]))) {
    L.splice(i, 2);
    n.pass = (n.pass || 0) + 1;
    i--;
  }
  return L;
};
const unseen = (d, P) => {
  const L = new Set(d.querySelectorAll('[hidden], [aria-hidden="true"]'));
  for (const e of d.querySelectorAll("[style]")) if (/(^|;)\s*(display\s*:\s*none|visibility\s*:\s*hidden)/i.test(e.getAttribute("style"))) L.add(e);
  for (const s of d.querySelectorAll("style")) try {
    const c = new CSSStyleSheet();
    c.replaceSync(s.textContent);
    for (const r of c.cssRules) if (r.style && r.selectorText && (r.style.display === "none" || r.style.visibility === "hidden")) for (const e of d.querySelectorAll(r.selectorText)) L.add(e);
  } catch (e) {
  }
  for (const e of L) {
    if (e === d.body || e === d.documentElement) continue;
    if (e.isConnected && e.textContent.trim() && !e.closest("math") && !GONE.has(e.tagName)) P.unseen = (P.unseen || 0) + 1;
    e.remove();
  }
  return d;
};
const xid = (h) => (/xid-(\d+_\d+)/.exec(h || "") || [])[1];
function blocks(html, P) {
  const out = [], hot = meets(html);
  let line = [];
  const flush = () => {
    const t = line;
    line = [];
    if (t.some((x) => typeof x !== "string" || x.trim())) {
      if (words(["p", ...t]).trim()) out.push(["p", ...t]);
    }
  };
  const file = (id, name, pic) => {
    flush();
    out.push({ file: id, name: name && clean(name), pic });
  };
  const inner = (e, lift) => {
    const r = [];
    for (const c of e.childNodes) {
      if (c.nodeType === 3) {
        const t2 = scrub(c.data.replace(/[ \t\r\n]+/g, " "), P, hot);
        if (t2) r.push(t2);
        continue;
      }
      if (c.nodeType !== 1 || GONE.has(c.tagName)) continue;
      if (c.tagName === "IMG") {
        const id = xid(c.getAttribute("src"));
        if (id) lift.push([id, c.getAttribute("alt"), true]);
        continue;
      }
      if (c.tagName === "A") {
        const h = c.getAttribute("href") || "", id = xid(h) || xid(c.getAttribute("data-bbfile"));
        if (id) {
          let o = {};
          try {
            o = JSON.parse(c.getAttribute("data-bbfile") || "{}");
          } catch (e2) {
          }
          lift.push([id, o.linkName || o.displayName || c.textContent, /^image\//.test(o.mimeType || "") && o.render !== "attachment"]);
          continue;
        }
        const t2 = inner(c, lift), u = web(h);
        if (u && scrub(h, P) === h && !/bbcswebdav|@X@/.test(h) && t2.length) r.push(["a", u, ...t2]);
        else r.push(...t2);
        continue;
      }
      {
        const m = c.localName;
        if (MATH.has(m)) {
          const k = [];
          for (const x of c.childNodes) if (x.nodeType === 3 && x.data.trim()) k.push(x.data.trim());
          else if (x.nodeType === 1) k.push(...inner({ childNodes: [x] }, lift));
          r.push([m, ...k]);
          continue;
        }
        if (/^annotation/.test(m)) continue;
      }
      const t = inner(c, lift), g = TAG[c.tagName];
      if (g === "br") r.push(["br"]);
      else if (g && (t.length || g === "td")) r.push([g, ...t]);
      else r.push(...t);
    }
    return r;
  };
  const fold = (e) => {
    flush();
    const at = out.length, s = [...e.children].find((x) => x.tagName === "SUMMARY");
    go({ childNodes: [...e.childNodes].filter((x) => x !== s) });
    flush();
    const L = out.splice(at), lift = [], t = s ? inner(s, lift) : [], h = words(["b", ...t]).trim() ? ["p", ["b", ...t]] : null, T = pairs([...h ? [h] : [], ...L.filter((b) => !b.file)], P);
    const own = h && T[0] === h ? (T.shift(), clear(h, P, hot)) : null;
    if (T.length) out.push(["fold", own ? own[1] : ["b", "More"], ...T]);
    else if (own) out.push(own);
    for (const l of lift) file(...l);
    out.push(...L.filter((b) => b.file));
  };
  const go = (e) => {
    for (const c of e.childNodes) {
      if (c.nodeType === 1 && GONE.has(c.tagName)) continue;
      if (c.nodeType === 1 && c.tagName === "DETAILS") {
        fold(c);
        continue;
      }
      if (c.nodeType === 1 && BLOCK.has(c.tagName)) {
        flush();
        if (/^(DIV|SECTION|ARTICLE|MAIN)$/.test(c.tagName)) {
          go(c);
          flush();
          continue;
        }
        const lift = [], t = inner(c, lift), b = [TAG[c.tagName], ...t];
        if (words(b).trim()) out.push(b);
        for (const l of lift) file(...l);
      } else {
        const lift = [];
        line.push(...inner({ childNodes: [c] }, lift));
        for (const l of lift) file(...l);
      }
    }
  };
  go(unseen(page("<!doctype html><body>" + html), P).body);
  flush();
  return pairs(out.map((b) => b.file ? b : clear(b, P, hot)).filter((b) => b && (b.file || words(b).trim())), P);
}
export function words(b) {
  if (typeof b === "string") return b;
  if (b.file || b.task) return "";
  const [g, ...k] = b, c = g === "a" ? k.slice(1) : k;
  if (g === "br") return "\n";
  if (g === "tr") {
    const t2 = c.map((x) => words(x).replace(/\s+/g, " ").trim()).filter(Boolean).join(":\v");
    return t2 ? "\n\v" + (/[.!?]$/.test(t2) ? t2 : t2 + ".") : "";
  }
  if (MATH.has(g)) {
    const m = c.map((x) => words(x).trim()), p = (x) => /^.?[^\s+\-−=/]*$/.test(x || "") ? x || "" : `(${x})`;
    return g === "mfrac" ? `${p(m[0])}/${p(m[1])}` : g === "msqrt" ? "√" + p(m.join("")) : g === "msub" || g === "munder" ? `${m[0]}_${m[1]}` : g === "msup" ? `${m[0]}^${p(m[1])}` : g === "mover" ? /^[¯‾―—–-]$/.test(m[1]) ? m[0] + "̄" : /^[\^ˆ]$/.test(m[1]) ? m[0] + "̂" : m[0] : g === "msubsup" || g === "munderover" ? `${m[0]}_${m[1]}^${m[2]}` : g === "mo" ? /^[=<>≤≥≈+−×±≠-]$/.test(m[0]) ? ` ${m[0]} ` : m.join("") : g === "math" ? m.join("").replace(/\s+/g, " ") : m.join("");
  }
  const t = c.map(words).join("");
  return g === "li" ? "\n	" + t.trim() : /^(p|h3|h4|pre|blockquote|fold)$/.test(g) ? "\n" + t.trim() : t;
}
const PEOPLE = /\b(groupings?|rosters?|class ?lists?|name ?lists?|student ?lists?|attendance ?(lists?|sheets?|records?|registers?)|gradebook|marks ?sheets?|mark ?lists?)\b/i, PAST = /\b(past|previous|sample|exemplar)s?\b.{0,24}\b(assignments?|projects?|submissions?|students?|reports?|work|references?)\b|\bexamples?\b.{0,24}\bstudents?\b/i;
const WEAK = /\bexamples?\b.{0,24}\b(assignments?|projects?|submissions?|reports?|work)\b|\battendance\b/i;
const NAMES = /\b(project|student|class|tutorial|seminar|team|final)\s+(groups|teams|members|lists?|allocations?|seating)\b|\bparticipants?\b(?![\s_-]*(hand ?book|guide|manual|work ?book|notes?)\b)|\b(group|team|seat(ing)?|tutorial)\s+(allocations?|lists?|plans?|members?)\b/i, PAST2 = /\b(assignments?|projects?|submissions?|reports?|work)\b.{0,24}\b(past|previous|samples?|exemplars?|examples?|last (semester|year))\b/i;
const ANSWERS = /\b(solutions?|answers?)\b/i, ONLYANS = /^\W*((worked|tutorial|suggested|model|full)\s+)*(solutions?|answers?)\W*$/i;
export const ANSWER = (t) => ANSWERS.test(t.replace(/\bquestions? (and|&) answers?\b/gi, ""));
const STAFF = /\b(instructors?|lecturers?|teachers?|facilitators?|staff|trainers?|marking)\b/i, OTHERS = /\b(references?|readings?|articles?|papers?|journals?|textbooks?|chapters?|case ?stud(y|ies)|optional)\b/i;
const PRESS = /\b(HBR|HBSP?|HBP|harvard business)\b/i, FILED = /(?<!\b(?:week|day|topic|session|lecture|lec|lect|slides?|seminar|tutorial|class|unit|chapter|lesson|part|module) ?)\b10 ?K(?![a-z])(?! ?(?:means|nearest|folds?|NN|medoids|modes)\b)|\bannual ?reports?(?![a-z])|\bas filed\b/i, SHEET = /\b(assignments?|home ?work|worksheets?|briefs?)\b/i, CASE = /\bcase ?stud(y|ies)\b/gi;
const NOTICE = /\ball rights reserved\b|\b(reprint|permissions?|copyright|©)[^.]{0,40}harvard business|\bfor the exclusive use of\b|\beducator copy\b|\bdo not copy or (post|distribute)\b|(©|\bcopyright\b)[^.]{0,30}\b(Pearson|Wiley|Cengage|McGraw|Elsevier|Springer|Ivey|INSEAD|Harvard)\b|\bJSTOR archive\b|\babout\.jstor\.org\/terms|\bthis content downloaded from\b|\bauthori[sz]ed for (use only|educator review)\b|\bno part of this (publication|book)\b[^.]{0,40}\bmay be reproduced\b|(©|\bcopyright\b)[^.]{0,30}\b((Oxford|Cambridge) University Press|Taylor (&|and) Francis|Routledge|SAGE Publi\w+)|\bmay not be (scanned|copied|reproduced)\b(?![^.]{0,120}\bpermission (of|from) (the |your |my )?(course )?(instructors?|lecturers?|professors?|university|school|NTU|Nanyang)\b)[^.]{0,80}\b(in whole or in part|duplicated|permission|publicly accessible)\b/i, MINE = /(?:(?:©|\(c\)|\bcopyright\b)[\s©\d,.()c–-]*(?:by |the )*)?\b(?:NTU|Nanyang (?:Technological University|Business School))\b[\s,.()\d|/·–-]{0,20}(?:Singapore[\s,.|/·–-]*)?(?:\(?(?:Co\w*\.? )?Reg\w*\.? No\.?:? ?\w+[\s,.()|/·–-]*)?all rights reserved|all rights reserved[\s,.]*(?:by (?:the )?|(?:©|\(c\)|copyright)[\s\d,.–-]*(?:by |the )*)(?:NTU|Nanyang)\b/gi;
const theirs = (t) => NOTICE.test(t.replace(/\s+/g, " ").replace(MINE, " "));
export const SITE = "site", IN = "in", OUT = "out", MOST = 25e6;
export const TYPE = (n) => {
  const e = ext(n);
  return /^(pdf)$/.test(e) ? "pdf" : /^(png|jpe?g|gif|webp)$/.test(e) ? "pic" : /^(pptx?|key)$/.test(e) ? "slides" : /^(docx?|rtf|odt)$/.test(e) ? "word" : /^(xlsx?|ods)$/.test(e) ? "sheet" : /^(csv|tsv|tab|json|txt|dta|sav|rds|rdata)$/.test(e) ? "data" : /^(r|rmd|qmd|py|ipynb|ows|rproj|sql)$/.test(e) ? "code" : e === "zip" ? "zip" : /^(mp4|mov|m4v|avi|webm|mp3|m4a|wav)$/.test(e) ? "video" : /^(x?html?|svg|m?js|exe|app|dmg|msi|pkg|deb|apk|com|scr|sh|bat|cmd|ps1|vbs|command|jar|xlsm|docm|pptm)$/.test(e) ? "program" : "other";
};
const NUMBER = /(?<![A-Za-z0-9])[A-Z]\d{7}[A-Z](?![A-Za-z0-9])/i, spaced = (x) => x.replace(/[_\-./]+/g, " "), both = (f) => [f.name, ...f.aka || []].map(spaced).join(" | ");
async function judge(zip, f, H) {
  const n = both(f), say = (go, why, ask) => Object.assign(f, { go, why, ask: !!ask }), student = (L) => L.some((x) => NUMBER.test(x));
  if (student([f.name, ...f.aka || []])) return say(OUT, "Its name holds a student number: it is a student's work.");
  if (PEOPLE.test(n)) return say(OUT, "Its name says it may list students.");
  if (PAST.test(n)) return say(OUT, "It may hold other students' work or names.");
  if (f.type === "zip" && !f.inside) {
    try {
      const z = await openZip(new Blob([f.size < 3e8 ? await zip.bytes(f.at) : (() => {
        throw 0;
      })()]));
      f.inside = [...z.files.keys()].filter((x) => !/\/$|__MACOSX|\.DS_Store/.test(x));
    } catch (e) {
      f.inside = null;
    }
  }
  if (student(f.inside || [])) return say(OUT, "A file inside it is named with a student number.");
  const all = [n, ...(f.inside || []).map(spaced)];
  if (f.shut || all.some((x) => PEOPLE.test(x))) return say(OUT, "It may hold other students' work or names.");
  if (f.type === "video") return say(SITE, "Sound and video stay on the course site.");
  if (f.type === "program") return say(SITE, "Web pages and programs stay on the course site: a course in Aria holds no program.");
  if (f.size > MOST) return say(SITE, `Large (${Math.round(f.size / 1e6)} MB). It stays on the course site.`);
  if (f.type === "zip" && !f.inside) return say(SITE, "I can't look inside this zip.", true);
  if (STAFF.test(n)) return say(SITE, "Its name says it may be for staff.", true);
  if (all.some((x) => NAMES.test(x))) return say(SITE, "Its name says it may list students. Does it?", true);
  if (all.some((x) => PAST2.test(x) || WEAK.test(x))) return say(SITE, "It may hold other students' work or names. Does it?", true);
  if (!f.late && all.some(ANSWER)) return say(SITE, "Its name says it holds answers. May students have it from the start?", true);
  const sheet = /^(word|slides)$/.test(f.type) && n.split(" | ").some((x) => SHEET.test(x) && x.search(CASE) >= 0);
  if (all.some((x) => OTHERS.test(sheet ? x.replace(CASE, "") : x) || PRESS.test(x)) || f.type === "pdf" && FILED.test(n) || (f.inside || []).some((x) => /\.pdf$/i.test(x) && FILED.test(spaced(x)))) return say(SITE, "It may be someone else's work (a paper, a book, a case). May you share it?", f.rights = true);
  if (H && H.first && (f.type === "pdf" || /^(word|slides)$/.test(f.type) && /x$/.test(ext(f.name)))) {
    let t = "";
    try {
      const b = await zip.bytes(f.at);
      if (f.type !== "pdf") {
        const z = await openZip(new Blob([b]));
        for (const k of z.files.keys()) if (/^(ppt\/(slideMasters|slideLayouts)\/[^/]+|word\/(header|footer)\d*)\.xml$/.test(k)) t += (await z.text(k)).replace(/<\/[aw]:p>/g, " ").replace(/<[^>]+>/g, "") + " \n ";
      }
      t += await H.first(b, f.type);
    } catch (e) {
    }
    if (theirs(t)) return say(SITE, "It carries a publisher's copyright notice. May you share it?", f.rights = true);
  }
  return say(IN, "");
}
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], DAYL = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };
const dayNo = (s) => Date.parse(s.slice(0, 10) + "T00:00:00Z") / 864e5, clock = (h, m) => `${(h + 11) % 12 + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
function place(date, sems) {
  if (!date) return null;
  const d = dayNo(date), s = sems.find((x) => d >= dayNo(x.w1) - 14 && d < dayNo(x.w1) + 7 * 18);
  if (!s) return null;
  const off = Math.floor((d - dayNo(s.w1)) / 7), recess = off === s.recess, week = off < 0 ? 0 : off > s.recess ? off : off + 1, t = /(\d\d):(\d\d)/.exec(date.slice(10));
  return { week: recess ? s.recess : week, recess, day: DAYS[(d + 4) % 7], time: t ? clock(+t[1], +t[2]) : "", in: !recess && week >= 1 && week <= 13, sem: s.name };
}
const MON = "(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\\b\\.?", CAL = new RegExp(`\\b\\d{1,2}(st|nd|rd|th)?\\s*(of\\s+)?${MON}(,?\\s+20\\d\\d)?|\\b${MON}\\s+\\d{1,2}(st|nd|rd|th)?\\b(,?\\s+20\\d\\d)?|\\b\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}\\b|\\b\\d{1,2}/\\d{1,2}\\b|\\b20\\d\\d-\\d\\d-\\d\\d\\b`, "gi");
const said = (d, w, t) => `${DAYL[d]} of ${w}${t ? ", " + t : ""}`;
function dueIn(t) {
  const p = /\(([^()]*\bdue\b[^()]*)\)/i.exec(t), m = p ? p[1].replace(/^.*?\bdue\b[\s:]*/i, "") : (/\bdue\b[\s:]+((?:on |by |at |the |end of )*(?:(?:\d{1,2}(?:[:.]?\d\d)?\s*[ap]\.?m\b\.?|[0-2]\d[:.]?[0-5]\d(?:\s*h(?:rs?|ours)?)?\b|noon\b|midnight\b),?\s+(?:on\s+)?)?(?:(?:week|wk|w|day)\s*\d{1,2}\b[^\])(]{0,30}|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*,?\s+(?:of\s+)?(?:week|wk|w)\s*\d{1,2}\b[^\])(]{0,20}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[^\])(]{0,25}))/i.exec(t) || [])[1];
  if (!m || !m.trim()) return null;
  const s = m.replace(/^((on|by|at)\s+)/i, "").trim(), o = { text: s, cal: s.search(CAL) >= 0 };
  let x = s.replace(CAL, " "), k;
  if (p && !o.cal && !/\b(week|wk|w)\s*\d/i.test(s) && /\b(sun|mon|tue|wed|thu|fri|sat)/i.test(s)) {
    const b = p[1].slice(0, p[1].search(/\bdue\b/i));
    k = /\b(?:week|wk|w)\s*\d{1,2}[\s,;:–-]*$/i.exec(b);
    if (k && !/\b(open|start|from|releas|avail)/i.test(b)) x = k[0] + " " + x;
  }
  const take = (re) => {
    k = re.exec(x);
    if (k) x = x.replace(k[0], " ");
    return k;
  };
  if (take(/\b(?:week|wk|w)\s*0*(\d{1,2})\b/i)) o.week = +k[1];
  take(/\bday\s*\d{1,2}\b/i);
  if (take(/\b(sun|mon|tue|wed|thu|fri|sat)(day|s|sday|nesday|r|rs|rsday|urday)?\b/i)) o.day = k[1].toLowerCase();
  let h = -1, n = 0;
  if (take(/\b(\d{1,2}?)(?:[:.]?(\d\d))?\s*([ap])\.?m\b/i)) {
    h = +k[1] % 12 + (/p/i.test(k[3]) ? 12 : 0);
    n = +(k[2] || 0);
  } else if (take(/\b([01]?\d|2[0-4])[:.]?([0-5]\d)(?=\s*(?:h|hrs?|hours)\b|\b)(?!\s*(?:words?|characters?|marks?|points?)\b)\s*(h|hrs?|hours)?\b/i)) {
    h = +k[1];
    n = +k[2];
  } else if (/\bnoon\b/i.test(x)) h = 12;
  else if (/\bmidnight\b/i.test(x)) h = 24;
  if (h >= 24) {
    h = 23;
    n = 59;
  }
  if (h >= 0) o.time = clock(h, n);
  if (o.week && o.day) o.text = said(o.day, "Week " + o.week, o.time);
  else if (o.week && o.cal) o.text = "Week " + o.week;
  if (o.week) o.cal = false;
  return o;
}
const TOPIC = /^\s*-?\s*(confidence|significance|ci\b|level|off\b|rule|trim|percentile|quantile|var\b|value|of\b|more|less|increase|decrease|growth|chance|probab|discount|rate|return|interest|tax|margin|owned)/i;
function weightAt(t) {
  let best = null;
  for (const m of t.matchAll(/(?<![\d.])(\d{1,3}(?:\.\d{1,2})?)\s*%/g)) {
    if (+m[1] > 100) continue;
    const a = t.slice(0, m.index), z = t.slice(m.index + m[0].length);
    const s = /\b(weight\w*|worth|counts?( for)?|carries)\W*$/i.test(a) || /^\s*(weight\w*|of (the |your )?(final|total|overall|grade|course|marks?|module))/i.test(z) ? 4 : /[(\[,;|·–-]\s*$/.test(a) && /^\s*([)\],;|·–-]|$)/.test(z) ? 3 : /^\s*([(\[][^()\[\]]*[)\]]\s*)*$/.test(z) ? 2 : TOPIC.test(z) ? 0 : 1;
    if (s && (!best || s > best.s)) best = { s, v: +m[1], from: m.index, to: m.index + m[0].length };
  }
  return best;
}
const weightIn = (t) => {
  const w = weightAt(t);
  return w ? w.v : null;
};
const CODE = /\b(?!AY|SEM)[A-Z]{2,4}\d{4}[A-Z]?\b/g, taskName = (t) => {
  t = plainTitle(t);
  const w = weightAt(t);
  return (w ? t.slice(0, w.from) + t.slice(w.to) : t).replace(/\((?=[^()]*\bdue\b)[^()]*\)/gi, "").replace(/[\s,;:–-]*\bdue\b[\s:]+((on|by|at|the|end|of)\s+)*(?:(?:\d{1,2}(?:[:.]?\d\d)?\s*[ap]\.?m\b\.?|[0-2]\d[:.]?[0-5]\d(?:\s*h(?:rs?|ours)?)?\b|noon\b|midnight\b),?\s+(?:on\s+)?)?((sun|mon|tue|wed|thu|fri|sat)[a-z]*,?\s+(of\s+)?)?(week|wk|w)\s*\d{1,2}\b(\s*,?\s*\(?(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b\)?)?(\s*,?\s*(by\s+|at\s+)?(\d{1,2}([:.]?\d\d)?\s*[ap]\.?m\b\.?|noon\b|midnight\b|[0-2]\d[:.]?[0-5]\d(?=\s*(h|hrs?|hours)\b|\b)(?!\s*(words?|characters?|marks?|points?)\b)(\s*(h|hrs?|hours)\b)?)(\s*SGT\b)?)?(?=\s*($|[()\[\],;:|·]|[–-]\s))/i, " ").replace(/\(\s*(no submission required|individual|group|one member submits|submit via[^()]*)\s*\)/gi, "").replace(/([(\[])\s*[,;:]+\s*/g, "$1").replace(/\s*[,;:]+\s*([)\]])/g, "$1").replace(/\(\s*\)|\[\s*\]/g, "").replace(/([-–—:·|])(\s+[-–—:·|])+(?=\s)/g, "$1").replace(/\[([^\]]*)\]/g, "$1").replace(/\s*[:·-]\s*(?=$)/, "").replace(/\s+([:,])/g, "$1").replace(/\s+/g, " ").replace(/^[\s:·-]+|[\s:·,-]+$/g, "").trim();
};
export const CLASS = (key) => /-(SEM|TUT|LAB)-?\d+$/i.test(key || "");
function oneCode(o) {
  const c = o.code.toUpperCase().replace(/\s+/g, ""), L = o.codes.filter((x) => x !== c);
  if (!L.length || !o.codes.includes(c)) return (t) => t;
  const w = (x) => x.replace(/^([A-Z]+)(\d)/, "$1 ?$2"), J = "\\s*(?:/|&|\\band\\b|-|–)?\\s*", X = L.map(w).join("|"), a = new RegExp(`\\b(?:(?:${X})\\b${J})+(?=${w(c)}\\b)`, "gi"), b = new RegExp(`(\\b${w(c)})\\b(?:${J}\\b(?:${X}))+\\b`, "gi");
  return (t) => t.split(/((?:https?:|mailto:|www\.)\S+)/i).map((x, i) => i % 2 ? x : x.replace(a, "").replace(b, "$1")).join("");
}
const headOf = (h, P) => {
  const m = /<title[^>]*>([^<]*)<\/title>/i.exec(h);
  return m ? plainTitle(scrub(words(["p", ...blocks("<p>" + m[1] + "</p>", P)]), P)).slice(0, 90) : "";
};
export async function plan(zip, X, sems, tell = () => {
}, H = null) {
  const P = X.priv, codes = [...new Set(X.name.match(CODE) || X.key.match(CODE) || [])];
  const name = X.name.replace(/\[[^\]]*\]|\bAY ?\d\d.*$|\bclass \d+\b/gi, "").replace(/^[\s\w/-]*?[A-Z]{2,4}\d{4}[A-Z]?(\/[A-Z]{2,4}\d{4}[A-Z]?)*[\s:-]*/, "").replace(/\s+/g, " ").trim();
  const o = { code: codes.join("/") || X.key.slice(0, 12), codes, name, from: X.name, units: [], tasks: [], out: [], priv: P, counted: X.counted, files: X.files, dates: 0, asks: [], hold: [] };
  const live = (n) => {
    if (!n.hidden) return true;
    if (n.title) o.out.push({ name: plainTitle(n.title).slice(0, 90), why: n.why || "Hidden from students on the course site.", n: count(n) });
    return false;
  }, count = (n) => 1 + n.kids.reduce((s, k) => s + count(k), 0);
  const seen = /* @__PURE__ */ new Map(), use = (b, where) => {
    for (const x of b) if (x.file) {
      const f = X.files.get(x.file);
      if (!f) {
        x.gone = true;
        o.out.push({ name: x.name || "A file", why: `Named on "${where}", but the export doesn't hold it.`, n: 1 });
        continue;
      }
      const e = ext(f.name) || ext(f.at), like = !!x.name && !!e && ext(x.name) === e, was = [f.name, x.name].filter(Boolean);
      f.name = like ? x.name : f.name || (x.name || "File") + (e ? "." + e : "");
      f.aka = [.../* @__PURE__ */ new Set([...f.aka || [], ...was])].filter((n) => n !== f.name);
      f.type = f.type || TYPE(f.name);
      f.on = f.on || where;
      if (x.pic && f.type === "pic") f.pic = true;
    }
    return b;
  };
  const text = async (n, where) => {
    const b = use(blocks(n.body, P), where), r = [], L = [];
    for (const x of b) {
      const f = x.file && X.files.get(x.file);
      const fn = f ? both(f) : "", doubt = !!f && ([PEOPLE, PAST, NAMES, PAST2, WEAK, STAFF].some((x2) => x2.test(fn)) || [f.name, ...f.aka || []].some((x2) => NUMBER.test(x2)) || !n.opens && ANSWER(fn) && !ANSWER(plainTitle(n.title)));
      if (f && !doubt && /^html?$/.test(ext(f.name) || ext(f.at)) && f.size < 3e6) {
        f.read = true;
        const H2 = await zip.text(f.at), T = use(blocks(H2, P), where), W = T.filter((x2) => !x2.file), long = W.reduce((n2, x2) => n2 + words(x2).length, 0);
        L.push({ f: headOf(H2, P) || f.name.replace(/\.html?$/i, ""), T, W, long: long > 4e3, n: long });
        r.push(L[L.length - 1]);
        continue;
      }
      if (!x.gone) r.push(x);
    }
    const own = b.reduce((s, x) => s + (x.file ? 0 : words(x).trim().length), 0) + L.reduce((s, x) => s + (x.long ? 0 : x.n), 0);
    for (let i2 = r.length; i2--; ) if (r[i2].T) {
      const { f, T, W, long } = r[i2];
      r.splice(i2, 1, ...long && own > 80 ? [["fold", ["b", f], ...W], ...T.filter((x) => x.file)] : T);
    }
    if (web(n.url || "") && scrub(n.url, P) === n.url) r.push(["p", ["a", web(n.url), plainTitle(n.title) || n.url]]);
    return r;
  };
  const split = (t) => {
    t = plainTitle(t);
    const m = UNIT.exec(t);
    if (m) return [`${cap(m[1].toLowerCase())} ${+m[2]}`, t.slice(m[0].length).replace(/\[[^\]]*\]/g, "").replace(/^[\s:·–—-]+/, "").replace(/\s+/g, " ").trim(), +m[2]];
    const c = t.split(/\s+[-–—(:]\s*|\s*\(/)[0];
    return c.length <= 40 ? [c, t.slice(c.length).replace(/\([^()]*\)/g, "").replace(/^[\s:·–—-]+/, "").trim(), 0] : [t.split(":")[0].slice(0, 40).replace(/\s\S*$/, ""), t, 0];
  };
  const isWork = (n) => n.test !== void 0 || (n.handler || "").startsWith("asmt-"), generic = (t) => !t || t === "ultraDocumentBody";
  const worky = (n) => isWork(n) || weightIn(plainTitle(n.title)) !== null || !!dueIn(plainTitle(n.title)), DATE = (s) => new Date(dayNo(s) * 864e5).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
  const when = (n) => {
    const l = place(n.opens, sems);
    return !n.opens || !l && sems.some((x) => {
      const d = dayNo(x.w1) - dayNo(n.opens);
      return d > 0 && d <= 60;
    }) ? "" : l ? tag(l) : "?";
  }, hold = (p, n) => {
    const t = plainTitle(n.title || "");
    p.opens = "?";
    p.why = n.opens ? `It opens on ${DATE(n.opens)} on NTULearn, in a semester I don't have.` : ANSWER(t) ? "Its name says it holds answers." : WEAK.test(t) ? "Its name says it may hold other students' work or names." : "It stands in a folder of answers.";
    o.hold.push(p);
    return p;
  };
  const lose = (n, why) => {
    o.out.push({ name: plainTitle(n.title).slice(0, 90), why, n: count(n) });
    const all = (x) => {
      for (const b of use(blocks(x.body, {}), "")) if (b.file && X.files.get(b.file)) X.files.get(b.file).shut = true;
      x.kids.forEach(all);
    };
    all(n);
  };
  const others = (n) => {
    const t = plainTitle(n.title);
    if (PAST.test(t)) lose(n, "It may hold other students' work.");
    else if (PEOPLE.test(t)) lose(n, "Its name says it may list students.");
    else return false;
    return true;
  };
  const asTask = async (n, body, unit2) => {
    const t = plainTitle(n.title), d0 = goodDue(t) || n.said || dueIn(t), d = d0 && !d0.cal ? d0 : null, l = place(n.due, sems), L = l && { text: said(l.day, l.recess ? "the recess week" : "Week " + l.week, l.time), time: l.time, ...l.in ? { week: l.week, day: l.day } : {} };
    const k = { name: taskName(t) || t, weight: weightIn(t), team: /\bindividual\b/i.test(t) ? "Individual" : /\b(group|team)\b/i.test(t) ? "Group" : "", many: !!n.many, stages: n.stages || [], due: null, body, unit: unit2, test: !!n.test, on: !!n.test || isWork(n), yes: true };
    if (!d) k.due = L;
    else {
      const own = d.week && d.day ? { text: d.text, time: d.time || "", ...d.week >= 1 && d.week <= 13 ? { week: d.week, day: d.day } : {} } : { text: d.text };
      if (!l) k.due = own;
      else if (d.week && (l.recess || d.week !== l.week) || d.day && d.day !== l.day || d.time && d.time !== l.time) {
        k.due = own;
        k.two = [d.text, L.text];
        k.alt = L;
      } else k.due = d.week ? L : { ...L, text: `${d.text} (${L.text})` };
    }
    if (!k.due && !k.many && (n.due || d0)) k.lost = n.due ? DATE(n.due) : d0.text;
    if (n.rival && !k.two && k.due && k.due.text !== n.rival.text) {
      k.two = [k.due.text, n.rival.text];
      k.alt = n.rival;
      k.titles = true;
    }
    if (n.timed) o.out.push({ name: t.slice(0, 90), why: "Students see it only for a time: Aria shows its name, weight and due date, not what is in it.", n: 1 });
    o.tasks.push(k);
    return k;
  };
  const inside = (x, L = []) => {
    for (const y of x.kids) {
      if (!live(y) || others(y)) continue;
      const t = plainTitle(y.title);
      if (!worky(y) && (ANSWER(t) || WEAK.test(t))) {
        lose(y, ANSWER(t) ? "Its name says it holds answers. It stays on the course site." : "Its name says it may hold other students' work or names. It stays on the course site.");
        continue;
      }
      L.push(y);
      inside(y, L);
    }
    return L;
  };
  const wordsOf = async (L, at, where) => {
    const b = [];
    for (const x of L) {
      if (x.opens > at) {
        o.out.push({ name: plainTitle(x.title).slice(0, 90), why: "It opens later than the assignment it belongs to: it stays on the course site.", n: 1 });
        continue;
      }
      b.push(...await (isWork(x) ? use(blocks(x.body, P), where) : text(x, where)));
    }
    return b;
  };
  const goodDue = (t) => {
    const d = dueIn(plainTitle(t));
    return d && !d.cal ? d : null;
  }, off = (a, b) => ["week", "day", "time"].some((k) => a[k] && b[k] && a[k] !== b[k]);
  const twin = (a, b) => {
    const k = (t) => taskName(t).toLowerCase().replace(/\b(week|wk|w)\s*\d+\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim(), x = k(a), y = k(b), no = (s) => s.replace(/\b(homework|hw|assignment|quiz|exercise|task) \d+\b/, "$1");
    return x === y || no(x) === no(y) && (x === no(x) || y === no(y)) && /^\S+ \S/.test(no(x)) || !x || /^(submissions?|submit|uploads?|hand ?in|drop ?box|instructions?|briefs?|details|questions?)( (link|folder|here|box|point|page))?$/.test(x);
  };
  const deep = (k) => k.kids.filter((x) => !x.hidden).flatMap((x) => [x, ...deep(x)]), mark = (t) => /\bindividual\b/i.test(t) ? "individual" : /\b(group|team)\b/i.test(t) ? "group" : "";
  const joined = (k) => {
    if (!goodDue(k.title)) return false;
    const P2 = deep(k).filter(worky), W = P2.filter(isWork), t = (x) => plainTitle(x.title);
    return W.length > 0 && P2.every((x) => weightIn(t(x)) === null) && new Set(P2.map((x) => x.opens)).size === 1 && P2.every((x) => isWork(x) || twin(x.title, k.title)) && (W.length < 2 || W.every((x) => !x.due && !dueIn(t(x)) && !mark(t(x))));
  };
  const whole = (k) => {
    const t = plainTitle(k.title);
    return weightIn(t) !== null && !/^\W*((the|all|weekly|individual|group|graded|course|class|continuous|your)\s+)*(assignments|assess(ed|ments?)|homeworks?|coursework|submissions)\W*$/i.test(taskName(t)) && deep(k).every((x) => weightIn(plainTitle(x.title)) === null);
  }, unused = (k) => {
    const t = plainTitle(k.title);
    o.out.push({ name: t.slice(0, 90), why: "Its weight is not used: several pieces of work stand in it. Type their weights yourself.", n: 1 });
  };
  const parts = (w, body) => {
    const L = [...new Set(w.filter(isWork).map((x) => {
      const t = plainTitle(x.title), m = [weightIn(t) !== null ? weightIn(t) + "%" : "", mark(taskName(t)) ? "" : mark(t)].filter(Boolean).join(", ");
      return generic(x.title) ? "" : taskName(t) + (m ? ` (${m})` : "");
    }).filter(Boolean))];
    if (L.length > 1) body.push(["p", `It has ${L.length} parts: ${L.join("; ")}.`]);
  };
  const stage = (n, body, x, d) => {
    const name2 = taskName(x.title) || plainTitle(x.title), b = ["p", `${name2}: due ${d.text}.`];
    body.push(b);
    (n.stages = n.stages || []).push({ name: name2, b, text: d.text, time: d.time || "", ...d.week >= 1 && d.week <= 13 && d.day ? { week: d.week, day: d.day } : {} });
  };
  const dates = (n, w, body) => {
    const o0 = goodDue(n.title), W = w.filter(isWork);
    if (o0) for (const x of w) {
      const l = W.length > 1 ? place(x.due, sems) : null, d = goodDue(x.title) || l && { text: said(l.day, l.recess ? "the recess week" : "Week " + l.week, l.time), week: l.in ? l.week : -1, day: l.day, time: l.time };
      if (!d || !off(d, o0)) continue;
      if (W.length < 2 && (isWork(x) || deep(x).some(isWork)) || !isWork(x) && twin(x.title, n.title)) n.rival = n.rival || { text: d.text, time: d.time || "", ...d.week >= 1 && d.week <= 13 && d.day ? { week: d.week, day: d.day } : {} };
      else stage(n, body, x, d);
    }
    if (!o0) {
      const D = w.map((x) => {
        const d = dueIn(plainTitle(x.title)), l = place(x.due, sems);
        return [x, d && !d.cal ? d : null, l && said(l.day, l.recess ? "the recess week" : "Week " + l.week, l.time)];
      }), T = [...new Set(D.map((d) => d[1] ? d[1].text : d[2]).filter(Boolean))], N = [...new Set(w.map((x) => x.due).filter(Boolean))];
      if (T.length === 1) {
        const d = D.find((x) => x[1]);
        if (d) n.said = d[1];
        if (!n.due && N.length === 1) n.due = N[0];
      } else if (T.length && !n.due) {
        n.many = true;
        for (const [x, d, l] of D) if (d || l) {
          const q = place(x.due, sems);
          stage(n, body, x, d || { text: l, week: q.in ? q.week : -1, day: q.day, time: q.time });
        }
      }
    } else if (!n.due) {
      const N = [...new Set(w.map((x) => x.due).filter(Boolean))];
      if (N.length === 1) n.due = N[0];
    }
  };
  const workIn = async (k, up = null) => {
    if (!live(k)) return;
    const kt = plainTitle(k.title);
    if (/\bno homework\b(?!\s*but)/i.test(kt)) return void o.out.push({ name: kt.slice(0, 90), why: "It says there is no homework.", n: count(k) });
    if (others(k)) return;
    if (ANSWER(kt) && !worky(k)) return lose(k, "Its name says it holds answers. It stays on the course site.");
    const kids = k.kids.filter((x) => live(x) && !others(x)), has = (x) => worky(x) || x.kids.some((y) => !y.hidden && has(y)), W = kids.filter(has), one = weightIn(kt) !== null && !W.some((x) => weightIn(plainTitle(x.title)) !== null) || joined(k), many = weightIn(kt) === null && deep(k).filter((x) => weightIn(plainTitle(x.title)) !== null).length > 1, mine = goodDue(kt) || up;
    if ((W.length > 1 || many) && !one) {
      if ((await wordsOf([k], k.opens, kt)).length) o.out.push({ name: kt.slice(0, 90), why: "The words of a folder: only the work in it is shown.", n: 1 });
      for (const x of kids) await workIn(x, mine);
      return;
    }
    const all = inside({ kids }), w = all.filter(worky), first = w[0], at = [k, ...w].map((x) => x.opens).sort().pop();
    const n = { title: !worky(k) && w.length === 1 && (weightIn(plainTitle(first.title)) !== null || dueIn(plainTitle(first.title))) && taskName(first.title) ? first.title : k.title, due: k.due, test: k.test, handler: isWork(k) ? k.handler : w.filter(isWork).map((x) => x.handler)[0], opens: at, timed: k.timed };
    if (n.test === void 0) n.test = w.map((x) => x.test).find((x) => x !== void 0);
    const body = await wordsOf([k, ...all], at, kt);
    dates(n, w, body);
    if (up && up.week && (worky(k) || w.length) && !dueIn(plainTitle(n.title)) && !n.said && !n.due && !n.many) n.said = up;
    parts(w, body);
    if (!body.length && !worky(k) && !w.length) return void o.out.push({ name: kt.slice(0, 90), why: "Nothing I can show: it stays on the course site.", n: 1 });
    const t = await asTask(n, body, "");
    t.opens = when(n);
    if (t.opens === "?") hold(t, n);
  };
  const unit = async (n, [name2, title, no], ans) => {
    const u = { name: name2, title, no, blocks: [], later: [], on: true, opens: "", tasks: [], odd: [] }, nt = plainTitle(n.title), sols = ans || ANSWER(nt);
    ans = !n.opens && (ans || WEAK.test(nt) || (no ? ONLYANS.test(title) : ANSWER(nt)));
    if (!title) {
      const k = n.kids.filter((x) => !x.hidden && x.opens === n.opens).map((x) => plainTitle(x.title)).find((x) => !generic(x) && !same(x, n.title) && ![PAST, PEOPLE, WEAK].some((y) => y.test(x)) && !ANSWER(x));
      if (k) {
        u.title = title = split(k)[1] || k;
        u.guess = true;
      }
    }
    u.opens = when(n);
    if (u.opens === "?" && no && !sols && name2.startsWith("Week")) {
      u.opens = "W" + String(Math.max(0, no - 1)).padStart(2, "0");
      u.note = `Its date (${DATE(n.opens)}) is from another semester: it opens one week ahead of its week.`;
    } else if (u.opens === "?" || ans) hold(u, n);
    let here = when(n);
    const add = async (x, d, held, up = null) => {
      if (x !== n && !live(x)) return;
      const t = plainTitle(x.title), at = when(x);
      if (x !== n && others(x)) return;
      let to = u.blocks;
      const shut = x !== n && !isWork(x) && !x.opens && !held && !ans && (ANSWER(t) || WEAK.test(t));
      if (x !== n && (at !== here || at === "?" && x.opens !== n.opens || shut)) {
        const p = { name: t, blocks: [], opens: at };
        if (at === "?" || shut) hold(p, x);
        u.later.push(p);
        to = p.blocks;
      }
      const subs = x === n && no || isWork(x) || weightIn(t) === null && !dueIn(t) ? [] : inside(x), w = subs.filter(isWork);
      if (w.length && (x !== n || weightIn(t) !== null || (goodDue(t) || {}).week) && w.every((y) => y.opens === x.opens) && (w.length === 1 || joined(x) || whole(x))) {
        const k0 = { title: x.title, due: w.length === 1 ? w[0].due : "", test: w[0].test, handler: w[0].handler, opens: x.opens }, b = await wordsOf([x, ...subs], x.opens, t);
        dates(k0, subs.filter(worky), b);
        parts(w, b);
        const k = await asTask(k0, b, u.name);
        k.of = u;
        u.tasks.push(k);
        to.push({ task: k });
        return;
      }
      if (w.length > 1 && weightIn(t) !== null && w.every((y) => weightIn(plainTitle(y.title)) === null)) unused(x);
      if (isWork(x) || x.timed || x !== n && !x.kids.length && weightIn(t) !== null && goodDue(t) && !works.has(key(t))) {
        if (up && up.week && !dueIn(t) && !x.due) x.said = up;
        const k = await asTask(x, isWork(x) || x.timed ? use(blocks(x.body, P), t) : await text(x, t), u.name);
        k.of = u;
        u.tasks.push(k);
        to.push({ task: k });
        return;
      }
      const body = await text(x, t);
      if (x !== n && !generic(x.title) && !same(t, n.title) && !same(t, title) && d && to === u.blocks && body.length && !x.page) to.push(["h3", t]);
      to.push(...body);
      if (x !== n && !body.length && !x.kids.length && !generic(x.title)) o.out.push({ name: t.slice(0, 90), why: "Nothing I can show: it stays on the course site.", n: 1 });
      const was = u.blocks, wh = here;
      if (to !== was) {
        u.blocks = to;
        here = at;
      }
      for (const k of x.kids) await add(k, d + 1, held || shut || at === "?", goodDue(t) || up);
      u.blocks = was;
      here = wh;
    };
    await add(n, 0);
    if (no) {
      const see = (t) => {
        const m = UNIT.exec(plainTitle(t));
        if (m && m[1].toLowerCase() === name2.split(" ")[0].toLowerCase() && +m[2] !== no && !u.odd.includes(t)) u.odd.push(t);
      };
      for (const k of n.kids) see(k.title);
      for (const b of u.blocks) if (b.file && X.files.get(b.file)) see(X.files.get(b.file).name);
    }
    return u;
  };
  const key = (t) => taskName(t).toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(instructions?|briefs?|details|questions?|submissions?|reminder|information|info)\b/g, " ").replace(/\s+/g, " ").trim(), works = new Set(X.tree.flatMap((x) => [x, ...deep(x)]).filter((x) => !x.hidden && (isWork(x) || x.timed)).map((x) => key(x.title)));
  const same = (a, b) => {
    const k = (s) => plainTitle(s).toLowerCase().replace(/\[[^\]]*\]|[^a-z0-9]+/g, " ").trim();
    a = k(a);
    b = k(b);
    return a.includes(b) || b.includes(a) || a.slice(0, 7) === b.slice(0, 7) && UNIT.test(a);
  };
  const numbered = (n) => n.kids.filter((k) => !k.hidden && UNIT.test(plainTitle(k.title))).length;
  let i = 0;
  for (const n of X.tree) {
    tell(i++ / X.tree.length);
    if (!live(n)) continue;
    const t = plainTitle(n.title);
    if (!UNIT.test(t) && others(n)) continue;
    if (n.kids.length && !n.page && WORK.test(t) && !UNIT.test(t)) {
      const subs = (x) => x.kids.reduce((s, y) => s + (y.hidden ? 0 : (isWork(y) || y.timed ? 1 : 0) + subs(y)), 0);
      if ((weightIn(t) !== null || dueIn(t)) && (subs(n) <= 1 || joined(n) || whole(n))) await workIn(n);
      else for (const k of n.kids) await workIn(k, goodDue(t));
    } else if (n.kids.length && !n.page && !UNIT.test(t) && numbered(n) >= 2) {
      for (const k of n.kids) if (live(k)) o.units.push(await unit(k, split(k.title), ANSWER(t)));
    } else o.units.push(await unit(n, split(n.title)));
  }
  o.units = o.units.filter((u) => u.blocks.length || u.later.length || (o.out.push({ name: u.name, why: "The page is empty.", n: 1 }), false));
  {
    const c = {};
    for (const u of o.units) if (u.no) {
      const w = u.name.split(" ")[0];
      c[w] = (c[w] || 0) + 1;
    }
    o.dated = o.units.some((u) => u.opens);
    o.word = Object.entries(c).sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || "Part";
  }
  {
    const c = {};
    for (const u of o.units) c[u.title.toLowerCase()] = (c[u.title.toLowerCase()] || 0) + 1;
    for (const u of o.units) if (!u.title && u.no || u.title && c[u.title.toLowerCase()] > 2) {
      const L = u.blocks.filter((x) => x.file && X.files.get(x.file) && !/^screenshot/i.test(X.files.get(x.file).name)).map((x) => X.files.get(x.file)).sort((a, b) => (b.type === "pdf") - (a.type === "pdf")).map((f) => base(f.name).replace(UNIT, "").replace(/\bv\d+\b|\(\d+\)|[_]+/g, " ").replace(/^[\s:·–—-]+|[\s-]+$/g, "").replace(/\s+/g, " ").trim()).filter((s) => /[a-z]{3}/i.test(s) && s.length < 70 && s.replace(/\D/g, "").length < 8);
      u.guess = true;
      u.title = L[0] || (c[u.title.toLowerCase()] > 2 ? "" : u.title);
    }
  }
  {
    const now = new Set(o.units.filter((u) => u.opens !== "?").flatMap((u) => u.blocks).concat(o.tasks.flatMap((k) => k.body)).map((b) => b.file));
    for (const u of o.units) for (const p of [u, ...u.later]) for (const b of p.blocks) if (b.file && !now.has(b.file)) X.files.get(b.file).late = true;
  }
  const used = [...X.files.values()].filter((f) => f.on && !f.read);
  i = 0;
  for (const f of used) {
    tell(i++ / used.length, f.name);
    await judge(zip, f, H);
    if (f.go === OUT) o.out.push({ name: f.name.replace(NUMBER, "(student number)"), why: f.why, n: 1 });
    else if (f.ask) o.asks.push(f);
  }
  o.used = used;
  for (const k of o.tasks) if (k.two) o.asks.push(k);
  {
    const y = new RegExp(`\\b\\d{1,2}(st|nd|rd|th)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\b,? ?(20\\d\\d)?|\\b20\\d\\d-\\d\\d-\\d\\d\\b`, "gi");
    for (const u of [...o.units, ...o.units.flatMap((u2) => u2.later), ...o.tasks]) for (const b of u.blocks || u.body) o.dates += (words(b).match(y) || []).length;
    for (const k of o.tasks) if (/\b20\d\d\b/.test(k.name)) o.dates++;
  }
  return o;
}
const tag = (l) => {
  let { week, recess, day } = l;
  if (day !== "mon") {
    if (recess) {
      recess = false;
      week++;
    } else week++;
  }
  return "W" + String(Math.max(0, week)).padStart(2, "0") + (recess ? "R" : "");
};
const enc = (o) => new TextEncoder().encode(typeof o === "string" ? o : JSON.stringify(o)), hex = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
export const b64u = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function lock(key, name, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), k = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]), c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc(name) }, k, data)), r = new Uint8Array(12 + c.length);
  r.set(iv);
  r.set(c, 12);
  return r;
}
export function passages(src, sec, text, more = {}) {
  const out = [];
  let cur = "", n = 0;
  const put = () => {
    if (cur.trim().split(/\s+/).length >= 4) out.push({ src, sec, text: cur, ...more });
    cur = "";
    n = 0;
  };
  for (const b of text.split(/(?=\n[\t\v]?)|(?<=[.!?])(?=\s+[A-Z“"(])/)) {
    const k = b.trim().split(/\s+/).length;
    if (n && n + k > 220) put();
    cur += b;
    n += k;
  }
  put();
  return out;
}
function pageWords(src, name, text, more) {
  const P = text.split(/^Page (\d+):\n/m), L = [];
  if (P.length < 3) return passages(src, name, text, more);
  for (let i = 1; i < P.length; i += 2) L.push([+P[i], P[i + 1].split("\n").map((x) => x.trim()).filter(Boolean)]);
  const c = {};
  for (const [, l] of L) for (const x of new Set(l.map((x2) => x2.replace(/\d+/g, "#")))) c[x] = (c[x] || 0) + 1;
  const often = (x) => c[x.replace(/\d+/g, "#")] > Math.max(3, L.length * 0.4);
  const out = [];
  let from = 0, to = 0, cur = "";
  const put = () => {
    if (cur) out.push(...passages(src, `${name}, page${to > from ? "s" : ""} ${from}${to > from ? "–" + to : ""}`, cur, more));
    cur = "";
  };
  for (const [n, l] of L) {
    const t = l.filter((x) => !often(x)).map((x) => x.replace(/\bhttps?:\S+(\s\S*[/=_%-]\S*)*/g, "").trim()).filter(Boolean).reduce((o, x, i, L2) => o + (!i ? "" : /^[•▪◦●–-]\s|^\d{1,2}[.)]\s/.test(x) ? "\n	" : L2[i - 1].length > 45 && !/[.:;?!]$/.test(L2[i - 1]) ? " " : "\n") + x.replace(/^[•▪◦●–-]\s+/, ""), "");
    if (!t) continue;
    if (cur && (cur + t).split(/\s+/).length > 200) put();
    if (!cur) from = n;
    to = n;
    cur += "\n" + t;
  }
  put();
  return out;
}
const latin = new TextDecoder("latin1");
export async function whoIn(b, name = "", o = { n: /* @__PURE__ */ new Set(), m: /* @__PURE__ */ new Set(), dark: false, left: 2e8 }, depth = 0) {
  if ((o.left -= b.length) < 0) {
    o.dark = true;
    return o;
  }
  const s = latin.decode(b), at = s.slice(0, 8);
  const scan = (t) => {
    for (const x of t.matchAll(/(?<![A-Za-z0-9])[A-Z]\d{7}[A-Z](?![A-Za-z0-9])/g)) o.n.add(x[0]);
    for (const x of t.matchAll(/[\w.+-]+@e\.ntu\.edu\.sg\b/gi)) o.m.add(x[0].toLowerCase());
  };
  const press = (t) => {
    if (theirs(t)) o.press = true;
  };
  if (at.startsWith("PK")) {
    if (depth > 3) {
      o.dark = true;
      return o;
    }
    let z;
    try {
      z = await openZip(new Blob([b]));
    } catch (e) {
      o.dark = true;
      return o;
    }
    for (const [k, f] of z.files) {
      if (/\/$|__MACOSX|\.DS_Store/.test(k) || /\.(png|jpe?g|gif|emf|wmf|tiff?|mp4|mov|m4a|mp3|wav|ttf|odttf|fntdata)$/i.test(k)) continue;
      if (f.locked || f.size > o.left) {
        o.dark = true;
        continue;
      }
      try {
        const c = await z.bytes(k);
        if (/\.(xml|rels|vml)$/i.test(k)) {
          const t = (/rels$/i.test(k) ? latin.decode(c) : "") + new TextDecoder().decode(c).replace(/<\/(?:\w+:)?(p|c|si|tr|tc|row|t)>/g, (m, t2) => t2 === "t" ? "" : " ").replace(/<[^>]+>/g, "");
          scan(t);
          if (depth) press(t);
        } else await whoIn(c, k, o, depth + 1);
      } catch (e) {
        o.dark = true;
      }
    }
    return o;
  }
  if (b[0] === 31 && b[1] === 139) {
    try {
      await whoIn(new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), name, o, depth + 1);
    } catch (e) {
      o.dark = true;
    }
    return o;
  }
  if (/^(BZh|\xFD7zXZ|7z\xBC\xAF|Rar!)/.test(at)) {
    o.dark = true;
    return o;
  }
  if (at.startsWith("%PDF") && depth) {
    let t = "";
    try {
      t = o.pdf ? (await o.pdf(b.slice())).text : "";
    } catch (e) {
    }
    if (t.trim().length < 40 || t.length >= 19e5) o.dark = true;
    else {
      scan(t);
      press(t);
    }
  }
  scan(s);
  if (s.includes("\0")) scan(s.replace(/([\x09\x20-\x7e])\0/g, "$1"));
  if (/E\0?n\0?c\0?r\0?y\0?p\0?t\0?e\0?d\0?P\0?a\0?c\0?k\0?a\0?g\0?e/.test(s)) o.dark = true;
  return o;
}
const RUNS = (b) => /^(MZ|\x7fELF|\xCF\xFA\xED\xFE|\xCE\xFA\xED\xFE|\xFE\xED\xFA|\xCA\xFE\xBA\xBE)/.test(latin.decode(b.subarray(0, 4)));
export async function make(zip, o, H, key, put1, tell = () => {
}) {
  const one = oneCode(o), tidy = (v) => JSON.parse(JSON.stringify(v), (k, x) => typeof x === "string" ? one(x) : x), encT = (v) => enc(tidy(v));
  const files = /* @__PURE__ */ new Map(), keep = async (n, b) => {
    files.set(n, b.length);
    await put1(n, b);
  }, id = o.code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+|-+$/g, "").replace(/^(?=x-|.$|$)/, "course-").replace(/-$/, "").slice(0, 28), kid = (await hex(key)).slice(0, 12), sealed = async (pre, aad, data) => {
    const b = await lock(key, aad, data), n = `${pre}.${(await hex(b)).slice(0, 10)}.bin`;
    await keep(n, b);
    return n;
  };
  const units = o.units.filter((u) => u.on && u.opens !== "?").map((u) => ({ ...u, later: u.later.filter((p) => p.opens !== "?") })), tasks = o.tasks.filter((k) => k.yes), people = [], weeks = [], P = {}, got = /* @__PURE__ */ new Map(), read = [], said2 = /* @__PURE__ */ new Map(), unread = [], broken1 = [], programs = [], dark = [], one1 = [], press = [];
  const shut = new Set(o.units.flatMap((u) => [u, ...u.later].filter((p) => !u.on || u.opens === "?" || p.opens === "?")).flatMap((p) => p.blocks).map((x) => x.task).filter(Boolean));
  const later = (t) => t > "W01" || t === "?";
  for (const k of tasks) k.held = shut.has(k) || later(k.opens || "");
  for (const u of units) for (const p of [u, ...u.later]) for (const x of p.blocks) if (x.task) x.task.held = later(p.opens || "");
  for (const k of tasks) if (!k.of && k.held && k.opens !== "?" && k.body.length) {
    k.page = true;
    units.push({ name: k.name, title: "", no: 0, opens: k.opens, blocks: k.body, later: [] });
  }
  const all = units.flatMap((u) => [u, ...u.later]).flatMap((u) => u.blocks).concat(tasks.flatMap((k) => k.held ? [] : k.body), units.flatMap((u) => [u, ...u.later]).flatMap((p) => p.blocks.filter((x) => x.task && x.task.held && x.task.yes).flatMap((x) => x.task.body))).filter((x) => x.file).map((x) => o.files.get(x.file)), want = [...new Set(all)].filter((f) => f && f.go === IN);
  let done = 0;
  const sum = want.reduce((n, f) => n + f.size, 0) || 1;
  for (const f of want) {
    tell(done / sum, f.name);
    done += f.size;
    let b;
    try {
      b = await zip.bytes(f.at);
      if (b.length !== f.size) throw new Error("short");
    } catch (e) {
      f.go = SITE;
      broken1.push(f.name);
      continue;
    }
    if (RUNS(b)) {
      f.go = SITE;
      programs.push(f.name);
      continue;
    }
    const h = (await hex(b)).slice(0, 16);
    if (said2.has(h)) {
      got.set(f.id, said2.get(h));
      continue;
    }
    const g = { text: "" };
    let look = "";
    try {
      if (f.type === "pdf") look = g.text = (await H.pdf(b.slice())).text;
      else if (/^(word|slides|sheet)$/.test(f.type) && /x$/.test(ext(f.name))) {
        const r = await H.office(new Blob([b]));
        look = r ? r.text.replace(/^Slide (\d+): /gm, "Page $1:\n") : "";
        if (f.type !== "sheet") g.text = look;
      } else if (f.type === "data" && f.size < 5e6) look = new TextDecoder().decode(b);
      if (/^(pdf|word|slides)$/.test(f.type) && g.text.trim().length < 40) unread.push(f.name);
    } catch (e) {
      unread.push(f.name);
    }
    const who = await whoIn(b, f.name, { n: /* @__PURE__ */ new Set(), m: /* @__PURE__ */ new Set(), dark: false, left: 2e8, pdf: H.pdf });
    await whoIn(enc(look), "", who, 1);
    if (!f.rights && (f.ask || !f.said) && f.type !== "pic" && (who.press || theirs(look))) press.push(f.name);
    if (who.n.size >= 3 || who.m.size >= 5) {
      f.go = OUT;
      people.push(f.name);
      continue;
    }
    if (f.type !== "pic" && (who.dark || unread.includes(f.name))) dark.push(f.name);
    if (who.n.size || who.m.size) one1.push(f.name);
    g.at = await sealed("f" + h.slice(0, 8), "file", b);
    said2.set(h, g);
    got.set(f.id, g);
  }
  const show = (b) => b.map((x) => {
    if (x.task) return x.task.yes ? { task: x.task.name, due: x.task.due ? x.task.due.text : "", test: x.task.test, ...x.task.held && x.task.body.length ? { body: show(x.task.body) } : {} } : null;
    if (!x.file) return x;
    const f = o.files.get(x.file), g = got.get(x.file);
    if (!f || f.go === OUT) return null;
    return { file: f.name, bytes: f.size, type: f.type, ...g ? { at: g.at } : {}, ...x.pic && f.type === "pic" && g ? { pic: 1 } : {} };
  }).filter(Boolean);
  const know = (src2, title, b, more) => {
    const out = [];
    let sec = title, cur = "";
    const put2 = () => {
      if (cur.trim()) out.push(...passages(src2, sec, cur, more));
      cur = "";
    };
    const walk = (b2) => {
      for (const x of b2) {
        if (x.task && x.task.yes && x.task.held) {
          put2();
          out.push(...know(src2, x.task.name, x.task.body, more));
        }
        if (x.file || x.task) continue;
        if (x[0] === "h3" || x[0] === "h4") {
          put2();
          sec = words(x).trim().slice(0, 90) || title;
        } else if (x[0] === "fold" && x.some((y) => y[0] === "h3" || y[0] === "h4")) {
          put2();
          const was = sec;
          sec = words(x[1]).trim().slice(0, 90) || title;
          walk(x.slice(2));
          put2();
          sec = was;
        } else cur += words(x);
      }
    };
    walk(b);
    put2();
    const L = b.filter((x) => x.file && o.files.get(x.file) && o.files.get(x.file).go !== OUT && !x.pic).map((x) => o.files.get(x.file));
    if (L.length) out.push({ src: src2, sec: "Files", text: `
The files of ${src2}: ${L.map((f) => f.name + (f.go === SITE ? " (on the course site)" : "")).join("; ")}.`, alt: `files, slides, handout, data, download, materials for ${src2}`, ...more });
    for (const f of L) {
      const g = got.get(f.id);
      if (g && g.text && !read.includes(g)) {
        read.push(g);
        out.push(...pageWords(src2, f.name.replace(/\.\w+$/, ""), scrub(g.text, P), more));
      }
    }
    return out;
  };
  const KP = /* @__PURE__ */ new Map(), first1 = units.flatMap((u) => {
    const w = u.name, t = u.title && u.title !== u.name ? `${u.name}: ${u.title}` : u.name;
    return [[u, () => know(w, t, u.blocks, {})], ...u.later.map((l) => [l, () => know(l.name, l.name, l.blocks, {})])];
  }), learn = (L) => {
    for (const [k, f] of L) KP.set(k, f());
  };
  learn(first1.filter(([p]) => !later(p.opens || "")));
  learn(tasks.filter((k) => !k.held).map((k) => [k, () => know("Assignments", k.name, k.body, { always: true })]));
  learn(first1.filter(([p]) => later(p.opens || "")).sort((a, b) => a[0].opens < b[0].opens ? -1 : a[0].opens > b[0].opens ? 1 : 0));
  const as = (p, w) => KP.get(p).map((x) => ({ ...x, u: w }));
  const taken = new Set(units.filter((u) => u.no).map((u) => u.no));
  let next = Math.max(13, ...taken) + 1;
  const put = async (w, kind, name, title, opens, b, ps, of) => {
    const n = String(w).padStart(2, "0");
    weeks.push({ week: w, name, title, opens, kid, vocab: [], passages: ps.length, file: await sealed("w" + n, "w" + n, encT(ps)), page: await sealed("p" + n, "p" + n, encT(b)), ...kind ? { kind } : {}, ...of ? { of } : {}, n: b.filter((x) => x.file).length });
  };
  const once = /* @__PURE__ */ new Set();
  for (const u of units) {
    const w = u.no && !once.has(u.no) ? u.no : next++;
    once.add(w);
    await put(w, "", u.name, u.title || u.name, u.opens || "", show(u.blocks), as(u, w));
    for (const l of u.later) await put(next++, "part", l.name, l.name, l.opens, show(l.blocks), as(l, w), w);
  }
  const src = "Assignments", line = (k) => `
\v${k.name}:\v${[k.weight !== null ? k.weight + "%" : "", k.team && k.team.toLowerCase(), k.due ? "due " + k.due.text : ""].filter(Boolean).join(", ") || "no date given"}.`;
  if (tasks.length) {
    const ps = [], W = tasks.filter((k) => k.weight !== null), D = tasks.filter((k) => k.due), total = W.reduce((n, k) => n + k.weight, 0), a = { always: true }, table = first1.filter(([p]) => !later(p.opens || "")).flatMap(([p]) => KP.get(p).map((x) => ({ ...x, u: p, file: p.blocks.some((b) => b.file && o.files.get(b.file) && x.sec.startsWith(o.files.get(b.file).name.replace(/\.\w+$/, ""))) }))).find((x) => ((x.text.match(/\d\s*%/g) || []).length > 1 || (x.text.match(/(?<![\d.])[1-9]\d(?![\d.])/g) || []).length > 2) && /\bassessment (components?|structure)\b/i.test(x.text) && /\bweight(age|ing)?s?\b/i.test(x.text));
    if (W.length) ps.push({ src, sec: "How this course is marked", text: W.map(line).join("") + (total === 100 ? "" : `
These add up to ${total}%. Ask your lecturer about the rest.`), alt: "how is this course marked, what counts, weight, weightage, percentage, assessment, grading, components, marks, breakdown", ...a });
    else ps.push({ src, sec: "How this course is marked", text: "\nThe course site gives no weights for its assignments. " + (table ? `They stand ${table.file ? "in a file " : ""}on the page ${table.u.name}${table.file ? `: ${table.sec}` : ""}.` : "Look in the course outline, or ask your lecturer."), alt: "how is this course marked, what counts, weight, weightage, percentage, assessment, grading, components, marks, breakdown", ...a });
    if (D.length) ps.push({ src, sec: "When everything is due", text: D.map(line).join(""), alt: "when is everything due, deadlines, due dates, what do I hand in, submission dates, all assignments", ...a });
    for (const k of tasks) {
      ps.push({ src, sec: k.name, text: `
${k.name}.${k.weight !== null ? ` It counts ${k.weight}%.` : ""}${k.team ? ` ${k.team} work.` : ""}${k.due ? ` It is due ${k.due.text}.` : k.many ? " Its parts have due dates of their own." : k.lost ? " Look on the course site for its due date." : " The course site gives no due date for it."} ${k.on ? "Hand it in on the course site." : ""}`, alt: `when is ${k.name} due, deadline of ${k.name}, how much does ${k.name} count, ${k.name} weight`, task: { name: k.name, weight: k.weight, team: k.team, due: k.due ? k.due.text : "", week: k.due && k.due.week || 0, day: k.due && k.due.day || "" }, ...a });
      if (!k.held) ps.push(...KP.get(k));
      else if (k.stages.length) ps.push(...know(src, k.name, k.stages.map((x) => x.b), a));
    }
    await put(next++, "tasks", src, "What you hand in", "", tasks.map((k) => ({ name: k.name, weight: k.weight, team: k.team, due: k.due ? k.due.text : "", week: k.due && k.due.week || 0, day: k.due && k.due.day || "", on: k.on, unit: k.page ? k.name : shut.has(k) ? "" : k.unit, body: k.held ? k.stages.map((x) => x.b) : show(k.body), ...k.held && k.stages.length ? { open: 1 } : {}, ...k.held && k.body.length ? { later: 1 } : {} })), ps);
  }
  const site = "NTULearn", tn = (s) => s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), first = units.find((u) => u.no) || units[0], times = tasks.filter((k) => k.due && k.due.time).map((k) => k.due.time), time = times.sort((a, b) => times.filter((x) => x === b).length - times.filter((x) => x === a).length)[0] || "11:59 pm";
  const deadlines = tasks.filter((k) => k.due && k.due.week && k.due.week <= 13).map((k) => ({ weeks: [k.due.week, k.due.week], day: k.due.day, text: k.name, time: k.due.time || "" })).concat(tasks.flatMap((k) => k.stages.filter((x) => x.week).map((x) => ({ weeks: [x.week, x.week], day: x.day, text: `${k.name}: ${x.name}`, time: x.time })))), starts = [...tasks.some((k) => k.weight !== null) ? ["How is this course marked?"] : [], ...tasks.some((k) => k.due) ? ["What do I hand in, and when?"] : [], ...first ? [`What is ${first.name} about?`] : []];
  const undated = tasks.filter((k) => k.due && !(k.due.week && k.due.week <= 13)).map((k) => `${k.name} (${k.due.text})`).concat(tasks.flatMap((k) => k.stages.filter((x) => !x.week).map((x) => `${k.name}: ${x.name} (${x.text})`))), nb = undated.length ? `Not in this calendar: ${undated.join("; ")}.` : "", note = nb.length < 190 ? nb : `${undated.length} more due dates are on the Assignments page.`;
  const guide = {
    guide: { ended: `This semester of ${o.code} has ended.`, starters: starts },
    calendar: { first: 1, last: 13, open_after_exams: 14, exam_weeks: 3, recess: o.sem.recess, time, deadlines, key_dates: "Assignments", named: [] },
    links: {},
    care: null,
    never: [],
    words: { hi: `Hi, I'm Aria. Ask me anything about ${o.code} ${o.name}.`, starts, closed: "The course's pages closed two weeks after the exams.", about: `Ask me about ${o.code} ${o.name}: I answer from its own pages and files, and show where each answer comes from.` },
    rules: { terms: `\\b(${[.../* @__PURE__ */ new Set(["assignments?", "homework", "quiz(zes)?", "projects?", "portfolio", "participation", ...o.codes.map(tn)])].join("|")})\\b` }
  };
  const today = o.today, open = { pack: today, course: { code: o.code, name: o.name, lms: site, site: o.site || "" }, unit: o.word, look: {}, synonyms: { deadline: "due", submit: "hand due", submission: "hand due", marks: "mark weight", worth: "weight", grade: "mark", weightage: "weight", slides: "deck", ai: "AI" }, always: [], weeks };
  await keep("open.json", encT(open));
  await keep("guide.json", encT(guide));
  await keep("icon.svg", enc(o.icon));
  const bytes = [...files].reduce((n, [k, b]) => n + (/^f/.test(k) ? 0 : b), 0), fbytes = [...files].reduce((n, [k, b]) => n + (/^f/.test(k) ? b : 0), 0);
  return { id, files: [...files.keys()], unread, people, damaged: broken1, programs, dark: [...new Set(dark)], some: one1, press, undated, priv: P, entry: { id, at: `packs/${id}/`, code: o.code, title: o.name, store: `aria:${id}:`, uses: ["content", ...tasks.length ? ["tasks"] : []], sample: false, last: 13, exam_weeks: 3, open_after_exams: 14, time, deadlines: tidy(deadlines), note: one(note), work: [], version: today, bytes, fbytes }, stats: { units: units.length, tasks: tasks.length, files: said2.size, passages: weeks.reduce((n, w) => n + w.passages, 0), deadlines: deadlines.length } };
}
