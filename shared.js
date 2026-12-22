/* DynamicHistory — MIT, original copyright (c) 2017 Andy Bao. */
(function (root) {
  "use strict";
  const KEY = "dhSettingsV2";
  const DEFAULTS = Object.freeze({
    dangerDomains: "", safeDomains: "", badWords: "",
    doRegexDangerDomains: false, doRegexSafeDomains: false,
    doRegexDangerKeywords: false, doCheckEntireUrl: false,
    scanAll: false, continuousMatching: false, caseSensitive: false,
    wholeWords: true, mode: "preview", theme: "system",
    doPrefix: true, doOutline: true, doBadge: true, injectCss: false,
    prefixText: "[DH] ", outlineColor: "#ff0000", badgeText: "!",
    badgeColor: "#ff0000", cssCode: ""
  });
  const legacyKeys = Object.keys(DEFAULTS).filter(k => !["mode","theme","caseSensitive","wholeWords"].includes(k));
  function normalize(value) {
    const raw = value && typeof value === "object" ? value : {};
    const out = {...DEFAULTS};
    for (const key of Object.keys(DEFAULTS)) {
      if (typeof raw[key] === typeof DEFAULTS[key]) out[key] = raw[key];
    }
    if (!["preview","automatic"].includes(out.mode)) out.mode = "preview";
    if (!["system","light","dark"].includes(out.theme)) out.theme = "system";
    for (const key of ["outlineColor","badgeColor"]) {
      if (!/^#[0-9a-f]{6}$/i.test(out[key])) out[key] = DEFAULTS[key];
    }
    return out;
  }
  async function getSettings(api = browser) {
    const local = await api.storage.local.get([KEY, ...legacyKeys]);
    if (local[KEY]) return normalize(local[KEY]);
    // Old releases wrote both stores; prefer existing local data. Never merge
    // independently stale values or silently activate destructive rules.
    let old = local;
    if (!legacyKeys.some(key => Object.prototype.hasOwnProperty.call(local,key)) && api.storage.sync) {
      try { old = await api.storage.sync.get(legacyKeys); } catch (_) { /* optional legacy store */ }
    }
    return normalize({...old, mode: "preview"});
  }
  async function saveSettings(value, api = browser) {
    const normalized = normalize(value);
    const current = await api.storage.local.get(KEY);
    // Keep the same key and preserve unknown fields for forward-compatible
    // upgrades. Saving options never clears local or sync storage.
    await api.storage.local.set({[KEY]: {...current[KEY], ...normalized}});
    return normalized;
  }
  async function ensureSettings(api = browser) {
    const first = await api.storage.local.get(KEY);
    if (first[KEY]) return normalize(first[KEY]);
    const migrated = await getSettings(api);
    // A settings window may have saved while migration read legacy storage.
    const latest = await api.storage.local.get(KEY);
    if (latest[KEY]) return normalize(latest[KEY]);
    await api.storage.local.set({[KEY]: migrated});
    return migrated;
  }
  function applyTheme(theme, doc = document) {
    doc.documentElement.dataset.theme = theme;
  }
  const dh = {KEY,DEFAULTS,normalize,getSettings,saveSettings,ensureSettings,applyTheme};
  root.DH = dh;
  if (typeof module === "object" && module.exports) module.exports = dh;
})(globalThis);

