# Run once, unseen, each time Python starts (index.html sends it): plain words where this Python cannot do what a book says, and an end to
# a loop that prints for ever, which would stop the whole page.
def _hey_aria():
    import builtins, importlib.metadata as meta, importlib.util, json, re, sys, time
    from IPython import get_ipython
    ip, most, lines = get_ipython(), 100000, 10000      # 45,000 short lines stop the page for 20 seconds; 10,000 are shown at once

    class Stopped(BaseException):
        def _render_traceback_(self):
            return [str(self)]

    def no_input(*a, **k):
        raise Stopped('input() does not work here. Write the value in the cell instead, for example: name = "Ada"')

    # ---- packages a student adds: under Packages above the notebook, with a pip line, or by importing one that Pyodide has ----
    # Kept in the browser's store of app/addpack.js (the frame's worker saves the files there), so they work again with no internet
    import js, micropip, piplite, pyodide_js, pyodide_kernel
    from pyodide.code import find_imports
    fetch, KEY = piplite.install, js.location.origin + "/aria-packages/python.json"
    ALIAS = {"sklearn": "scikit-learn", "cv2": "opencv-python", "pil": "pillow", "bs4": "beautifulsoup4", "yaml": "pyyaml", "skimage": "scikit-image", "dateutil": "python-dateutil"}
    LINE = {"seaborn": "import seaborn as sns", "statsmodels": "import statsmodels.api as sm", "plotly": "import plotly.express as px", "scipy": "from scipy import stats"}
    norm = lambda n: re.sub(r"[-_.]+", "-", n).lower()
    lock = json.loads(js.JSON.stringify(pyodide_js.lockfile))["packages"]
    MADE = {m: x["name"] for x in lock.values() if x["package_type"] == "package" and x["file_name"].startswith("https:") and not x["name"].endswith("-tests") for m in x["imports"]}
    memory = {"v": "", "want": {}, "files": {}}

    async def store():
        try:
            return await js.caches.open("aria-packages")
        except Exception:
            return None

    async def kept():
        try:
            r = await (await store()).match(KEY)
            return json.loads(await r.text()) if r else {"v": "", "want": {}, "files": {}}
        except Exception:
            return memory

    def modules(name):
        try:
            tops = {str(f).split("/")[0] for f in meta.distribution(name).files or [] if "/" in str(f) or str(f).endswith(".py")}
            tops = {t[:-3] if t.endswith(".py") else t for t in tops if not t.endswith((".dist-info", ".data", ".libs")) and not t.startswith("..")}
            return sorted((t for t in tops if t.isidentifier()), key=lambda t: (t.startswith("_") or t in ("tests", "test", "docs"), norm(t) != norm(name), t))
        except Exception:
            return []

    def needs(name):
        from packaging.requirements import Requirement
        out, todo = set(), [name]
        while todo:
            try:
                for x in meta.requires(todo.pop()) or []:
                    q = Requirement(x)
                    if (not q.marker or q.marker.evaluate({"extra": ""})) and norm(q.name) not in out:
                        out.add(norm(q.name))
                        todo.append(q.name)
            except Exception:
                pass
        return sorted(out)

    async def remember(names):
        K = await kept()
        for n in names:
            try:
                for x in [n, *needs(n)]:      # fetched again if "Remove" took the file away while Python still had the package open
                    try:
                        u = (meta.distribution(x).read_text("PYODIDE_URL") or lock.get(norm(x), {}).get("file_name", "")).strip()
                        if u.startswith("https://"):
                            await js.fetch(u)
                            if "pythonhosted" in u:
                                await js.fetch(u + ".metadata")
                    except Exception:
                        pass
                K["want"][norm(n)] = {"version": meta.version(n), "imports": modules(n)[:6], "needs": needs(n), "at": time.time() * 1000}
            except Exception:
                pass
        try:
            await (await store()).put(KEY, js.Response.new(json.dumps(K)))
            js.BroadcastChannel.new("aria-packages").postMessage("changed")
        except Exception:
            memory.update(K)

    async def why(e, name):
        t = str(e).strip()
        line = t.split("\n")[0]
        if m := re.search(r"find a pure Python 3 wheel for '([\w.-]+)(?:\[[^\]]*\])?([^']*)", t):
            own, has = norm(m[1]) == norm(name), lock.get(norm(m[1]))
            if own and m[2]:
                return f"This version of {name} can't be added here." + (f" This Python has {name} {has['version']}." if has else "") + f" Leave the version out: %pip install {name}"
            if has:
                return f"{name} doesn't go with this Python: it needs {m[1]}{m[2]}, and this Python has {m[1]} {has['version']}."
            return f"{name} can't run in a browser." if norm(m[1]) == norm(name) else f"{name} needs {m[1]}, which can't run in a browser."
        if not js.navigator.onLine or re.search("Failed to fetch|NetworkError|Load failed|Cannot connect|Connection", t):
            return "There is no internet connection. A package needs it once, to be fetched." if not js.navigator.onLine else f"{name} couldn't be fetched. Check your connection, then try again."
        if "fetch metadata" in t:
            try:
                await js.fetch(f"https://pypi.org/simple/{name}/")
            except Exception:
                return "PyPI, Python's store of packages, can't be reached. Check your internet connection, then try again."
            return f'There is no package "{name}". Check its name on pypi.org.'
        if "already installed" in t:
            return f"{name} doesn't go with this Python: {line.split('. If')[0]}."
        return f"{name} couldn't be added: {line[:200]}"

    async def install(requirements, *a, **k):
        want = [requirements] if isinstance(requirements, str) else list(requirements)
        cut = lambda q: re.match(r"[A-Za-z0-9][\w.-]*", q)
        for i, q in enumerate(want):
            if (m := cut(q)) and not q.endswith(".whl") and m[0].lower() in ALIAS:
                want[i] = ALIAS[m[0].lower()] + q[len(m[0]):]
        for q in want:
            name = q if q.endswith(".whl") else (cut(q) or [q])[0]
            here = ""
            if norm(q) == norm(name):
                try:
                    here = meta.version(name)
                except Exception:
                    pass
            if not here:
                print(f"Fetching {name} and what it needs…", flush=True)
                flush()
            try:
                if not here:
                    await fetch(q, *a, **k)
                importlib.invalidate_caches()
            except Stopped:
                raise
            except Exception as e:
                said = await why(e, name)
                raise Stopped(said + (" Use Python installed on your computer for it." if re.search("run in a browser|go with this Python", said) else "")) from None
            if q.endswith(".whl"):
                print("\u2713 Added for now.")
                continue
            if norm(name) not in SHIPPED:
                await remember([name])
            mod = (modules(name) or [name.replace("-", "_")])[0]
            print(f"\u2713 {name} {meta.version(name)} is ready. Next: {LINE.get(norm(name), 'import ' + mod)}")
        flush()

    # Before a cell runs: pip lines as people write them, and packages this device has, or Pyodide has, that the cell imports
    PIP = re.compile(r"^(\s*)([!%]\s*)?(?:python3?\s+-m\s+)?(?:pip3?|conda|mamba)\s+(install|list|freeze|uninstall|show)\b(.*)$")

    # Packages that others open by themselves, with no import in the cell: only those the student has added
    USES = {"openpyxl": r"\b(to_excel|read_excel|ExcelWriter|ExcelFile)\b", "xlsxwriter": r"xlsxwriter", "tabulate": r"\bto_markdown\b", "scipy": r"kendall|spearman|\bkde\b|clustermap", "statsmodels": r"trendline|lowess"}

    async def before_cell(lines):
        import tokenize
        out, inside = [], set()      # inside: the lines that go on within a string
        try:
            for t in tokenize.generate_tokens(iter(lines).__next__):
                if t.end[0] > t.start[0] and t.type in (tokenize.STRING, tokenize.FSTRING_MIDDLE):
                    inside.update(range(t.start[0], t.end[0]))
        except Exception:
            pass
        for i, line in enumerate(lines):
            m = None if i in inside else PIP.match(line.rstrip("\n"))
            if m and (m[2] or re.fullmatch(r"\s*[\w\[\]=<>.,~! -]*", m[4]) and not re.match(r"\s*[=.]", m[4])):
                rest = re.sub(r"\s#.*$", "", re.sub(r"(?<=\s)(-[ci]\s+\S+|--(?:index-url|extra-index-url|trusted-host|find-links|progress-bar|timeout|retries)[\s=]\S+|-[Uqy]+|--(?!requirements?\b|no-deps\b|pre\b|force-reinstall\b)[\w-]+)(?=\s|$)", " ", m[4]))
                line = m[1] + (f"%pip install {rest.strip()}" if m[3] == "install" and rest.strip() else "print(__import__('micropip').list())" if m[3] in ("list", "freeze") else "print('To remove a package, press Packages above the notebook.')" if m[3] == "uninstall" else "print('Write the name of a package, for example: %pip install seaborn')") + "\n"
            out.append(line)
        try:
            text = "".join(x for x in out if not re.match(r"\s*[!%]", x))
            mods = sorted({x.split(".")[0] for x in find_imports(text)} - set(sys.modules))
            missing = [x for x in mods if importlib.util.find_spec(x) is None]
            asked = [n for n, r in USES.items() if re.search(r, text) and n not in missing and importlib.util.find_spec(n) is None]
            if asked:
                has = (await kept())["want"]
                missing += [n for n in asked if n in has]
        except Exception:
            missing = []
        if missing:
            K, new = await kept(), []
            for m in missing:
                own = next((n for n, x in K["want"].items() if m in x.get("imports", []) and (norm(n) not in lock or lock[norm(n)]["version"] != x["version"])), None)
                try:
                    if own:
                        await fetch(f"{own}=={K['want'][own]['version']}")
                    elif m in MADE:
                        if norm(MADE[m]) not in K["want"]:
                            print(f"Fetching {MADE[m]} (the first time only)…", flush=True)
                            new.append(MADE[m])
                        await pyodide_js.loadPackage(MADE[m])
                except Exception:
                    pass
            importlib.invalidate_caches()
            if new:
                await remember([n for n in new if any(importlib.util.find_spec(m) for m, x in MADE.items() if x == n)])
        return out

    # What is printed goes to the page in larger pieces: a hundred thousand small ones would stop it
    # (at the kernel's own call-back, set again before each cell: IPython puts sys.stdout.write back, the kernel its call-back)
    out, waiting, state = sys.stdout, [], {"n": 0, "lines": 0, "last": 0.0}

    def flush():
        if waiting:
            text = "".join(waiting)
            waiting.clear()
            state["send"](out.name, text)
        state["last"] = time.monotonic()

    def limited(name, text):
        waiting.append(str(text))
        state["n"] += len(waiting[-1])
        state["lines"] += waiting[-1].count("\n")
        if state["n"] > most or state["lines"] > lines:
            flush()
            state["n"] = state["lines"] = 0
            raise Stopped("Stopped: this cell printed too much (over 10,000 lines or 100,000 characters). Does its loop ever end?")
        if time.monotonic() - state["last"] > 0.1:
            flush()

    def before(f):
        def g(*a, **k):
            flush()
            return f(*a, **k)
        return g

    def begin(*a):
        state["n"] = state["lines"] = 0
        builtins.input = no_input
        if out.publish_stream_callback is not limited:
            state["send"], out.publish_stream_callback = out.publish_stream_callback, limited

    def missing_module(e):
        top = (e.name or "").split(".")[0]
        if not top or top in sys.stdlib_module_names or top == "distutils":
            return "This part of Python isn't available in a browser."
        if importlib.util.find_spec(top):
            return "Check the name after the dot."
        name = MADE.get(top) or ALIAS.get(top.lower(), top)
        if top in MADE or norm(name) in lock:
            return f"It comes in the package {name}, which couldn't be fetched. Check your internet connection, then run this cell again."
        return f"To add it, run this line in a cell once: %pip install {name}\nOr press Packages, above the notebook."

    def plain(self, etype, value, tb, tb_offset=None):
        more = missing_module(value) if issubclass(etype, ModuleNotFoundError) else 'To use a file of yours, press "Add a file" above this notebook. Then write its name exactly as it is shown there.'
        text = [f"{etype.__name__}: {value}", more]
        self._showtraceback(etype, value, text)
        return text

    out.flush = flush
    ip.display_pub.publish, ip._showtraceback = before(ip.display_pub.publish), before(ip._showtraceback)
    ip.events.register("pre_run_cell", begin)
    ip.events.register("post_run_cell", lambda *a: flush())
    ip.set_custom_exc((ModuleNotFoundError, FileNotFoundError), plain)
    SHIPPED = {norm(x["name"]) for x in lock.values() if not x["file_name"].startswith("https:")}
    piplite.install = install
    pyodide_kernel.kernel_instance.lite_transform_manager.line_transforms.insert(0, before_cell)
    begin()
    ip.execution_count -= 1      # so that the first cell a student runs is number 1 in its messages too


_hey_aria()
del _hey_aria
