/* =====================================================================
   Venu.Finds shared helpers, used by the site and the admin panel.
   To support a new store, add a line to STORES.
   ===================================================================== */
window.VENU_SHARED = (() => {
  "use strict";

  const STORES = [
    { name: "Amazon",   color: "#FF9900", keys: ["amazon", "amzn"] },
    { name: "Flipkart", color: "#2874F0", keys: ["flipkart", "fkrt", "fktr"] },
    { name: "Meesho",   color: "#9F2089", keys: ["meesho"] },
    { name: "Myntra",   color: "#FF3F6C", keys: ["myntra", "myntr"] },
    { name: "Ajio",     color: "#2C4152", keys: ["ajio"] },
    { name: "Nykaa",    color: "#FC2779", keys: ["nykaa", "nykaafashion"] },
    { name: "Prootto",  color: "#5B6670", keys: ["prootto"] },
  ];

  // A full http(s) link, or null
  function safeHref(url) {
    try {
      const u = new URL(String(url || "").trim());
      return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  // The store a product opens on: its "store" field if set, otherwise worked out from the link
  function storeOf(p, href) {
    if (p && p.store) {
      const label = String(p.store);
      return STORES.find(s => s.name.toLowerCase() === label.toLowerCase()) || { name: label, color: null };
    }
    const link = href || safeHref(p && p.url);
    if (!link) return null;
    const parts = new URL(link).hostname.toLowerCase().split(".");
    return STORES.find(s => s.keys.some(k => parts.includes(k))) || null;
  }

  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();

  return { STORES, safeHref, storeOf, norm };
})();
