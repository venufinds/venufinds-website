/* =====================================================================
   Venu.Finds admin panel
   Edits a draft of data.js in this browser (saved automatically), shows
   it in the live preview, and downloads the updated files for the site.
   ===================================================================== */
(() => {
  "use strict";

  const ICONS = window.VENU_ICONS || {};
  const { safeHref, storeOf, norm } = window.VENU_SHARED;
  const root = document.documentElement;
  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => [...(ctx || document).querySelectorAll(sel)];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (name, cls) =>
    '<svg class="ico' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.package || "") + "</svg>";
  const clone = o => JSON.parse(JSON.stringify(o));
  const uid = prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clampInt = (v, lo, hi, dflt) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const plural = (n, one, many) => n + " " + (n === 1 ? one : (many || one + "s"));

  const KEYS = { draft: "venu-admin-draft", theme: "venu-admin-theme", notes: "venu-admin-notes" };
  const LIMITS = { name: 255, title: 30, bio: 160, category: 40 };
  const SETTINGS_DEFAULT = { theme: "system", listLayout: "list", featuredCount: 4, slideSeconds: 4, openInNewTab: true };
  const CATEGORY_ICONS = ["cooking-pot", "sofa", "archive", "wrench", "spray-can", "lightbulb", "smartphone", "toy-brick",
    "car", "shirt", "dumbbell", "gift", "baby", "heart-pulse", "book-open", "gamepad-2", "watch", "sparkles", "utensils",
    "bike", "paw-print", "flower-2", "tag", "plug", "laptop", "headphones", "camera", "package"];
  const SOCIAL_NAMES = ["Instagram", "YouTube", "Facebook", "WhatsApp", "Telegram", "X", "Threads", "Pinterest", "Website"];

  // ---------- Dates ----------
  const validDate = v => (typeof v === "string" && v && Number.isFinite(Date.parse(v)) ? v : "");
  const when = p => { const t = Date.parse((p && p.updatedAt) || ""); return Number.isFinite(t) ? t : 0; };
  function ago(iso) {
    const t = Date.parse(iso || "");
    if (!Number.isFinite(t)) return "";
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " hr ago";
    const days = Math.floor(s / 86400);
    if (days === 1) return "yesterday";
    if (days < 7) return days + " days ago";
    const d = new Date(t);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  }
  const fullDate = iso => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  const shortDate = iso => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  // ---------- Data ----------
  function normalize(src) {
    const d = src && typeof src === "object" ? clone(src) : {};
    const prof = d.profile || {};
    const s = Object.assign({}, SETTINGS_DEFAULT, d.settings || {});
    const out = {
      version: 1,
      profile: {
        title: String(prof.title || ""),
        bio: String(prof.bio || ""),
        avatar: String(prof.avatar || ""),
        socials: (Array.isArray(prof.socials) ? prof.socials : []).filter(Boolean)
          .map(x => ({ label: String(x.label || ""), url: String(x.url || "") })),
      },
      settings: {
        theme: ["system", "light", "dark"].includes(s.theme) ? s.theme : "system",
        listLayout: s.listLayout === "grid" ? "grid" : "list",
        featuredCount: clampInt(s.featuredCount, 0, 8, 4),
        slideSeconds: clampInt(s.slideSeconds, 2, 12, 4),
        openInNewTab: s.openInNewTab !== false,
      },
      categories: [],
      products: [],
    };
    const catIds = new Set();
    (Array.isArray(d.categories) ? d.categories : []).forEach(c => {
      if (!c || !c.id || catIds.has(String(c.id))) return;
      catIds.add(String(c.id));
      out.categories.push({ id: String(c.id), name: String(c.name || c.id), icon: String(c.icon || "package"), hidden: !!c.hidden });
    });
    const ids = new Set();
    (Array.isArray(d.products) ? d.products : []).forEach(p => {
      if (!p) return;
      let id = String(p.id || "");
      if (!id || ids.has(id)) id = uid("p");
      ids.add(id);
      out.products.push({
        id, name: String(p.name || ""), cat: String(p.cat || ""), url: String(p.url || ""), img: String(p.img || ""),
        featured: !!p.featured, hidden: !!p.hidden, store: String(p.store || ""), updatedAt: validDate(p.updatedAt),
      });
    });
    return out;
  }

  const HAS_DATA = !!window.VENU_DATA;
  const PUBLISHED = normalize(window.VENU_DATA);
  const PUBLISHED_JSON = JSON.stringify(PUBLISHED);
  // Older saved drafts may use an older data format; compare them in today's format
  const renorm = json => { try { return JSON.stringify(normalize(JSON.parse(json))); } catch (e) { return json; } };

  // Results of the last link check (tools/check_links.py writes link-report.js)
  const REPORT = (() => {
    const r = window.VENU_LINK_REPORT;
    if (!r || typeof r !== "object" || !validDate(r.checkedAt) || !r.results || typeof r.results !== "object") return null;
    return { checkedAt: r.checkedAt, results: r.results };
  })();

  const A = {
    data: null,
    baseline: PUBLISHED_JSON,      // the version your site files have (last loaded or downloaded)
    history: [], future: [],
    images: new Map(),             // photo path -> image data, for photos added here
    downloaded: new Set(),         // photo paths already included in a download
    view: { name: "content" },
    collapsed: new Set(),
    query: "",
    device: "phone",
    previewTheme: null,
    staleDraft: false,
    flashId: null,
    filter: "",                    // "", "issues" or "nophoto": narrows the product list
    issues: [],                    // current notifications that need attention
  };

  // ---------- Saving the draft in this browser ----------
  function persist() {
    try {
      localStorage.setItem(KEYS.draft, JSON.stringify({
        data: A.data, baseline: A.baseline, published: PUBLISHED_JSON, downloaded: [...A.downloaded], savedAt: Date.now(),
      }));
    } catch (e) {
      console.warn("Could not save the draft in this browser:", e);
    }
  }

  function restore() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEYS.draft) || "null"); } catch (e) { saved = null; }
    if (saved && saved.data) {
      A.data = normalize(saved.data);
      A.baseline = typeof saved.baseline === "string" ? renorm(saved.baseline) : PUBLISHED_JSON;
      A.downloaded = new Set(saved.downloaded || []);
      // data.js changed somewhere else since this draft was started
      A.staleDraft = HAS_DATA && renorm(saved.published || "") !== PUBLISHED_JSON && A.baseline !== PUBLISHED_JSON
        && JSON.stringify(A.data) !== PUBLISHED_JSON;
    } else {
      A.data = clone(PUBLISHED);
    }
  }

  // Photos are kept in IndexedDB (they're too big for localStorage)
  const idb = (() => {
    let opening = null;
    const open = () => opening || (opening = new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) { reject(new Error("IndexedDB not available")); return; }
      const req = indexedDB.open("venu-admin", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("images");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
    const write = (fn) => open().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction("images", "readwrite");
      fn(tx.objectStore("images"));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    })).catch(e => console.warn("Photo storage:", e));
    return {
      set: (key, value) => write(store => store.put(value, key)),
      all: () => open().then(db => new Promise((resolve, reject) => {
        const out = new Map();
        const tx = db.transaction("images", "readonly");
        const cur = tx.objectStore("images").openCursor();
        cur.onsuccess = () => { const c = cur.result; if (c) { out.set(c.key, c.value); c.continue(); } };
        tx.oncomplete = () => resolve(out);
        tx.onerror = () => reject(tx.error);
      })).catch(() => new Map()),
    };
  })();

  const imgSrc = path => (path && A.images.get(path)) || path || "";

  // ---------- Changes, undo and redo ----------
  const editing = () => A.view.name === "product" || A.view.name === "profile";
  const isDirty = () => JSON.stringify(A.data) !== A.baseline;

  // Everything about a product except its date: used to see which products a change touched
  const productSig = p => JSON.stringify([p.name, p.cat, p.url, p.img, p.featured, p.hidden, p.store]);

  // opts.stamp === false keeps update dates as they are (for changes made to many products at once)
  function commit(mutate, message, opts) {
    opts = opts || {};
    const before = JSON.stringify(A.data);
    const prev = opts.stamp === false ? null : new Map(A.data.products.map(p => [p.id, productSig(p)]));
    mutate(A.data);
    if (JSON.stringify(A.data) === before) return false;
    if (prev) {
      const now = new Date().toISOString();
      A.data.products.forEach(p => { if (prev.get(p.id) !== productSig(p)) p.updatedAt = now; });
    }
    A.history.push(before);
    if (A.history.length > 100) A.history.shift();
    A.future = [];
    if (opts.log) logEvent(opts.log);
    afterChange(opts.render !== false);
    if (message) toast(message, opts.undoable ? { label: "Undo", fn: undo } : null);
    return true;
  }

  function afterChange(render) {
    persist();
    refreshIssues();
    if (render && (A.view.name === "content" || A.view.name === "settings")) renderView();
    else renderChrome();
    sendPreview();
  }

  function undo() {
    if (!A.history.length || editing()) return;
    A.future.push(JSON.stringify(A.data));
    A.data = JSON.parse(A.history.pop());
    afterChange(true);
  }

  function redo() {
    if (!A.future.length || editing()) return;
    A.history.push(JSON.stringify(A.data));
    A.data = JSON.parse(A.future.pop());
    afterChange(true);
  }

  // ---------- Helpers for products and categories ----------
  const catById = id => A.data.categories.find(c => c.id === id);
  const productById = id => A.data.products.find(p => p.id === id);

  // Most recently updated first, like the site. Products without a date keep their saved order after those.
  function newestFirst(list) {
    const pos = new Map(A.data.products.map((p, i) => [p.id, i]));
    return list.slice().sort((a, b) => (when(b) - when(a)) || ((pos.get(a.id) || 0) - (pos.get(b.id) || 0)));
  }

  function domainOf(url) {
    const href = safeHref(url);
    if (!href) return "";
    return new URL(href).hostname.replace(/^www\./, "");
  }

  // ---------- Link and product problems ----------
  const AMAZON_HOST = /(^|\.)amazon\.(in|com|co\.uk|de|fr|it|es|nl|se|pl|ca|ae|sa|sg|eg|com\.au|com\.br|com\.mx|com\.tr|co\.jp)$/i;
  const urlKey = u => String(u || "").trim().replace(/\/+$/, "").toLowerCase();

  // Finds another product that uses the same link
  function dupFinder(list) {
    const m = new Map();
    list.forEach(p => {
      const k = urlKey(p.url);
      if (!k) return;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(p);
    });
    return p => (m.get(urlKey(p.url)) || []).find(x => x.id !== p.id) || null;
  }

  // The last link check's result for this product, if it checked the link the product has now
  function pageResult(p) {
    const r = REPORT && REPORT.results[p.id];
    return r && typeof r === "object" && r.url === String(p.url || "").trim() ? r : null;
  }

  // Problems that stop a product showing, or its link working or earning. Levels: error, warn.
  function productProblems(p, dupOf) {
    const out = [];
    const raw = String(p.url || "").trim();
    const href = safeHref(raw);
    if (!String(p.name || "").trim()) {
      out.push({ type: "name-missing", level: "error", short: "No title", title: "Product has no title", detail: "It isn't shown on your page until it has one." });
    }
    if (!raw) {
      out.push({ type: "link-missing", level: "error", short: "No link", title: "Product isn't linked to a store", detail: "It has no link, so it isn't shown on your page." });
    } else if (!href) {
      out.push({ type: "link-invalid", level: "error", short: "Link isn't a web address", title: "Link isn't a web address", detail: "It should start with https:// so visitors can open it. Until then, the product isn't shown." });
    } else {
      if (/\s|%20/i.test(raw)) {
        out.push({ type: "link-spaces", level: "error", short: "Link has spaces in it", title: "Link has spaces or extra text", detail: "The store may not open the right page." });
      }
      if (AMAZON_HOST.test(new URL(href).hostname) && !/[?&]tag=[^&]/i.test(raw)) {
        out.push({ type: "link-tag", level: "warn", short: "No affiliate tag", title: "Amazon link has no affiliate tag", detail: "Visitors can still buy, but you won't earn from this link." });
      }
      const twin = dupOf ? dupOf(p) : null;
      if (twin) {
        out.push({ type: "link-dup", level: "warn", short: "Same link as another product", title: "Same link as another product", detail: "\u201C" + (twin.name || "Untitled product") + "\u201D uses this link too." });
      }
    }
    if (A.data.categories.length && !catById(p.cat)) {
      out.push({ type: "cat-missing", level: "warn", short: "No category", title: "Product isn't in a category", detail: "It shows under \u201COther\u201D on your page." });
    }
    const r = pageResult(p);
    if (r && !out.some(x => x.level === "error")) {
      if (r.status === "broken") {
        out.push({ type: "page-broken", level: "error", short: "Page doesn't open", title: "Product page doesn't open", detail: String(r.reason || "The link didn't open a product page."), checked: REPORT.checkedAt });
      } else if (r.status === "warn") {
        const tag = r.kind === "tag";
        out.push({ type: "page-tag", level: "warn", short: tag ? "No affiliate tag" : "Link needs a look", title: tag ? "Amazon link has no affiliate tag" : "Link needs a look", detail: String(r.reason || ""), checked: REPORT.checkedAt });
      }
    }
    return out.sort((a, b) => (a.level === "error" ? 0 : 1) - (b.level === "error" ? 0 : 1));
  }

  function uniqueCatId(name, d) {
    const base = norm(name).replace(/\s+/g, "-") || "category";
    let id = base, n = 2;
    while (d.categories.some(c => c.id === id)) id = base + "-" + n++;
    return id;
  }

  // ---------- Toasts ----------
  const toastsEl = $("#toasts");
  function toast(message, action, ms) {
    const t = document.createElement("div");
    t.className = "toast";
    const span = document.createElement("span");
    span.textContent = message;
    t.append(span);
    if (action) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-ghost";
      b.textContent = action.label;
      b.addEventListener("click", () => { t.remove(); action.fn(); });
      t.append(b);
    }
    toastsEl.append(t);
    while (toastsEl.children.length > 3) toastsEl.firstElementChild.remove();
    setTimeout(() => t.remove(), ms || 5200);
  }

  // ---------- Menus ----------
  let menuEl = null, menuAnchor = null;
  function closeMenu() {
    if (!menuEl) return;
    menuEl.remove();
    menuEl = null;
    document.removeEventListener("pointerdown", onOutside, true);
  }
  function onOutside(e) { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }
  function openMenu(anchor, items) {
    closeMenu();
    menuAnchor = anchor;
    const m = document.createElement("div");
    m.className = "menu";
    m.setAttribute("role", "menu");
    items.forEach(it => {
      if (it === "-") { m.append(document.createElement("hr")); return; }
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "menuitem");
      if (it.danger) b.className = "danger";
      b.disabled = !!it.disabled;
      b.innerHTML = icon(it.icon);
      const label = document.createElement("span");
      label.textContent = it.label;
      b.append(label);
      b.addEventListener("click", () => { closeMenu(); it.fn(); });
      m.append(b);
    });
    document.body.append(m);
    menuEl = m;
    placeMenu();
    const buttons = $$("button:not(:disabled)", m);
    if (buttons[0]) buttons[0].focus({ preventScroll: true });
    m.addEventListener("keydown", e => {
      const i = buttons.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); buttons[(i + 1) % buttons.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); buttons[(i - 1 + buttons.length) % buttons.length].focus(); }
      else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); closeMenu(); menuAnchor.focus(); }
    });
    setTimeout(() => document.addEventListener("pointerdown", onOutside, true));
  }
  // Keep an open menu next to its button while the page scrolls; close it once the button leaves the screen
  function placeMenu() {
    if (!menuEl) return;
    const r = menuAnchor.getBoundingClientRect();
    if (!menuAnchor.isConnected || r.bottom < 0 || r.top > innerHeight) { closeMenu(); return; }
    const left = Math.max(8, Math.min(r.right - menuEl.offsetWidth, innerWidth - menuEl.offsetWidth - 8));
    let top = r.bottom + 6;
    if (top + menuEl.offsetHeight > innerHeight - 8) top = Math.max(8, r.top - menuEl.offsetHeight - 6);
    menuEl.style.left = left + "px";
    menuEl.style.top = top + "px";
  }
  addEventListener("resize", closeMenu);
  addEventListener("scroll", placeMenu, true);

  // ---------- Modals ----------
  function openModal(opts) {
    closeMenu();
    const back = document.createElement("div");
    back.className = "modal-backdrop";
    const m = document.createElement("div");
    m.className = "modal";
    m.setAttribute("role", "dialog");
    m.setAttribute("aria-modal", "true");
    const titleId = uid("mt");
    m.setAttribute("aria-labelledby", titleId);
    m.innerHTML = '<h2 id="' + titleId + '"></h2>' + (opts.lede ? '<p class="lede"></p>' : "") + '<div class="modal-body"></div><div class="actions"></div>';
    $("h2", m).textContent = opts.title;
    if (opts.lede) $(".lede", m).textContent = opts.lede;
    const body = $(".modal-body", m);
    if (typeof opts.body === "string") body.innerHTML = opts.body;
    else if (opts.body) body.append(opts.body);
    const before = document.activeElement;
    const close = () => {
      back.remove();
      document.removeEventListener("keydown", onKey, true);
      if (before && before.isConnected && before.focus) before.focus({ preventScroll: true });
    };
    (opts.actions || []).forEach(a => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn " + (a.kind || "btn-secondary");
      b.textContent = a.label;
      b.addEventListener("click", () => {
        if (a.fn && a.fn(m) === false) return;
        close();
      });
      $(".actions", m).append(b);
    });
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== "Tab") return;
      const f = $$("button, input, select, textarea", m).filter(x => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKey, true);
    back.addEventListener("pointerdown", e => { if (e.target === back) close(); });
    back.append(m);
    document.body.append(back);
    if (opts.onOpen) opts.onOpen(m, close);
    const focusEl = m.querySelector("input:not([type=radio]):not([type=checkbox]), select, textarea") || m.querySelector(".actions .btn-primary, .actions .btn-danger") || m.querySelector("button");
    if (focusEl) focusEl.focus();
    return { el: m, close };
  }

  function confirmBox(title, lede, okLabel, danger) {
    return new Promise(resolve => {
      let answered = false;
      const done = v => { if (!answered) { answered = true; resolve(v); } };
      const modal = openModal({
        title, lede,
        actions: [
          { label: "Keep editing", fn: () => done(false) },
          { label: okLabel, kind: danger ? "btn-danger" : "btn-primary", fn: () => done(true) },
        ],
      });
      const obs = new MutationObserver(() => { if (!modal.el.isConnected) { obs.disconnect(); done(false); } });
      obs.observe(document.body, { childList: true });
    });
  }

  // ---------- Light / dark mode ----------
  const themeBtn = $("#themeBtn");
  const themeNow = () => (root.getAttribute("data-theme") === "light" ? "light" : "dark");
  function syncThemeUI() {
    const next = themeNow() === "dark" ? "light" : "dark";
    themeBtn.setAttribute("aria-label", "Switch to " + next + " mode");
    themeBtn.title = "Switch to " + next + " mode";
    const pt = A.previewTheme || themeNow();
    $$("[data-ptheme]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.ptheme === pt)));
  }
  themeBtn.addEventListener("click", () => {
    const t = themeNow() === "dark" ? "light" : "dark";
    const set = () => { root.setAttribute("data-theme", t); syncThemeUI(); };
    if (document.startViewTransition && !reduceMotion.matches) document.startViewTransition(set); else set();
    try { localStorage.setItem(KEYS.theme, t); } catch (e) {}
    if (!A.previewTheme) sendPreview();
  });

  // ---------- Top bar ----------
  const badge = $("#draftBadge"), undoBtn = $("#undoBtn"), redoBtn = $("#redoBtn");
  function renderChrome() {
    const dirty = isDirty();
    badge.textContent = dirty ? "Draft" : "Up to date";
    badge.className = "badge " + (dirty ? "is-draft" : "is-ok");
    badge.title = dirty ? "You have changes that aren't on your website yet. Download the update to put them live." : "Your website files match this admin.";
    undoBtn.disabled = !A.history.length || editing();
    redoBtn.disabled = !A.future.length || editing();
    $("#tbTitle").textContent = A.data.profile.title || "Your site";
    const av = $("#tbAvatar");
    av.hidden = !A.data.profile.avatar;
    if (A.data.profile.avatar) av.src = imgSrc(A.data.profile.avatar);
  }
  undoBtn.addEventListener("click", undo);
  redoBtn.addEventListener("click", redo);
  $("#downloadBtn").addEventListener("click", () => openDownload());

  // ---------- Notifications ----------
  // "Needs attention" is worked out from your products and the last link check whenever something changes.
  // "Recent activity" keeps the last 40 things done here. Read and ignored states are saved in this browser.
  const NOTE_ICONS = {
    "name-missing": "circle-alert", "link-missing": "unlink", "link-invalid": "unlink", "link-spaces": "unlink",
    "link-tag": "tag", "link-dup": "copy", "cat-missing": "folder-x", "page-broken": "unlink", "page-tag": "tag",
    photos: "image-off", check: "refresh-cw",
    added: "plus", updated: "pencil", deleted: "trash-2", moved: "folder-plus", featured: "star", hidden: "eye-off",
    shown: "eye", category: "folder-plus", profile: "user", download: "download", loaded: "upload", discarded: "undo-2",
    checked: "circle-check",
  };
  const notesBtn = $("#notesBtn"), notesPanel = $("#notesPanel"), notesCount = $("#notesCount");
  const N = (() => {
    const empty = { seen: {}, ignored: {}, log: [], reportSeen: "" };
    try {
      const n = JSON.parse(localStorage.getItem(KEYS.notes) || "null");
      if (!n || typeof n !== "object") return empty;
      return {
        seen: n.seen && typeof n.seen === "object" ? n.seen : {},
        ignored: n.ignored && typeof n.ignored === "object" ? n.ignored : {},
        log: Array.isArray(n.log) ? n.log.filter(l => l && l.id && l.title && validDate(l.at)).slice(0, 40) : [],
        reportSeen: typeof n.reportSeen === "string" ? n.reportSeen : "",
      };
    } catch (e) { return empty; }
  })();
  let notesFresh = new Set();      // what was unread when the panel opened
  const saveNotes = () => { try { localStorage.setItem(KEYS.notes, JSON.stringify(N)); } catch (e) { /* storage blocked */ } };
  const quoted = s => "\u201C" + (s || "Untitled product") + "\u201D";

  function logEvent(e) {
    N.log.unshift({ id: uid("n"), type: e.type, title: e.title, detail: e.detail || "", at: e.at || new Date().toISOString(), read: !e.unread });
    N.log = N.log.slice(0, 40);
    saveNotes();
    syncBell();
  }

  function reportSummary() {
    const all = Object.values(REPORT.results).filter(r => r && typeof r === "object");
    const n = s => all.filter(r => r.status === s).length;
    const broken = n("broken"), unknown = n("unknown");
    return [(n("ok") + n("warn")) + " open", broken ? broken + " didn't open" : "", unknown ? unknown + " couldn't be checked" : ""]
      .filter(Boolean).join(", ");
  }

  function computeIssues() {
    const d = A.data;
    const hiddenCats = new Set(d.categories.filter(c => c.hidden).map(c => c.id));
    const live = d.products.filter(p => !p.hidden && !hiddenCats.has(p.cat));
    const dupOf = dupFinder(live);
    const out = [];
    newestFirst(live).forEach(p => {
      productProblems(p, dupOf).forEach(pr => out.push(Object.assign({}, pr, {
        key: pr.type + "|" + p.id + "|" + urlKey(p.url), pid: p.id,
        subject: p.name || "Untitled product", sub: (catById(p.cat) || {}).name || "",
      })));
    });
    const noPhoto = live.filter(p => !p.img).length;
    if (noPhoto) {
      out.push({
        key: "photos", type: "photos", level: "info", action: "show-nophoto",
        title: plural(noPhoto, "product") + (noPhoto === 1 ? " doesn't" : " don't") + " have a photo",
        detail: "Their cards show a category icon until you add one.",
      });
    }
    const checked = REPORT ? Date.parse(REPORT.checkedAt) : NaN;
    if (live.length && (!Number.isFinite(checked) || Date.now() - checked > 7 * 864e5)) {
      out.push({
        key: "check|" + (REPORT ? REPORT.checkedAt : "never"), type: "check", level: "info", action: "check-help",
        title: REPORT ? "Links were last checked " + ago(REPORT.checkedAt) : "Links haven't been checked yet",
        detail: "Run the link check to find product pages that don't open.",
      });
    }
    return out;
  }

  function refreshIssues() {
    const all = computeIssues();
    const keys = new Set(all.map(i => i.key));
    // Fixed problems are forgotten, so they count as new if they ever come back
    Object.keys(N.seen).forEach(k => { if (!keys.has(k)) delete N.seen[k]; });
    Object.keys(N.ignored).forEach(k => { if (!keys.has(k)) delete N.ignored[k]; });
    A.issues = all.filter(i => !N.ignored[i.key]);
    A.ignoredCount = all.length - A.issues.length;
    saveNotes();
    syncBell();
    if (!notesPanel.hidden) renderNotes();
  }

  const unreadCount = () => A.issues.filter(i => !N.seen[i.key]).length + N.log.filter(l => !l.read).length;
  function syncBell() {
    const n = unreadCount();
    notesCount.hidden = !n;
    notesCount.textContent = n > 9 ? "9+" : String(n);
    notesBtn.setAttribute("aria-label", n ? "Notifications, " + n + " new" : "Notifications");
  }

  function noteHTML(n) {
    const isNew = notesFresh.has(n.key);
    const p = n.pid ? productById(n.pid) : null;
    const href = p && /^(page-|link-tag|link-spaces)/.test(n.type) ? safeHref(p.url) : "";
    const focus = n.type === "name-missing" ? "fName" : n.type === "cat-missing" ? "fCat" : "fUrl";
    const actions = [];
    if (p) actions.push('<button type="button" class="btn btn-secondary btn-sm" data-nact="fix" data-pid="' + esc(p.id) + '" data-focus="' + focus + '">' + (focus === "fUrl" ? "Fix link" : "Edit product") + "</button>");
    if (href) actions.push('<a class="btn btn-ghost btn-sm" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + icon("external-link") + "Open link</a>");
    if (n.action === "show-nophoto") actions.push('<button type="button" class="btn btn-secondary btn-sm" data-nact="show-nophoto">Show them</button>');
    if (n.action === "check-help") actions.push('<button type="button" class="btn btn-secondary btn-sm" data-nact="check-help">How to check links</button>');
    actions.push('<button type="button" class="btn btn-ghost btn-sm" data-nact="ignore" data-key="' + esc(n.key) + '">Ignore</button>');
    const detail = n.detail + (n.checked ? " Checked\u00A0" + shortDate(n.checked).replace(/ /g, "\u00A0") + "." : "");
    return '<li class="note is-' + n.level + '">' +
      '<span class="note-ic">' + icon(NOTE_ICONS[n.type] || "circle-alert") + "</span>" +
      '<div class="note-main">' +
        '<p class="note-title">' + esc(n.title) + (isNew ? '<span class="note-new">New</span>' : "") + "</p>" +
        (n.subject ? '<p class="note-sub"><strong>' + esc(n.subject) + "</strong>" + (n.sub ? " in " + esc(n.sub) : "") + "</p>" : "") +
        '<p class="note-detail">' + esc(detail) + "</p>" +
        '<div class="note-actions">' + actions.join("") + "</div>" +
      "</div></li>";
  }

  function logHTML(l) {
    const isNew = notesFresh.has(l.id);
    return '<li class="note is-log">' +
      '<span class="note-ic">' + icon(NOTE_ICONS[l.type] || "check") + "</span>" +
      '<div class="note-main"><p class="note-title">' + esc(l.title) + (isNew ? '<span class="note-new">New</span>' : "") + "</p>" +
        (l.detail ? '<p class="note-detail">' + esc(l.detail) + "</p>" : "") + "</div>" +
      '<time class="note-time" datetime="' + esc(l.at) + '" title="' + esc(fullDate(l.at)) + '">' + esc(ago(l.at)) + "</time></li>";
  }

  function renderNotes() {
    const issues = A.issues;
    const productIssues = new Set(issues.filter(i => i.pid).map(i => i.pid)).size;
    const more = (productIssues > 1 ? '<button type="button" class="btn btn-ghost btn-sm" data-nact="show-issues">' + icon("list-filter") + "Show these products in your list</button>" : "") +
      (A.ignoredCount ? '<button type="button" class="btn btn-ghost btn-sm" data-nact="restore-ignored">Show ' + plural(A.ignoredCount, "ignored problem") + "</button>" : "");
    notesPanel.innerHTML =
      '<div class="notes-head"><h2 id="notesTitle" tabindex="-1">Notifications</h2>' +
        '<button type="button" class="icon-btn plain" data-nact="close" aria-label="Close notifications">' + icon("x") + "</button></div>" +
      '<div class="notes-scroll">' +
        '<section class="notes-sec" aria-labelledby="nsAttn"><h3 id="nsAttn">Needs attention' + (issues.length ? '<span class="notes-n">' + issues.length + "</span>" : "") + "</h3>" +
          (issues.length ? '<ul class="notes-list">' + issues.map(noteHTML).join("") + "</ul>"
            : '<p class="notes-empty">' + icon("circle-check") + "<span>Nothing needs your attention. Every product has a working link.</span></p>") +
          (more ? '<div class="notes-more">' + more + "</div>" : "") +
        "</section>" +
        '<section class="notes-sec" aria-labelledby="nsLog"><h3 id="nsLog">Recent activity</h3>' +
          (N.log.length ? '<ul class="notes-list">' + N.log.map(logHTML).join("") + "</ul>"
            : '<p class="notes-empty"><span>Products you add, change or delete will show up here.</span></p>') +
        "</section>" +
      "</div>";
  }

  function openNotes() {
    closeMenu();
    notesFresh = new Set(A.issues.filter(i => !N.seen[i.key]).map(i => i.key).concat(N.log.filter(l => !l.read).map(l => l.id)));
    renderNotes();
    notesPanel.hidden = false;
    notesBtn.setAttribute("aria-expanded", "true");
    // Opening the panel marks everything as read
    const now = new Date().toISOString();
    A.issues.forEach(i => { if (!N.seen[i.key]) N.seen[i.key] = now; });
    N.log.forEach(l => { l.read = true; });
    saveNotes();
    syncBell();
    $("#notesTitle").focus({ preventScroll: true });
    setTimeout(() => document.addEventListener("pointerdown", onNotesOutside, true));
  }
  function closeNotes(focusBell) {
    if (notesPanel.hidden) return;
    notesPanel.hidden = true;
    notesBtn.setAttribute("aria-expanded", "false");
    notesFresh = new Set();
    document.removeEventListener("pointerdown", onNotesOutside, true);
    if (focusBell) notesBtn.focus({ preventScroll: true });
  }
  function onNotesOutside(e) {
    if (!notesPanel.contains(e.target) && !notesBtn.contains(e.target)) closeNotes(false);
  }
  notesBtn.addEventListener("click", () => { if (notesPanel.hidden) openNotes(); else closeNotes(true); });
  notesPanel.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); closeNotes(true); } });
  notesPanel.addEventListener("click", async e => {
    const b = e.target.closest("[data-nact]");
    if (!b) return;
    const act = b.dataset.nact;
    if (act === "close") { closeNotes(true); return; }
    if (act === "ignore" || act === "restore-ignored") {
      if (act === "ignore") N.ignored[b.dataset.key] = new Date().toISOString(); else N.ignored = {};
      refreshIssues();
      if (A.view.name === "content") renderView();
      $("#notesTitle").focus({ preventScroll: true });
      return;
    }
    closeNotes(false);
    if (act === "check-help") { openCheckHelp(); return; }
    if (!(await okToLeave())) return;
    if (act === "fix") openProduct(b.dataset.pid, null, b.dataset.focus);
    else if (act === "show-nophoto" || act === "show-issues") {
      A.filter = act === "show-nophoto" ? "nophoto" : "issues";
      A.query = "";
      goTo({ name: "content" });
    }
  });

  function checkStatusText() {
    return REPORT ? fullDate(REPORT.checkedAt) + ". " + reportSummary() + "." : "Not run yet.";
  }
  function openCheckHelp() {
    openModal({
      title: "Check that product pages open",
      lede: "Your browser can't open store pages in the background, so this check runs as a small program on your computer.",
      body:
        '<ol class="steps">' +
          "<li>Open the <strong>tools</strong> folder in your site folder.</li>" +
          "<li>Double-click <strong>check-links-windows.bat</strong> on Windows, or <strong>check-links-mac.command</strong> on a Mac. It needs Python 3, which is free from python.org.</li>" +
          "<li>When it says it's done, click <strong>Refresh</strong> here. Links that don't open show up in your notifications.</li>" +
        "</ol>" +
        '<p class="hint" style="margin-top:14px">On Windows, double-click <strong>schedule-daily-check-windows.bat</strong> once to run the check every day by itself.</p>' +
        '<p class="hint" style="margin-top:10px"><strong>Last check:</strong> ' + esc(checkStatusText()) + "</p>",
      actions: [{ label: "Close" }, { label: "Refresh", kind: "btn-primary", fn: () => { location.reload(); } }],
    });
  }

  // A new link check result shows up once in recent activity
  function announceReport() {
    if (!REPORT || N.reportSeen === REPORT.checkedAt) return;
    N.reportSeen = REPORT.checkedAt;
    logEvent({ type: "checked", title: "Link check finished", detail: reportSummary() + ".", at: REPORT.checkedAt, unread: true });
  }

  // ---------- Live preview ----------
  const frame = $("#pvFrame"), device = $("#device"), pvStage = $("#pvStage"), previewEl = $("#preview");
  let frameReady = false, previewTimer = 0;

  function previewData() {
    const v = A.view;
    let d = A.data;
    if (v.name === "product") {
      d = clone(A.data);
      const f = clone(v.form);
      // Show it where it will land once published: changed products move to the top
      if (v.isNew || formChanged()) f.updatedAt = new Date().toISOString();
      const i = d.products.findIndex(p => p.id === f.id);
      if (i >= 0) d.products[i] = f; else d.products.unshift(f);
    } else if (v.name === "profile") {
      d = clone(A.data);
      d.profile = clone(v.form);
      d.profile.socials = d.profile.socials.filter(s => s.label.trim() && safeHref(s.url));
    } else {
      d = clone(A.data);
    }
    d.profile.avatar = imgSrc(d.profile.avatar);
    d.products.forEach(p => { p.img = imgSrc(p.img); });
    return d;
  }

  function sendPreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!frameReady || !frame.contentWindow) return;
      try {
        frame.contentWindow.postMessage({ type: "venu:preview", data: previewData(), theme: A.previewTheme || themeNow() }, "*");
      } catch (e) { /* preview not reachable */ }
    }, 80);
  }
  frame.addEventListener("load", () => { frameReady = true; sendPreview(); });
  addEventListener("message", e => {
    if (e.source === frame.contentWindow && e.data && e.data.type === "venu:ready") { frameReady = true; sendPreview(); }
  });

  function fitDevice() {
    const r = pvStage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const s = Math.min((r.width - 40) / device.offsetWidth, (r.height - 40) / device.offsetHeight, 1);
    device.style.setProperty("--scale", Math.max(0.1, s).toFixed(4));
  }
  if ("ResizeObserver" in window) new ResizeObserver(fitDevice).observe(pvStage);
  addEventListener("resize", fitDevice);

  $$("[data-device]").forEach(b => b.addEventListener("click", () => {
    A.device = b.dataset.device;
    device.className = "device " + A.device;
    $$("[data-device]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    fitDevice();
  }));
  $$("[data-ptheme]").forEach(b => b.addEventListener("click", () => {
    A.previewTheme = b.dataset.ptheme;
    syncThemeUI();
    sendPreview();
  }));
  $("#previewBtn").addEventListener("click", () => { previewEl.classList.add("is-open"); fitDevice(); $("#previewClose").focus(); });
  $("#previewClose").addEventListener("click", () => { previewEl.classList.remove("is-open"); $("#previewBtn").focus(); });

  // ---------- Photos ----------
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That image couldn't be opened. Try a JPG or PNG.")); };
      img.src = url;
    });
  }

  async function processImage(file, size) {
    if (!file || !/^image\//.test(file.type)) throw new Error("Choose an image file (JPG, PNG or WebP).");
    if (file.size > 25 * 1024 * 1024) throw new Error("That image is over 25 MB. Choose a smaller one.");
    const img = await loadImage(file);
    const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h);
    if (!side) throw new Error("That image couldn't be opened. Try a JPG or PNG.");
    const out = Math.min(size, side);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = out;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, out, out);
    ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out);
    return { dataUrl: canvas.toDataURL("image/jpeg", 0.86), small: side < 600 };
  }

  async function addPhoto(file, prefix) {
    const { dataUrl, small } = await processImage(file, prefix === "avatar" ? 512 : 800);
    const path = "images/" + prefix + "-" + Date.now().toString(36) + ".jpg";
    A.images.set(path, dataUrl);
    idb.set(path, dataUrl);
    return { path, small };
  }

  async function handleImageFile(file) {
    const v = A.view;
    if (!file || !editing()) return;
    const drop = $("#thumbDrop");
    const err = $("#eImg");
    if (drop) drop.classList.add("is-busy");
    if (err) err.hidden = true;
    try {
      const isAvatar = v.name === "profile";
      const { path, small } = await addPhoto(file, isAvatar ? "avatar" : (v.form.id || "p"));
      if (isAvatar) v.form.avatar = path; else v.form.img = path;
      syncForm();
      sendPreview();
      if (small) toast("This image is small, so it may look soft. 1080 × 1080px or larger works best.");
    } catch (e) {
      if (err) { err.innerHTML = icon("triangle-alert") + "<span></span>"; $("span", err).textContent = e.message; err.hidden = false; }
    } finally {
      if (drop) drop.classList.remove("is-busy");
    }
  }

  const fileImage = $("#fileImage");
  fileImage.addEventListener("change", () => {
    const f = fileImage.files && fileImage.files[0];
    fileImage.value = "";
    if (f) handleImageFile(f);
  });
  document.addEventListener("paste", e => {
    if (!editing()) return;
    const item = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.kind === "file" && /^image\//.test(i.type));
    if (!item) return;
    e.preventDefault();
    handleImageFile(item.getAsFile());
  });

  // ---------- Views ----------
  const panel = $("#panel");

  function renderView(opts) {
    closeMenu();
    const active = document.activeElement;
    const keep = active && panel.contains(active) && active.dataset ? active.dataset.key : null;
    const y = window.scrollY;
    ({ content: viewContent, product: viewProduct, profile: viewProfile, settings: viewSettings })[A.view.name]();
    renderChrome();
    if (opts && opts.top) {
      window.scrollTo(0, 0);
      panel.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, y);
      if (keep) {
        const again = panel.querySelector('[data-key="' + CSS.escape(keep) + '"]');
        if (again) again.focus({ preventScroll: true });
      }
    }
  }

  function goTo(view) {
    A.view = view;
    renderView({ top: true });
    sendPreview();
  }

  function backHead(title, extra) {
    return '<div class="view-head"><button type="button" class="icon-btn" data-act="back" aria-label="Back to content">' +
      icon("chevron-left") + "</button><h1>" + esc(title) + "</h1>" + (extra || "") + "</div>";
  }

  // ----- Content -----
  function thumbHTML(p) {
    if (p.img) return '<img src="' + esc(imgSrc(p.img)) + '" alt="" loading="lazy" data-fallback="' + esc((catById(p.cat) || {}).icon || "package") + '">';
    return icon((catById(p.cat) || {}).icon || "package");
  }

  function rowHTML(p, probs) {
    const shop = storeOf(p);
    const name = p.name || "Untitled product";
    const top = probs[0];
    const stamp = p.updatedAt
      ? '<span class="when" title="Last updated ' + esc(fullDate(p.updatedAt)) + '">Updated ' + esc(ago(p.updatedAt)) + "</span>" : "";
    const meta = top
      ? '<span class="row-warn' + (top.level === "warn" ? " is-warn" : "") + '">' + icon("triangle-alert") + esc(top.short) + "</span>"
      : '<span class="row-meta"><i style="--c:' + (shop && shop.color ? shop.color : "var(--muted)") + '"></i>' +
        esc(shop ? shop.name : "Link") + stamp + '<span class="domain">' + esc(domainOf(p.url)) + "</span></span>";
    return '<li class="row' + (p.hidden ? " is-hidden" : "") + '" data-id="' + esc(p.id) + '">' +
      '<button type="button" class="row-thumb" data-act="edit" tabindex="-1" aria-hidden="true">' + thumbHTML(p) + "</button>" +
      '<button type="button" class="row-main" data-act="edit" aria-label="Edit ' + esc(name) + '">' +
        '<span class="row-title">' + esc(name) + "</span>" + meta + "</button>" +
      '<span class="row-actions">' +
        '<button type="button" class="icon-btn plain' + (p.featured ? " is-on" : "") + '" data-act="feature" aria-pressed="' + p.featured + '" ' +
          'aria-label="' + (p.featured ? "Remove from" : "Add to") + ' the top slider" title="' + (p.featured ? "Featured in the top slider" : "Feature in the top slider") + '">' +
          icon("star", p.featured ? "filled" : "") + "</button>" +
        '<button type="button" class="icon-btn plain" data-act="toggle" aria-pressed="' + !p.hidden + '" ' +
          'aria-label="' + (p.hidden ? "Show" : "Hide") + " " + esc(name) + '" title="' + (p.hidden ? "Hidden from your page" : "Showing on your page") + '">' +
          icon(p.hidden ? "eye-off" : "eye") + "</button>" +
        '<button type="button" class="icon-btn plain" data-act="row-menu" aria-label="More options for ' + esc(name) + '">' + icon("ellipsis-vertical") + "</button>" +
      "</span></li>";
  }

  function groupsHTML() {
    const d = A.data;
    const words = norm(A.query).split(" ").filter(Boolean);
    const narrowed = words.length > 0 || !!A.filter;
    const hiddenCats = new Set(d.categories.filter(c => c.hidden).map(c => c.id));
    const live = p => !p.hidden && !hiddenCats.has(p.cat);
    // Problems for each row: the same ones as the notifications, minus any you ignored
    const probs = new Map();
    A.issues.forEach(i => { if (i.pid) { if (!probs.has(i.pid)) probs.set(i.pid, []); probs.get(i.pid).push(i); } });
    const probsOf = p => probs.get(p.id) || (live(p) ? [] : productProblems(p, null));
    const match = p => (!words.length || words.every(w => norm([p.name, domainOf(p.url), (storeOf(p) || {}).name].join(" ")).includes(w))) &&
      (!A.filter || (A.filter === "nophoto" ? !p.img && live(p) : probs.has(p.id)));
    const sorted = newestFirst(d.products);
    const groups = d.categories.map(c => ({ cat: c, items: sorted.filter(p => p.cat === c.id) }));
    const known = new Set(d.categories.map(c => c.id));
    const loose = sorted.filter(p => !known.has(p.cat));
    if (loose.length) groups.push({ cat: { id: "", name: "No category", icon: "package", hidden: false, loose: true }, items: loose });
    let shown = 0;
    const html = groups.map(g => {
      const items = g.items.filter(match);
      if (narrowed && !items.length) return "";
      shown += items.length;
      const collapsed = !narrowed && A.collapsed.has(g.cat.id);
      const n = esc(g.cat.name);
      const actions = g.cat.loose ? "" :
        '<button type="button" class="icon-btn plain" data-act="add-in-cat" aria-label="Add a product to ' + n + '" title="Add a product here">' + icon("plus") + "</button>" +
        '<button type="button" class="icon-btn plain" data-act="toggle-cat" aria-pressed="' + !g.cat.hidden + '" aria-label="' + (g.cat.hidden ? "Show " : "Hide ") + n + ' on your page" title="' + (g.cat.hidden ? "Hidden from your page" : "Showing on your page") + '">' + icon(g.cat.hidden ? "eye-off" : "eye") + "</button>" +
        '<button type="button" class="icon-btn plain" data-act="cat-menu" aria-label="More options for ' + n + '">' + icon("ellipsis-vertical") + "</button>";
      return '<section class="group' + (g.cat.hidden ? " is-hidden" : "") + '" data-cat="' + esc(g.cat.id) + '">' +
        '<header class="group-head">' +
          '<button type="button" class="icon-btn plain collapse" data-act="collapse" aria-expanded="' + !collapsed + '" aria-label="' + (collapsed ? "Expand " : "Collapse ") + n + '">' + icon("chevron-down") + "</button>" +
          '<span class="g-icon">' + icon(g.cat.icon) + "</span><h2>" + n + '</h2><span class="g-count">' + g.items.length + "</span>" +
          (g.cat.hidden ? '<span class="g-tag">Hidden</span>' : "") +
          '<span class="g-actions">' + actions + "</span>" +
        "</header>" +
        (collapsed ? "" : '<ul class="rows">' + (items.map(p => rowHTML(p, probsOf(p))).join("") ||
          '<li class="rows-empty">No products here yet.</li>') + "</ul>") +
        "</section>";
    }).join("");
    if (words.length && !shown) return '<p class="rows-empty" style="margin-top:14px">No products match “' + esc(A.query.trim()) + "”.</p>";
    if (A.filter && !shown) {
      return '<p class="rows-empty" style="margin-top:14px">' + (A.filter === "nophoto" ? "Every product on your page has a photo." : "Nothing left to fix.") + "</p>";
    }
    if (!d.products.length && !d.categories.length) return '<p class="rows-empty" style="margin-top:14px">Add a category, then add your first product.</p>';
    return html;
  }

  function bannerHTML() {
    if (!HAS_DATA) {
      return '<div class="banner"><p>data.js wasn\'t found, so this admin started empty. Open admin.html from your site folder, next to data.js.</p></div>';
    }
    if (A.staleDraft) {
      return '<div class="banner"><p>Your data.js file changed since you started this draft. Which version do you want to keep?</p>' +
        '<button type="button" class="btn btn-secondary" data-act="stale-use-file">Use the new data.js</button>' +
        '<button type="button" class="btn btn-primary" data-act="stale-keep">Keep my draft</button></div>';
    }
    return "";
  }

  function viewContent() {
    const d = A.data, p = d.profile;
    const socials = p.socials.filter(s => s.label.trim()).map(s => "<span>" + esc(s.label) + "</span>").join("");
    panel.innerHTML =
      '<div class="panel-inner">' + bannerHTML() +
      '<div class="view-head"><h1>Content</h1>' +
        '<button type="button" class="icon-btn" data-act="settings" data-key="settings" aria-label="Settings" title="Settings">' + icon("settings") + "</button></div>" +
      '<section class="profile-card">' +
        (p.avatar ? '<img class="pc-avatar" src="' + esc(imgSrc(p.avatar)) + '" alt="">' : '<span class="pc-avatar"></span>') +
        '<div class="pc-text"><strong>' + esc(p.title || "Add a title") + "</strong><p>" + esc(p.bio || "Add a short bio") + "</p>" +
          '<div class="pc-socials">' + socials + "</div></div>" +
        '<button type="button" class="btn btn-secondary" data-act="profile" data-key="profile">' + icon("pencil") + "Edit profile</button>" +
      "</section>" +
      '<div class="add-row">' +
        '<button type="button" class="btn btn-secondary btn-lg" data-act="add-cat" data-key="add-cat">' + icon("folder-plus") + "Add category</button>" +
        '<button type="button" class="btn btn-primary btn-lg" data-act="add-product" data-key="add-product">' + icon("plus") + "Add product</button>" +
      "</div>" +
      '<div class="list-tools">' +
        '<label class="mini-search">' + icon("search") + '<span class="sr-only">Search your products</span>' +
          '<input type="search" id="adminSearch" data-key="adminSearch" placeholder="Search your products" autocomplete="off"></label>' +
        '<span class="totals">' + plural(d.products.length, "product") + " in " + plural(d.categories.length, "category", "categories") + ", newest updates first</span>" +
      "</div>" +
      (A.filter ? '<div class="filter-bar">' + icon("list-filter") + "<span>" +
        (A.filter === "nophoto" ? "Showing products without a photo" : "Showing products that need attention") +
        '</span><button type="button" class="btn btn-secondary btn-sm" data-act="clear-filter" data-key="clear-filter">Show all products</button></div>' : "") +
      '<div class="groups" id="groups">' + groupsHTML() + "</div>" +
      "</div>";
    $("#adminSearch").value = A.query;
    if (A.flashId) {
      const row = panel.querySelector('.row[data-id="' + CSS.escape(A.flashId) + '"]');
      A.flashId = null;
      if (row) {
        row.classList.add("is-flash");
        requestAnimationFrame(() => row.scrollIntoView({ block: "center", behavior: reduceMotion.matches ? "auto" : "smooth" }));
        setTimeout(() => row.classList.remove("is-flash"), 1600);
      }
    }
  }

  // ----- Product editor -----
  function openProduct(id, presetCat, focusId) {
    const existing = id ? productById(id) : null;
    const first = A.data.categories[0];
    const form = existing ? clone(existing) : {
      id: uid("p"), name: "", cat: presetCat || (first ? first.id : ""), url: "", img: "",
      featured: false, hidden: false, store: "", updatedAt: "",
    };
    goTo({ name: "product", isNew: !existing, form, start: JSON.stringify(form), tried: false });
    const f = $("#" + (focusId || "fName"));
    if (f) {
      f.focus({ preventScroll: true });
      if (focusId && f.select) f.select();
      if (focusId) f.scrollIntoView({ block: "center" });
    }
  }

  function viewProduct() {
    const v = A.view, f = v.form, d = A.data;
    const options = d.categories.map(c =>
      '<option value="' + esc(c.id) + '"' + (c.id === f.cat ? " selected" : "") + ">" + esc(c.name) + (c.hidden ? " (hidden)" : "") + "</option>").join("");
    panel.innerHTML =
      '<div class="panel-inner">' +
      backHead(v.isNew ? "Add product" : "Edit product",
        v.isNew ? "" : '<button type="button" class="icon-btn plain" data-act="product-menu" aria-label="More options for this product">' + icon("ellipsis-vertical") + "</button>") +
      '<form id="productForm" novalidate>' +
        '<section class="form-section"><h2>Info</h2>' +
          '<div class="form-field"><label class="label" for="fName">Title</label>' +
            '<input class="input" id="fName" data-key="fName" maxlength="' + LIMITS.name + '" placeholder="What is it? For example: Mini electric chopper" autocomplete="off">' +
            '<div class="meta-row"><p class="error-text" id="eName" hidden></p><span class="counter" id="cName"></span></div></div>' +
          '<div class="form-field"><div class="label-row"><label class="label" for="fUrl">Product link</label>' +
            '<a class="mini-link" id="urlOpen" target="_blank" rel="noopener noreferrer" hidden>' + icon("external-link") + "Open link</a></div>" +
            '<input class="input" id="fUrl" data-key="fUrl" type="url" inputmode="url" placeholder="https://amzn.to/…" autocomplete="off" spellcheck="false" aria-describedby="hUrl">' +
            '<div class="url-hints" id="hUrl"></div></div>' +
          '<div class="form-field"><label class="label" for="fCat">Category</label>' +
            '<div class="select-wrap"><select class="select" id="fCat" data-key="fCat">' + options + '<option value="__new">+ New category…</option></select>' + icon("chevron-down") + "</div>" +
            '<p class="error-text" id="eCat" hidden></p></div>' +
        "</section>" +
        '<section class="form-section"><h2>Display</h2><p class="hint">How this product shows on your page.</p>' +
          '<div class="choices" role="radiogroup" aria-label="Display">' +
            '<label class="choice"><input type="radio" name="display" value="classic" data-key="dClassic"' + (f.featured ? "" : " checked") + '><span class="mock"><span class="mock-row"></span></span>Classic<small>In the product list</small></label>' +
            '<label class="choice"><input type="radio" name="display" value="featured" data-key="dFeatured"' + (f.featured ? " checked" : "") + '><span class="mock"><span class="mock-card"></span></span>Featured<small>Also in the top slider</small></label>' +
          '</div><p class="hint" id="featHint" style="margin-top:10px" hidden></p></section>' +
        '<section class="form-section"><h2>Thumbnail</h2>' +
          '<div class="thumb-field">' +
            '<button type="button" class="thumb-drop" id="thumbDrop" data-act="pick-image" aria-label="Upload a thumbnail"></button>' +
            '<div><p class="label">Add a thumbnail</p><p class="hint">Square images work best. Use 1080 × 1080px or larger. You can also drop or paste an image.</p>' +
              '<div class="thumb-actions"><button type="button" class="btn btn-secondary" data-act="pick-image">' + icon("upload") + '<span id="pickLabel">Upload image</span></button>' +
              '<button type="button" class="btn btn-ghost" data-act="remove-image" id="removeImage">Remove</button></div>' +
              '<p class="error-text" id="eImg" hidden></p></div>' +
          "</div></section>" +
        '<section class="form-section"><h2>Visibility</h2>' +
          '<label class="switch"><input type="checkbox" id="fVisible" data-key="fVisible"' + (f.hidden ? "" : " checked") + '><span class="track"></span><span>Show on my page</span></label>' +
          '<p class="hint" style="margin-top:8px">Hidden products stay here in the admin, but visitors don\'t see them.</p></section>' +
        '<div class="form-footer"><button type="button" class="btn btn-secondary btn-lg" data-act="cancel">Cancel</button>' +
          '<button type="submit" class="btn btn-primary btn-lg">Publish</button></div>' +
      "</form></div>";
    $("#fName").value = f.name;
    $("#fUrl").value = f.url;
    syncForm();
  }

  function productErrors(f) {
    const e = {};
    if (!f.name.trim()) e.name = "Add a title so visitors know what it is.";
    if (!safeHref(f.url)) e.url = f.url.trim() ? "This isn't a full link. It should start with https://" : "Add the product link people should open.";
    if (A.data.categories.length && !catById(f.cat)) e.cat = "Choose a category.";
    return e;
  }

  function setError(id, inputId, msg) {
    const el = $("#" + id);
    const input = inputId && $("#" + inputId);
    if (!el) return;
    if (msg) {
      el.innerHTML = icon("triangle-alert") + "<span></span>";
      $("span", el).textContent = msg;
    }
    el.hidden = !msg;
    if (input) {
      if (msg) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
      if (msg) input.setAttribute("aria-describedby", id); else input.removeAttribute("aria-describedby");
    }
  }

  function syncThumb(path) {
    const drop = $("#thumbDrop");
    if (!drop) return;
    drop.classList.toggle("has-img", !!path);
    drop.innerHTML = path ? '<img src="' + esc(imgSrc(path)) + '" alt="">' : icon("image-plus");
    const remove = $("#removeImage");
    if (remove) remove.hidden = !path;
    const label = $("#pickLabel");
    if (label) label.textContent = path ? "Replace image" : "Upload image";
  }

  // Under the link field: which store it opens, any problems, and what the last link check found
  function syncUrlHints(f, submitError) {
    const box = $("#hUrl"), input = $("#fUrl"), open = $("#urlOpen");
    if (!box) return;
    const raw = f.url.trim();
    const href = safeHref(raw);
    const line = (cls, ic, text, lead) => '<p class="' + cls + '">' + (lead || (ic ? icon(ic) : "")) + "<span>" + esc(text) + "</span></p>";
    const lines = [];
    let invalid = !!submitError;
    if (submitError) {
      lines.push(line("error-text", "triangle-alert", submitError));
    } else if (!raw) {
      lines.push(line("hint", "", "Paste the link from Amazon, Flipkart, Meesho or any store."));
    } else {
      const others = A.data.products.filter(p => p.id !== f.id);
      const probs = productProblems(f, dupFinder(others.concat([f]))).filter(x => /^(link|page)-/.test(x.type));
      const err = probs.find(x => x.level === "error" && x.type !== "page-broken");
      if (err) {
        invalid = true;
        lines.push(line("error-text", "triangle-alert", err.title + ". " + err.detail));
      } else {
        const shop = storeOf(f);
        lines.push(line("hint url-hint", "", "Opens on " + (shop ? shop.name + " (" + domainOf(raw) + ")" : domainOf(raw)),
          '<i style="--c:' + (shop && shop.color ? shop.color : "var(--muted)") + '"></i>'));
      }
      probs.filter(x => x.level === "warn" && x.type !== "page-tag")
        .forEach(x => lines.push(line("warn-text", "triangle-alert", x.title + ". " + x.detail)));
      const r = pageResult(f);
      if (r && !err) {
        const lead = "Link check, " + shortDate(REPORT.checkedAt) + ": ";
        if (r.status === "ok") lines.push(line("ok-text", "circle-check", lead + "the page opens."));
        else if (r.status === "broken") lines.push(line("error-text", "triangle-alert", lead + String(r.reason || "the page didn't open.")));
        else if (r.status === "warn") lines.push(line("warn-text", "triangle-alert", lead + String(r.reason || "")));
        else lines.push(line("hint", "", lead + String(r.reason || "it couldn't be checked.")));
      }
    }
    box.innerHTML = lines.join("");
    if (invalid) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    open.hidden = !href;
    if (href) open.href = href;
  }

  function syncForm() {
    const v = A.view;
    if (v.name === "product") {
      const f = v.form;
      const cn = $("#cName");
      cn.textContent = f.name.length + "/" + LIMITS.name;
      cn.classList.toggle("is-over", f.name.length > LIMITS.name);
      const errs = v.tried ? productErrors(f) : {};
      syncUrlHints(f, errs.url);
      setError("eName", "fName", errs.name);
      setError("eCat", "fCat", errs.cat);
      syncThumb(f.img);
      const fh = $("#featHint");
      const featured = A.data.products.filter(p => p.featured && p.id !== f.id).length + (f.featured ? 1 : 0);
      const slots = A.data.settings.featuredCount;
      fh.hidden = !(f.featured && featured > slots);
      fh.textContent = "Your top slider shows the " + slots + " most recently updated featured products. You have " + featured + " featured.";
    } else if (v.name === "profile") {
      const f = v.form;
      $("#cTitle").textContent = f.title.length + "/" + LIMITS.title;
      $("#cBio").textContent = f.bio.length + "/" + LIMITS.bio;
      setError("eTitle", "pTitle", v.tried && !f.title.trim() ? "Add a title. It's the big name at the top of your page." : "");
      syncThumb(f.avatar);
      const drop = $("#thumbDrop");
      if (drop && !f.avatar) drop.innerHTML = icon("user");
      $$(".social-row").forEach((row, i) => {
        const s = f.socials[i];
        const bad = v.tried && s && (s.label.trim() || s.url.trim()) && (!s.label.trim() || !safeHref(s.url));
        $$("input", row).forEach(inp => { if (bad) inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid"); });
      });
      setError("eSocial", null, v.tried && socialProblems(f) ? "Each social link needs a name and a full link that starts with https://" : "");
    }
  }

  function formChanged() { return A.view.start !== JSON.stringify(A.view.form); }

  // Before leaving a form with unsaved changes, ask first
  async function okToLeave() {
    if (!editing() || !formChanged()) return true;
    return confirmBox("Discard your changes?", "What you changed here won't be saved.", "Discard changes", true);
  }

  async function leaveEditor() {
    if (!(await okToLeave())) return;
    goTo({ name: "content" });
  }

  function publishProduct() {
    const v = A.view, f = v.form;
    f.name = f.name.trim();
    f.url = f.url.trim();
    v.tried = true;
    const errs = productErrors(f);
    syncForm();
    const first = errs.name ? "fName" : errs.url ? "fUrl" : errs.cat ? "fCat" : null;
    if (first) { $("#" + first).focus(); return; }
    const clean = { id: f.id, name: f.name, cat: f.cat, url: f.url, img: f.img, featured: f.featured, hidden: f.hidden, store: f.store || "", updatedAt: f.updatedAt || "" };
    const isNew = !productById(clean.id);
    commit(d => {
      const i = d.products.findIndex(p => p.id === clean.id);
      if (i >= 0) d.products[i] = clean; else d.products.unshift(clean);
    }, null, {
      render: false,
      log: { type: isNew ? "added" : "updated", title: (isNew ? "Added " : "Updated ") + quoted(clean.name), detail: (catById(clean.cat) || {}).name || "" },
    });
    A.flashId = clean.id;
    goTo({ name: "content" });
    toast("\u201C" + clean.name + "\u201D published. Download the update to put it on your website.", { label: "Undo", fn: undo });
  }

  // ----- Profile editor -----
  function openProfile() {
    const form = clone(A.data.profile);
    if (!form.socials.length) form.socials.push({ label: "", url: "" });
    goTo({ name: "profile", form, start: JSON.stringify(form), tried: false });
  }

  function socialRowsHTML(f) {
    return f.socials.map((s, i) =>
      '<div class="social-row" data-i="' + i + '">' +
        '<input class="input" data-social="label" data-key="sl' + i + '" list="socialNames" placeholder="Name, e.g. Instagram" maxlength="30" aria-label="Social link ' + (i + 1) + ' name">' +
        '<input class="input" data-social="url" data-key="su' + i + '" type="url" inputmode="url" placeholder="https://…" spellcheck="false" aria-label="Social link ' + (i + 1) + ' link">' +
        '<button type="button" class="icon-btn plain" data-act="remove-social" aria-label="Remove social link ' + (i + 1) + '">' + icon("x") + "</button>" +
      "</div>").join("");
  }

  function fillSocialRows() {
    const f = A.view.form;
    const box = $("#socialRows");
    box.innerHTML = socialRowsHTML(f);
    $$(".social-row", box).forEach((row, i) => {
      $('[data-social="label"]', row).value = f.socials[i].label;
      $('[data-social="url"]', row).value = f.socials[i].url;
    });
  }

  function socialProblems(f) {
    return f.socials.some(s => (s.label.trim() || s.url.trim()) && (!s.label.trim() || !safeHref(s.url)));
  }

  function viewProfile() {
    const f = A.view.form;
    panel.innerHTML =
      '<div class="panel-inner">' + backHead("Profile") +
      '<form id="profileForm" novalidate>' +
        '<section class="form-section"><h2>Profile image</h2><div class="thumb-field">' +
          '<button type="button" class="thumb-drop avatar-drop" id="thumbDrop" data-act="pick-image" aria-label="Upload a profile image"></button>' +
          '<div><p class="label">Your photo</p><p class="hint">A square photo works best. It shows in a circle.</p>' +
            '<div class="thumb-actions"><button type="button" class="btn btn-secondary" data-act="pick-image">' + icon("upload") + '<span id="pickLabel">Upload image</span></button>' +
            '<button type="button" class="btn btn-ghost" data-act="remove-image" id="removeImage">Remove</button></div>' +
            '<p class="error-text" id="eImg" hidden></p></div>' +
        "</div></section>" +
        '<section class="form-section"><h2>About</h2>' +
          '<div class="form-field"><label class="label" for="pTitle">Title</label>' +
            '<input class="input" id="pTitle" data-key="pTitle" maxlength="' + LIMITS.title + '" autocomplete="off">' +
            '<div class="meta-row"><p class="error-text" id="eTitle" hidden></p><span class="counter" id="cTitle"></span></div></div>' +
          '<div class="form-field"><label class="label" for="pBio">Bio</label>' +
            '<textarea class="textarea" id="pBio" data-key="pBio" maxlength="' + LIMITS.bio + '" rows="3"></textarea>' +
            '<div class="meta-row"><span class="counter" id="cBio"></span></div></div>' +
        "</section>" +
        '<section class="form-section"><h2>Social links</h2><p class="hint">Shown as buttons under your bio.</p>' +
          '<div class="social-rows" id="socialRows"></div>' +
          '<p class="error-text" id="eSocial" style="margin-top:10px" hidden></p>' +
          '<button type="button" class="btn btn-secondary" data-act="add-social" data-key="add-social" style="margin-top:12px">' + icon("plus") + "Add social link</button>" +
          '<datalist id="socialNames">' + SOCIAL_NAMES.map(n => '<option value="' + n + '">').join("") + "</datalist>" +
        "</section>" +
        '<div class="form-footer"><button type="button" class="btn btn-secondary btn-lg" data-act="cancel">Cancel</button>' +
          '<button type="submit" class="btn btn-primary btn-lg">Save</button></div>' +
      "</form></div>";
    $("#pTitle").value = f.title;
    $("#pBio").value = f.bio;
    fillSocialRows();
    syncForm();
  }

  function saveProfile() {
    const v = A.view, f = v.form;
    v.tried = true;
    f.title = f.title.trim();
    f.bio = f.bio.trim();
    syncForm();
    if (!f.title) { $("#pTitle").focus(); return; }
    if (socialProblems(f)) {
      const bad = $$(".social-row input[aria-invalid]")[0];
      if (bad) bad.focus();
      return;
    }
    const clean = {
      title: f.title, bio: f.bio, avatar: f.avatar,
      socials: f.socials.filter(s => s.label.trim() && s.url.trim()).map(s => ({ label: s.label.trim(), url: s.url.trim() })),
    };
    commit(d => { d.profile = clean; }, null, { render: false, log: { type: "profile", title: "Updated your profile" } });
    goTo({ name: "content" });
    toast("Profile saved.", { label: "Undo", fn: undo });
  }

  // ----- Settings -----
  function stepperHTML(field, value, min, max, label) {
    return '<div class="stepper" role="group" aria-label="' + esc(label) + '">' +
      '<button type="button" data-act="step" data-field="' + field + '" data-by="-1" data-key="' + field + '-minus" aria-label="Less"' + (value <= min ? " disabled" : "") + ">−</button>" +
      "<output>" + value + "</output>" +
      '<button type="button" data-act="step" data-field="' + field + '" data-by="1" data-key="' + field + '-plus" aria-label="More"' + (value >= max ? " disabled" : "") + ">+</button></div>";
  }

  function viewSettings() {
    const s = A.data.settings;
    const themeChoice = (v, label, ic) =>
      '<label class="choice"><input type="radio" name="sTheme" value="' + v + '" data-key="sTheme-' + v + '"' + (s.theme === v ? " checked" : "") + ">" + icon(ic) + label + "</label>";
    panel.innerHTML =
      '<div class="panel-inner">' + backHead("Settings") +
      '<section class="form-section"><h2>Appearance</h2>' +
        '<div class="form-field"><span class="label" id="lTheme">Theme for visitors</span>' +
          '<div class="choices" role="radiogroup" aria-labelledby="lTheme">' +
            themeChoice("system", "Match device", "monitor") + themeChoice("light", "Light", "sun") + themeChoice("dark", "Dark", "moon") +
          '</div><p class="hint">Visitors can still switch with the sun and moon button on your page.</p></div>' +
        '<div class="form-field"><span class="label" id="lLayout">Product list layout</span>' +
          '<div class="choices" role="radiogroup" aria-labelledby="lLayout">' +
            '<label class="choice"><input type="radio" name="sLayout" value="list" data-key="sLayout-list"' + (s.listLayout === "list" ? " checked" : "") + '><span class="mock"><span class="mock-row"></span></span>List<small>Compact rows</small></label>' +
            '<label class="choice"><input type="radio" name="sLayout" value="grid" data-key="sLayout-grid"' + (s.listLayout === "grid" ? " checked" : "") + '><span class="mock"><span class="mock-grid"><i></i></span></span>Grid<small>Photo cards</small></label>' +
          "</div></div>" +
      "</section>" +
      '<section class="form-section"><h2>Top slider</h2>' +
        '<div class="setting"><div><span class="label">Products in the slider</span><p class="hint">Featured products show first. If none are featured, the newest show. 0 hides the slider.</p></div>' +
          stepperHTML("featuredCount", s.featuredCount, 0, 8, "Products in the slider") + "</div>" +
        '<div class="setting"><div><span class="label">Seconds per product</span><p class="hint">How long each product stays in front before the next one.</p></div>' +
          stepperHTML("slideSeconds", s.slideSeconds, 2, 12, "Seconds per product") + "</div>" +
      "</section>" +
      '<section class="form-section"><h2>Links</h2>' +
        '<label class="switch"><input type="checkbox" id="sNewTab" data-key="sNewTab"' + (s.openInNewTab ? " checked" : "") + '><span class="track"></span><span>Open store links in a new tab</span></label>' +
        '<div class="setting" style="margin-top:18px"><div><span class="label">Link check</span>' +
          '<p class="hint">Finds product pages that don\'t open. Problems show up in your notifications.</p>' +
          '<p class="hint"><strong>Last check:</strong> ' + esc(checkStatusText()) + "</p></div>" +
          '<button type="button" class="btn btn-secondary" data-act="check-help" data-key="check-help">' + icon("refresh-cw") + "How to check</button></div>" +
      "</section>" +
      '<section class="form-section"><h2>Your data</h2>' +
        '<p class="hint" style="margin-bottom:14px">Your edits are saved in this browser as you go. To make them live, download the update and upload it to your website.</p>' +
        '<div class="data-actions">' +
          '<button type="button" class="btn btn-primary" data-act="download" data-key="s-download">' + icon("download") + "Download update</button>" +
          '<button type="button" class="btn btn-secondary" data-act="load-data" data-key="s-load">' + icon("upload") + "Load a data.js file</button>" +
          '<button type="button" class="btn btn-danger" data-act="discard" data-key="s-discard">' + icon("undo-2") + "Discard draft</button>" +
        "</div></section>" +
      "</div>";
  }

  // ---------- Category dialogs ----------
  function openCategoryModal(cat, onDone) {
    const isNew = !cat;
    const form = cat ? clone(cat) : { id: "", name: "", icon: "package", hidden: false };
    const body = document.createElement("div");
    body.innerHTML =
      '<div class="form-field"><label class="label" for="catName">Name</label>' +
        '<input class="input" id="catName" maxlength="' + LIMITS.category + '" placeholder="For example: Kitchen" autocomplete="off">' +
        '<div class="meta-row"><p class="error-text" id="eCatName" hidden></p><span class="counter" id="cCatName"></span></div></div>' +
      '<div class="form-field"><span class="label" id="lIcon">Icon</span>' +
        '<div class="icon-grid" role="radiogroup" aria-labelledby="lIcon">' +
        CATEGORY_ICONS.map(n => '<label title="' + n.replace(/-/g, " ") + '"><input type="radio" name="catIcon" value="' + n + '"' + (n === form.icon ? " checked" : "") +
          ' aria-label="' + n.replace(/-/g, " ") + '">' + icon(n) + "</label>").join("") +
        "</div></div>" +
      '<div class="form-field"><label class="switch"><input type="checkbox" id="catVisible"' + (form.hidden ? "" : " checked") + '><span class="track"></span><span>Show on my page</span></label></div>';
    openModal({
      title: isNew ? "Add category" : "Edit category",
      lede: isNew ? "Categories group your products, like collections." : null,
      body,
      actions: [
        { label: "Cancel" },
        {
          label: isNew ? "Add category" : "Save", kind: "btn-primary", fn: m => {
            const name = $("#catName", m).value.trim();
            const err = $("#eCatName", m);
            const fail = msg => { err.innerHTML = icon("triangle-alert") + "<span></span>"; $("span", err).textContent = msg; err.hidden = false; $("#catName", m).setAttribute("aria-invalid", "true"); $("#catName", m).focus(); return false; };
            if (!name) return fail("Add a name for the category.");
            if (A.data.categories.some(c => c.id !== form.id && c.name.toLowerCase() === name.toLowerCase())) return fail("You already have a category with this name.");
            const chosen = ($('input[name="catIcon"]:checked', m) || {}).value || "package";
            const hidden = !$("#catVisible", m).checked;
            let id = form.id;
            commit(d => {
              if (isNew) { id = uniqueCatId(name, d); d.categories.push({ id, name, icon: chosen, hidden }); }
              else Object.assign(d.categories.find(c => c.id === form.id), { name, icon: chosen, hidden });
            }, isNew ? "Category \u201C" + name + "\u201D added." : "Category saved.", {
              undoable: !editing(),
              log: { type: "category", title: (isNew ? "Added category " : "Updated category ") + quoted(name) },
            });
            if (onDone) onDone(id);
          },
        },
      ],
      onOpen: m => {
        const inp = $("#catName", m), counter = $("#cCatName", m);
        inp.value = form.name;
        const count = () => { counter.textContent = inp.value.length + "/" + LIMITS.category; };
        count();
        inp.addEventListener("input", () => { count(); $("#eCatName", m).hidden = true; inp.removeAttribute("aria-invalid"); });
        inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $(".actions .btn-primary", m).click(); } });
      },
    });
  }

  function deleteCategory(cat) {
    const count = A.data.products.filter(p => p.cat === cat.id).length;
    if (!count) {
      commit(d => { d.categories = d.categories.filter(c => c.id !== cat.id); }, "Deleted \u201C" + cat.name + "\u201D.", {
        undoable: true, log: { type: "deleted", title: "Deleted category " + quoted(cat.name) },
      });
      return;
    }
    const others = A.data.categories.filter(c => c.id !== cat.id);
    const body = others.length
      ? '<div class="form-field"><label class="label" for="moveTo">Move its ' + plural(count, "product") + " to</label>" +
        '<div class="select-wrap"><select class="select" id="moveTo">' + others.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>").join("") +
        "</select>" + icon("chevron-down") + "</div></div>"
      : '<p class="hint">Its ' + plural(count, "product") + " will show under \u201COther\u201D on your page.</p>";
    openModal({
      title: "Delete \u201C" + cat.name + "\u201D?",
      lede: "The category is removed from your page. You can undo this.",
      body,
      actions: [
        { label: "Cancel" },
        {
          label: "Delete category", kind: "btn-danger", fn: m => {
            const to = others.length ? $("#moveTo", m).value : "";
            commit(d => {
              d.products.forEach(p => { if (p.cat === cat.id) p.cat = to; });
              d.categories = d.categories.filter(c => c.id !== cat.id);
            }, "Deleted \u201C" + cat.name + "\u201D.", {
              undoable: true, stamp: false,
              log: { type: "deleted", title: "Deleted category " + quoted(cat.name), detail: plural(count, "product") + " moved to " + ((catById(to) || {}).name || "Other") },
            });
          },
        },
      ],
    });
  }

  function moveProductTo(p) {
    const others = A.data.categories.filter(c => c.id !== p.cat);
    if (!others.length) { toast("Add another category first."); return; }
    openModal({
      title: "Move \u201C" + p.name + "\u201D",
      body: '<div class="form-field"><label class="label" for="moveTo">Category</label><div class="select-wrap"><select class="select" id="moveTo">' +
        others.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>").join("") + "</select>" + icon("chevron-down") + "</div></div>",
      actions: [
        { label: "Cancel" },
        {
          label: "Move", kind: "btn-primary", fn: m => {
            const to = $("#moveTo", m).value;
            const name = (catById(to) || {}).name;
            A.flashId = p.id;
            commit(d => { d.products.find(x => x.id === p.id).cat = to; }, "Moved to " + name + ".", {
              undoable: true, log: { type: "moved", title: "Moved " + quoted(p.name) + " to " + name },
            });
          },
        },
      ],
    });
  }

  function moveCategory(id, by) {
    commit(d => {
      const i = d.categories.findIndex(c => c.id === id), j = i + by;
      if (i < 0 || j < 0 || j >= d.categories.length) return;
      const tmp = d.categories[i];
      d.categories[i] = d.categories[j];
      d.categories[j] = tmp;
    });
  }

  function duplicateProduct(id) {
    const copy = clone(productById(id));
    copy.id = uid("p");
    copy.name = (copy.name + " (copy)").slice(0, LIMITS.name);
    copy.featured = false;
    A.flashId = copy.id;
    commit(d => { d.products.splice(d.products.findIndex(p => p.id === id) + 1, 0, copy); }, "Duplicated.", {
      undoable: true, log: { type: "added", title: "Duplicated " + quoted(productById(id).name) },
    });
    return copy.id;
  }

  function deleteProduct(id) {
    const p = productById(id);
    commit(d => { d.products = d.products.filter(x => x.id !== id); }, "Deleted \u201C" + (p.name || "product") + "\u201D.", {
      undoable: true, log: { type: "deleted", title: "Deleted " + quoted(p.name), detail: (catById(p.cat) || {}).name || "" },
    });
  }

  // ---------- Download update (zip) ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function makeZip(files) {
    const enc = new TextEncoder();
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const parts = [], central = [];
    let offset = 0;
    files.forEach(f => {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
      h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(h.buffer, name, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
      c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true);
      c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true);
      c.setUint32(38, 0, true); c.setUint32(42, offset, true);
      central.push(c.buffer, name);
      offset += 30 + name.length + size;
    });
    const centralSize = central.reduce((n, b) => n + b.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end.buffer], { type: "application/zip" });
  }
  function dataUrlBytes(url) {
    const bin = atob(url.slice(url.indexOf(",") + 1));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const today = () => new Date().toISOString().slice(0, 10);
  const dataJs = d => "/* Venu.Finds site data. Managed by admin.html; last written " + today() + ". */\nwindow.VENU_DATA = " + JSON.stringify(d, null, 2) + ";\n";

  function photoPaths() {
    const d = A.data;
    const refs = new Set([d.profile.avatar].concat(d.products.map(p => p.img)).filter(Boolean));
    const local = [...refs].filter(p => A.images.has(p));
    return { local, fresh: local.filter(p => !A.downloaded.has(p)) };
  }

  function openDownload() {
    const { local, fresh } = photoPaths();
    const old = local.length - fresh.length;
    const body = document.createElement("div");
    body.innerHTML =
      '<ul class="summary">' +
        "<li>" + icon("check") + "<span><strong>data.js</strong> with " + plural(A.data.products.length, "product") + " in " + plural(A.data.categories.length, "category", "categories") + "</span></li>" +
        '<li id="photoLine">' + icon("image-plus") + "<span></span></li>" +
      "</ul>" +
      (old ? '<label class="check"><input type="checkbox" id="allPhotos"><span>Also include the ' + plural(old, "photo") + " you downloaded before</span></label>" : "") +
      '<p class="label" style="margin:18px 0 8px">Then, on your website hosting:</p>' +
      '<ol class="steps"><li>Unzip the file.</li><li>Upload <strong>data.js</strong> to the folder with index.html, replacing the old one.</li>' +
        "<li>Upload the <strong>images</strong> folder there too, if the zip has one.</li></ol>";
    const all = () => { const box = $("#allPhotos", body); return !!(box && box.checked); };
    const line = () => {
      const n = all() ? local.length : fresh.length;
      $("#photoLine span", body).textContent = n ? plural(n, "photo") + " in an images folder" : "No new photos";
    };
    openModal({
      title: "Download update",
      lede: "Get the updated files for your website.",
      body,
      actions: [{ label: "Cancel" }, { label: "Download .zip", kind: "btn-primary", fn: () => { doDownload(all()); } }],
      onOpen: () => { line(); const box = $("#allPhotos", body); if (box) box.addEventListener("change", line); },
    });
  }

  function doDownload(includeAll) {
    const enc = new TextEncoder();
    const { local, fresh } = photoPaths();
    const chosen = includeAll ? local : fresh;
    const files = [{ name: "data.js", data: enc.encode(dataJs(A.data)) }];
    chosen.forEach(p => files.push({ name: p, data: dataUrlBytes(A.images.get(p)) }));
    files.push({
      name: "README.txt",
      data: enc.encode("Venu.Finds update (" + today() + ")\r\n\r\nUpload these to the folder on your website that has index.html:\r\n" +
        "- data.js (replace the old one)\r\n" + (chosen.length ? "- the images folder (add these photos to it)\r\n" : "") +
        "\r\nThen open your site and refresh the page.\r\n"),
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(makeZip(files));
    a.download = "venufinds-update-" + today() + ".zip";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    chosen.forEach(p => A.downloaded.add(p));
    A.baseline = JSON.stringify(A.data);
    A.staleDraft = false;
    persist();
    renderChrome();
    logEvent({ type: "download", title: "Downloaded an update", detail: "data.js" + (chosen.length ? " and " + plural(chosen.length, "photo") : "") + ". Upload it to your website to put it live." });
    toast("Update downloaded. Upload it to your website to make it live.");
  }

  // ---------- Load a data.js file, discard the draft ----------
  const fileData = $("#fileData");
  fileData.addEventListener("change", async () => {
    const file = fileData.files && fileData.files[0];
    fileData.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const start = text.indexOf("{"), end = text.lastIndexOf("}");
      const parsed = JSON.parse(text.slice(start, end + 1));
      if (!parsed || !Array.isArray(parsed.products)) throw new Error("no products");
      const next = normalize(parsed);
      A.history.push(JSON.stringify(A.data));
      A.future = [];
      A.data = next;
      A.baseline = JSON.stringify(next);
      A.staleDraft = false;
      logEvent({ type: "loaded", title: "Loaded " + file.name, detail: plural(next.products.length, "product") });
      afterChange(true);
      toast("Loaded " + file.name + " with " + plural(next.products.length, "product") + ".", { label: "Undo", fn: undo });
    } catch (e) {
      toast("That file isn't a Venu.Finds data.js. Choose the data.js from your site folder.");
    }
  });

  async function discardDraft() {
    if (!(await confirmBox("Discard your draft?", "The admin goes back to your current data.js. You can undo this.", "Discard draft", true))) return;
    A.history.push(JSON.stringify(A.data));
    A.future = [];
    A.data = clone(PUBLISHED);
    A.baseline = PUBLISHED_JSON;
    A.staleDraft = false;
    logEvent({ type: "discarded", title: "Discarded the draft", detail: "Went back to your data.js" });
    afterChange(true);
    toast("Draft discarded.", { label: "Undo", fn: undo });
  }

  // ---------- Clicks ----------
  panel.addEventListener("click", e => {
    const btn = e.target.closest("[data-act]");
    if (!btn || !panel.contains(btn)) return;
    const act = btn.dataset.act;
    const row = btn.closest(".row");
    const id = row ? row.dataset.id : null;
    const group = btn.closest(".group");
    const cat = group ? catById(group.dataset.cat) : null;

    switch (act) {
      case "settings": goTo({ name: "settings" }); break;
      case "profile": openProfile(); break;
      case "add-cat": openCategoryModal(null); break;
      case "add-product": openProduct(null); break;
      case "add-in-cat": openProduct(null, cat && cat.id); break;
      case "edit": openProduct(id); break;
      case "back": if (editing()) leaveEditor(); else goTo({ name: "content" }); break;
      case "cancel": leaveEditor(); break;
      case "collapse": {
        const key = group.dataset.cat;
        if (A.collapsed.has(key)) A.collapsed.delete(key); else A.collapsed.add(key);
        renderView();
        break;
      }
      case "clear-filter": A.filter = ""; renderView(); break;
      case "check-help": openCheckHelp(); break;
      case "toggle-cat":
        commit(d => { const c = d.categories.find(x => x.id === cat.id); c.hidden = !c.hidden; },
          cat.hidden ? "\u201C" + cat.name + "\u201D is showing on your page." : "\u201C" + cat.name + "\u201D is hidden from your page.", {
            undoable: true,
            log: { type: cat.hidden ? "shown" : "hidden", title: (cat.hidden ? "Showed category " : "Hid category ") + quoted(cat.name) },
          });
        break;
      case "cat-menu": {
        const i = A.data.categories.indexOf(cat);
        openMenu(btn, [
          { label: "Edit category", icon: "pencil", fn: () => openCategoryModal(cat) },
          { label: "Add a product here", icon: "plus", fn: () => openProduct(null, cat.id) },
          { label: "Move up", icon: "arrow-up", disabled: i === 0, fn: () => moveCategory(cat.id, -1) },
          { label: "Move down", icon: "arrow-down", disabled: i === A.data.categories.length - 1, fn: () => moveCategory(cat.id, 1) },
          "-",
          { label: "Delete category", icon: "trash-2", danger: true, fn: () => deleteCategory(cat) },
        ]);
        break;
      }
      case "feature": {
        const p = productById(id);
        const slots = A.data.settings.featuredCount;
        const on = !p.featured;
        commit(d => { const x = d.products.find(q => q.id === id); x.featured = !x.featured; }, null, {
          log: { type: "featured", title: (on ? "Featured " : "Unfeatured ") + quoted(p.name), detail: on ? "In the top slider" : "Removed from the top slider" },
        });
        const count = A.data.products.filter(q => q.featured).length;
        toast(on ? "Added to the top slider." + (count > slots ? " It shows the " + slots + " most recently updated featured products." : "") : "Removed from the top slider.", { label: "Undo", fn: undo });
        break;
      }
      case "toggle": {
        const p = productById(id);
        commit(d => { const x = d.products.find(q => q.id === id); x.hidden = !x.hidden; },
          p.hidden ? "Showing on your page." : "Hidden from your page.", {
            undoable: true,
            log: { type: p.hidden ? "shown" : "hidden", title: (p.hidden ? "Showed " : "Hid ") + quoted(p.name) },
          });
        break;
      }
      case "row-menu": {
        const p = productById(id);
        openMenu(btn, [
          { label: "Edit", icon: "pencil", fn: () => openProduct(id) },
          { label: p.featured ? "Remove from top slider" : "Feature in top slider", icon: "star", fn: () => btn.closest(".row").querySelector('[data-act="feature"]').click() },
          { label: p.hidden ? "Show on page" : "Hide from page", icon: p.hidden ? "eye" : "eye-off", fn: () => btn.closest(".row").querySelector('[data-act="toggle"]').click() },
          { label: "Move to category…", icon: "folder-plus", fn: () => moveProductTo(p) },
          { label: "Duplicate", icon: "copy", fn: () => duplicateProduct(id) },
          "-",
          { label: "Delete", icon: "trash-2", danger: true, fn: () => deleteProduct(id) },
        ]);
        break;
      }
      case "product-menu": {
        const v = A.view;
        openMenu(btn, [
          {
            label: "Duplicate", icon: "copy", fn: async () => {
              if (formChanged() && !(await confirmBox("Duplicate without your changes?", "The copy is made from the saved version. What you changed here won't be saved.", "Duplicate", false))) return;
              const newId = duplicateProduct(v.form.id);
              openProduct(newId);
            },
          },
          "-",
          {
            label: "Delete product", icon: "trash-2", danger: true, fn: () => {
              const pid = v.form.id;
              A.view = { name: "content" };
              deleteProduct(pid);
              renderView({ top: true });
            },
          },
        ]);
        break;
      }
      case "pick-image": fileImage.click(); break;
      case "remove-image": {
        if (A.view.name === "profile") A.view.form.avatar = ""; else A.view.form.img = "";
        syncForm();
        sendPreview();
        break;
      }
      case "add-social": {
        A.view.form.socials.push({ label: "", url: "" });
        fillSocialRows();
        syncForm();
        const rows = $$(".social-row");
        $('[data-social="label"]', rows[rows.length - 1]).focus();
        break;
      }
      case "remove-social": {
        const i = Number(btn.closest(".social-row").dataset.i);
        A.view.form.socials.splice(i, 1);
        fillSocialRows();
        syncForm();
        sendPreview();
        break;
      }
      case "step": {
        const field = btn.dataset.field, by = Number(btn.dataset.by);
        const range = field === "featuredCount" ? [0, 8] : [2, 12];
        commit(d => { d.settings[field] = Math.min(range[1], Math.max(range[0], d.settings[field] + by)); });
        break;
      }
      case "download": openDownload(); break;
      case "load-data": fileData.click(); break;
      case "discard": discardDraft(); break;
      case "stale-use-file":
        A.history.push(JSON.stringify(A.data));
        A.data = clone(PUBLISHED);
        A.baseline = PUBLISHED_JSON;
        A.staleDraft = false;
        afterChange(true);
        toast("Now using your current data.js.", { label: "Undo", fn: undo });
        break;
      case "stale-keep":
        A.staleDraft = false;
        persist();
        renderView();
        break;
    }
  });

  // ---------- Typing and form changes ----------
  panel.addEventListener("input", e => {
    const t = e.target, v = A.view;
    if (t.id === "adminSearch") {
      A.query = t.value;
      $("#groups").innerHTML = groupsHTML();
      return;
    }
    if (v.name === "product") {
      if (t.id === "fName") v.form.name = t.value;
      else if (t.id === "fUrl") v.form.url = t.value;
      else return;
    } else if (v.name === "profile") {
      if (t.id === "pTitle") v.form.title = t.value;
      else if (t.id === "pBio") v.form.bio = t.value;
      else if (t.dataset.social) {
        const i = Number(t.closest(".social-row").dataset.i);
        v.form.socials[i][t.dataset.social] = t.value;
      } else return;
    } else return;
    syncForm();
    sendPreview();
  });

  panel.addEventListener("change", e => {
    const t = e.target, v = A.view;
    if (v.name === "product") {
      if (t.id === "fCat") {
        if (t.value === "__new") {
          t.value = v.form.cat || "";
          openCategoryModal(null, newId => { v.form.cat = newId; renderView(); sendPreview(); });
          return;
        }
        v.form.cat = t.value;
      } else if (t.name === "display") v.form.featured = t.value === "featured";
      else if (t.id === "fVisible") v.form.hidden = !t.checked;
      else return;
      syncForm();
      sendPreview();
    } else if (v.name === "settings") {
      if (t.name === "sTheme") commit(d => { d.settings.theme = t.value; });
      else if (t.name === "sLayout") commit(d => { d.settings.listLayout = t.value; });
      else if (t.id === "sNewTab") commit(d => { d.settings.openInNewTab = t.checked; });
    }
  });

  panel.addEventListener("submit", e => {
    e.preventDefault();
    if (e.target.id === "productForm") publishProduct();
    else if (e.target.id === "profileForm") saveProfile();
  });

  // Broken photo files fall back to the category icon
  panel.addEventListener("error", e => {
    const img = e.target;
    if (img.tagName !== "IMG" || !img.dataset.fallback) return;
    img.outerHTML = icon(img.dataset.fallback);
  }, true);

  // ---------- Drop photos onto the thumbnail ----------
  // (Products are listed by update date, newest first, so there's no manual reordering.)
  panel.addEventListener("dragover", e => {
    const drop = e.target.closest("#thumbDrop");
    if (drop && e.dataTransfer && [...e.dataTransfer.types].includes("Files")) {
      e.preventDefault();
      drop.classList.add("is-over");
    }
  });

  panel.addEventListener("dragleave", e => {
    const drop = e.target.closest && e.target.closest("#thumbDrop");
    if (drop && !drop.contains(e.relatedTarget)) drop.classList.remove("is-over");
  });

  panel.addEventListener("drop", e => {
    const drop = e.target.closest("#thumbDrop");
    if (drop) {
      e.preventDefault();
      drop.classList.remove("is-over");
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleImageFile(file);
    }
  });

  // ---------- Keyboard shortcuts ----------
  document.addEventListener("keydown", e => {
    if (!(e.metaKey || e.ctrlKey) || document.querySelector(".modal-backdrop")) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redo(); }
  });

  addEventListener("beforeunload", e => {
    if (editing() && formChanged()) { e.preventDefault(); e.returnValue = ""; }
  });

  // ---------- Start ----------
  undoBtn.innerHTML = icon("undo-2");
  redoBtn.innerHTML = icon("redo-2");
  notesBtn.insertAdjacentHTML("afterbegin", icon("bell"));
  themeBtn.innerHTML = icon("sun", "i-sun") + icon("moon", "i-moon");
  $("#previewBtn").innerHTML = icon("smartphone");
  $("#downloadBtn .tb-icon").innerHTML = icon("download");
  $("#openSite").innerHTML = icon("external-link");
  $("#previewClose").innerHTML = icon("x");
  $('[data-device="phone"]').innerHTML = icon("smartphone");
  $('[data-device="desktop"]').innerHTML = icon("monitor");
  $('[data-ptheme="light"]').innerHTML = icon("sun");
  $('[data-ptheme="dark"]').innerHTML = icon("moon");

  restore();
  syncThemeUI();
  refreshIssues();
  announceReport();
  // Load saved photos first (quick), so thumbnails show straight away
  const timeout = new Promise(resolve => setTimeout(() => resolve(new Map()), 1500));
  Promise.race([idb.all(), timeout]).then(saved => {
    saved.forEach((value, key) => A.images.set(key, value));
    renderView();
    fitDevice();
    sendPreview();
  });
})();
