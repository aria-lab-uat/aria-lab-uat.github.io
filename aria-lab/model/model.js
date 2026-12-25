export const M = { state: "wait", why: "", have: 0, want: 0, name: "", tried: false };
let C = null, W = null, H = { idle: () => true, on: () => {
} }, retry = 0, rest = 0, running = null, stopSave = null;
const set = (s, why = "") => {
  M.state = s;
  M.why = why;
  H.on();
};
const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
const store = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("aria-model", { create: true });
const pname = (i) => `${C.id}-${String(i).padStart(3, "0")}`;
const psize = (i) => Math.min(C.piece, C.size - i * C.piece);
async function saved(d, name, size) {
  try {
    const f = await (await d.getFileHandle(name)).getFile();
    return f.size === size ? f : null;
  } catch (e) {
    return null;
  }
}
async function keep(d, name, buf) {
  const w = await (await d.getFileHandle(name, { create: true })).createWritable();
  await w.write(buf);
  await w.close();
}
async function unfit() {
  const ua = navigator.userAgent, small = /Android|iPhone|iPad|iPod|Mobile/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  let trial = false;
  try {
    trial = !!localStorage.getItem("aria-model-phone");
  } catch (e) {
  }
  if (small && !trial) return "phones and tablets don't have enough memory for it";
  if (!navigator.storage || !navigator.storage.getDirectory || !window.FileSystemFileHandle || !FileSystemFileHandle.prototype.createWritable) return "this browser can't keep a file this large";
  if (navigator.deviceMemory && navigator.deviceMemory < 8) return "it needs 8 GB of memory";
  try {
    const g = navigator.gpu && await navigator.gpu.requestAdapter();
    if (g && (g.isFallbackAdapter || g.info && g.info.isFallbackAdapter)) return "this laptop has no graphics chip it can use";
    if (!g) return "this browser has no WebGPU (use a recent Chrome, Edge or Safari)";
  } catch (e) {
    return "this browser has no WebGPU";
  }
  return "";
}
export async function start(hooks) {
  Object.assign(H, hooks);
  Object.assign(SAY, H.prompts || {});
  if (H.terms) TERMS = new RegExp(H.terms, "i");
  C = await (await fetch("model/model.json")).json();
  M.name = C.name;
  setNever(H.never);
  M.want = C.size + Object.values(C.runner.files).reduce((n, f) => n + f.b, 0);
  const why = kept("aria-model-slow") ? SLOW : await unfit();
  if (why) return set("no", why);
  addEventListener("online", () => go());
  go();
}
async function go() {
  clearTimeout(retry);
  if (running || ["no", "loading", "ready", "resting"].includes(M.state)) return;
  running = navigator.locks ? navigator.locks.request("aria-model", { ifAvailable: true }, (l) => l ? save() : "other") : save();
  let r;
  try {
    r = await running;
  } catch (e) {
    r = "break";
  }
  running = null;
  if (r === "done") {
    if (kept("aria-model-ok")) return set("resting");
    return load();
  }
  if (r === "wait") set("wait");
  else if (r === "full") set("no", "there isn't enough free space (about 1.3 GB)");
  else if (r === "changed") set("no", "the file at its source is not the one expected");
  else if (r === "other") set("wait", "another tab is saving it");
  else set("stopped");
  if (["wait", "stopped"].includes(M.state)) retry = setTimeout(go, r === "break" ? 6e4 : 5e3);
}
async function save() {
  const d = await store(), jobs = [];
  M.have = 0;
  for (const [n, f] of Object.entries(C.runner.files)) {
    const name = C.runner.v + "-" + n;
    if (await saved(d, name, f.b)) M.have += f.b;
    else jobs.push({ name, b: f.b, h: f.h, url: "model/runner/" + n });
  }
  for (let i = 0; i < C.pieces.length; i++) if (await saved(d, pname(i), psize(i))) M.have += psize(i);
  else jobs.push({ name: pname(i), b: psize(i), h: C.pieces[i], url: C.url, from: i * C.piece });
  if (!jobs.length) return "done";
  {
    const n = navigator.connection || {};
    if (n.saveData || n.type === "cellular") return "wait";
  }
  if (!H.idle()) return "wait";
  if (!navigator.onLine) return "break";
  const live = /* @__PURE__ */ new Set([...Object.keys(C.runner.files).map((n) => C.runner.v + "-" + n), ...C.pieces.map((_, i) => pname(i))]);
  for await (const n of d.keys()) if (!live.has(n)) await d.removeEntry(n);
  const e = await navigator.storage.estimate();
  if (e.quota && e.quota - e.usage < (M.want - M.have) * 1.1) return "full";
  set("saving");
  let bad = 0;
  for (let k = 0; k < jobs.length; k++) {
    const j = jobs[k];
    stopSave = new AbortController();
    const slow2 = setTimeout(() => stopSave.abort(), 5 * 6e4);
    let buf;
    try {
      const r = await fetch(j.url, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: stopSave.signal, headers: j.from === void 0 ? {} : { Range: `bytes=${j.from}-${j.from + j.b - 1}` } });
      if (r.status !== (j.from === void 0 ? 200 : 206)) return "break";
      buf = await r.arrayBuffer();
    } catch (x) {
      return "break";
    } finally {
      clearTimeout(slow2);
    }
    if (buf.byteLength !== j.b || await hex(buf) !== j.h) {
      if (++bad > 3) return "changed";
      k--;
      continue;
    }
    await keep(d, j.name, buf);
    M.have += j.b;
    H.on();
  }
  return "done";
}
const kept = (k) => {
  try {
    return localStorage.getItem(k) === C.id;
  } catch (e) {
    return false;
  }
}, keepIt = (k) => {
  try {
    localStorage.setItem(k, C.id);
  } catch (e) {
  }
};
const SLOW = "it answers too slowly on this laptop";
let WANT = 0, slow = 0;
async function letGo() {
  if (!W) return;
  if (BUSY) {
    clearTimeout(rest);
    rest = setTimeout(letGo, 3e4);
    return;
  }
  const w = W;
  W = null;
  clearTimeout(rest);
  try {
    await w.exit();
  } catch (e) {
  }
  if (M.state !== "no") set("resting");
}
async function tooSlow() {
  keepIt("aria-model-slow");
  set("no", SLOW);
  await letGo();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    clearTimeout(rest);
    rest = setTimeout(letGo, 6e4);
  } else if (W) quiet();
});
async function load() {
  if (W || M.state === "loading") return;
  const TRY = "aria-model-trying", n = (() => {
    try {
      return +localStorage.getItem(TRY) || 0;
    } catch (e) {
      return 0;
    }
  })();
  if (n > 1) return set("no", "it needs more memory than this device gives it");
  try {
    localStorage.setItem(TRY, n + 1);
  } catch (e) {
  }
  set("loading");
  const t0 = performance.now();
  try {
    const d = await store(), files = [];
    for (let i = 0; i < C.pieces.length; i++) files.push(await saved(d, pname(i), psize(i)));
    const part = async (n2, type) => URL.createObjectURL(new Blob([await (await saved(d, C.runner.v + "-" + n2, C.runner.files[n2].b)).arrayBuffer()], { type }));
    const { Wllama } = await import(await part("wllama.min.js", "text/javascript"));
    const w = new Wllama({ default: await part("wllama.wasm", "application/wasm") }, { suppressNativeLog: true });
    await w.loadModel([new Blob(files)], { n_ctx: 2560, n_batch: 256, n_ubatch: 256, n_gpu_layers: 999, cache_type_k: "q8_0", cache_type_v: "q8_0", flash_attn: true });
    W = w;
    const t1 = performance.now(), t = await say([{ role: "user", content: "Reply with the single word: ready" }], () => {
    }, null, 12);
    if (!/ready/i.test(t)) throw new Error("no answer to the test question");
    M.tried = true;
    M.took = Math.round((performance.now() - t0) / 1e3);
    keepIt("aria-model-ok");
    try {
      localStorage.removeItem("aria-model-trying");
    } catch (e) {
    }
    if (performance.now() - t1 > 15e3) return tooSlow();
    set("ready");
    if (Date.now() - WANT > 3 * 6e4) await letGo();
    else quiet();
  } catch (e) {
    M.error = String(e && e.message || e).slice(0, 200);
    try {
      W && await W.exit();
    } catch (x) {
    }
    W = null;
    try {
      localStorage.removeItem("aria-model-trying");
    } catch (x) {
    }
    set("no", "it could not start here");
  }
}
function quiet() {
  clearTimeout(rest);
  rest = setTimeout(() => {
    if (BUSY) return quiet();
    letGo();
  }, 3 * 6e4);
}
let BUSY = null;
async function say(messages, onText, signal, max = 260, temperature = 0.2) {
  let text = "";
  const it = await W.createChatCompletion({ messages, max_tokens: max, temperature, top_p: 0.9, chat_template_kwargs: { enable_thinking: false }, stream: true, abortSignal: signal || void 0 });
  for await (const ch of it) {
    const x = ch.choices && ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content;
    if (x) {
      text += x;
      onText(text);
    }
    if (signal && signal.aborted) break;
  }
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}
const nums = (s) => (s.replace(/(\d),(?=\d{3}\b)/g, "$1").match(/\d+(\.\d+)?/g) || []).map(Number);
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13 };
export const NONE = /not[ _]found|can'?t find|cannot find|could ?n[o']t find|(do(es)?|did) ?n[o']t (answer|mention|say|specify|contain|provide)|not (mentioned|covered|provided|specified) in|no information/i;
let NEVER = [], TERMS = /(?!)/;
export const setNever = (a) => {
  NEVER = (a || []).map((x) => new RegExp(x, "i"));
};
export function wrong(text, q, ps) {
  if (!text) return "empty";
  if (NONE.test(text)) return "not found";
  const src = q + " " + ps.map((p) => p.text + " " + p.sec + " " + p.src).join(" ");
  if (/install\.packages|library\(|require\(/.test(text) && !/install\.packages|library\(|require\(/.test(src)) return "add-on package";
  const ok = /* @__PURE__ */ new Set([0, 1, ...nums(src), ...Object.keys(WORDS).filter((w) => new RegExp("\\b" + w + "\\b", "i").test(src)).map((w) => WORDS[w])]);
  if (nums(text.replace(/\[\d\]/g, "")).some((n) => !ok.has(n))) return "a number not in the pages";
  for (const e of text.match(/[\w.+-]+@[\w.-]+\w/g) || []) if (!src.includes(e)) return "an address not in the pages";
  for (const [, n] of text.matchAll(/\b(?:Dr|Prof(?:essor)?|Mr|Ms|Mrs)\.?\s+([A-Z]\w+)/g)) if (!src.includes(n)) return "a name not in the pages";
  if (NEVER.some((x) => x.test(text))) return "a claim the course never makes";
  return "";
}
export const SAY = {
  idea: "You are Aria, a friendly tutor for university students. Answer the question directly in the first sentence, then give one short reason or example. Base it on the numbered passages from the course's pages. If the passages disagree with you, the passages are right. Do not make up numbers, course rules, marks or dates. Write plain British English to the student as 'you', in at most 80 words, with no heading, no list and no passage numbers.",
  rule: "You are Aria, a course's study guide. Answer the student's question about the course using ONLY the numbered passages from the course's own pages. Give the direct answer first, with the exact words, numbers and days of the passages. If the passages do not clearly answer it, reply only: NOT FOUND. Never guess, never soften a rule, never add a name, an e-mail address, a number or a date that is not in the passages. Write plain British English to the student as 'you', in at most 60 words, with no heading, no list and no passage numbers."
};
export function passages(r, q, n = 0, len = 1e3, plain = false) {
  const k = plain ? "" : kind(q, r);
  if (k === "idea") r = r.filter((x) => /^Week \d\d\b/.test(x.d.src) || /Glossary/i.test(x.d.sec));
  n = n || (k === "rule" ? 4 : 3);
  const qs = new Set(q.toLowerCase().match(/[a-z.]{4,}/g) || []);
  return r.slice(0, n).map((x) => {
    let t = x.d.text;
    if (t.length > len) {
      const ss = t.split(/(?<=[.!?])\s+/);
      let best = 0, at = 0;
      for (let i = 0; i < ss.length; i++) {
        let k3 = i, m2 = "", h = 0;
        while (k3 < ss.length && m2.length + ss[k3].length < len) m2 += ss[k3++] + " ";
        for (const w of qs) if (m2.toLowerCase().includes(w)) h++;
        if (h > best) {
          best = h;
          at = i;
        }
      }
      let m = "", k2 = at;
      while (k2 < ss.length && m.length + ss[k2].length < len) m += ss[k2++] + " ";
      t = m || t.slice(0, len);
    }
    return { src: x.d.src, sec: x.d.sec, text: t.trim() };
  });
}
export const tidy = (t) => t.replace(/\s*\[\d\](,|\s*\[\d\])*/g, "").replace(/^\s*\d[.:]\s+/, "").replace(/^I can find it in the course's pages\.\s*/i, "").replace(/^The answer is:?\s*/i, "").replace(/(^|\n)\s*(Reason|Answer):\s*/g, "$1").trim();
export async function answer(q, r, opt = {}) {
  WANT = Date.now();
  if (M.state === "resting") load();
  for (let i = 0; i < 200 && M.state === "loading"; i++) await new Promise((z) => setTimeout(z, 100));
  if (M.state !== "ready" || !W || !r.length) return { none: "not ready" };
  if (BUSY) {
    BUSY.abort();
    for (let i = 0; i < 100 && BUSY; i++) await new Promise((z) => setTimeout(z, 50));
  }
  const a = BUSY = new AbortController(), ps = passages(r, q, opt.n, opt.len, opt.plain), late = setTimeout(() => a.abort(), opt.wait || 2e4);
  quiet();
  try {
    const t0 = performance.now(), text = await say([{ role: "system", content: opt.system || (kind(q, r) === "rule" ? SAY.rule : SAY.idea) }, { role: "user", content: "Passages:\n\n" + ps.map((p, i) => `[${i + 1}] ${p.src} · ${p.sec}
${p.text}`).join("\n\n") + (opt.here ? `

(The student is ${opt.here}.)` : "") + `

Question: ${q}` }], () => {
    }, a.signal, 260, kind(q, r) === "rule" ? 0 : 0.2);
    if (a.signal.aborted) {
      if (performance.now() - t0 > 15e3 && ++slow > 1) setTimeout(tooSlow, 100);
      return { none: "stopped" };
    }
    if (performance.now() - t0 > 15e3 && ++slow > 1) setTimeout(tooSlow, 100);
    const clean = tidy(text), no = wrong(clean, q, ps);
    M.last = Math.round((performance.now() - t0) / 100) / 10;
    return no ? { none: no, raw: clean } : { text: clean, s: (performance.now() - t0) / 1e3 };
  } catch (e) {
    return { none: "stopped" };
  } finally {
    clearTimeout(late);
    if (BUSY === a) BUSY = null;
  }
}
export const RULE = /\b(marks?|marked|marking|grad(e|es|ed|ing)|gpa|worth|weight(age|ing)|deadlines?|due|late(r|ness)?|extensions?|submi(t|ts|tted|ssion|ssions)|quiz(zes)?|exams?|finals?|midterms?|make-?up|projects?|teams?|teammates?|group ?mates?|peer|participation|attend(ance)?|absen(t|ce|ces)|missed|sick|mcs?|tests? (count|marks?)|calculators?|cheat(ing)?|a4|allowed|permitted|chatgpt|(gen-?)?ai|consultation|coordinators?|lecturers?|professors?|profs?|tutors?|syllabus|worked answers?|waivers?|appeals?|recorded|recordings?|who (is|do|should)|e-?mail|textbooks?|slides?|labels?|sheet|courses?|class(es)?|semester)\b/i;
const CARE = /\b(kill|suicid\w*|self[- ]?harm|hurt myself|end (it|my life)|die|dying|don'?t want to (be here|live|go on)|dont want to (be here|live|go on)|hopeless|depress\w*|panic|can'?t cope|cannot cope|breakdown)\b/i;
const CLOSED = /\b(games?|decisions?|bridge question|board meeting|booking limit|answer key|option [a-f]|which (one|option|model) wins|what'?s the answer|just tell me|solve|M ?\d+\.\d+|P ?\d+\.\d+)\b/i;
export function kind(q, r) {
  if (!r.length || q.split(/\s+/).length > 60 || CARE.test(q) || CLOSED.test(q) || /^(Aria's R help|Common questions|Student Handbook glossary)$/.test(r[0].d.src)) return "";
  return RULE.test(q) || TERMS.test(q) || !/^Week \d\d\b/.test(r[0].d.src) ? "rule" : "idea";
}
export const leads = (q, r) => kind(q, r) === "idea";
export const wake = () => {
  if (M.state === "resting") load();
};
