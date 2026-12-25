import { openZip, readExport, plan, make, b64u, ANSWER, CLASS, SITE, IN, OUT } from "./read.js";
import { sweep, openCourse, CODE } from "./open.js";
const ICONS = {
  Book: '<path d="M24 14.500c-3.500-3-8.500-4-14-3.500v24c5.500-.5 10.500.5 14 3.500 3.500-3 8.500-4 14-3.500V11c-5.500-.5-10.500.5-14 3.500z"/><path d="M24 14.500v24"/>',
  Chart: '<path d="M11 9v28h28"/><path d="M18 30v-7M25 30V17M32 30v-10"/>',
  Coins: '<path d="M10 16c0-3 6-5 14-5s14 2 14 5-6 5-14 5-14-2-14-5z"/><path d="M10 16v8c0 3 6 5 14 5s14-2 14-5v-8"/><path d="M10 24v8c0 3 6 5 14 5s14-2 14-5v-8"/>',
  Circuit: '<rect x="15" y="15" width="18" height="18" rx="3"/><path d="M20 15V9M28 15V9M20 39v-6M28 39v-6M15 20H9M15 28H9M39 20h-6M39 28h-6"/>',
  Shield: '<path d="M24 8l14 5v10c0 9-6 14-14 17-8-3-14-8-14-17V13z"/><path d="M18 24l4.500 4.500 8-9"/>',
  People: '<circle cx="18" cy="17" r="5.500"/><path d="M8 37c0-6 4-10 10-10s10 4 10 10"/><path d="M31 12a5.500 5.500 0 0 1 0 10M34 28c4 1 6 4.500 6 9"/>',
  Idea: '<path d="M18 31c-4-2.500-6-6-6-10a12 12 0 0 1 24 0c0 4-2 7.500-6 10v3H18z"/><path d="M20 40h8"/>',
  Scales: '<path d="M24 9v30M15 39h18M10 15h28"/><path d="M10 15l-4 12h9zM38 15l-5 12h9z"/>'
};
const svg = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><rect width="48" height="48" rx="12.5" fill="#181C62" stroke="none"/>${d}</svg>`, dataUrl = (d) => "data:image/svg+xml," + encodeURIComponent(svg(d));
const CRC = (() => {
  const T = new Uint32Array(256).map((_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 3988292384 ^ n >>> 1 : n >>> 1;
    return n >>> 0;
  });
  return (b) => {
    let c = -1;
    for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ c >>> 8;
    return (c ^ -1) >>> 0;
  };
})();
function zipOf(L) {
  const parts = [], end = [];
  let at = 0;
  const e = new TextEncoder();
  for (const { name, crc, blob } of L) {
    const n = e.encode(name), h = (big) => {
      const v2 = new DataView(new ArrayBuffer(big ? 46 : 30));
      let p = 0;
      const s = (x) => {
        v2.setUint16(p, x, true);
        p += 2;
      }, l = (x) => {
        v2.setUint32(p, x, true);
        p += 4;
      };
      l(big ? 33639248 : 67324752);
      if (big) s(20);
      s(20);
      s(2048);
      s(0);
      s(0);
      s(33);
      l(crc);
      l(blob.size);
      l(blob.size);
      s(n.length);
      s(0);
      if (big) {
        s(0);
        s(0);
        s(0);
        l(0);
        l(at);
      }
      return v2.buffer;
    };
    end.push(h(true), n);
    parts.push(h(false), n, blob);
    at += 30 + n.length + blob.size;
  }
  const size = end.reduce((t, x) => t + x.byteLength, 0), v = new DataView(new ArrayBuffer(22));
  v.setUint32(0, 101010256, true);
  v.setUint16(8, L.length, true);
  v.setUint16(10, L.length, true);
  v.setUint32(12, size, true);
  v.setUint32(16, at, true);
  return new Blob([...parts, ...end, v.buffer], { type: "application/zip" });
}
const WHY = {
  nozip: "This is not a zip file I can read. Choose the export just as NTULearn gave it, without unpacking it.",
  noexport: "This zip is not a course export from NTULearn. Its name starts with ExportFile.",
  activity: "This export holds students' work and marks. I stopped, and read none of it. Please export the course again and answer <b>No</b> to student activity, then delete this file."
};
export async function show(el, A) {
  const { head, esc, store, MBS, PK, UNI, day, today } = A, top = head("Add a course", "From its course site's export", "", "h-add");
  sweep(store.get("aria-added", []));
  const how = `<ol><li>On NTULearn, open your course's <b>main module</b> as its instructor. Not a class module: submissions and class files stay on the class site. Beside <b>Course Content</b>, press <b>⋯</b>, then <b>Export Course Package</b>.</li><li>Student activity: choose <b>No</b>. Export, and save the zip when it is ready.</li><li>Choose the zip here.</li></ol>`;
  const first = (msg = "") => {
    el.innerHTML = top + `<p>Three steps. I read the export on this computer: nothing is sent anywhere.</p>${how}${msg ? `<p class="asklec" role="alert">${msg}</p>` : ""}<p><label class="tb fill" for="addf" tabindex="0">Choose the export</label><input type="file" id="addf" accept=".zip" class="sr"></p>` + mine();
    el.querySelector("#addf").onchange = (e) => {
      const f = e.target.files[0];
      if (f) read(f);
    };
    el.querySelector("label.tb").onkeydown = (e) => {
      if (["Enter", " "].includes(e.key)) {
        e.preventDefault();
        el.querySelector("#addf").click();
      }
    };
  };
  const mine = () => {
    const L = PK.courses.filter((c) => c.mine && !c.file);
    return L.length ? `<h2>On trial on this device</h2><ul class="calx">${L.map((c) => `<li class="k-mod"><span><b>${esc(c.code)}</b> ${esc(c.title)}<small>Only you can see it.</small></span><button type="button" class="mini" data-drop="${esc(c.id)}" aria-label="Remove ${esc(c.code)}">Remove</button></li>`).join("")}</ul>` : "";
  };
  el.onclick = async (e) => {
    const b = e.target.closest("[data-drop]");
    if (!b) return;
    const c = PK.courses.find((x) => x.id === b.dataset.drop);
    if (!c) return;
    drop(c);
    if (store.get("aria-course", null) === c.id) store.del("aria-course");
    history.replaceState(null, "", location.pathname + "#v=add");
    location.reload();
  };
  const drop = (c) => {
    A.wipe(c.store);
    store.set("aria-added", store.get("aria-added", []).filter((x) => x.id !== c.id));
    caches.delete(c.box).catch(() => {
    });
  };
  const busy = (t) => {
    el.innerHTML = top + `<p role="status" id="addsay">${t}</p><p><i class="bar" id="addbar" style="--p:0%"></i></p>`;
    return (p, more) => {
      const b = el.querySelector("#addbar");
      if (b) {
        b.style.setProperty("--p", Math.round(100 * p) + "%");
        if (more) el.querySelector("#addsay").textContent = more;
      }
    };
  };
  async function read(f) {
    const say = busy("Reading the list of what is in it…");
    let zip, X, o, m1;
    const first1 = { first: async (b, type) => {
      if (type !== "pdf") return (await A.officeText(new Blob([b])) || {}).text || "";
      m1 = m1 || await A.reader();
      return (await m1.pdf(b, 4e3, () => {
      }, () => false, 8, 2)).text;
    } };
    try {
      zip = await openZip(f);
      X = await readExport(zip, (p) => say(p * 0.5));
      o = await plan(zip, X, UNI.semesters, (p, n) => say(0.5 + p * 0.5, n ? "Looking at " + n : ""), first1);
    } catch (e) {
      if (!WHY[e.message]) console.error(e);
      return first(WHY[e.message] || "I could not read this export. It may be damaged: please export the course again.");
    }
    if (!o.units.length && !o.tasks.length) return first("I found no page that students can see in this export.");
    if (CLASS(X.key)) {
      el.innerHTML = top + `<h2>Is this a class module?</h2><p><b>${esc(o.from)}</b> has the ID <b>${esc(X.key)}</b>, as one class's own site has. Hey Aria takes one course file for the whole course, from its main module.</p><p><button type="button" class="tb fill" id="aother">Choose the main module's export</button> <button type="button" class="tb" id="ago">Go on with this one</button></p>`;
      el.querySelector("#aother").onclick = () => first();
      el.querySelector("#ago").onclick = () => report(f, zip, o);
      el.querySelector("#aother").focus();
      return;
    }
    report(f, zip, o);
  }
  function report(f, zip, o) {
    const KN = "aria-add:" + (o.code || o.from), was = store.get(KN, {}), S = UNI.semesters.filter((s) => day(s.examEnd) > today), next = S.find((s) => day(s.w1) >= today - 21) || S[0];
    const once = (L, key) => {
      const c = {};
      for (const x of L) c[key(x)] = (c[key(x)] || 0) + 1;
      return (x) => c[key(x)] === 1;
    }, uk = (u) => u.key || (u.key = u.name + " | " + u.title), one = { f: once(o.used, (x) => x.name), u: once(o.units, uk), t: once(o.tasks, (k) => k.name) };
    for (const x of o.used) if (x.go !== OUT && one.f(x) && was.files && was.files[x.name] && (was.files[x.name] === SITE || x.ask || x.go === IN)) {
      x.go = was.files[x.name];
      x.said = true;
    }
    for (const u of o.units) if (was.off && one.u(u) && was.off.includes(uk(u))) {
      u.on = false;
      for (const k of u.tasks) if (!one.t(k)) k.yes = false;
    }
    for (const k of o.tasks) if (was.offT && one.t(k) && was.offT.includes(k.name)) k.yes = false;
    for (const k of o.tasks) {
      k.own = k.weight;
      const w = one.t(k) && was.w && was.w[k.name];
      if (Array.isArray(w) && w[1] === k.own) {
        k.weight = w[0];
        k.typed = true;
      }
    }
    for (const k of o.tasks) if (k.two && one.t(k) && was.due && was.due[k.name] === (k.titles ? "inner" : "alt") && k.alt) {
      k.first = k.due;
      k.due = k.alt;
      k.said = true;
    }
    for (const x of o.used) if (x.said && x.go === SITE && !x.ask && o.tasks.some((k) => k.body.some((b) => b.file === x.id))) {
      x.ask = true;
      x.why = "It stayed on NTULearn last time.";
      o.asks.push(x);
    }
    const files = o.used.filter((x) => x.go !== OUT), n = (g) => files.filter((x) => x.go === g).length, size = files.filter((x) => x.go === IN).reduce((t, x) => t + x.size, 0), dated = o.dated, ready = o.units.length, P = o.priv, taken = [[P.meet, "meeting link"], [P.pass, "passcode"], [P.mail, "e-mail address", "es"], [P.phone, "phone number"], [P.matric, "student number"], [P.unseen, "hidden piece"]].filter((x) => x[0]).map(([k, w, s = "s"]) => `${k} ${w}${k > 1 ? s : ""}`);
    const pick = (x) => `<select data-f="${esc(x.id)}" aria-label="${esc(x.name)}"><option value="${IN}"${x.go === IN ? " selected" : ""}>In Aria</option><option value="${SITE}"${x.go === SITE ? " selected" : ""}>Stays on NTULearn</option></select>`;
    const row = (x) => `<div class="fl"><b>${esc(x.name)}<small>${MBS(x.size)}${x.why ? " · " + esc(x.why) : ""}</small></b>${x.ask || x.go === IN || !x.why ? pick(x) : `<small>Stays on NTULearn</small>`}</div>`;
    const asks = o.asks.map((x) => x.two ? `<div class="fl"><b>${esc(x.name)}<small>${x.titles ? "Two of its titles on NTULearn give different dates" : "Its title and NTULearn's own date differ"}. Which one is right?</small></b><select data-t="${o.tasks.indexOf(x)}" aria-label="Due date of ${esc(x.name)}"><option value="title"${x.said ? "" : " selected"}>${esc(x.two[0])}</option><option value="alt"${x.said ? " selected" : ""}>${esc(x.two[1])}</option></select></div>` : row(x));
    asks.push(...o.hold.map((p, i) => `<div class="fl"><b>${esc(p.name)}<small>${esc(p.why)} When may students see it?</small></b><select data-o="${i}" aria-label="When students see ${esc(p.name)}"><option value="?">Leave it out</option><option value="">From the start</option>${Array.from({ length: 13 }, (_, n2) => `<option value="W${String(n2 + 1).padStart(2, "0")}">Monday of Week ${n2 + 1}</option>`).join("")}</select></div>`));
    const unit = (u, i) => {
      const F = [...new Set([u, ...u.later].flatMap((y) => y.blocks).filter((b) => b.file).map((b) => o.files.get(b.file)))].filter((x) => x && x.go !== OUT && !x.ask), g = F.filter((x) => x.go === IN).length;
      return `<li class="k-mod"><input type="checkbox" data-u="${i}" id="u${i}" ${u.on ? "checked" : ""} aria-label="${esc(u.name)}"><div><label for="u${i}"><b>${esc(u.name)}</b></label> <input type="text" data-n="${i}" value="${esc(u.title)}" aria-label="Title of ${esc(u.name)}" maxlength="90">${u.guess ? "<small>Title taken from its file.</small>" : ""}${u.odd.length ? `<small>Check: it holds “${esc(u.odd[0].slice(0, 60))}”.</small>` : ""}${u.note ? `<small>${esc(u.note)}</small>` : ""}${u.later.some((l) => l.opens !== "?") ? `<small>${u.later.filter((l) => l.opens !== "?").map((l) => esc(l.name) + " opens later (" + esc(l.opens) + ")").join("; ")}</small>` : ""}${F.length ? `<details><summary>${F.length} file${F.length > 1 ? "s" : ""}${g < F.length ? `, ${F.length - g} on NTULearn` : ""}</summary>${F.map(row).join("")}</details>` : ""}</div></li>`;
    };
    const left = {};
    for (const x of o.out) (left[x.why] = left[x.why] || []).push(x);
    const icons = Object.keys(ICONS), T = () => {
      const t = Math.round(100 * o.tasks.reduce((t2, k) => t2 + (k.yes && k.weight || 0), 0)) / 100;
      return t && t !== 100 ? `The weights add up to ${t}%, not 100%.` : "";
    };
    el.innerHTML = top + `<p>Read from <b>${esc(o.from)}</b>: ${MBS(f.size)} in the export, about <b>${MBS(size + 5e5)}</b> in Aria.</p>
      <h2>The course</h2><div class="addid"><label>Code <input type="text" id="acode" value="${esc(was.code || (o.codes.length > 1 ? "" : o.code))}" placeholder="${esc(o.code)}" maxlength="24"></label><label>Name <input type="text" id="aname" value="${esc(was.name || o.name)}" maxlength="80"></label><label>Semester <select id="asem">${S.map((s) => `<option value="${s.w1}"${s === next ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label></div>${o.codes.length > 1 ? `<p class="muted">The title holds ${o.codes.length} codes: ${o.codes.map(esc).join(", ")}. Type the one students should see. If you type only one of them, I leave the others out where they stand beside it.</p>` : ""}
      <fieldset class="addic"><legend>Icon</legend>${icons.map((k, i) => `<label><input type="radio" name="aicon" value="${k}" ${k === (was.icon || icons[0]) ? "checked" : ""}><img src="${dataUrl(ICONS[k])}" alt="${k}" width="44" height="44"></label>`).join("")}</fieldset>
      ${asks.length ? `<h2>Needs your decision (${asks.length})</h2>${asks.join("")}` : ""}
      <h2>What students get</h2><p>${ready} page${ready > 1 ? "s" : ""} and ${n(IN)} files. Untick a page to leave it out.</p><ul class="calx addu">${o.units.map(unit).join("")}</ul>
      <p><b>When pages open:</b> <select id="aopen" aria-label="When pages open">${dated ? '<option value="site">As on NTULearn</option>' : ""}<option value="all">All at once</option>${o.word === "Week" ? '<option value="week">Each week, one week ahead</option>' : ""}</select></p>
      ${o.tasks.length ? `<h3>Assignments</h3><div class="tw"><table class="store"><thead><tr><th><span class="sr">In Aria</span></th><th>Name</th><th>Weight</th><th>Due</th></tr></thead><tbody>${o.tasks.map((k, i) => `<tr><td><input type="checkbox" data-k="${i}" ${k.yes ? "checked" : ""} aria-label="${esc(k.name)}"></td><td>${esc(k.name)}</td><td class="nw"><input type="number" min="0" max="100" step="any" data-w="${i}" value="${k.weight === null ? "" : k.weight}" aria-label="Weight of ${esc(k.name)}, in per cent"> %</td><td>${k.due ? esc(k.due.text) : k.lost ? `<b>Not used:</b> ${esc(k.lost)} is not in this semester. Set the date on NTULearn and export again, or students are sent there for it.` : k.many ? "several dates, in its text" : "no date given"}</td></tr>`).join("")}</tbody></table></div><p class="asklec" id="asum"${T() ? "" : " hidden"}>${T()}</p>` : ""}
      ${o.dates ? `<p>${o.dates} calendar date${o.dates > 1 ? "s stand" : " stands"} in the pages' text. Dates from an old semester will mislead: look at them when you try the course.</p>` : ""}
      <h2>Left out</h2>${taken.length ? `<p>Taken out of the text: ${taken.join(", ")}. The files themselves are not changed.</p>` : ""}<p>Never opened: ${Object.entries(o.counted).map(([k, c]) => `${c} ${c === 1 ? k.replace(/s$/, "") : k}`).join(", ") || "nothing"}; test questions; marks.</p>
      ${Object.entries(left).map(([w, L]) => `<details class="mail"><summary>${esc(w)} (${L.length})</summary><ul>${L.map((x) => `<li>${esc(x.name)}${x.n > 1 ? ` <span class="muted">(${x.n} items)</span>` : ""}</li>`).join("")}</ul></details>`).join("")}
      <p><button type="button" class="tb fill" id="amake">Make the course</button> <button type="button" class="tb" id="aback">Another export</button></p><p id="asay" role="status"></p>`;
    const $ = (s) => el.querySelector(s);
    $("#aback").onclick = () => first();
    el.onchange = (e) => {
      const d = e.target.dataset;
      if (d.f) {
        const x = o.files.get(d.f);
        x.go = e.target.value;
        x.said = true;
      }
      if (d.t) {
        const k = o.tasks[+d.t];
        if (e.target.value === "alt" && k.alt) {
          k.first = k.first || k.due;
          k.due = k.alt;
          k.said = true;
        } else if (k.first) {
          k.due = k.first;
          k.said = false;
        }
      }
      if (d.o) o.hold[+d.o].opens = e.target.value;
      if (d.u) for (const k of o.units[+d.u].tasks) {
        k.yes = e.target.checked;
        const c = el.querySelector(`[data-k="${o.tasks.indexOf(k)}"]`);
        if (c) c.checked = k.yes;
      }
      if (d.k) o.tasks[+d.k].yes = e.target.checked;
      if (d.w) {
        const k = o.tasks[+d.w], v = e.target.value === "" ? null : Math.round(100 * e.target.value) / 100;
        if (v !== null && !(v >= 0 && v <= 100)) e.target.value = k.weight === null ? "" : k.weight;
        else {
          k.weight = v;
          k.typed = true;
        }
      }
      if (d.w || d.k || d.u) {
        const s = el.querySelector("#asum");
        if (s) {
          s.textContent = T();
          s.hidden = !T();
        }
      }
    };
    $("#amake").onclick = async () => {
      const code = $("#acode").value.replace(/\s+/g, " ").trim(), name = $("#aname").value.replace(/<(?=[a-z\/!])/gi, "< ").replace(/\s+/g, " ").trim(), say = (t, x) => {
        $("#asay").textContent = t;
        if (x) {
          x.setCustomValidity(t);
          x.reportValidity();
          x.oninput = () => {
            x.setCustomValidity("");
            $("#asay").textContent = "";
          };
        }
      };
      if (!CODE.test(code)) return say(/[a-z]/i.test(code) ? 'Leave these signs out of the code: < > = | $ + " \\' : "Type the course's code first.", $("#acode"));
      if (!name) return say("Type the course's name first.", $("#aname"));
      for (const x of el.querySelectorAll("[data-u]")) o.units[+x.dataset.u].on = x.checked;
      for (const x of el.querySelectorAll("[data-n]")) o.units[+x.dataset.n].title = x.value.replace(/<(?=[a-z\/!])/gi, "< ").trim();
      if (!o.units.some((u) => u.on)) return say("Tick at least one page.");
      const open = $("#aopen").value;
      for (const u of o.units) if (open !== "site" && !o.hold.includes(u) && !(u.opens && (open === "week" && !u.no || ANSWER(u.name + " " + u.title)))) {
        u.opens = open === "week" && u.no ? "W" + String(Math.max(0, u.no - 1)).padStart(2, "0") : "";
      }
      Object.assign(o, { code, name, sem: S.find((s) => s.w1 === $("#asem").value), icon: svg(ICONS[$("[name=aicon]:checked").value]), today: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) });
      store.set(KN, { code, name, icon: $("[name=aicon]:checked").value, off: o.units.filter((u) => !u.on && one.u(u)).map(uk), offT: o.tasks.filter((k) => !k.yes && one.t(k)).map((k) => k.name), w: Object.fromEntries(o.tasks.filter((k) => k.typed && one.t(k)).map((k) => [k.name, [k.weight, k.own]])), files: Object.fromEntries(files.filter((x) => one.f(x) && (x.said || x.ask)).map((x) => [x.name, x.go])), due: Object.fromEntries(o.tasks.filter((k) => k.two && one.t(k)).map((k) => [k.name, k.said ? k.titles ? "inner" : "alt" : "title"])) });
      await build(zip, o);
    };
  }
  async function build(zip, o) {
    el.onchange = null;
    const say = busy("Making the course…"), key = crypto.getRandomValues(new Uint8Array(32)), box = "aria-course-" + Date.now().toString(36), at = "packs/x-new/", list = [];
    let c, m;
    const undo = async (e) => {
      console.error(e);
      await caches.delete(box).catch(() => {
      });
      first(/quota/i.test(e.name + e.message) ? "This device has too little free space for the course." : "I could not make the course. Nothing was added.");
    };
    try {
      c = await caches.open(box);
      const m1 = await A.reader(), H = { pdf: (b) => m1.pdf(b, 2e6, () => {
      }, () => false), office: A.officeText };
      m = await make(zip, o, H, key, async (n, b) => {
        list.push({ name: n, crc: CRC(b), size: b.length });
        await c.put(new URL(at + n, location.href).href, new Response(b));
      }, (p, n) => say(p, n ? "Making the course: " + n : ""));
    } catch (e) {
      return undo(e);
    }
    const here = store.get("aria-added", []), id = ["", "-" + o.sem.w1, "-trial"].map((x) => "x-" + m.id + x).find((x) => !here.some((c2) => c2.id === x && c2.file)), home = `packs/${id}/`;
    try {
      for (const r of await c.keys()) {
        const n = r.url.split("/").pop();
        await c.put(new URL(home + n, location.href).href, await c.match(r));
        await c.delete(r);
      }
    } catch (e) {
      return undo(e);
    }
    const entry = { ...m.entry, id, of: m.id, at: home, store: `aria:${id}:`, box, icon: "data:image/svg+xml," + encodeURIComponent(o.icon) }, cal = { w1: o.sem.w1, recess: o.sem.recess }, keys = { "00": b64u(key) };
    const old = store.get("aria-added", []).find((x) => x.id === id);
    if (old) drop(old);
    store.set("aria-added", [...store.get("aria-added", []), entry]);
    store.set(entry.store + "cal", cal);
    store.set(entry.store + "keys", keys);
    store.set(entry.store + "mods", [{ cal, keys, as: null, jump: null, at: null }]);
    if (!store.get("aria-added", []).some((x) => x.id === id) || !localStorage.getItem("aria-added")) {
      await caches.delete(box);
      return first("This browser does not let me save anything, so I can't add the course.");
    }
    const s = m.stats, say1 = (L, one, many) => L.length ? `<p class="asklec">${L.length === 1 ? one : many.replace("#", L.length)}: ${L.map(esc).join(", ")}.</p>` : "", look = [.../* @__PURE__ */ new Set([...m.dark, ...m.some])];
    el.innerHTML = top + `<h2>${esc(o.code)} is ready to try</h2><p>${s.units} pages, ${s.files} files, ${s.tasks} assignments, ${s.deadlines} deadlines in the calendar. Ask Aria knows ${s.passages} passages of it. It takes ${MBS(entry.bytes + entry.fbytes)}.</p>` + say1(m.unread, "I found no words in one file, so Ask Aria can't answer from it", "I found no words in # files, so Ask Aria can't answer from them") + say1(m.people, "I left out one file that lists students", "I left out # files that list students") + say1(m.damaged, "One file is damaged in the export. It is named on its page, and stays on NTULearn", "# files are damaged in the export. They are named on their pages, and stay on NTULearn") + say1(m.programs, "One file is a program. It stays on NTULearn", "# files are programs. They stay on NTULearn") + say1(m.undated, "One due date is on the Assignments page but not in the calendar, which holds the dates in Weeks 1 to 13", "# due dates are on the Assignments page but not in the calendar, which holds the dates in Weeks 1 to 13") + `
      <p>It is on this device only. Look through its pages, and ask me what a student would ask.</p><p><button type="button" class="tb fill" id="atry">Open the course</button></p>
      <h2>When you are happy with it</h2><p>Save the course file, and give it to Hey Aria's team. They check it and add it for students. <b>Keep the file private:</b> it holds the course's key.</p>` + (m.some.length ? `<p class="asklec">These files hold a student number or a student's e-mail address: ${m.some.map(esc).join(", ")}.</p>` : "") + (m.dark.length ? `<p class="asklec">I could not look inside these files: ${m.dark.map(esc).join(", ")}.</p>` : "") + (m.press.length ? `<p class="asklec">A publisher's copyright notice stands further in: ${m.press.map(esc).join(", ")}. If you may not share ${m.press.length === 1 ? "it" : "them"}, make the course again and choose <b>Stays on NTULearn</b>.</p>` : "") + (look.length ? `<p><label><input type="checkbox" class="aok"> I have opened the ${look.length === 1 ? "file" : look.length + " files"} named above: no list of students, and no student's work.</label></p>` : "") + `
      <p><label><input type="checkbox" class="aok" id="aright"> I may share everything in it: it is my own work, or I have the right to use it. Nothing in it is about a student.</label></p><p><button type="button" class="tb" id="asave" disabled>Save the course file</button></p><p id="asaid" role="status"></p>`;
    const $ = (q) => el.querySelector(q);
    el.onchange = () => {
      $("#asave").disabled = [...el.querySelectorAll(".aok")].some((x) => !x.checked);
    };
    $("#atry").onclick = () => {
      store.set("aria-course", id);
      history.replaceState(null, "", location.pathname + "#c=" + id + "&v=content");
      location.reload();
    };
    $("#asave").onclick = async () => {
      const b = $("#asave"), L = [];
      b.disabled = true;
      b.textContent = "Reading it back…";
      $("#asaid").textContent = "";
      try {
        for (const x of list) L.push({ name: "pack/" + x.name, crc: x.crc, blob: await (await c.match(new URL(home + x.name, location.href).href)).blob() });
        const j = new TextEncoder().encode(JSON.stringify({ format: "hey-aria-course/1", entry: m.entry, semester: { name: o.sem.name, w1: o.sem.w1, recess: o.sem.recess }, rights: true, looked: look, private: { key: keys["00"] }, stats: s }));
        L.unshift({ name: "course.json", crc: CRC(j), blob: new Blob([j]) });
        const f = zipOf(L);
        await openCourse(f, { dry: true, store, realDate: A.realDate, uat: true, here: [], weeks1: () => [], MBS });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(f);
        a.download = `${m.id}.aria`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
      } catch (e) {
        console.error(e);
        $("#asaid").textContent = `I could not read the finished file back, so I did not save it (${e.message}). Please tell Hey Aria's team.`;
      }
      b.disabled = false;
      b.textContent = "Save the course file";
    };
  }
  first();
}
