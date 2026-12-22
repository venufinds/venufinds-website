/* =====================================================================
   Venu.Finds site: renders the page from window.VENU_DATA (data.js).
   Content is managed in admin.html. Nothing here needs editing.
   ===================================================================== */
(() => {
  "use strict";

  const ICONS = window.VENU_ICONS || {};
  const { safeHref, storeOf, norm } = window.VENU_SHARED;

  const root = document.documentElement;
  const wide = matchMedia("(min-width: 1024px)");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const prefersLight = matchMedia("(prefers-color-scheme: light)");
  const PREVIEW = new URLSearchParams(location.search).has("preview");
  const $ = id => document.getElementById(id);
  const el = {
    avatar: $("avatar"), title: $("title"), bio: $("bio"), socials: $("socials"), theme: $("themeToggle"),
    featured: $("featured"), stage: $("stage"), prev: $("prev"), next: $("next"),
    seeAll: $("seeAll"), slideStatus: $("slideStatus"), cats: $("cats"), results: $("results"),
    q: $("q"), status: $("status"), finds: $("finds"), year: $("year"), footName: $("footName"),
  };

  const S = {
    settings: {}, cats: [], items: [], counts: {}, valid: new Set(["all"]), current: "all",
    feat: [], slides: [], active: 0, hovering: false, holdUntil: 0, swiped: false,
  };

  // ---------- Helpers ----------
  const icon = (name, cls) =>
    '<svg class="' + (cls || "ico") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.package || "") + "</svg>";

  const catOf = id => S.cats.find(c => c.id === id) || { name: "", icon: "package" };

  // ---------- Light / dark mode ----------
  const storedTheme = () => { try { return localStorage.getItem("venu-theme"); } catch (e) { return null; } };
  const themeNow = () => (root.getAttribute("data-theme") === "light" ? "light" : "dark");
  function syncThemeButton() {
    const next = themeNow() === "dark" ? "light" : "dark";
    el.theme.setAttribute("aria-label", "Switch to " + next + " mode");
    el.theme.title = "Switch to " + next + " mode";
  }
  function applyTheme(t, animate) {
    const set = () => { root.setAttribute("data-theme", t); syncThemeButton(); };
    if (animate && document.startViewTransition && !reduceMotion.matches) document.startViewTransition(set);
    else set();
  }
  el.theme.innerHTML = icon("sun", "i-sun") + icon("moon", "i-moon");
  el.theme.addEventListener("click", () => {
    const t = themeNow() === "dark" ? "light" : "dark";
    applyTheme(t, true);
    if (!PREVIEW) { try { localStorage.setItem("venu-theme", t); } catch (e) {} }
  });
  prefersLight.addEventListener("change", () => {
    if (PREVIEW || storedTheme() || (S.settings.theme || "system") !== "system") return;
    applyTheme(prefersLight.matches ? "light" : "dark", true);
  });
  syncThemeButton();

  // ---------- Shared pieces ----------
  function photo(p, cls, eager) {
    const box = document.createElement("span");
    box.className = cls;
    const showIcon = () => { box.innerHTML = icon(catOf(p.cat).icon); };
    if (p.img) {
      const img = document.createElement("img");
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      img.loading = eager ? "eager" : "lazy";
      img.addEventListener("error", showIcon, { once: true });
      img.src = p.img;
      box.append(img);
    } else {
      showIcon();
    }
    return box;
  }

  function storeLine(p) {
    const store = document.createElement("span");
    store.className = "store";
    const dot = document.createElement("i");
    if (p.shop && p.shop.color) dot.style.setProperty("--c", p.shop.color);
    const label = document.createElement("span");
    label.textContent = p.shop ? p.shop.name : "Open link";
    store.append(dot, label);
    return store;
  }

  function linkFor(p, cls) {
    const a = document.createElement("a");
    a.className = cls;
    a.href = p.href;
    a.rel = "sponsored noopener";
    if (S.settings.openInNewTab !== false) a.target = "_blank";
    return a;
  }

  // ---------- Featured slider ----------
  function makeSlide(p, i) {
    const a = linkFor(p, "slide");
    a.draggable = false;
    const body = document.createElement("span");
    body.className = "body";
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = p.name;
    const cta = document.createElement("span");
    cta.className = "cta";
    cta.textContent = p.shop ? "View on " + p.shop.name : "View product";
    body.append(storeLine(p), title, cta);
    a.append(photo(p, "shot", true), body);
    a.addEventListener("click", e => {
      if (S.swiped) { e.preventDefault(); return; }
      if (i !== S.active) { e.preventDefault(); goTo(i, true); }
    });
    return a;
  }

  function offsetOf(i) {
    const n = S.slides.length;
    let d = ((i - S.active) % n + n) % n;
    if (d > n / 2) d -= n;
    return d;
  }

  function place(node, st, animate) {
    node.style.transition = animate ? "" : "none";
    node.style.setProperty("--x", st.x + "px");
    node.style.setProperty("--s", st.s);
    node.style.setProperty("--ry", st.ry + "deg");
    node.style.setProperty("--o", st.o);
    node.style.setProperty("--dim", st.dim);
    node.style.zIndex = st.z;
  }

  function layout(dir, instant) {
    const n = S.slides.length;
    if (!n) return;
    const w = S.slides[0].offsetWidth;
    const k = wide.matches ? 0.86 : 0.68;
    const reach = n >= 5 ? 2 : 1;
    const behind = side => ({ x: side * w * k * 0.45, s: 0.6, ry: 0, o: 0, dim: 0.6, z: 1 });
    S.slides.forEach((node, i) => {
      const d = offsetOf(i), a = Math.abs(d), visible = a <= reach;
      let st;
      if (d === 0) st = { x: 0, s: 1, ry: 0, o: 1, dim: 0, z: 10 };
      else if (a === 1 && visible) st = { x: d * w * k, s: 0.84, ry: d * -8, o: 1, dim: 0.35, z: 8 };
      else if (visible) st = { x: d * w * k * 1.7, s: 0.7, ry: d * -10, o: 1, dim: 0.55, z: 6 };
      else st = behind(node._side || -(dir || 1));
      if (!instant && visible && node._hidden) {
        place(node, behind(Math.sign(d) || dir || 1), false);
        void node.offsetWidth;
      }
      place(node, st, !instant);
      node._hidden = !visible;
      if (visible && d !== 0) node._side = Math.sign(d);
      node.setAttribute("aria-hidden", String(d !== 0));
      node.tabIndex = d === 0 ? 0 : -1;
    });
  }

  function goTo(i, byUser, dir) {
    const n = S.slides.length;
    if (n < 2) return;
    const target = ((i % n) + n) % n;
    if (dir === undefined) {
      let d = target - S.active;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      dir = Math.sign(d) || 1;
    }
    S.active = target;
    layout(dir, false);
    if (byUser) {
      S.holdUntil = Date.now() + 8000;
      el.slideStatus.textContent = "Find " + (S.active + 1) + " of " + n + ": " + S.feat[S.active].name;
    }
  }
  const step = (by, byUser) => goTo(S.active + by, byUser, by);

  function buildSlider() {
    S.slides = [];
    el.stage.replaceChildren();
    const picked = S.items.filter(p => p.featured);
    const count = Math.max(0, Number(S.settings.featuredCount == null ? 4 : S.settings.featuredCount));
    S.feat = (picked.length ? picked : S.items).slice(0, count);
    el.featured.hidden = !S.feat.length;
    if (!S.feat.length) return;
    S.active = Math.min(S.active, S.feat.length - 1);
    S.feat.forEach((p, i) => {
      const slide = makeSlide(p, i);
      S.slides.push(slide);
      el.stage.append(slide);
    });
    const many = S.slides.length > 1;
    el.prev.hidden = !many;
    el.next.hidden = !many;
    layout(1, true);
  }

  // Slider controls (set up once; they always act on the current slides)
  el.prev.innerHTML = icon("arrow-left");
  el.next.innerHTML = icon("arrow-right");
  el.prev.addEventListener("click", () => step(-1, true));
  el.next.addEventListener("click", () => step(1, true));
  addEventListener("resize", () => layout(1, true));

  let startX = null, startY = 0;
  el.stage.addEventListener("pointerdown", e => { startX = e.clientX; startY = e.clientY; S.holdUntil = Date.now() + 8000; });
  el.stage.addEventListener("pointercancel", () => { startX = null; });
  el.stage.addEventListener("pointerup", e => {
    if (startX === null) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    startX = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      S.swiped = true;
      setTimeout(() => { S.swiped = false; }, 350);
      step(dx < 0 ? 1 : -1, true);
    }
  });
  el.featured.addEventListener("keydown", e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1, true);
    if (document.activeElement && document.activeElement.classList.contains("slide") && S.slides[S.active]) {
      S.slides[S.active].focus({ preventScroll: true });
    }
  });
  el.featured.addEventListener("mouseenter", () => { S.hovering = true; });
  el.featured.addEventListener("mouseleave", () => { S.hovering = false; });
  el.featured.addEventListener("focusin", () => { S.hovering = true; });
  el.featured.addEventListener("focusout", e => { if (!el.featured.contains(e.relatedTarget)) S.hovering = false; });

  // Auto-rotate; pauses while hovered, focused, just after a swipe or tap, or with reduced motion
  const slideDelay = () => Math.max(2, Number(S.settings.slideSeconds) || 4) * 1000;
  let nextSlideAt = Date.now() + 4000;
  setInterval(() => {
    const now = Date.now();
    if (S.slides.length < 2 || reduceMotion.matches || S.hovering || document.hidden || now < S.holdUntil) {
      nextSlideAt = Math.max(nextSlideAt, now + slideDelay());
      return;
    }
    if (now >= nextSlideAt) {
      step(1, false);
      nextSlideAt = now + slideDelay();
    }
  }, 250);

  el.seeAll.addEventListener("click", () => {
    el.finds.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth" });
  });

  // ---------- Product list ----------
  function card(p) {
    const a = linkFor(p, "card");
    const info = document.createElement("span");
    info.className = "info";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = p.name;
    info.append(name, storeLine(p));
    a.append(photo(p, "tile", false), info);
    a.insertAdjacentHTML("beforeend", icon("arrow-up-right", "go"));
    return a;
  }

  function gridCard(p) {
    const a = linkFor(p, "gcard");
    const body = document.createElement("span");
    body.className = "gbody";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = p.name;
    body.append(storeLine(p), name);
    a.append(photo(p, "gshot", false), body);
    return a;
  }

  function section(title, count, list) {
    const s = document.createElement("section");
    s.className = "section";
    if (title) {
      const h = document.createElement("h2");
      h.textContent = title;
      if (count != null) {
        const n = document.createElement("span");
        n.textContent = count;
        h.append(" ", n);
      }
      s.append(h);
    }
    const asGrid = S.settings.listLayout === "grid";
    const grid = document.createElement("div");
    grid.className = asGrid ? "list as-grid" : "list";
    list.forEach(p => grid.append(asGrid ? gridCard(p) : card(p)));
    s.append(grid);
    return s;
  }

  function emptyState(raw) {
    const d = document.createElement("div");
    d.className = "empty";
    const p = document.createElement("p");
    p.textContent = raw
      ? "No finds match \u201C" + raw + "\u201D. Try another word or pick a category."
      : "No finds here yet. Follow along on Instagram for new ones.";
    d.append(p);
    if (raw) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Clear search";
      b.addEventListener("click", () => { el.q.value = ""; renderList(); el.q.focus(); });
      d.append(b);
    }
    return d;
  }

  function renderList() {
    const raw = el.q.value.trim();
    const q = norm(raw);
    const frag = document.createDocumentFragment();
    let shown;
    if (q) {
      const words = q.split(" ");
      const hits = S.items.filter(p => words.every(w => p.key.includes(w)));
      shown = hits.length;
      if (hits.length) {
        frag.append(section(hits.length + (hits.length === 1 ? " find" : " finds") + " for \u201C" + raw + "\u201D", null, hits));
      } else {
        frag.append(emptyState(raw));
      }
    } else if (S.current === "all") {
      if (S.items.length) frag.append(section(null, null, S.items));
      else frag.append(emptyState(""));
      shown = S.items.length;
    } else {
      const list = S.items.filter(p => p.cat === S.current);
      frag.append(section(catOf(S.current).name, list.length, list));
      shown = list.length;
    }
    el.results.replaceChildren(frag);
    el.status.textContent = q
      ? (shown ? shown + " results" : "No results")
      : shown + " finds" + (S.current === "all" ? "" : " in " + catOf(S.current).name);
  }

  function markActive(id) {
    el.cats.querySelectorAll(".cat").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
  }

  function select(id, byUser) {
    if (!S.valid.has(id)) id = "all";
    S.current = id;
    el.q.value = "";
    markActive(id);
    if (!PREVIEW) {
      try { history.replaceState(null, "", id === "all" ? location.pathname + location.search : "#" + id); } catch (e) {}
    }
    renderList();
    if (!byUser) return;
    const on = el.cats.querySelector('[aria-pressed="true"]');
    if (on && !wide.matches) {
      el.cats.scrollTo({
        left: on.offsetLeft - (el.cats.clientWidth - on.offsetWidth) / 2,
        behavior: reduceMotion.matches ? "auto" : "smooth",
      });
    }
    const sticky = document.querySelector(".search").offsetHeight + (wide.matches ? 0 : el.cats.offsetHeight);
    const top = el.results.getBoundingClientRect().top + window.scrollY - sticky;
    if (window.scrollY > top) window.scrollTo({ top });
  }

  function buildCats() {
    el.cats.replaceChildren();
    [{ id: "all", name: "All", icon: "layout-grid" }].concat(S.cats.filter(c => S.counts[c.id])).forEach(c => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cat";
      b.dataset.id = c.id;
      b.innerHTML = icon(c.icon);
      const t = document.createElement("span");
      t.textContent = c.name;
      const n = document.createElement("span");
      n.className = "n";
      n.textContent = c.id === "all" ? S.items.length : S.counts[c.id];
      b.append(t, n);
      b.addEventListener("click", () => select(c.id, true));
      el.cats.append(b);
    });
  }

  el.q.addEventListener("input", () => {
    if (S.current !== "all") {
      S.current = "all";
      markActive("all");
      if (!PREVIEW) { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
    }
    renderList();
  });
  el.q.addEventListener("keydown", e => {
    if (e.key === "Escape" && el.q.value) { el.q.value = ""; renderList(); }
  });

  // ---------- Render everything from the data ----------
  function render(data) {
    data = data || {};
    const profile = data.profile || {};
    S.settings = Object.assign({ theme: "system", listLayout: "list", featuredCount: 4, slideSeconds: 4, openInNewTab: true }, data.settings || {});

    el.avatar.hidden = !profile.avatar;
    if (profile.avatar) el.avatar.src = profile.avatar;
    el.avatar.alt = profile.title || "";
    el.title.textContent = profile.title || "";
    el.bio.textContent = profile.bio || "";
    el.bio.hidden = !profile.bio;
    el.footName.textContent = profile.title || "";

    el.socials.replaceChildren();
    (profile.socials || []).forEach(s => {
      const href = s && s.label && safeHref(s.url);
      if (!href) return;
      const a = document.createElement("a");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = s.label;
      el.socials.append(a);
    });
    el.socials.hidden = !el.socials.children.length;

    const allCats = (data.categories || []).filter(c => c && c.id);
    const hiddenCats = new Set(allCats.filter(c => c.hidden).map(c => c.id));
    S.cats = allCats.filter(c => !c.hidden).map(c => Object.assign({}, c));
    const known = new Set(S.cats.map(c => c.id));
    S.items = [];
    (data.products || []).forEach((p, i) => {
      if (!p || p.hidden || hiddenCats.has(p.cat)) return;
      const href = safeHref(p.url);
      if (!href || !p.name) {
        if (!PREVIEW) console.warn("Skipped a product, check its name and link:", p);
        return;
      }
      S.items.push(Object.assign({}, p, { i, href, cat: known.has(p.cat) ? p.cat : "other" }));
    });
    if (S.items.some(p => p.cat === "other")) S.cats.push({ id: "other", name: "Other", icon: "package" });
    // Most recently updated first; products without a date keep their saved order after those
    const when = p => { const t = Date.parse(p.updatedAt || ""); return Number.isFinite(t) ? t : 0; };
    S.items.sort((a, b) => (when(b) - when(a)) || (a.i - b.i));

    S.counts = {};
    S.items.forEach(p => {
      S.counts[p.cat] = (S.counts[p.cat] || 0) + 1;
      p.shop = storeOf(p, p.href);
      p.key = norm([p.name, catOf(p.cat).name, p.shop ? p.shop.name : ""].join(" "));
    });
    S.valid = new Set(["all"].concat(S.cats.filter(c => S.counts[c.id]).map(c => c.id)));

    buildSlider();
    buildCats();
    el.q.placeholder = "Search " + S.items.length + " finds";
    if (!S.valid.has(S.current)) S.current = "all";
    markActive(S.current);
    renderList();
  }

  // ---------- Live preview inside the admin panel ----------
  if (PREVIEW) {
    addEventListener("message", e => {
      if (e.source !== window.parent) return;
      const m = e.data;
      if (!m || m.type !== "venu:preview") return;
      if (m.theme === "light" || m.theme === "dark") { root.setAttribute("data-theme", m.theme); syncThemeButton(); }
      if (m.data) render(m.data);
    });
  }

  // ---------- Start ----------
  render(window.VENU_DATA);
  el.year.textContent = new Date().getFullYear();
  const fromHash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ""; } };
  addEventListener("hashchange", () => select(fromHash(), true));
  select(fromHash(), false);
  if (location.hash.length > 1 && S.valid.has(fromHash()) && fromHash() !== "all") el.finds.scrollIntoView();
  if (PREVIEW) { try { window.parent.postMessage({ type: "venu:ready" }, "*"); } catch (e) {} }
})();
