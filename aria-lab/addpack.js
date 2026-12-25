window.PackBox = (() => {
  const BOX = "aria-packages", key = (n) => new URL(`/aria-packages/${n}.json`, location.origin).href, NONE = () => ({ v: "", want: {}, files: {} });
  const store = async () => {
    if (!window.caches) throw new Error("no store");
    return caches.open(BOX);
  };
  const read = async (n) => {
    try {
      if (!await caches.has(BOX)) return null;
      const r = await (await store()).match(key(n));
      return r ? await r.json() : null;
    } catch (e) {
      return null;
    }
  };
  const write = async (n, x) => {
    await (await store()).put(key(n), new Response(JSON.stringify(x), { headers: { "Content-Type": "application/json" } }));
  };
  const kept = async (lang) => ({ ...NONE(), ...await read(lang) }), alone = (job) => navigator.locks ? navigator.locks.request(BOX, job) : job();
  const tellAll = window.BroadcastChannel ? new BroadcastChannel(BOX) : null, changed = () => tellAll && tellAll.postMessage("changed");
  const stop = (text) => Object.assign(new Error(text), { plain: true }), MB = (n) => n < 95e4 ? Math.max(1, Math.round(n / 1e3)) + " KB" : (n / 1e6).toFixed(n < 995e4 ? 1 : 0) + " MB";
  const OFF = "There is no internet connection. A package needs it once, to be fetched.", BROKE = "The connection stopped. Press Install again: it goes on from there.", ROOM = "This device has no room left for it.";
  async function get(c, url, more = {}) {
    const hit = await c.match(url);
    if (hit) return +hit.headers.get("Content-Length") || (await hit.blob()).size;
    const stopIt = new AbortController();
    let quiet = 0;
    const alive = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => stopIt.abort(), 3e4);
    };
    alive();
    try {
      const r = await fetch(more.ask || url, { signal: stopIt.signal, credentials: "omit" });
      if (!r.ok) throw r.status === 404 || r.status === 403 ? Object.assign(stop("It is not in the store any more. Try again tomorrow."), { gone: true }) : stop(BROKE);
      const size = r.headers.get("Content-Encoding") ? 0 : +r.headers.get("Content-Length") || 0, L = [];
      let n = 0;
      if (more.size) more.size(size);
      for (const rd = r.body.getReader(); ; ) {
        const { done, value } = await rd.read();
        if (done) break;
        alive();
        L.push(value);
        n += value.length;
        if (more.got) more.got(value.length);
      }
      if (size && n !== size) throw stop(BROKE);
      const b = new Blob(L);
      if (more.sha && crypto.subtle) {
        const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await b.arrayBuffer()))].map((x) => x.toString(16).padStart(2, "0")).join("");
        if (h !== more.sha) throw stop("The file that arrived is not the right one. Try again later.");
      }
      try {
        await c.put(url, new Response(b, { headers: { "Content-Type": r.headers.get("Content-Type") || "application/octet-stream", "Content-Length": String(n) } }));
      } catch (e) {
        throw stop(ROOM);
      }
      return n;
    } catch (e) {
      throw e.plain ? e : stop(navigator.onLine ? BROKE : OFF);
    } finally {
      clearTimeout(quiet);
    }
  }
  async function getAll(L, tell, what) {
    const c = await store().catch(() => {
      throw stop("This browser keeps no files for Hey Aria, so a package can't be added here.");
    }), out = /* @__PURE__ */ new Map(), Q = [...L];
    let sum = 0, have = 0, n = 0, top = 0, bad = null;
    const show = () => {
      const known = sum ? have / sum : 0;
      top = Math.max(top, Math.min(0.99, (n + (L.length - n) * Math.min(1, known) * 0.8) / L.length));
      tell(top, `${what}: ${MB(have)}${L.length > 1 ? `, ${n} of ${L.length} files` : sum ? ` of ${MB(sum)}` : ""}`);
    };
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (Q.length && !bad) {
        const x = Q.shift();
        try {
          out.set(x.name, await get(c, x.url, { ...x, size: (s) => {
            sum += s;
            show();
          }, got: (s) => {
            have += s;
            show();
          } }));
          n++;
          show();
        } catch (e) {
          bad = bad || e;
        }
      }
    }));
    if (bad) throw bad;
    return out;
  }
  const R = { v: "4.6", repo: "https://repo.r-wasm.org/bin/emscripten/contrib/" }, at = (f) => `${R.repo}${R.v}/${f}`;
  let RI = null;
  const OWN = new Set("R base compiler datasets graphics grDevices grid methods parallel splines stats stats4 tcltk tools utils webr".split(" "));
  async function rIndex(again) {
    if (RI && !again) return RI;
    const old = await read("r-index"), fine = old && old.v === R.v;
    if (fine && !again && (Date.now() - old.at < 7 * 864e5 || !navigator.onLine)) return RI = old.P;
    try {
      const r = await fetch(at("PACKAGES.gz") + "?aria", { credentials: "omit", cache: "no-cache" });
      if (!r.ok) throw 0;
      const t = await new Response((await r.blob()).stream().pipeThrough(new DecompressionStream("gzip"))).text(), P = {};
      for (const b of t.split(/\n\n+/)) {
        const f = (k) => (new RegExp(`(?:^|\\n)${k}: *([^\\n]*(?:\\n[ \\t][^\\n]*)*)`).exec(b) || [])[1] || "", n = f("Package").trim();
        if (n) P[n] = [f("Version").trim(), [f("Depends"), f("Imports")].join(",").split(",").map((x) => /^\s*([\w.]+)\s*(?:\(\s*>=?\s*([^)\s]+)\s*\))?/.exec(x)).filter((m) => m && !OWN.has(m[1])).map((m) => m[2] ? m[1] + ">" + m[2] : m[1]).join(",")];
      }
      if (Object.keys(P).length < 1e3) throw 0;
      RI = P;
      await write("r-index", { v: R.v, at: Date.now(), P }).catch(() => {
      });
      return P;
    } catch (e) {
      if (fine) return RI = old.P;
      throw stop(navigator.onLine ? "The list of packages can't be reached just now. Try again in a moment." : OFF);
    }
  }
  const newer = (a, b) => {
    const p = (x) => String(x).split(/[.-]/).map(Number), A = p(a), B = p(b);
    for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) > (B[i] || 0);
    return false;
  };
  const depsOf = (s) => (s || "").split(",").filter(Boolean).map((x) => x.split(">"));
  const like = (n, L) => {
    const q = n.toLowerCase(), same = L.find((x) => x.toLowerCase() === q);
    if (same) return same;
    const near = (a, b) => {
      if (Math.abs(a.length - b.length) > 1) return false;
      let i = 0, j = 0, k = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) {
          i++;
          j++;
          continue;
        }
        if (++k > 1) return false;
        if (a.length > b.length) i++;
        else if (b.length > a.length) j++;
        else {
          i++;
          j++;
        }
      }
      return k + (a.length - i) + (b.length - j) < 2;
    };
    return q.length > 3 ? L.find((x) => near(q, x.toLowerCase())) || "" : "";
  };
  const rAdd = (name, tell = () => {
  }) => rAdd1(name, tell).catch((e) => {
    if (!e.gone) throw e;
    return rAdd1(name, tell, true);
  });
  async function rAdd1(name, tell, again) {
    tell(0, "Looking for " + name);
    const P = await rIndex(again);
    if (OWN.has(name)) return { name, version: "", own: true };
    if (!P[name]) {
      const L = Object.keys(P), pop = POP.r.map((x) => x[0]), m = like(name, pop) || like(name, L);
      throw stop(`There is no package "${name}" for this R.` + (m ? ` Did you mean ${m}?` : " Check its name: capital letters count. Some packages can't run in a browser; use RStudio on your computer for those."));
    }
    return alone(async () => {
      let K = await kept("r");
      if (K.v !== R.v) {
        const c = await store().catch(() => null);
        if (c) {
          for (const x of Object.values(K.files || {})) if (x && x.url) await c.delete(x.url).catch(() => {
          });
        }
        K = { ...NONE(), v: R.v };
      }
      const need = /* @__PURE__ */ new Map(), gone = [];
      const walk = (n, v) => {
        const h = K.files[n], ok = h && !(v && newer(v, h.version)) && n !== name;
        if (ok && !need.has(n)) {
          need.set(n, h);
          for (const [d, w] of depsOf(h.deps)) walk(d, w);
          return;
        }
        if (need.has(n) && !(v && newer(v, need.get(n).version))) return;
        if (!P[n]) {
          gone.push(n);
          return;
        }
        need.set(n, { version: P[n][0], deps: P[n][1], url: at(`${n}_${P[n][0]}.tgz`) });
        for (const [d, w] of depsOf(P[n][1])) walk(d, w);
      };
      walk(name);
      if (gone.length) throw stop(`${name} needs ${gone[0]}, which can't run in a browser. Use RStudio on your computer for it.`);
      const L = [...need].map(([n, x]) => ({ name: n, url: x.url, ask: x.url + "?aria" })), size = await getAll(L, tell, L.length > 1 ? `Fetching ${name} and what it needs` : `Fetching ${name}`), news = [];
      for (const [n, x] of need) {
        if (K.files[n] && K.files[n].version !== x.version) news.push(n);
        K.files[n] = { ...x, bytes: size.get(n) };
      }
      K.want[name] = { version: need.get(name).version, at: Date.now() };
      await write("r", K).catch(() => {
        throw stop(ROOM);
      });
      changed();
      return { name, version: need.get(name).version, others: need.size - 1, news };
    });
  }
  const rNeeds = (K, names) => {
    const out = /* @__PURE__ */ new Set(), go = (n) => {
      if (out.has(n) || !K.files[n]) return;
      out.add(n);
      depsOf(K.files[n].deps).forEach(([d]) => go(d));
    };
    names.forEach(go);
    return out;
  };
  async function rFiles(names) {
    const K = await kept("r");
    if (K.v !== R.v) return [];
    const c = await store(), out = [];
    for (const n of rNeeds(K, names)) {
      const x = K.files[n];
      let r = await c.match(x.url);
      if (!r) {
        await get(c, x.url, { ask: x.url + "?aria" });
        r = await c.match(x.url);
      }
      out.push([n, await r.blob()]);
    }
    return out;
  }
  const norm = (n) => n.toLowerCase().replace(/[-_.]+/g, "-"), WHL = (u) => norm(decodeURIComponent(u.split("/").pop().split("-")[0]));
  async function pyFetch(name, lock, tell) {
    const P = lock.packages, need = /* @__PURE__ */ new Set(), go = (n) => {
      n = norm(n);
      if (need.has(n) || !P[n]) return;
      need.add(n);
      P[n].depends.forEach(go);
    };
    go(name);
    const L = [...need].map((n) => ({ name: n, url: P[n].file_name, sha: P[n].sha256 })).filter((x) => /^https:/.test(x.url));
    if (L.length) await getAll(L, tell, L.length > 1 ? `Fetching ${name} and what it needs` : `Fetching ${name}`);
    return need;
  }
  async function list(lang) {
    const K = await kept(lang), W = Object.keys(K.want || {}).sort((a, b) => a.localeCompare(b));
    if (!W.length) return [];
    let size = () => 0;
    if (lang === "r") size = (n) => [...rNeeds(K, [n])].reduce((s, x) => s + (K.files[x].bytes || 0), 0);
    else try {
      const c = await store(), Z = {};
      for (const q of await c.keys()) if (/\.whl$/.test(q.url)) Z[WHL(q.url)] = +(await c.match(q)).headers.get("Content-Length") || 0;
      size = (n) => [n, ...K.want[n].needs || []].reduce((s, x) => s + (Z[norm(x)] || 0), 0);
    } catch (e) {
    }
    return W.map((n) => ({ name: n, version: K.want[n].version, bytes: size(n), imports: K.want[n].imports || [] }));
  }
  async function remove(lang, name) {
    await alone(async () => {
      const K = await kept(lang);
      delete K.want[name];
      const c = await store();
      if (lang === "r") {
        const stay = rNeeds(K, Object.keys(K.want));
        for (const n of Object.keys(K.files)) if (!stay.has(n)) {
          await c.delete(K.files[n].url);
          delete K.files[n];
        }
      } else {
        const stay = new Set(Object.entries(K.want).flatMap(([n, x]) => [n, ...x.needs || []]).map(norm));
        for (const q of await c.keys()) if (/\.whl(\.metadata)?$/.test(q.url) && !stay.has(WHL(q.url))) await c.delete(q);
      }
      await write(lang, K);
    });
    changed();
  }
  const POP = {
    r: [["ggplot2", "charts"], ["dplyr", "work with tables"], ["tidyverse", "ggplot2, dplyr and more, in one"], ["tidyr", "tidy a table"], ["readr", "read data files"], ["readxl", "read Excel files"], ["stringr", "work with text"], ["lubridate", "dates and times"], ["psych", "describe data, reliability"], ["car", "regression checks, ANOVA"], ["skimr", "a quick summary of a table"], ["janitor", "clean names, count tables"], ["patchwork", "put charts together"], ["corrplot", "a chart of correlations"], ["GGally", "many charts at once"], ["ggthemes", "looks for charts"], ["moments", "skewness and kurtosis"], ["broom", "model results as tables"], ["emmeans", "compare group means"], ["pwr", "sample size and power"], ["lmtest", "tests of a regression"], ["sandwich", "robust standard errors"], ["stargazer", "regression tables"], ["caret", "machine learning"], ["randomForest", "random forests"], ["rpart.plot", "draw decision trees"], ["glmnet", "lasso and ridge"], ["forecast", "forecast a time series"], ["zoo", "time series"], ["data.table", "large tables"], ["wooldridge", "data sets for econometrics"], ["AER", "econometrics and its data"], ["ISLR2", "data for statistical learning"], ["gapminder", "data: countries over time"], ["palmerpenguins", "data: penguins"]],
    python: [["scikit-learn", "machine learning"], ["seaborn", "charts for statistics", "import seaborn as sns"], ["statsmodels", "regression and tests", "import statsmodels.api as sm"], ["scipy", "statistics and science", "from scipy import stats"], ["plotly", "charts you can move", "import plotly.express as px"], ["openpyxl", "read and write Excel files"], ["pingouin", "statistical tests", "import pingouin as pg"], ["plotnine", "charts as in R's ggplot2", "from plotnine import *"], ["altair", "charts", "import altair as alt"], ["sympy", "algebra and formulas", "import sympy as sp"], ["networkx", "networks", "import networkx as nx"], ["polars", "large tables, fast", "import polars as pl"], ["xgboost", "machine learning", "import xgboost as xgb"], ["lightgbm", "machine learning", "import lightgbm as lgb"], ["mlxtend", "more for machine learning"], ["nltk", "work with text"], ["textblob", "work with text"], ["wordcloud", "pictures made of words", "from wordcloud import WordCloud"], ["beautifulsoup4", "read web pages", "from bs4 import BeautifulSoup"], ["scikit-image", "work with pictures"], ["opencv-python", "work with pictures", "import cv2"], ["tabulate", "tables as text", "from tabulate import tabulate"], ["squarify", "tree maps"], ["missingno", "see what is missing in a table", "import missingno as msno"], ["faker", "made-up data for practice", "from faker import Faker"], ["xlsxwriter", "write Excel files"], ["duckdb", "ask tables in SQL"], ["geopandas", "maps", "import geopandas as gpd"]]
  };
  const ALIAS = { sklearn: "scikit-learn", cv2: "opencv-python", pil: "pillow", bs4: "beautifulsoup4", yaml: "pyyaml", skimage: "scikit-image", "opencv-python-headless": "opencv-python", dateutil: "python-dateutil" };
  const namesIn = (t, lang) => lang === "r" ? [...new Set((t.replace(/\b(repos|dependencies|lib|type|quiet)\s*=\s*(c\([^)]*\)|"[^"]*"|'[^']*'|[\w.]+)/g, " ").replace(/\b(install\.packages|library|require|c)\s*\(/g, " ").match(/[A-Za-z][\w.]*/g) || []).filter((x) => !/^(dependencies|repos|pkgs|TRUE|FALSE)$/.test(x)))] : [...new Set(t.replace(/(^|[\s!%])(python3? -m )?pip3? install\b|(^|\s)import\b/g, " ").split(/[\s,"'()]+/).filter((x) => /^[A-Za-z0-9][\w.-]*(\[[\w,-]+\])?([=<>~!]=?=?[\w.*]+)?$/.test(x)).map((x) => ALIAS[x.toLowerCase()] || x))];
  const CSS = `.pkb{padding:10px 12px;font-size:16px;line-height:1.4}.pkb label{display:block;font-weight:600;margin:0 0 4px}.pkb .find{display:flex;gap:8px;align-items:stretch}.pkb .in{position:relative;flex:1 1 auto;min-width:0;max-width:440px;display:flex}
.pkb input{font:inherit;flex:1;min-width:0;min-height:44px;box-sizing:border-box;padding:4px 44px 4px 12px;border:1.5px solid #6F52C8;border-radius:10px;background:var(--code,#fff);color:inherit}.pkb .dd{position:absolute;right:2px;top:2px;bottom:2px;width:40px;min-width:0;min-height:0;margin:0;padding:0;border:0;background:none;color:inherit;font-size:16px;cursor:pointer}
.pkb .go{font:inherit;font-weight:600;min-height:44px;margin:0;padding:0 18px;border:1.5px solid #6F52C8;border-radius:10px;background:#6F52C8;color:#fff;cursor:pointer}.pkb .go:disabled{opacity:.5;cursor:default}
.pkb ul{list-style:none;margin:0;padding:0}.pkb .list{position:absolute;left:0;right:0;top:calc(100% + 3px);z-index:900;max-height:min(300px,42vh);overflow:auto;background:var(--code,#fff);border:1.5px solid #6F52C8;border-radius:10px;box-shadow:0 8px 24px rgba(20,23,43,.18)}.pkb .list[hidden]{display:none}
.pkb .list li{display:flex;gap:10px;align-items:baseline;justify-content:space-between;padding:9px 12px;cursor:pointer}.pkb .list li[aria-selected=true]{background:var(--sel,#ece6fa)}.pkb .list small{color:var(--muted,#5c5f73);font-size:14.5px;text-align:right}.pkb .list .no{cursor:default;color:var(--muted,#5c5f73)}
.pkb .cmd{margin:8px 0 0;min-height:1.4em;font-size:15px;color:var(--muted,#5c5f73);overflow-wrap:anywhere}.pkb code{font:14.5px/1.4 "Source Code Pro",Menlo,Consolas,monospace;color:var(--echo,#181C62)}
.pkb .job{margin:8px 0 0;padding:8px 10px;border:1px solid var(--line,#dcdee6);border-radius:10px;transition:opacity .8s}.pkb .job.ok{border-color:#1E7F4F;background:rgba(30,127,79,.09)}.pkb .job.bad{border-color:#C8102E}.pkb .job.out{opacity:0}.pkb .job .top{display:flex;gap:6px 10px;align-items:center;justify-content:space-between;flex-wrap:wrap}.pkb .job button,.pkb .mine button{font:inherit;font-size:15px;min-height:38px;margin:0;padding:2px 12px;border:1.5px solid var(--line,#c9cbd8);border-radius:9px;background:none;color:inherit;cursor:pointer}
.pkb .bar1{height:6px;margin-top:7px;border-radius:3px;background:var(--line,#e2e4ee);overflow:hidden}.pkb .bar1 i{display:block;height:100%;width:0;background:#6F52C8;border-radius:3px;transition:width .25s}.pkb .bar1.on i{width:30%;animation:pkb 1.3s ease-in-out infinite alternate}@keyframes pkb{from{margin-left:0}to{margin-left:70%}}@media(prefers-reduced-motion:reduce){.pkb .bar1.on i{animation:none;width:100%;opacity:.4}}
.pkb .tick{color:#1E7F4F;font-weight:700}:root:not([data-theme=light]) .pkb.dk .tick{color:#1E7F4F}@media(prefers-color-scheme:dark){:root:not([data-theme=light]) .pkb.dk .tick{color:#6fd3a0}}.pkb .comes{margin-top:14px;font-size:15px}.pkb .comes summary{cursor:pointer;font-weight:600;min-height:28px}.pkb .comes p{margin:4px 0 0;max-width:760px;color:var(--muted,#5c5f73);line-height:1.5}.pkb .mine{margin-top:14px}.pkb .mine h3{font-size:16px;margin:0 0 2px}.pkb .mine p{margin:0;color:var(--muted,#5c5f73);font-size:15px}.pkb .mine li{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line,#dcdee6)}.pkb .mine li span{min-width:0;overflow-wrap:anywhere}.pkb .mine small{color:var(--muted,#5c5f73);font-size:14.5px}`;
  const el = (t, c, x) => {
    const e = document.createElement(t);
    if (c) e.className = c;
    if (x !== void 0) e.textContent = x;
    return e;
  };
  function box(host, o) {
    const pop = POP[o.lang], uid = "pkb-" + o.lang, W = { r: "R", python: "Python" }[o.lang];
    if (!document.getElementById("pkb-css")) {
      const s = el("style");
      s.id = "pkb-css";
      s.textContent = CSS;
      document.head.append(s);
    }
    host.classList.add("pkb");
    host.innerHTML = `<label for="${uid}">Add a package to ${W}</label><div class="find"><div class="in"><input id="${uid}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${uid}-l" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Choose or type a name"><button class="dd" type="button" tabindex="-1" aria-label="Show the packages">▾</button><ul class="list" id="${uid}-l" role="listbox" aria-label="Packages" hidden></ul></div><button class="go" type="button" disabled>Install</button></div><p class="cmd"></p><div class="jobs"></div><div class="mine"></div><details class="comes" hidden><summary></summary><p></p></details><p class="live" role="status" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></p>`;
    const q = (s) => host.querySelector(s), inp = q("input"), ul = q(".list"), go = q(".go"), cmd = q(".cmd"), jobs = q(".jobs"), mine = q(".mine"), live = q(".live");
    let ALL = null, trouble = "", on = -1, SHOWN = [], HAVE = /* @__PURE__ */ new Set(), LINE = Promise.resolve();
    const load = async () => {
      if (ALL) return;
      try {
        ALL = await o.names();
        trouble = "";
      } catch (e) {
        trouble = e.plain ? e.message : "The full list can't be reached just now.";
      }
      if (!ul.hidden) draw();
    };
    const what = new Map(pop.map((x) => [x[0], x[1]])), rank = (t) => {
      const s = t.trim().toLowerCase();
      if (!s) return pop.map((x) => x[0]);
      const a = [[], [], [], []], P = new Set(pop.map((x) => x[0]));
      for (const [n, w] of pop) {
        const l = n.toLowerCase();
        if (l === s) a[0].unshift(n);
        else if (l.startsWith(s)) a[0].push(n);
        else if (l.includes(s) || w.toLowerCase().includes(s)) a[s.length > 3 ? 0 : 2].push(n);
      }
      for (const n of ALL || []) {
        if (P.has(n)) continue;
        const l = n.toLowerCase();
        if (l === s) a[0].unshift(n);
        else if (l.startsWith(s)) a[1].push(n);
        else if (l.includes(s)) a[3].push(n);
      }
      a[1].sort((x, y) => x.length - y.length || x.localeCompare(y));
      a[3].sort((x, y) => x.length - y.length || x.localeCompare(y));
      return a.flat().slice(0, 40);
    };
    const words = () => namesIn(inp.value, o.lang), last = () => /[,(]/.test(inp.value) ? inp.value.split(",").pop().replace(/["'()]/g, "") : inp.value;
    const cmdSay = () => {
      const L = words();
      go.disabled = !L.length;
      cmd.replaceChildren();
      if (L.length) cmd.append("The same in code: ", el("code", "", o.command(L)));
      else cmd.textContent = o.lang === "r" ? "Fetched once, from R's own store; then it works with no internet." : "Fetched once, from Python's own stores; then it works with no internet.";
    };
    const draw = () => {
      SHOWN = rank(last());
      on = Math.min(on, SHOWN.length - 1);
      ul.replaceChildren(...SHOWN.map((n, i) => {
        const li = el("li");
        li.id = `${uid}-${i}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", String(i === on));
        li.append(el("span", "", n), el("small", "", HAVE.has(n) ? "✓ added" : what.get(n) || ""));
        li.onmousedown = (e) => e.preventDefault();
        li.onclick = () => pick(n);
        return li;
      }));
      if (!SHOWN.length || !ALL) {
        const li = el("li", "no", trouble ? trouble : !ALL ? "Getting the full list…" : `No name like this in ${W}'s list.${o.lang === "python" ? " You can still try to install it: Python has more in its open store, PyPI." : ""}`);
        li.setAttribute("role", "presentation");
        ul.append(li);
      }
      if (on >= 0) {
        inp.setAttribute("aria-activedescendant", `${uid}-${on}`);
        ul.children[on].scrollIntoView({ block: "nearest" });
      } else inp.removeAttribute("aria-activedescendant");
    };
    const open = (x) => {
      if (x === ul.hidden) {
        ul.hidden = !x;
        inp.setAttribute("aria-expanded", String(x));
        on = -1;
      }
      if (x) {
        draw();
        load();
      } else inp.removeAttribute("aria-activedescendant");
    };
    const pick = (n) => {
      const k = inp.value.lastIndexOf(",");
      inp.value = (k >= 0 ? inp.value.slice(0, k + 1) + " " : "") + n;
      open(false);
      cmdSay();
      inp.focus();
    };
    inp.onfocus = () => load();
    inp.onclick = () => open(true);
    inp.oninput = () => {
      on = -1;
      open(true);
      cmdSay();
    };
    inp.onblur = () => setTimeout(() => {
      if (document.activeElement !== inp) open(false);
    }, 120);
    q(".dd").onmousedown = (e) => e.preventDefault();
    q(".dd").onclick = () => {
      const x = ul.hidden;
      inp.focus();
      open(x);
    };
    inp.onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (ul.hidden) open(true);
        if (SHOWN.length) {
          on = (on + (e.key === "ArrowDown" ? 1 : on < 0 ? 0 : -1) + SHOWN.length) % SHOWN.length;
          draw();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!ul.hidden && on >= 0) pick(SHOWN[on]);
        else start();
      } else if (e.key === "Escape" && !ul.hidden) {
        e.preventDefault();
        e.stopPropagation();
        open(false);
      }
    };
    function add(name) {
      const j = el("div", "job"), top = el("div", "top"), t = el("span", "", `${name}: waiting for its turn`), bar = el("div", "bar1"), i = el("i");
      bar.append(i);
      top.append(t);
      j.append(top, bar);
      jobs.prepend(j);
      const tell = (n, w) => {
        bar.classList.toggle("on", n < 0);
        i.style.width = n < 0 ? "" : Math.round(100 * n) + "%";
        if (w) t.textContent = w;
        o.progress && o.progress(name, n, w);
      };
      const run = async () => {
        if (o.started) o.started(name);
        try {
          const r = await o.install(name, tell);
          bar.remove();
          j.classList.add("ok");
          t.replaceChildren(el("span", "tick", "✓ "), `${r.name || name}${r.version ? " " + r.version : ""} is ready. Next: `, el("code", "", r.next));
          live.textContent = `${r.name || name} is installed.`;
          if (o.use) {
            const b = el("button", "", o.useSay);
            b.onclick = () => {
              o.use(r.next);
              j.remove();
            };
            top.append(b);
          }
          if (o.ended) o.ended(name, r, null);
          await mineDraw();
          setTimeout(() => j.classList.add("out"), 11e3);
          setTimeout(() => j.remove(), 12e3);
          return { ok: true, ...r };
        } catch (e) {
          const w = e && e.plain ? e.message : `${name} couldn't be added. ${e && e.message || ""}`;
          bar.remove();
          j.classList.add("bad");
          t.textContent = w;
          live.textContent = w;
          const b = el("button", "", "Close");
          b.onclick = () => {
            j.remove();
            inp.focus();
          };
          top.append(b);
          if (o.ended) o.ended(name, null, w);
          return { ok: false, why: w };
        }
      };
      const p = LINE.then(run);
      LINE = p.catch(() => {
      });
      return p;
    }
    const start = () => {
      const L = words();
      if (!L.length) return;
      for (const x of jobs.querySelectorAll(".bad")) x.remove();
      for (const n of L.slice(0, 12)) add(n);
      inp.value = "";
      open(false);
      cmdSay();
      inp.focus({ preventScroll: true });
    };
    go.onclick = start;
    async function mineDraw() {
      const L = await list(o.lang).catch(() => []);
      HAVE = new Set(L.map((x) => x.name));
      mine.replaceChildren();
      if (!L.length) return;
      mine.append(el("h3", "", "Added on this device"));
      const u = el("ul");
      for (const x of L) {
        const li = el("li"), s = el("span"), b = el("button", "", "Remove");
        s.append(el("span", "tick", "✓ "), `${x.name} ${x.version} `, el("small", "", x.bytes ? MB(x.bytes) : ""));
        b.setAttribute("aria-label", `Remove ${x.name}`);
        b.onclick = async () => {
          b.disabled = true;
          await remove(o.lang, x.name).catch(() => {
          });
          await mineDraw();
          live.textContent = `${x.name} is removed.`;
          inp.focus({ preventScroll: true });
        };
        li.append(s, b);
        u.append(li);
      }
      mine.append(u);
    }
    if (o.comes) Promise.resolve(o.comes).then(([n, t]) => {
      const d = q(".comes");
      d.firstChild.textContent = `Comes with ${W} (${n})`;
      d.lastChild.textContent = t;
      d.hidden = false;
    }).catch(() => {
    });
    if (tellAll) tellAll.addEventListener("message", mineDraw);
    cmdSay();
    mineDraw();
    return { add, draw: mineDraw, focus: () => inp.focus() };
  }
  return { BOX, R, POP, ALIAS, MB, norm, stop, kept, write, list, remove, rIndex, rAdd, rFiles, pyFetch, box, nextLine: (lang, n, mod) => lang === "r" ? `library(${n})` : (POP.python.find((x) => x[0] === norm(n)) || [])[2] || `import ${mod || n.replace(/-/g, "_")}` };
})();
