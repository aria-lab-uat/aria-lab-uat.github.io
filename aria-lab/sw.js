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
const CACHE = "aria-lab-3fb5e56bda16";
const FILES = ["./", "add/add.js", "add/open.js", "add/read.js", "addpack.js", "aria/aria-blink.png", "aria/aria.png", "calendar.json", "fonts/SourceCodePro-Regular.woff2", "fonts/SourceSans3-Bold.woff2", "fonts/SourceSans3-Regular.woff2", "fonts/SourceSans3-Semibold.woff2", "icons/icon-192.png", "icons/icon-512.png", "index.html", "manifest.webmanifest", "model/model.js", "model/model.json", "own/guide.json", "own/open.json", "packs.js", "reader/reader.js", "reader/reader.json", "tools/console/LICENCES.txt", "tools/console/LICENSE-CodeMirror.txt", "tools/console/LICENSE-R.txt", "tools/console/LICENSE-webR.txt", "tools/console/icon.svg", "tools/console/index.html", "tools/console/site.json", "tools/console/tool.json", "tools/python/LICENCES.txt", "tools/python/icon.svg", "tools/python/index.html", "tools/python/site.json", "tools/python/start.py", "tools/python/tool.json"];
const PREFIX = "aria-lab-";
async function precache() {
  const c = await caches.open(CACHE);
  await c.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" })));
}
self.addEventListener("install", (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("message", (e) => {
  if (e.data && e.data.aria === "ensure") e.waitUntil(caches.has(CACHE).then((ok) => ok || precache()));
});
async function tool(req, id) {
  const whole = new URL(`tools/${id}/site/saved`, self.registration.scope).href;
  for (const k of await caches.keys()) if (k.startsWith("aria-tool-" + id + "-")) {
    const c = await caches.open(k);
    if (!await c.match(whole)) continue;
    const hit = await c.match(req.url, { ignoreSearch: true });
    if (!hit) break;
    if (req.method === "GET") return hit;
    const h = new Headers({ "Content-Length": String((await hit.blob()).size) }), t = hit.headers.get("Content-Type");
    if (t) h.set("Content-Type", t);
    return new Response(null, { status: 200, headers: h });
  }
  return fetch(req).catch(() => new Response("", { status: 404, statusText: "Not saved on this device" }));
}
async function pack(req, at) {
  const c = await caches.open("aria-packages"), hit = await c.match(at.href), file = at.hostname !== "pypi.org";
  if (file && hit) return hit;
  try {
    const r = await fetch(req);
    if (r.ok) c.put(at.href, r.clone()).catch(() => {
    });
    return r;
  } catch (e) {
    return hit || Response.error();
  }
}
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const at = new URL(req.url);
  if (["repo.r-wasm.org", "webr.r-wasm.org"].includes(at.hostname) && !at.searchParams.has("aria")) {
    e.respondWith(new Response("", { status: 404, statusText: "Not used: R is part of the app" }));
    return;
  }
  if (req.method === "GET" && (/^files\.pythonhosted\.org$|^pypi\.org$/.test(at.hostname) || at.href.startsWith("https://cdn.jsdelivr.net/pyodide/"))) {
    e.respondWith(pack(req, at));
    return;
  }
  const big = req.url.startsWith(self.registration.scope) && /\/tools\/([\w-]+)\/site\//.exec(at.pathname);
  if (big && ["GET", "HEAD"].includes(req.method) && !at.searchParams.has("get")) {
    e.respondWith(tool(req, big[1]));
    return;
  }
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope)) return;
  if (["time", "get"].some((x) => new URL(req.url).searchParams.has(x))) return;
  if (/\/reader\/lib-/.test(new URL(req.url).pathname)) {
    e.respondWith(caches.open("aria-reader").then((c) => c.match(req, { ignoreSearch: true })).then((hit) => hit || fetch(req)));
    return;
  }
  if (/\/(voice|model\/runner)\//.test(new URL(req.url).pathname)) return;
  const fresh = req.mode === "navigate" || /\/(packs\.js|calendar\.json|(own|packs\/[\w-]+)\/(open|guide|staff)\.json|version\.json|index\.html|model\/model\.js(on)?)$/.test(new URL(req.url).pathname);
  const shell = req.mode === "navigate" && !/\/tools\//.test(new URL(req.url).pathname);
  if (fresh) {
    const ask = req.mode === "navigate" ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(new Request(req, { cache: "no-cache" }));
    const net = ask.then(async (r) => {
      if (r.ok) (await caches.open(CACHE)).put(req, r.clone());
      else if (req.mode === "navigate" || /\/packs\.js$/.test(new URL(req.url).pathname)) return await caches.match(req, { ignoreSearch: true }) || r;
      return r;
    });
    const page = req.mode === "navigate" || /\/packs\.js$/.test(new URL(req.url).pathname) ? new Promise((ok) => setTimeout(async () => {
      const c = await caches.match(req, { ignoreSearch: true }) || shell && await caches.match("./index.html");
      if (c) ok(c);
    }, 400)) : null;
    if (page) e.waitUntil(net.catch(() => {
    }));
    e.respondWith((page ? Promise.race([net, page]) : net).catch(async () => await caches.match(req, { ignoreSearch: true }) || (shell ? caches.match("./index.html") : Response.error())));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then(async (r) => {
    if (r.ok) (await caches.open(CACHE)).put(req, r.clone());
    return r;
  })));
});
