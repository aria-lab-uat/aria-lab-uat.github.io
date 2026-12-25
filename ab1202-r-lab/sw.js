(function apart() {
  const G = globalThis;
  if (G.ARIA_APART) return;
  const P = "uat~", BASE = location.origin + "/", SRC = "(" + apart + ")();\n";
  const own = (k) => typeof k === "string" && k.startsWith(P);
  const enc = (k) => P + String(k).replace(/a(?=ria)/gi, "$&~"), dec = (k) => k.slice(P.length).replace(/~(?=ria)/gi, "");
  const on = (C, k, f) => {
    const p = G[C] && G[C].prototype, was = p && p[k];
    if (!was) return;
    p[k] = f(was);
    if (p[k] === was) throw new Error(C + "." + k);
  };
  const get = (o, k) => {
    const d = Object.getOwnPropertyDescriptor(o, k);
    return d && d.get;
  };
  const swap = (o, k, was, f) => {
    Object.defineProperty(o, k, { configurable: true, enumerable: true, get: f });
    if (get(o, k) === was) throw new Error(k);
  };
  const stand = (real) => {
    const names = () => {
      const L = [];
      for (let i = 0; i < real.length; i++) {
        const k = real.key(i);
        if (own(k)) L.push(dec(k));
      }
      return L;
    };
    const M = { getItem: (k) => real.getItem(enc(k)), setItem: (k, v) => real.setItem(enc(k), v), removeItem: (k) => real.removeItem(enc(k)), key: (i) => names()[i] ?? null, clear: () => names().forEach((k) => real.removeItem(enc(k))) };
    const item = (k) => typeof k === "string" ? real.getItem(enc(k)) : null;
    return new Proxy(Object.create(G.Storage.prototype), {
      get: (t, k) => typeof k !== "string" ? Reflect.get(t, k) : k === "length" ? names().length : Object.hasOwn(M, k) ? M[k] : item(k) ?? Reflect.get(t, k),
      set: (t, k, v) => {
        real.setItem(enc(k), v);
        return true;
      },
      has: (t, k) => item(k) !== null || Reflect.has(t, k),
      deleteProperty: (t, k) => {
        real.removeItem(enc(k));
        return true;
      },
      ownKeys: () => names(),
      defineProperty: (t, k, d) => {
        real.setItem(enc(k), d.value);
        return true;
      },
      getOwnPropertyDescriptor: (t, k) => {
        const v = item(k);
        return v === null ? void 0 : { value: v, writable: true, enumerable: true, configurable: true };
      }
    });
  };
  const REAL = /* @__PURE__ */ new Map();
  const setUp = () => {
    for (const n of ["localStorage", "sessionStorage"]) {
      const was = get(G, n);
      if (!was) {
        if (n in G) throw new Error(n);
        continue;
      }
      swap(G, n, was, () => {
        const real = was.call(G);
        if (!real) return real;
        if (!REAL.has(real)) REAL.set(real, stand(real));
        return REAL.get(real);
      });
    }
    if (G.StorageEvent) {
      const p = StorageEvent.prototype, key = get(p, "key"), area = get(p, "storageArea");
      swap(p, "key", key, function() {
        const k = key.call(this);
        return k === null ? null : own(k) ? dec(k) : "live~" + k;
      });
      swap(p, "storageArea", area, function() {
        const a = area.call(this);
        return REAL.get(a) || a;
      });
    }
    on("IDBFactory", "open", (f) => function(n, ...v) {
      return f.call(this, enc(n), ...v);
    });
    on("IDBFactory", "deleteDatabase", (f) => function(n) {
      return f.call(this, enc(n));
    });
    on("IDBFactory", "databases", (f) => async function() {
      return (await f.call(this)).filter((d) => own(d.name)).map((d) => ({ name: dec(d.name), version: d.version }));
    });
    const all = G.CacheStorage && CacheStorage.prototype.keys;
    on("CacheStorage", "keys", (f) => async function() {
      return (await f.call(this)).filter(own).map(dec);
    });
    on("CacheStorage", "match", (f) => async function(q, o) {
      if (o && o.cacheName !== void 0) return f.call(this, q, { ...o, cacheName: enc(o.cacheName) });
      for (const n of (await all.call(this)).filter(own)) {
        const r = await f.call(this, q, { ...o, cacheName: n });
        if (r) return r;
      }
    });
    for (const k of ["open", "has", "delete"]) on("CacheStorage", k, (f) => function(n) {
      return f.call(this, enc(n));
    });
    on("StorageManager", "getDirectory", (f) => async function() {
      return (await f.call(this)).getDirectoryHandle("uat", { create: true });
    });
    on("LockManager", "request", (f) => function(n, ...a) {
      return f.call(this, enc(n), ...a);
    });
    if (G.BroadcastChannel) {
      const B = G.BroadcastChannel;
      G.BroadcastChannel = class extends B {
        constructor(n) {
          super(enc(n));
        }
        get name() {
          return dec(super.name);
        }
      };
      if (G.BroadcastChannel === B) throw new Error("BroadcastChannel");
    }
    on("ServiceWorkerContainer", "getRegistrations", (f) => async function() {
      return (await f.call(this)).filter((r) => r.scope.startsWith(BASE));
    });
    on("ServiceWorkerContainer", "register", (f) => function(u, o) {
      const at = new URL(o && o.scope || new URL("./", new URL(u, document.baseURI)), document.baseURI).href;
      return at.startsWith(BASE) ? f.call(this, u, o) : Promise.reject(new Error("outside UAT: " + at));
    });
    if (G.ServiceWorkerContainer && navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", (e) => {
      const s = e.source && e.source.scriptURL;
      if (s && !s.startsWith(BASE)) e.stopImmediatePropagation();
    }, true);
    on("Clients", "matchAll", (f) => async function(o) {
      return (await f.call(this, o)).filter((c) => c.url.startsWith(BASE));
    });
    const first = (u) => {
      const x = new XMLHttpRequest();
      x.open("GET", u, false);
      x.send();
      return URL.createObjectURL(new Blob([/^\s*["']use strict/.test(x.responseText) ? '"use strict";' : "", SRC, x.responseText], { type: "text/javascript" }));
    };
    if (G.document && G.Worker) {
      const W = G.Worker;
      G.Worker = class extends W {
        constructor(u, o) {
          super(String(u).startsWith("blob:") ? first(String(u)) : u, o);
        }
      };
      if (G.Worker === W) throw new Error("Worker");
    }
  };
  try {
    setUp();
    G.ARIA_APART = P;
  } catch (e) {
    if (G.document) document.write(`<meta name="viewport" content="width=device-width"><p style="font:18px/1.5 system-ui;margin:12vh 24px">Hey Aria UAT can't open in this browser, because it could not keep its saved work apart from the live app's. Please use the newest Chrome, Edge or Safari.</p><plaintext hidden>`);
    throw e;
  }
})();
// Service worker of the course labs and the R console.
// Pages (HTML) come from the network when online, so a new version shows at once; offline, or if the network is slower
// than 4 seconds, the saved copy is used. Everything else (R engine, data, page assets) is served from the saved copy.
// Updates download only the files whose contents changed (HASHES); unchanged files are copied from the previous copy.
const CACHE = "ab1202-rlab-41732e374baa";
const APP_VERSION = "1.5";
const FILES = ["./", "./hotels.csv.gz", "./index.html", "./manifest.webmanifest", "./console/index.html", "./icons/icon-192.png", "./icons/icon-512.png", "./libs/bootstrap/bootstrap-3b7ce1ce7f4782d22ad94ba6f809a69d.min.css", "./libs/bootstrap/bootstrap-icons.css", "./libs/bootstrap/bootstrap-icons.woff", "./libs/bootstrap/bootstrap.min.js", "./libs/clipboard/clipboard.min.js", "./libs/quarto-contrib/live-runtime/live-runtime.css", "./libs/quarto-contrib/live-runtime/live-runtime.js", "./libs/quarto-contrib/live-runtime/pyodide-worker.js", "./libs/quarto-html/anchor.min.js", "./libs/quarto-html/popper.min.js", "./libs/quarto-html/quarto-syntax-highlighting-de1f7492be9a7b7a1d3349041b5eca64.css", "./libs/quarto-html/quarto.js", "./libs/quarto-html/tippy.css", "./libs/quarto-html/tippy.umd.min.js", "./libs/quarto-html/tabsets/tabsets.js", "./libs/quarto-ojs/quarto-ojs-runtime.js", "./libs/quarto-ojs/quarto-ojs.css", "./mathjax/LICENSE", "./mathjax/tex-chtml-full.js", "./mathjax/a11y/assistive-mml.js", "./mathjax/a11y/complexity.js", "./mathjax/a11y/explorer.js", "./mathjax/a11y/semantic-enrich.js", "./mathjax/a11y/sre.js", "./mathjax/adaptors/liteDOM.js", "./mathjax/input/asciimath.js", "./mathjax/input/mml.js", "./mathjax/input/tex-base.js", "./mathjax/input/tex-full.js", "./mathjax/input/tex.js", "./mathjax/input/mml/entities.js", "./mathjax/input/mml/extensions/mml3.js", "./mathjax/input/mml/extensions/mml3.sef.json", "./mathjax/input/tex/extensions/action.js", "./mathjax/input/tex/extensions/all-packages.js", "./mathjax/input/tex/extensions/ams.js", "./mathjax/input/tex/extensions/amscd.js", "./mathjax/input/tex/extensions/autoload.js", "./mathjax/input/tex/extensions/bbox.js", "./mathjax/input/tex/extensions/boldsymbol.js", "./mathjax/input/tex/extensions/braket.js", "./mathjax/input/tex/extensions/bussproofs.js", "./mathjax/input/tex/extensions/cancel.js", "./mathjax/input/tex/extensions/cases.js", "./mathjax/input/tex/extensions/centernot.js", "./mathjax/input/tex/extensions/color.js", "./mathjax/input/tex/extensions/colortbl.js", "./mathjax/input/tex/extensions/colorv2.js", "./mathjax/input/tex/extensions/configmacros.js", "./mathjax/input/tex/extensions/empheq.js", "./mathjax/input/tex/extensions/enclose.js", "./mathjax/input/tex/extensions/extpfeil.js", "./mathjax/input/tex/extensions/gensymb.js", "./mathjax/input/tex/extensions/html.js", "./mathjax/input/tex/extensions/mathtools.js", "./mathjax/input/tex/extensions/mhchem.js", "./mathjax/input/tex/extensions/newcommand.js", "./mathjax/input/tex/extensions/noerrors.js", "./mathjax/input/tex/extensions/noundefined.js", "./mathjax/input/tex/extensions/physics.js", "./mathjax/input/tex/extensions/require.js", "./mathjax/input/tex/extensions/setoptions.js", "./mathjax/input/tex/extensions/tagformat.js", "./mathjax/input/tex/extensions/textcomp.js", "./mathjax/input/tex/extensions/textmacros.js", "./mathjax/input/tex/extensions/unicode.js", "./mathjax/input/tex/extensions/upgreek.js", "./mathjax/input/tex/extensions/verb.js", "./mathjax/output/chtml.js", "./mathjax/output/svg.js", "./mathjax/output/chtml/fonts/tex.js", "./mathjax/output/chtml/fonts/woff-v2/MathJax_AMS-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Calligraphic-Bold.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Calligraphic-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Fraktur-Bold.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Fraktur-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Main-Bold.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Main-Italic.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Main-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Math-BoldItalic.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Math-Italic.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Math-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_SansSerif-Bold.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_SansSerif-Italic.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_SansSerif-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Script-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Size1-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Size2-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Size3-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Size4-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Typewriter-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Vector-Bold.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Vector-Regular.woff", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Zero.woff", "./mathjax/output/svg/fonts/tex.js", "./mathjax/sre/mathmaps/base.json", "./mathjax/sre/mathmaps/en.json", "./mathjax/sre/mathmaps/nemeth.json", "./mathjax/ui/lazy.js", "./mathjax/ui/menu.js", "./mathjax/ui/safe.js", "./w01/lab.bin", "./w01/w01.html", "./w02/lab.bin", "./w02/w02.html", "./w03/lab.bin", "./w03/w03.html", "./w04/lab.bin", "./w04/w04.html", "./w05/lab.bin", "./w05/w05.html", "./w06/lab.bin", "./w06/w06.html", "./w07/lab.bin", "./w07/w07.html", "./w08/lab.bin", "./w08/w08.html", "./w09/lab.bin", "./w09/w09.html", "./w10/lab.bin", "./w10/w10.html", "./w11/lab.bin", "./w11/w11.html", "./w12/lab.bin", "./w12/w12.html"];
const HASHES = {"./hotels.csv.gz": "b435bd65abbb9fc6", "./index.html": "814220e8777af582", "./manifest.webmanifest": "5ee8a2c9e1c9c2b0", "./console/index.html": "748494ad9ba487c3", "./icons/icon-192.png": "16f6f7ee179a97fa", "./icons/icon-512.png": "147a27a1a666854b", "./libs/bootstrap/bootstrap-3b7ce1ce7f4782d22ad94ba6f809a69d.min.css": "214fc05f3f785bcd", "./libs/bootstrap/bootstrap-icons.css": "01253947f506e030", "./libs/bootstrap/bootstrap-icons.woff": "f55513b7b591cb84", "./libs/bootstrap/bootstrap.min.js": "d2ea6c1e0cabca20", "./libs/clipboard/clipboard.min.js": "e17a1d816e13c082", "./libs/quarto-contrib/live-runtime/live-runtime.css": "2d0fac39273cdab7", "./libs/quarto-contrib/live-runtime/live-runtime.js": "b4906a713038c08f", "./libs/quarto-contrib/live-runtime/pyodide-worker.js": "a91ef5e2f1c13763", "./libs/quarto-html/anchor.min.js": "69098e105d990f83", "./libs/quarto-html/popper.min.js": "4d50586b184724d3", "./libs/quarto-html/quarto-syntax-highlighting-de1f7492be9a7b7a1d3349041b5eca64.css": "b2b6d9d68d33f13a", "./libs/quarto-html/quarto.js": "4ecb60f215d96b2a", "./libs/quarto-html/tippy.css": "5969f497d9158d76", "./libs/quarto-html/tippy.umd.min.js": "41181eeec6d7ba64", "./libs/quarto-html/tabsets/tabsets.js": "a9c226bf70e82eaf", "./libs/quarto-ojs/quarto-ojs-runtime.js": "99628b525981d848", "./libs/quarto-ojs/quarto-ojs.css": "471cc4e247e0460e", "./mathjax/LICENSE": "cfc7749b96f63bd3", "./mathjax/tex-chtml-full.js": "91b005503c5d1f09", "./mathjax/a11y/assistive-mml.js": "5b8414e36cd63d15", "./mathjax/a11y/complexity.js": "cc05edc9c9ead1b9", "./mathjax/a11y/explorer.js": "8729b09b7f23927c", "./mathjax/a11y/semantic-enrich.js": "366e94cbf3ca4938", "./mathjax/a11y/sre.js": "a41dc487037b75d6", "./mathjax/adaptors/liteDOM.js": "30e7d3f231e5c86b", "./mathjax/input/asciimath.js": "19b136e45ed82e69", "./mathjax/input/mml.js": "65c93277d980860f", "./mathjax/input/tex-base.js": "8479dec6af20d01e", "./mathjax/input/tex-full.js": "de76b151355304bd", "./mathjax/input/tex.js": "fa6524c5b16c20be", "./mathjax/input/mml/entities.js": "90ef0fcf002a37cb", "./mathjax/input/mml/extensions/mml3.js": "17e8f1a2e6fcf5fe", "./mathjax/input/mml/extensions/mml3.sef.json": "38acbd5de4dd0260", "./mathjax/input/tex/extensions/action.js": "37b44965893dafb4", "./mathjax/input/tex/extensions/all-packages.js": "b44661fc134a5b53", "./mathjax/input/tex/extensions/ams.js": "624d59b8b8585d3d", "./mathjax/input/tex/extensions/amscd.js": "7dc7256ebc582237", "./mathjax/input/tex/extensions/autoload.js": "7656bc471cb75a43", "./mathjax/input/tex/extensions/bbox.js": "73d208a3425ed27d", "./mathjax/input/tex/extensions/boldsymbol.js": "d6771fee0772db26", "./mathjax/input/tex/extensions/braket.js": "2abb032ca0eaff9f", "./mathjax/input/tex/extensions/bussproofs.js": "47c46e011949f070", "./mathjax/input/tex/extensions/cancel.js": "0d263ecf2671d1cc", "./mathjax/input/tex/extensions/cases.js": "9c11e0644dabdb5a", "./mathjax/input/tex/extensions/centernot.js": "a1e4be1e20d190a5", "./mathjax/input/tex/extensions/color.js": "7fdc8f7cda1630f3", "./mathjax/input/tex/extensions/colortbl.js": "d9c0e39634f43f0e", "./mathjax/input/tex/extensions/colorv2.js": "30c09ca19b5d778c", "./mathjax/input/tex/extensions/configmacros.js": "a6d4604cbd3a7e7b", "./mathjax/input/tex/extensions/empheq.js": "f425b835aeb4e437", "./mathjax/input/tex/extensions/enclose.js": "8804f756f3699469", "./mathjax/input/tex/extensions/extpfeil.js": "d8d5ecd75abc4306", "./mathjax/input/tex/extensions/gensymb.js": "9f55af256604b89a", "./mathjax/input/tex/extensions/html.js": "e3647c848f26ad22", "./mathjax/input/tex/extensions/mathtools.js": "04272d69a0b64783", "./mathjax/input/tex/extensions/mhchem.js": "aec2e1e1c423129c", "./mathjax/input/tex/extensions/newcommand.js": "a41669a4ae924ab8", "./mathjax/input/tex/extensions/noerrors.js": "9317a33b00e114e6", "./mathjax/input/tex/extensions/noundefined.js": "b90ecf838a6f5363", "./mathjax/input/tex/extensions/physics.js": "83d5ad43ea478baf", "./mathjax/input/tex/extensions/require.js": "d508f823c2cf3950", "./mathjax/input/tex/extensions/setoptions.js": "a259b86c9f49fea0", "./mathjax/input/tex/extensions/tagformat.js": "a1407f0ba6abddf5", "./mathjax/input/tex/extensions/textcomp.js": "6eaa4c938145a6ac", "./mathjax/input/tex/extensions/textmacros.js": "cd783f048f64f6a3", "./mathjax/input/tex/extensions/unicode.js": "903e7d0d11d5d639", "./mathjax/input/tex/extensions/upgreek.js": "4335d722671b7718", "./mathjax/input/tex/extensions/verb.js": "fdaface3c13d4f2a", "./mathjax/output/chtml.js": "287022a5672cb021", "./mathjax/output/svg.js": "6fdee599b240851f", "./mathjax/output/chtml/fonts/tex.js": "b525b71e41a7fdb1", "./mathjax/output/chtml/fonts/woff-v2/MathJax_AMS-Regular.woff": "3de784d07b9fa8f1", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Calligraphic-Bold.woff": "af04542b29eaac04", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Calligraphic-Regular.woff": "26683bf201fb258a", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Fraktur-Bold.woff": "721921bab0d001eb", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Fraktur-Regular.woff": "870673df72e70f87", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Main-Bold.woff": "88b98cad3688915e", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Main-Italic.woff": "355254db9ca10a09", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Main-Regular.woff": "1cb1c39ea642f26a", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Math-BoldItalic.woff": "8ea8dbb1b02e6f73", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Math-Italic.woff": "a009bea404f7a500", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Math-Regular.woff": "c01d3321e89b403c", "./mathjax/output/chtml/fonts/woff-v2/MathJax_SansSerif-Bold.woff": "32792104b5ef69ed", "./mathjax/output/chtml/fonts/woff-v2/MathJax_SansSerif-Italic.woff": "fc6ddf5df402b263", "./mathjax/output/chtml/fonts/woff-v2/MathJax_SansSerif-Regular.woff": "b418136e3b384baa", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Script-Regular.woff": "af96f67d7accf5fd", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Size1-Regular.woff": "c49810b53ecc0d87", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Size2-Regular.woff": "30e889b58cbc51ad", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Size3-Regular.woff": "5cda41563a095bd7", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Size4-Regular.woff": "3bc6ecaae7ecf6f8", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Typewriter-Regular.woff": "c56da8d69f1a0208", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Vector-Bold.woff": "36e0d72d8a7afc69", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Vector-Regular.woff": "72bc573386dd1d48", "./mathjax/output/chtml/fonts/woff-v2/MathJax_Zero.woff": "481e39042508ae31", "./mathjax/output/svg/fonts/tex.js": "6afb8e7f4f7f1925", "./mathjax/sre/mathmaps/base.json": "83311887b069476a", "./mathjax/sre/mathmaps/en.json": "19d9b309dc0d25d2", "./mathjax/sre/mathmaps/nemeth.json": "35f253e59912d2ec", "./mathjax/ui/lazy.js": "64cb5353fc9766b7", "./mathjax/ui/menu.js": "a8f65a130574a979", "./mathjax/ui/safe.js": "9fef48d868277a8b", "./w01/lab.bin": "5b32db6f94d63e88", "./w01/w01.html": "dedc081945835eaf", "./w02/lab.bin": "f20f20d0ded1454e", "./w02/w02.html": "db81559367a82a80", "./w03/lab.bin": "eb586e9dfe51326f", "./w03/w03.html": "172309c446a1400c", "./w04/lab.bin": "b3bba580c873fbb7", "./w04/w04.html": "81803b25e140edb1", "./w05/lab.bin": "b34ce38e2d937c3e", "./w05/w05.html": "ed61d841cfe090c4", "./w06/lab.bin": "e100f51065152f30", "./w06/w06.html": "ecde6b49d2682f81", "./w07/lab.bin": "b36a601c73f663a2", "./w07/w07.html": "ed63b4eb9a53add1", "./w08/lab.bin": "e4ccc161045cc320", "./w08/w08.html": "5ff23fa6294b77b3", "./w09/lab.bin": "433deafc68bccffd", "./w09/w09.html": "64fc828623ddbbef", "./w10/lab.bin": "c4171e3800b85102", "./w10/w10.html": "da8a91109d7b42e5", "./w11/lab.bin": "e5f76452c90b9721", "./w11/w11.html": "fb8a9f4362946d2a", "./w12/lab.bin": "599879b1687cfbae", "./w12/w12.html": "846792270f93ff60"};
const NOT_SAVED = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>Not saved yet</title>\n<style>body{margin:0;font:17px/1.5 \"Source Sans 3\",system-ui,Arial,sans-serif;color:#1d1d1f;background:#fff}main{max-width:460px;margin:14vh auto 0;padding:0 20px;text-align:center}\nbutton{font:inherit;font-weight:700;margin-top:12px;padding:12px 26px;border:0;border-radius:12px;background:#181C62;color:#fff;cursor:pointer}button:focus-visible{outline:3px solid #181C62;outline-offset:3px}</style></head>\n<body><main><p id=\"t\" role=\"status\">This isn't saved on this device yet. Connect to the internet, then press Try again.</p><button id=\"b\">Try again</button></main>\n<script>\nconst t = document.getElementById(\"t\"), words = t.textContent;\nasync function again() {\n  t.textContent = \"Trying again\u2026\";\n  try { if ((await fetch(location.href, { cache: \"no-store\", method: \"HEAD\" })).ok) return location.reload(); } catch (e) {}\n  t.textContent = \"Still no connection. \" + words;\n}\ndocument.getElementById(\"b\").onclick = again; window.addEventListener(\"online\", again);\n</script></body></html>";   // the page shown when a page isn't in the saved copy and the network doesn't answer
let done = 0;
async function tell(msg) { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(msg); }
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    let old = null, oldHashes = {};
    for (const k of await caches.keys()) {                       // the previous saved copy, if any
      if (k === CACHE || !k.startsWith("ab1202-rlab-")) continue;
      const c = await caches.open(k); const r = await c.match("./__hashes__.json");
      if (r) { old = c; oldHashes = await r.json(); }
    }
    for (const f of FILES) {
      let reused = !!(await cache.match(f));                       // saved before a break: go on from here
      if (!reused && old && HASHES[f] && oldHashes[f] === HASHES[f]) {     // unchanged since the last version: copy, no download
        const r = await old.match(f); if (r) { await cache.put(f, r); reused = true; }
      }
      if (!reused) await cache.add(new Request(f, { cache: "reload" }));
      done += 1; if (done % 20 === 0) tell({ saved: false, done, total: FILES.length });
    }
    await cache.put("./__hashes__.json", new Response(JSON.stringify(HASHES), { headers: { "Content-Type": "application/json" } }));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith("ab1202-rlab-")) await caches.delete(k);
    await self.clients.claim(); tell({ saved: true, version: APP_VERSION });
  })());
});
self.addEventListener("message", async (e) => {
  if (e.data === "status") { const c = await caches.open(CACHE); const n = (await c.keys()).length - 1; tell({ saved: n >= FILES.length, done: n, total: FILES.length, version: APP_VERSION }); }
});
async function fromCache(req) {   // a folder's address (console/) is its index.html
  const url = (typeof req === "string" ? req : req.url).split(/[?#]/)[0];
  return (await caches.match(req, { ignoreSearch: true })) || (url.endsWith("/") ? await caches.match(url + "index.html", { ignoreSearch: true }) : null) || null; }
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" && req.method !== "HEAD") return;
  const host = new URL(req.url).hostname;
  if (host === "repo.r-wasm.org" || host === "webr.r-wasm.org") {   // the online R stores: never wait on them (everything is bundled)
    event.respondWith(new Response("", { status: 404, statusText: "Bundled in the app" })); return;
  }
  if (!req.url.startsWith(self.location.origin)) return;
  const isPage = req.mode === "navigate" || req.destination === "document";
  if (isPage) {                                                  // network first, so pages are always current when online
    event.respondWith((async () => {
      const net = fetch(req, { cache: "no-cache" }).then(async (r) => {
        if (r.ok) { const c = await caches.open(CACHE); await c.put(req, r.clone()); }
        return r;
      });
      const slow = new Promise((res) => setTimeout(res, 4000, "slow"));
      try {
        const first = await Promise.race([net, slow]);
        if (first !== "slow") return first;
        return (await fromCache(req)) || (await net);            // slow network: the saved page, if there is one
      } catch (e) {
        return (await fromCache(req)) || new Response(NOT_SAVED, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
    })());
    return;
  }
  // R's file system asks for a file's size first (HEAD, headers only), then reads it; offline, a HEAD sent to the network
  // failed and R never started. Both are answered from the saved copy; a file that was
  // never saved gives "not found" offline rather than a network error, which R can handle.
  event.respondWith((async () => {
    const hit = await caches.match(req.url, { ignoreSearch: true });
    if (hit) {
      if (req.method === "GET") return hit;
      const h = new Headers(); const ct = hit.headers.get("Content-Type"); if (ct) h.set("Content-Type", ct);
      h.set("Content-Length", String((await hit.blob()).size));   // the size of the saved file; no byte ranges offered
      return new Response(null, { status: 200, headers: h });
    }
    try { return await fetch(req); } catch (e) { return new Response("", { status: 404, statusText: "Not saved for offline use" }); }
  })());
});
