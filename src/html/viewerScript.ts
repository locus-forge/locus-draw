import { TREE_PORT_OFFSET } from "../geometry/treePort.js";

const VIEWER_SCRIPT = `(() => {
  "use strict";
  const q = (e, s) => e.querySelector(s);
  const qa = (e, s) => Array.from(e.querySelectorAll(s));
  const on = (e, t, f) => e && e.addEventListener(t, f);
  const sa = (e, k, v) => e && e.setAttribute(k, v);
  const ra = (e, k) => e && (e.removeAttribute ? e.removeAttribute(k) : e.setAttribute(k, ""));
  const ga = (e, k) => e.getAttribute(k);
  const r2 = (n) => Math.round(n * 100) / 100;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const trunc = (s, n) => (s && s.length > n ? s.slice(0, n - 3) + "..." : s || "");
  const own = (o, k) => Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);

  const I18N = {
    en: {
      theme: { auto: "Theme: Auto", light: "Theme: Light", dark: "Theme: Dark" },
      fold: "Fold",
      expand: "Expand",
      foldAria: "Collapse all branches",
      expandAria: "Expand all branches",
      collapseBranch: "Collapse branch",
      expandBranch: "Expand branch",
      copy: "Copy",
      copied: "Copied",
      kinds: { node: "node", edge: "edge", area: "area" },
      roles: null,
      noMatches: "No matching objects",
    },
    ru: {
      theme: { auto: "Тема: Авто", light: "Тема: Светлая", dark: "Тема: Тёмная" },
      fold: "Свернуть",
      expand: "Развернуть",
      foldAria: "Свернуть все ветки",
      expandAria: "Развернуть все ветки",
      collapseBranch: "Свернуть ветку",
      expandBranch: "Развернуть ветку",
      copy: "Копировать",
      copied: "Скопировано",
      kinds: { node: "узел", edge: "связь", area: "область" },
      roles: { default: "Основной", added: "Добавлено", changed: "Изменено", removed: "Удалено", risk: "Риск", note: "Заметка", external: "Внешний" },
      noMatches: "Совпадений не найдено",
    },
  };
  const loc = (v) => (v === "ru" ? I18N.ru : I18N.en);

  function parseVb(svg, fb) {
    if (Array.isArray(fb) && fb.length === 4) {
      const a = fb.map(Number);
      if (a.every(Number.isFinite) && a[2] > 0 && a[3] > 0) return a;
    }
    const p = (ga(svg, "viewBox") || "").trim().split(/[\\s,]+/).map(Number);
    return p.length === 4 && p.every(Number.isFinite) && p[2] > 0 && p[3] > 0 ? p : [0, 0, 800, 600];
  }

  const THEME_MODES = ["auto", "light", "dark"];
  const SYNC = Symbol.for("locusDraw.syncLayout");
  const ZOOM_MGR = Symbol.for("locusDraw.zoomManager");

  function getStorage() {
    try {
      const s = typeof window === "object" && window ? window.localStorage : null;
      if (!s || typeof s.getItem !== "function" || typeof s.setItem !== "function") return null;
      return s;
    } catch {
      return null;
    }
  }

  function readStored(key) {
    const s = getStorage();
    if (!s) return null;
    try { return s.getItem(key); } catch { return null; }
  }

  function writeStored(key, val) {
    const s = getStorage();
    if (!s) return;
    try {
      if (val === null) s.removeItem?.(key);
      else s.setItem(key, val);
    } catch {}
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = String(el.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    if (el.isContentEditable) return true;
    if (typeof el.closest === "function" && el.closest('[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]')) return true;
    return false;
  }

  function getZoomManager() {
    if (document[ZOOM_MGR]) return document[ZOOM_MGR];
    const entries = new WeakMap();
    const mgr = {
      active: null,
      register(blk, api) {
        entries.set(blk, api);
        const activate = () => { mgr.active = blk; };
        on(blk, "pointerdown", activate);
        on(blk, "pointerenter", activate);
        on(blk, "focusin", activate);
        on(blk, "click", activate);
      },
      activate(blk) {
        mgr.active = blk;
      },
    };
    on(document, "keydown", (e) => {
      if (!e || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k !== "+" && k !== "=" && k !== "-" && k !== "0") return;
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      let targetBlk = null;
      const ae = document.activeElement;
      if (ae && typeof ae.closest === "function") {
        const focusedBlk = ae.closest(".ld-page-block");
        if (focusedBlk && entries.has(focusedBlk)) targetBlk = focusedBlk;
      }
      if (!targetBlk && e.target && typeof e.target.closest === "function") {
        const evBlk = e.target.closest(".ld-page-block");
        if (evBlk && entries.has(evBlk)) targetBlk = evBlk;
      }
      if (!targetBlk && mgr.active && entries.has(mgr.active) && mgr.active.isConnected !== false) {
        targetBlk = mgr.active;
      }
      if (!targetBlk) {
        const live = qa(document, ".ld-page-block").filter(blk => entries.has(blk));
        if (live.length === 1) targetBlk = live[0];
      }
      if (!targetBlk) return;
      const api = entries.get(targetBlk);
      if (!api) return;
      e.preventDefault();
      if (k === "+" || k === "=") api.zoomIn();
      else if (k === "-") api.zoomOut();
      else if (k === "0") api.reset();
    });
    document[ZOOM_MGR] = mgr;
    return mgr;
  }

  function notifyLayout(r) {
    if (r && Array.isArray(r[SYNC])) {
      for (const fn of r[SYNC]) fn();
    }
  }

  function applyScheme(el, mode) {
    if (!el) return;
    if (mode === "auto") {
      if (el.dataset) delete el.dataset.ldColorScheme;
      if (el.removeAttribute) el.removeAttribute("data-ld-color-scheme");
    } else {
      if (el.dataset) el.dataset.ldColorScheme = mode;
      sa(el, "data-ld-color-scheme", mode);
    }
  }

  function syncThemeBtn(btn, mode, fallbackLocale) {
    const t = loc(btn.dataset?.ldLocale || fallbackLocale);
    const label = t.theme[mode];
    if (btn.classList?.contains?.("ld-tb-theme")) {
      if (btn.dataset) btn.dataset.ldThemeState = mode;
      sa(btn, "data-ld-theme-state", mode);
      sa(btn, "title", label);
      sa(btn, "aria-label", label);
    } else {
      btn.textContent = label;
      sa(btn, "aria-label", label);
    }
  }

  function themeScopeFor(btn, root) {
    const page = (root || btn)?.closest?.(".ld-page");
    if (page && q(page, ".ld-theme-toggle[data-ld-theme-toggle]")) {
      return { scope: page, global: true };
    }
    if (!root) {
      const hasStandalonePage = Boolean(q(document, ".ld-page"));
      return { scope: hasStandalonePage ? (btn?.closest?.(".ld-page") || document) : document, global: true };
    }
    const orphanHeader = !q(document, ".ld-page") && Boolean(q(document, ".ld-theme-toggle[data-ld-theme-toggle]"));
    if (orphanHeader) {
      return { scope: document, global: true };
    }
    return { scope: root, global: false };
  }

  function bindThemeBtn(btn, root) {
    if (!btn || btn.dataset.ldThemeBound === "1") return;
    btn.dataset.ldThemeBound = "1";
    on(btn, "click", () => {
      const { scope, global } = themeScopeFor(btn, root);
      const d = document.documentElement.dataset;
      if (global) {
        const next = THEME_MODES[(THEME_MODES.indexOf(d.ldColorScheme || "auto") + 1) % 3];
        applyScheme(document.documentElement, next);
        const roots = qa(scope, ".ld-root");
        for (const r of roots) applyScheme(r, next);
        for (const x of qa(scope, "[data-ld-theme-toggle]")) syncThemeBtn(x, next, d.ldLocale);
        for (const r of roots) notifyLayout(r);
        return;
      }
      const cur = root.dataset?.ldColorScheme || "auto";
      const next = THEME_MODES[(THEME_MODES.indexOf(cur) + 1) % 3];
      applyScheme(root, next);
      const fallbackLocale = root.dataset?.ldLocale || d?.ldLocale;
      for (const x of qa(root, "[data-ld-theme-toggle]")) syncThemeBtn(x, next, fallbackLocale);
      notifyLayout(root);
    });
  }

  function bindThemes() {
    for (const r of qa(document, ".ld-root[data-ld-instance]")) {
      for (const b of qa(r, "[data-ld-theme-toggle]")) bindThemeBtn(b, r);
    }
    for (const b of qa(document, "[data-ld-theme-toggle]")) bindThemeBtn(b, null);
  }

  function initPage(blk, root) {
    const svg = q(blk, "svg.ld-svg");
    const st = q(blk, ".ld-stage");
    const de = q(blk, "script.ld-data");
    if (!svg || !st || !de) return;
    let data;
    try { data = JSON.parse(de.textContent || "{}"); } catch { return; }

    const t = loc(data.locale || root?.dataset?.ldLocale || document.documentElement?.dataset?.ldLocale);
    const isSplit = data.layout === "split-right" || blk.classList.contains("ld-page-split");
    const isPopover = data.layout === "popover" || blk.classList.contains("ld-page-popover");
    const objs = data.objects && typeof data.objects === "object" ? data.objects : {};
    const adj = data.adjacency && typeof data.adjacency === "object" ? data.adjacency : {};
    const brs = data.branches && typeof data.branches === "object" ? data.branches : {};
    const minF = Number(data.minFontSize) || 0;
    const [bx, by, bw, bh] = parseVb(svg, data.viewBox);
    let effBw = bw;
    let effBh = bh;
    let manualCam = null;
    const origSvgW = ga(svg, "width");
    const origSvgH = ga(svg, "height");
    const origVbAttr = ga(svg, "viewBox");
    const cur = { x: bx, y: by, w: bw, h: bh };
    const readStart = Array.isArray(data.readingStart) && data.readingStart.length === 4
      && data.readingStart.every((n) => Number.isFinite(Number(n)))
      && Number(data.readingStart[2]) >= 0 && Number(data.readingStart[3]) >= 0
      ? data.readingStart.map(Number) : null;
    let actualActive = false;
    let actualPanned = false;
    let actualPan = null;
    let lastSw = 0;
    let syncingLayout = false;
    const fitB = q(st, '[data-ld-zoom="fit"]');
    const actB = q(st, '[data-ld-zoom="actual"]');
    const pctB = q(st, '[data-ld-zoom="reset"]');
    const zoomBtns = qa(st, "[data-ld-zoom]");
    const zoomEnabled = data.zoom !== false && zoomBtns.length > 0;
    const brB = q(st, "[data-ld-branches-toggle]");
    const instId = root?.dataset?.ldInstance || (root && ga(root, "data-ld-instance")) || "";
    const pageIdx = blk?.dataset?.ldPageIndex || ga(blk, "data-ld-page-index") || "0";
    const pageId = data.pageId || blk?.dataset?.ldPageId || ga(blk, "data-ld-page-id") || "";
    const locPath = (() => {
      try {
        return typeof window === "object" && window?.location?.pathname ? String(window.location.pathname) : "";
      } catch {
        return "";
      }
    })();
    const storageKey = "locusDraw.zoom.v1:" + locPath + ":" + instId + ":" + pageIdx + ":" + pageId;

    function stageContentWidth() {
      const cw = st.clientWidth || 0;
      if (cw <= 0) return 0;
      if (typeof window === "object" && window && typeof window.getComputedStyle === "function") {
        const cs = window.getComputedStyle(st);
        const pad = (parseFloat(cs?.paddingLeft || "0") || 0) + (parseFloat(cs?.paddingRight || "0") || 0);
        return Math.max(1, cw - pad);
      }
      return cw;
    }

    function applyVb() {
      cur.w = clamp(cur.w, Math.max(1, effBw / 8), effBw);
      cur.h = cur.w * (effBh / effBw);
      cur.x = clamp(cur.x, bx, bx + effBw - cur.w);
      cur.y = clamp(cur.y, by, by + effBh - cur.h);
      const isOrig = origVbAttr && effBw === bw && effBh === bh && cur.x === bx && cur.y === by && cur.w === bw;
      sa(svg, "viewBox", isOrig ? origVbAttr : r2(cur.x) + " " + r2(cur.y) + " " + r2(cur.w) + " " + r2(cur.h));
      const z = effBw / cur.w;
      const pct = Math.round(z * 100);
      st.dataset.ldZoomed = z > 1.01 ? "true" : "false";
      sa(fitB, "aria-pressed", String(z <= 1.01));
      if (pctB) {
        pctB.textContent = pct + "%";
        sa(pctB, "aria-label", "Zoom " + pct + "%, reset to fit");
      }
      if (actB) {
        const tw = clamp(Math.min(effBw, Math.max(1, stageContentWidth() || effBw)), Math.max(1, effBw / 8), effBw);
        sa(actB, "aria-pressed", String(z > 1.01 && Math.abs(cur.w - tw) <= 2));
      }
    }

    function saveZoom() {
      if (!zoomEnabled) return;
      if (actualActive) {
        const saved = actualPanned && actualPan
          ? { v: 1, mode: "actual", panned: true, x: actualPan.x, y: actualPan.y, w: actualPan.w, h: actualPan.h }
          : { v: 1, mode: "actual", panned: false };
        writeStored(storageKey, JSON.stringify(saved));
        return;
      }
      if (Math.abs(cur.w - effBw) <= 0.01) {
        writeStored(storageKey, null);
        return;
      }
      writeStored(storageKey, JSON.stringify({ v: 1, mode: "custom", x: cur.x, y: cur.y, w: cur.w }));
    }

    function resetZoom() {
      manualCam = null;
      actualActive = false;
      actualPanned = false;
      actualPan = null;
      Object.assign(cur, { x: bx, y: by, w: effBw, h: effBh });
      applyVb();
      saveZoom();
    }

    function applyActual(rawTw, keepCenter) {
      const tw = clamp(rawTw, Math.max(1, effBw / 8), effBw);
      const th = tw * (effBh / effBw);
      let nx;
      let ny;
      if (keepCenter && actualPan) {
        nx = actualPan.x + (actualPan.w - tw) / 2;
        ny = actualPan.y + (actualPan.h - th) / 2;
      } else if (keepCenter) {
        nx = cur.x + cur.w / 2 - tw / 2;
        ny = cur.y + cur.h / 2 - th / 2;
      } else if (readStart) {
        const pad = 24;
        const [rx, ry, rw, rh] = readStart;
        nx = bx;
        ny = by;
        if (rx + rw + pad > nx + tw) {
          nx = rw + pad * 2 <= tw ? Math.max(bx, rx + rw + pad - tw) : rx + rw / 2 - tw / 2;
        }
        if (rx - pad < nx) nx = Math.max(bx, rx - pad);
        if (ry + rh + pad > ny + th) {
          ny = rh + pad * 2 <= th ? Math.max(by, ry + rh + pad - th) : ry + rh / 2 - th / 2;
        }
        if (ry - pad < ny) ny = Math.max(by, ry - pad);
      } else {
        nx = bx + (effBw - tw) / 2;
        ny = by + (effBh - th) / 2;
      }
      Object.assign(cur, { x: nx, y: ny, w: tw, h: th });
      applyVb();
    }

    function checkRead() {
      const sw = stageContentWidth();
      if (sw > 0 && minF > 0 && effBw > 0) st.dataset.ldReadability = minF * Math.min(1, sw / effBw) < 11 ? "dense" : "ok";
    }

    function syncLayout() {
      if (syncingLayout) return;
      const sw = stageContentWidth();
      if (sw <= 0 || sw === lastSw) return;
      syncingLayout = true;
      try {
        lastSw = sw;
        checkRead();
        if (actualActive) {
          const tw = Math.min(effBw, Math.max(1, sw));
          if (effBw / tw <= 1.01) {
            actualActive = false;
            actualPanned = false;
            actualPan = null;
            Object.assign(cur, { x: bx, y: by, w: effBw, h: effBh });
            applyVb();
          } else if (Math.abs(cur.w - tw) > 0.5) {
            applyActual(tw, actualPanned);
          }
        } else if (actB) {
          const tw = clamp(Math.min(effBw, Math.max(1, sw)), Math.max(1, effBw / 8), effBw);
          sa(actB, "aria-pressed", String(effBw / cur.w > 1.01 && Math.abs(cur.w - tw) <= 2));
        }
      } finally {
        syncingLayout = false;
      }
    }

    function zoomBy(m, clientX, clientY) {
      actualActive = false;
      actualPanned = false;
      actualPan = null;
      const prevW = cur.w;
      const prevH = cur.h;
      const nextZ = clamp((effBw / prevW) * m, 1, 8);
      const nextW = effBw / nextZ;
      const nextH = nextW * (effBh / effBw);
      let ax = 0.5;
      let ay = 0.5;
      if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
        const r = svg.getBoundingClientRect?.();
        if (r && r.width > 0 && r.height > 0) {
          const sc = Math.min(r.width / prevW, r.height / prevH);
          const rw = prevW * sc;
          const rh = prevH * sc;
          const ox = r.left + (r.width - rw) / 2;
          const oy = r.top + (r.height - rh) / 2;
          ax = clamp((clientX - ox) / (rw || 1), 0, 1);
          ay = clamp((clientY - oy) / (rh || 1), 0, 1);
        }
      }
      cur.x = cur.x + ax * (prevW - nextW);
      cur.y = cur.y + ay * (prevH - nextH);
      cur.w = nextW;
      cur.h = nextH;
      applyVb();
      manualCam = Math.abs(cur.w - effBw) <= 0.01 ? null : { x: cur.x, y: cur.y, w: cur.w };
      saveZoom();
    }

    function restoreZoom() {
      const raw = readStored(storageKey);
      if (!raw) return;
      let saved;
      try { saved = JSON.parse(raw); } catch { return; }
      if (!saved || typeof saved !== "object" || saved.v !== 1) return;
      if (saved.mode === "actual") {
        const sw = stageContentWidth();
        const hasPan = Boolean(
          saved.panned
          && Number.isFinite(saved.x)
          && Number.isFinite(saved.y)
          && Number.isFinite(saved.w)
          && Number.isFinite(saved.h)
          && saved.w > 0
          && saved.h > 0
        );
        if (sw <= 0) {
          actualActive = true;
          actualPanned = hasPan;
          actualPan = hasPan ? { x: saved.x, y: saved.y, w: saved.w, h: saved.h } : null;
          return;
        }
        lastSw = sw;
        const tw = Math.min(effBw, Math.max(1, sw));
        if (effBw / tw > 1.01) {
          actualActive = true;
          actualPanned = hasPan;
          actualPan = hasPan ? { x: saved.x, y: saved.y, w: saved.w, h: saved.h } : null;
          applyActual(tw, hasPan);
        }
        return;
      }
      if (
        saved.mode === "custom"
        && Number.isFinite(saved.x)
        && Number.isFinite(saved.y)
        && Number.isFinite(saved.w)
        && saved.w > 0
      ) {
        actualActive = false;
        actualPanned = false;
        actualPan = null;
        cur.w = clamp(saved.w, Math.max(1, effBw / 8), effBw);
        cur.h = cur.w * (effBh / effBw);
        cur.x = saved.x;
        cur.y = saved.y;
        applyVb();
        manualCam = Math.abs(cur.w - effBw) <= 0.01 ? null : { x: cur.x, y: cur.y, w: cur.w };
      }
    }

    const zoomMgr = getZoomManager();
    zoomMgr.register(blk, zoomEnabled ? {
      zoomIn: () => zoomBy(1.25),
      zoomOut: () => zoomBy(0.8),
      reset: resetZoom,
    } : null);

    if (zoomEnabled) {
      for (const b of zoomBtns) {
        on(b, "click", () => {
          zoomMgr.activate(blk);
          const a = b.dataset?.ldZoom || ga(b, "data-ld-zoom");
          if (a === "in") zoomBy(1.25);
          else if (a === "out") zoomBy(0.8);
          else if (a === "fit" || a === "reset") resetZoom();
          else if (a === "actual") {
            manualCam = null;
            const sw = stageContentWidth();
            if (sw > 0) lastSw = sw;
            const tw = Math.min(effBw, Math.max(1, sw || effBw));
            actualPanned = false;
            actualPan = null;
            if (effBw / tw > 1.01) {
              actualActive = true;
              applyActual(tw, false);
              saveZoom();
            } else {
              resetZoom();
            }
          }
        });
      }
      if (st && typeof st.addEventListener === "function") {
        st.addEventListener("wheel", (e) => {
          if (!e || !(e.ctrlKey || e.metaKey || e.altKey)) return;
          if (e.target?.closest?.(".ld-toolbar")) return;
          e.preventDefault();
          zoomMgr.activate(blk);
          const modeScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
          const dy = Number(e.deltaY) * modeScale;
          if (!Number.isFinite(dy) || dy === 0) return;
          const factor = Math.exp(clamp(-dy * 0.0025, -2.5, 2.5));
          zoomBy(factor, e.clientX, e.clientY);
        }, { passive: false });
      }
    }

    let drag = null;
    let noClickUntil = 0;
    on(st, "pointerdown", (e) => {
      if (e.button !== 0 || e.target?.closest?.(".ld-toolbar") || e.target?.closest?.(".ld-fold-btn") || effBw / cur.w <= 1.01) return;
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: cur.x, oy: cur.y, moved: false };
    });
    on(st, "pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) > 4) {
        drag.moved = true;
        st.classList.add("ld-dragging");
        try { st.setPointerCapture?.(e.pointerId); } catch {}
      }
      if (drag.moved) {
        if (actualActive) actualPanned = true;
        const r = svg.getBoundingClientRect();
        cur.x = drag.ox - dx * (cur.w / (r.width || 1));
        cur.y = drag.oy - dy * (cur.h / (r.height || 1));
        applyVb();
        if (actualActive) actualPan = { x: cur.x, y: cur.y, w: cur.w, h: cur.h };
        else manualCam = { x: cur.x, y: cur.y, w: cur.w };
      }
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const moved = drag.moved;
      if (moved) noClickUntil = Date.now() + 250;
      st.classList.remove("ld-dragging");
      drag = null;
      if (moved) saveZoom();
    };
    on(st, "pointerup", endDrag);
    on(st, "pointercancel", endDrag);
    if (root) {
      if (!Array.isArray(root[SYNC])) root[SYNC] = [];
      root[SYNC].push(syncLayout);
    }
    if (typeof ResizeObserver === "function") new ResizeObserver(syncLayout).observe(st);
    lastSw = stageContentWidth();
    checkRead();
    if (zoomEnabled) restoreZoom();

    const objEls = qa(svg, "[data-locus-object]");
    const hitEls = qa(svg, "[data-locus-hit]");
    const foldBtns = qa(svg, "[data-ld-fold-btn]");
    const unboundEdgeEls = qa(svg, "[data-ld-edge-to]");
    const unboundCrossEls = qa(svg, "[data-ld-edge-ends]");
    const stemEls = qa(svg, "[data-ld-stem-owner]");
    const hitMap = Object.create(null);
    for (const h of hitEls) {
      const k = ga(h, "data-locus-hit");
      if (k && !hitMap[k]) hitMap[k] = h;
    }
    const foldBtnMap = Object.create(null);
    for (const fb of foldBtns) {
      const k = ga(fb, "data-ld-fold-btn");
      if (k && !foldBtnMap[k]) foldBtnMap[k] = fb;
    }

    let hov = null;
    let role = null;
    let query = "";
    let sel = null;
    let trig = null;
    let copyT = null;
    const col = new Set();

    const tip = q(st, ".ld-tooltip");
    const tipT = tip && q(tip, ".ld-tooltip-title");
    const tipM = tip && q(tip, ".ld-tooltip-meta");
    const tipCode = tip && q(tip, ".ld-tooltip-code");
    const tipS = tip && q(tip, ".ld-tooltip-summary");
    const dr = q(blk, ".ld-drawer");
    const dEmpty = dr && q(dr, ".ld-drawer-empty");
    const dCont = dr && q(dr, ".ld-drawer-content");
    const dCrumb = dr && q(dr, ".ld-drawer-breadcrumb");
    const dT = dr && q(dr, ".ld-drawer-title");
    const dCode = dr && q(dr, ".ld-drawer-code");
    const dK = dr && q(dr, ".ld-drawer-kind");
    const dSt = dr && q(dr, ".ld-drawer-status");
    const dR = dr && q(dr, ".ld-drawer-role");
    const dF = dr && q(dr, ".ld-drawer-fold");
    const dC = dr && q(dr, ".ld-drawer-copy");
    const dX = dr && q(dr, ".ld-drawer-close");
    const dB = dr && q(dr, ".ld-drawer-body");
    const dSrcWrap = dr && q(dr, ".ld-sources-section");
    const dSrc = dr && q(dr, ".ld-sources");
    const searchIn = dr && q(dr, ".ld-search-input");
    const searchSt = dr && q(dr, ".ld-search-status");

    const tipProbe = document.createElement("div");
    function norm(s) { return String(s || "").replace(/\\s+/g, " ").trim(); }
    function extraSummary(o) {
      const sm = norm(o?.summary);
      return sm && sm !== norm(o?.title) ? o.summary.trim() : "";
    }
    function htmlText(html) {
      if (typeof html !== "string" || !html) return "";
      tipProbe.innerHTML = html;
      return norm(tipProbe.textContent);
    }
    function hasDetails(o) {
      if (!o) return false;
      if (typeof o.detailsHtml === "string" && o.detailsHtml.trim().length > 0) return true;
      if (typeof o.details === "string" && norm(o.details).length > 0) return true;
      if (extraSummary(o).length > 0) return true;
      if (Array.isArray(o.sources) && o.sources.length > 0) return true;
      if (Array.isArray(o.breadcrumb) && o.breadcrumb.length > 0) return true;
      if (o.code || norm(o.kindLabel).length > 0 || norm(o.statusLabel).length > 0) return true;
      return false;
    }
    function tipSummary(o) {
      if (!o) return "";
      const es = extraSummary(o);
      if (es) return trunc(es, 140);
      const pt = htmlText(o.detailsHtml) || norm(o.details);
      if (pt && pt !== norm(o.title)) return trunc(pt, 140);
      return "";
    }

    function matchKeys(qStr) {
      const matches = new Set();
      if (!qStr) return matches;
      for (const k of Object.keys(objs)) {
        const o = objs[k];
        if (!o) continue;
        if (role && o.role !== role) continue;
        const hay = [
          o.title,
          o.id,
          o.summary,
          o.code,
          Array.isArray(o.tags) ? o.tags.join(" ") : "",
          o.kindLabel,
          o.statusLabel,
          Array.isArray(o.breadcrumb) ? o.breadcrumb.join(" ") : "",
          Array.isArray(o.sources) ? o.sources.join(" ") : "",
        ].join(" ").toLowerCase();
        if (hay.includes(qStr)) matches.add(k);
      }
      return matches;
    }

    function syncDim() {
      const hasNeighbors = hov && Array.isArray(adj[hov]) && adj[hov].length > 0;
      const keep = hasNeighbors ? new Set([hov, ...adj[hov]]) : null;
      const searchMatches = query ? matchKeys(query) : null;
      if (searchSt) {
        const empty = Boolean(searchMatches && searchMatches.size === 0);
        searchSt.hidden = !empty;
        if (empty) searchSt.textContent = t.noMatches;
      }
      for (const e of objEls) {
        const k = ga(e, "data-locus-object");
        const roleMismatch = Boolean(role && (!own(objs, k) || objs[k]?.role !== role));
        const dim = keep
          ? !keep.has(k)
          : searchMatches
            ? !searchMatches.has(k) || roleMismatch
            : roleMismatch;
        e.classList.toggle("ld-dimmed", dim);
      }
    }

    const reflowCfg = data.reflow && (data.reflow.mode === "vertical" || data.reflow.mode === "horizontal" || data.reflow.mode === "top-down") ? data.reflow : null;
    const isVertReflow = Boolean(reflowCfg && reflowCfg.mode === "vertical");
    const isHorizReflow = Boolean(reflowCfg && reflowCfg.mode === "horizontal" && reflowCfg.nodes && Array.isArray(reflowCfg.roots));
    const isTopDownReflow = Boolean(reflowCfg && reflowCfg.mode === "top-down" && reflowCfg.nodes && Array.isArray(reflowCfg.roots));
    const isTreeReflow = isHorizReflow || isTopDownReflow;
    const brSpans = isVertReflow && reflowCfg.branchSpans && typeof reflowCfg.branchSpans === "object" ? reflowCfg.branchSpans : null;
    const edgeEps = (data.edgeEndpoints && typeof data.edgeEndpoints === "object" ? data.edgeEndpoints : null)
      || (reflowCfg && reflowCfg.edgeEndpoints && typeof reflowCfg.edgeEndpoints === "object" ? reflowCfg.edgeEndpoints : null);
    const parseYItem = (el) => {
      const p = (ga(el, "data-ld-y") || "").split(",").map(Number);
      if (p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
      const origTx = ga(el, "transform") || "";
      const hasTx = Boolean(origTx || qa(el, "[transform]").some((c) => Boolean(ga(c, "transform"))));
      const rigid = ga(el, "data-ld-rigid") === "1";
      return { el, top: p[0], bot: p[1], origTx, hasTx, rigid, saved: null };
    };
    const reflowItems = brSpans ? qa(svg, "[data-ld-y]").map(parseYItem).filter(Boolean) : [];

    const hRoots = isTreeReflow ? reflowCfg.roots : [];
    const hNodes = isTreeReflow ? reflowCfg.nodes : null;
    const hEdges = isTreeReflow && Array.isArray(reflowCfg.edges) ? reflowCfg.edges : [];
    const hTreeBand = isTreeReflow && Array.isArray(reflowCfg.treeBand) && reflowCfg.treeBand.length === 2 ? reflowCfg.treeBand : null;
    const hTreeVBand = isTopDownReflow && Array.isArray(reflowCfg.treeVerticalBand) && reflowCfg.treeVerticalBand.length === 2 ? reflowCfg.treeVerticalBand : null;
    const hOtherRight = isTopDownReflow && typeof reflowCfg.otherRight === "number" && Number.isFinite(reflowCfg.otherRight) ? reflowCfg.otherRight : null;
    const hOtherBottom = isTopDownReflow && typeof reflowCfg.otherBottom === "number" && Number.isFinite(reflowCfg.otherBottom) ? reflowCfg.otherBottom : null;
    const hNodeItems = Object.create(null);
    const hEdgeGroups = Object.create(null);
    const hEdgeLabels = Object.create(null);
    let hOtherItems = [];
    if (isTreeReflow) {
      const handled = new Set();
      for (const el of objEls) {
        const k = ga(el, "data-locus-object");
        if (k && own(hNodes, k) && !handled.has(el)) {
          handled.add(el);
          (hNodeItems[k] || (hNodeItems[k] = [])).push({ el, origTx: ga(el, "transform") || "" });
        }
      }
      for (const el of stemEls) {
        const k = ga(el, "data-ld-stem-owner");
        if (k && own(hNodes, k) && !handled.has(el)) {
          handled.add(el);
          (hNodeItems[k] || (hNodeItems[k] = [])).push({ el, origTx: ga(el, "transform") || "" });
        }
      }
      for (const el of qa(svg, "[data-ld-edge]")) {
        const k = ga(el, "data-ld-edge");
        if (!k) continue;
        handled.add(el);
        const mainPaths = [];
        const heads = [];
        for (const p of qa(el, "path")) {
          const ah = ga(p, "data-ld-arrowhead");
          if (ah === "start" || ah === "end") heads.push({ el: p, end: ah, origTx: ga(p, "transform") || "" });
          else mainPaths.push({ el: p, origD: ga(p, "d") || "" });
        }
        (hEdgeGroups[k] || (hEdgeGroups[k] = [])).push({ el, origTx: ga(el, "transform") || "", mainPaths, heads });
      }
      for (const el of qa(svg, "[data-ld-edge-label]")) {
        const k = ga(el, "data-ld-edge-label");
        if (!k) continue;
        handled.add(el);
        (hEdgeLabels[k] || (hEdgeLabels[k] = [])).push({ el, origTx: ga(el, "transform") || "" });
      }
      hOtherItems = qa(svg, "[data-ld-y]").map((el) => {
        if (handled.has(el)) return null;
        const ok = ga(el, "data-locus-object");
        if (ok && (own(hNodes, ok) || own(hEdgeGroups, ok) || own(hEdgeLabels, ok))) return null;
        return parseYItem(el);
      }).filter(Boolean);
    }

    function remapPath(d, sf) {
      const s = String(d || "");
      const n = s.length;
      let i = 0, cmd = "", out = "", cx = 0, cy = 0, sx = 0, sy = 0;
      const skip = () => { while (i < n && (s[i] === "," || s[i] <= " ")) i++; };
      const readNum = () => {
        skip();
        const m = /^[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?/.exec(s.slice(i));
        if (!m) return NaN;
        i += m[0].length;
        return Number(m[0]);
      };
      const readFlag = () => {
        skip();
        if (i >= n || (s[i] !== "0" && s[i] !== "1")) return NaN;
        return Number(s[i++]);
      };
      while (true) {
        skip();
        if (i >= n) break;
        if (/[a-zA-Z]/.test(s[i])) {
          cmd = s[i++];
          if (cmd === "Z" || cmd === "z") { out += cmd; cx = sx; cy = sy; continue; }
        } else if (!cmd) {
          return d;
        }
        const c = cmd.toUpperCase(), rel = cmd !== c;
        if (c === "M" || c === "L" || c === "T") {
          const rx = readNum(), ry = readNum();
          if (!Number.isFinite(rx) || !Number.isFinite(ry)) return d;
          const x = rx + (rel ? cx : 0), y = ry + (rel ? cy : 0);
          cx = x; cy = y;
          if (c === "M") { sx = x; sy = y; cmd = rel ? "l" : "L"; }
          out += c + r2(x) + " " + r2(y - sf(y));
        } else if (c === "H") {
          const rx = readNum();
          if (!Number.isFinite(rx)) return d;
          cx = rx + (rel ? cx : 0);
          out += "H" + r2(cx);
        } else if (c === "V") {
          const ry = readNum();
          if (!Number.isFinite(ry)) return d;
          cy = ry + (rel ? cy : 0);
          out += "V" + r2(cy - sf(cy));
        } else if (c === "C") {
          const a = readNum(), b = readNum(), c1 = readNum(), d1 = readNum(), e = readNum(), f = readNum();
          if (![a, b, c1, d1, e, f].every(Number.isFinite)) return d;
          const x1 = a + (rel ? cx : 0), y1 = b + (rel ? cy : 0);
          const x2 = c1 + (rel ? cx : 0), y2 = d1 + (rel ? cy : 0);
          const x = e + (rel ? cx : 0), y = f + (rel ? cy : 0);
          cx = x; cy = y;
          out += "C" + r2(x1) + " " + r2(y1 - sf(y1)) + " " + r2(x2) + " " + r2(y2 - sf(y2)) + " " + r2(x) + " " + r2(y - sf(y));
        } else if (c === "S" || c === "Q") {
          const a = readNum(), b = readNum(), e = readNum(), f = readNum();
          if (![a, b, e, f].every(Number.isFinite)) return d;
          const x1 = a + (rel ? cx : 0), y1 = b + (rel ? cy : 0);
          const x = e + (rel ? cx : 0), y = f + (rel ? cy : 0);
          cx = x; cy = y;
          out += c + r2(x1) + " " + r2(y1 - sf(y1)) + " " + r2(x) + " " + r2(y - sf(y));
        } else if (c === "A") {
          const rx = readNum(), ry = readNum(), rot = readNum(), la = readFlag(), sw = readFlag(), e = readNum(), f = readNum();
          if (![rx, ry, rot, la, sw, e, f].every(Number.isFinite)) return d;
          const x = e + (rel ? cx : 0), y = f + (rel ? cy : 0);
          cx = x; cy = y;
          out += "A" + r2(rx) + " " + r2(ry) + " " + r2(rot) + " " + la + " " + sw + " " + r2(x) + " " + r2(y - sf(y));
        } else {
          return d;
        }
      }
      return out;
    }

    function remapPts(pts, sf) {
      const ns = String(pts || "").match(/-?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?/g);
      if (!ns || ns.length < 2) return pts;
      const out = [];
      for (let i = 0; i + 1 < ns.length; i += 2) {
        const x = Number(ns[i]), y = Number(ns[i + 1]);
        out.push(r2(x) + " " + r2(y - sf(y)));
      }
      return out.join(" ");
    }

    function setTxXY(item, dx, dy) {
      if (Math.abs(dx) <= 0.01 && Math.abs(dy) <= 0.01) {
        if (item.origTx) sa(item.el, "transform", item.origTx);
        else ra(item.el, "transform");
      } else {
        const tr = "translate(" + r2(-dx) + " " + r2(-dy) + ")";
        sa(item.el, "transform", item.origTx ? tr + " " + item.origTx : tr);
      }
    }

    function setTx(item, dy) {
      setTxXY(item, 0, dy);
    }

    function restoreShapes(item) {
      if (!item.saved) return;
      for (const s of item.saved) {
        if (s.tag === "RECT") { sa(s.el, "y", s.y); sa(s.el, "height", s.h); }
        else if (s.tag === "PATH") sa(s.el, "d", s.d);
        else if (s.tag === "POLYGON") sa(s.el, "points", s.pts);
        else if (s.tag === "LINE") { sa(s.el, "y1", s.y1); sa(s.el, "y2", s.y2); }
      }
    }

    function captureShapes(item) {
      if (item.saved) return item.saved;
      const tg = (e) => String(e.tagName || "").toUpperCase();
      const prim = new Set(["RECT", "PATH", "POLYGON", "LINE"]);
      const list = prim.has(tg(item.el)) ? [item.el] : qa(item.el, "rect,path,polygon,line");
      item.saved = list.map((el) => {
        const tag = tg(el);
        if (tag === "RECT") return { el, tag, y: ga(el, "y") || "0", h: ga(el, "height") || "0" };
        if (tag === "PATH") return { el, tag, d: ga(el, "d") || "" };
        if (tag === "POLYGON") return { el, tag, pts: ga(el, "points") || "" };
        return { el, tag, y1: ga(el, "y1") || "0", y2: ga(el, "y2") || "0" };
      });
      return item.saved;
    }

    function applyBandShift(items, sf, active) {
      for (const item of items) {
        if (!active) {
          restoreShapes(item);
          setTx(item, 0);
          continue;
        }
        const dyTop = sf(item.top);
        const dyBot = sf(item.bot);
        if (Math.abs(dyBot - dyTop) <= 0.01) {
          restoreShapes(item);
          setTx(item, dyTop);
        } else {
          const shapes = !item.rigid && !item.hasTx ? captureShapes(item) : [];
          if (shapes.length) {
            setTx(item, 0);
            for (const s of shapes) {
              if (s.tag === "RECT") {
                const oy = Number(s.y), oh = Number(s.h);
                const nt = oy - sf(oy), nb = oy + oh - sf(oy + oh);
                sa(s.el, "y", String(r2(nt)));
                sa(s.el, "height", String(r2(Math.max(0, nb - nt))));
              } else if (s.tag === "PATH") {
                sa(s.el, "d", remapPath(s.d, sf));
              } else if (s.tag === "POLYGON") {
                sa(s.el, "points", remapPts(s.pts, sf));
              } else if (s.tag === "LINE") {
                const oy1 = Number(s.y1), oy2 = Number(s.y2);
                sa(s.el, "y1", String(r2(oy1 - sf(oy1))));
                sa(s.el, "y2", String(r2(oy2 - sf(oy2))));
              }
            }
          } else {
            setTx(item, (dyTop + dyBot) / 2);
          }
        }
      }
    }

    function applyReflowSize(shiftX, shiftY, active) {
      const nextBw = Math.max(1, bw - shiftX);
      const nextBh = Math.max(1, bh - shiftY);
      const changed = Math.abs(nextBw - effBw) > 0.01 || Math.abs(nextBh - effBh) > 0.01
        || (!active && (effBw !== bw || effBh !== bh));
      if (changed) {
        effBw = active ? nextBw : bw;
        effBh = active ? nextBh : bh;
        if (origSvgW !== null) sa(svg, "width", active ? String(r2(effBw)) : origSvgW);
        if (origSvgH !== null) sa(svg, "height", active ? String(r2(effBh)) : origSvgH);
        if (manualCam) {
          cur.x = manualCam.x;
          cur.y = manualCam.y;
          cur.w = manualCam.w;
          applyVb();
        } else if (actualActive) {
          const tw = Math.min(effBw, Math.max(1, stageContentWidth() || effBw));
          if (effBw / tw > 1.01) applyActual(tw, actualPanned);
          else {
            Object.assign(cur, { x: bx, y: by, w: effBw, h: effBh });
            applyVb();
          }
        } else {
          cur.x = bx;
          cur.y = by;
          cur.w = effBw;
          cur.h = effBh;
          applyVb();
        }
      }
    }

    function applyReflowHeight(totalShift, active) {
      applyReflowSize(0, totalShift, active);
    }

    function syncHorizontalReflow() {
      if (!col.size) {
        for (const u of Object.keys(hNodeItems)) {
          for (const item of hNodeItems[u]) setTx(item, 0);
        }
        for (const edge of hEdges) {
          for (const g of hEdgeGroups[edge.key] || []) {
            for (const mp of g.mainPaths) sa(mp.el, "d", mp.origD);
            for (const hd of g.heads) setTx(hd, 0);
            setTx(g, 0);
          }
          for (const lbl of hEdgeLabels[edge.key] || []) setTx(lbl, 0);
        }
        if (hOtherItems.length && hTreeBand) applyBandShift(hOtherItems, () => 0, false);
        applyReflowHeight(0, false);
        return;
      }

      const dyMap = Object.create(null);
      const effH = Object.create(null);
      const childH = Object.create(null);
      const dirty = Object.create(null);
      const gapBetween = (a, b) => Math.max(0, hNodes[b].band[0] - hNodes[a].band[1]);

      function measure(u) {
        const nd = hNodes[u];
        if (!nd) return 0;
        const ownH = Math.max(0, nd.box[3] - nd.box[1]);
        const kids = Array.isArray(nd.children) ? nd.children.filter((c) => own(hNodes, c)) : [];
        if (col.has(u) || !kids.length) {
          effH[u] = ownH;
          childH[u] = 0;
          dirty[u] = col.has(u);
          return ownH;
        }
        let sum = 0;
        let anyDirty = false;
        for (let i = 0; i < kids.length; i++) {
          if (i > 0) sum += gapBetween(kids[i - 1], kids[i]);
          sum += measure(kids[i]);
          if (dirty[kids[i]]) anyDirty = true;
        }
        childH[u] = sum;
        dirty[u] = anyDirty;
        effH[u] = anyDirty ? Math.max(ownH, sum) : Math.max(0, nd.band[1] - nd.band[0]);
        return effH[u];
      }

      function shiftSubtree(u, delta) {
        dyMap[u] = delta;
        const nd = hNodes[u];
        if (!nd || col.has(u) || !Array.isArray(nd.children)) return;
        for (const c of nd.children) {
          if (own(hNodes, c)) shiftSubtree(c, delta);
        }
      }

      function place(u, bandTop) {
        const nd = hNodes[u];
        if (!nd) return;
        if (!dirty[u]) {
          shiftSubtree(u, nd.band[0] - bandTop);
          return;
        }
        const ownH = Math.max(0, nd.box[3] - nd.box[1]);
        const kids = Array.isArray(nd.children) ? nd.children.filter((c) => own(hNodes, c)) : [];
        if (col.has(u) || !kids.length) {
          dyMap[u] = nd.box[1] - bandTop;
          return;
        }
        const uH = effH[u];
        dyMap[u] = nd.box[1] - (bandTop + (uH - ownH) / 2);
        let cursor = bandTop + (uH - childH[u]) / 2;
        for (let i = 0; i < kids.length; i++) {
          if (i > 0) cursor += gapBetween(kids[i - 1], kids[i]);
          place(kids[i], cursor);
          cursor += effH[kids[i]];
        }
      }

      const validRoots = hRoots.filter((rk) => own(hNodes, rk));
      let newTotalH = 0;
      for (let i = 0; i < validRoots.length; i++) {
        if (i > 0) newTotalH += gapBetween(validRoots[i - 1], validRoots[i]);
        newTotalH += measure(validRoots[i]);
      }
      const startY = hTreeBand ? hTreeBand[0] : (validRoots.length ? hNodes[validRoots[0]].band[0] : 0);
      let rootCursor = startY;
      for (let i = 0; i < validRoots.length; i++) {
        if (i > 0) rootCursor += gapBetween(validRoots[i - 1], validRoots[i]);
        place(validRoots[i], rootCursor);
        rootCursor += effH[validRoots[i]];
      }

      for (const u of Object.keys(hNodeItems)) {
        const dy = own(dyMap, u) ? dyMap[u] : 0;
        for (const item of hNodeItems[u]) setTx(item, dy);
      }

      for (const edge of hEdges) {
        const dyP = own(dyMap, edge.from) ? dyMap[edge.from] : 0;
        const dyC = own(dyMap, edge.to) ? dyMap[edge.to] : 0;
        const groups = hEdgeGroups[edge.key] || [];
        const labels = hEdgeLabels[edge.key] || [];
        const sameDy = Math.abs(dyP - dyC) <= 0.01;
        const noMove = Math.abs(dyP) <= 0.01 && Math.abs(dyC) <= 0.01;
        if (noMove || sameDy) {
          const shift = noMove ? 0 : dyP;
          for (const g of groups) {
            for (const mp of g.mainPaths) sa(mp.el, "d", mp.origD);
            for (const hd of g.heads) setTx(hd, 0);
            setTx(g, shift);
          }
          for (const lbl of labels) setTx(lbl, shift);
        } else {
          const pN = hNodes[edge.from];
          const cN = hNodes[edge.to];
          if (!pN || !cN) continue;
          const x0 = pN.port ? pN.port[0] : pN.box[2] + ${TREE_PORT_OFFSET};
          const y0 = (pN.port ? pN.port[1] : (pN.box[1] + pN.box[3]) / 2) - dyP;
          const x1 = cN.box[0];
          const y1 = (cN.box[1] + cN.box[3]) / 2 - dyC;
          const midX = (x0 + x1) / 2;
          // An edge drawn with its parent's stem keeps that stem: right-middle to port, then the curve.
          const stem = edge.stem ? "M" + r2(pN.box[2]) + " " + r2(y0) + "L" + r2(x0) + " " + r2(y0) : "M" + r2(x0) + " " + r2(y0);
          const d = stem + "C" + r2(midX) + " " + r2(y0) + " " + r2(midX) + " " + r2(y1) + " " + r2(x1) + " " + r2(y1);
          for (const g of groups) {
            setTx(g, 0);
            for (const mp of g.mainPaths) sa(mp.el, "d", d);
            for (const hd of g.heads) {
              const atParent = edge.rev ? hd.end === "end" : hd.end === "start";
              setTx(hd, atParent ? dyP : dyC);
            }
          }
          for (const lbl of labels) setTx(lbl, (dyP + dyC) / 2);
        }
      }

      const origTotalH = hTreeBand ? hTreeBand[1] - hTreeBand[0] : 0;
      const totalShift = hTreeBand ? Math.max(0, origTotalH - newTotalH) : 0;
      const active = totalShift > 0.01;
      if (hOtherItems.length && hTreeBand) {
        const s0 = hTreeBand[1] - totalShift;
        const s1 = hTreeBand[1];
        const sf = (y) => (y >= s1 ? totalShift : y > s0 ? y - s0 : 0);
        applyBandShift(hOtherItems, sf, active);
      }
      applyReflowHeight(totalShift, active);
    }

    function syncTopDownReflow() {
      if (!col.size) {
        for (const u of Object.keys(hNodeItems)) {
          for (const item of hNodeItems[u]) setTxXY(item, 0, 0);
        }
        for (const edge of hEdges) {
          for (const g of hEdgeGroups[edge.key] || []) {
            for (const mp of g.mainPaths) sa(mp.el, "d", mp.origD);
            for (const hd of g.heads) setTxXY(hd, 0, 0);
            setTxXY(g, 0, 0);
          }
          for (const lbl of hEdgeLabels[edge.key] || []) setTxXY(lbl, 0, 0);
        }
        if (hOtherItems.length && hTreeVBand) {
          for (const item of hOtherItems) setTx(item, 0);
        }
        applyReflowSize(0, 0, false);
        return;
      }

      const dxMap = Object.create(null);
      const effW = Object.create(null);
      const childW = Object.create(null);
      const dirty = Object.create(null);
      const gapBetween = (a, b) => Math.max(0, hNodes[b].band[0] - hNodes[a].band[1]);

      function measure(u) {
        const nd = hNodes[u];
        if (!nd) return 0;
        const ownW = Math.max(0, nd.box[2] - nd.box[0]);
        const kids = Array.isArray(nd.children) ? nd.children.filter((c) => own(hNodes, c)) : [];
        if (col.has(u) || !kids.length) {
          effW[u] = ownW;
          childW[u] = 0;
          dirty[u] = col.has(u);
          return ownW;
        }
        let sum = 0;
        let anyDirty = false;
        for (let i = 0; i < kids.length; i++) {
          if (i > 0) sum += gapBetween(kids[i - 1], kids[i]);
          sum += measure(kids[i]);
          if (dirty[kids[i]]) anyDirty = true;
        }
        childW[u] = sum;
        dirty[u] = anyDirty;
        effW[u] = anyDirty ? Math.max(ownW, sum) : Math.max(0, nd.band[1] - nd.band[0]);
        return effW[u];
      }

      let maxVisBot = -Infinity;
      function noteVisible(nd) {
        const bot = nd.port ? Math.max(nd.box[3], nd.port[1] + 10) : nd.box[3];
        if (bot > maxVisBot) maxVisBot = bot;
      }

      function shiftSubtree(u, delta) {
        dxMap[u] = delta;
        const nd = hNodes[u];
        if (!nd) return;
        noteVisible(nd);
        if (col.has(u) || !Array.isArray(nd.children)) return;
        for (const c of nd.children) {
          if (own(hNodes, c)) shiftSubtree(c, delta);
        }
      }

      function place(u, bandLeft) {
        const nd = hNodes[u];
        if (!nd) return;
        if (!dirty[u]) {
          shiftSubtree(u, nd.band[0] - bandLeft);
          return;
        }
        noteVisible(nd);
        const ownW = Math.max(0, nd.box[2] - nd.box[0]);
        const kids = Array.isArray(nd.children) ? nd.children.filter((c) => own(hNodes, c)) : [];
        if (col.has(u) || !kids.length) {
          dxMap[u] = nd.box[0] - bandLeft;
          return;
        }
        const uW = effW[u];
        dxMap[u] = nd.box[0] - (bandLeft + (uW - ownW) / 2);
        let cursor = bandLeft + (uW - childW[u]) / 2;
        for (let i = 0; i < kids.length; i++) {
          if (i > 0) cursor += gapBetween(kids[i - 1], kids[i]);
          place(kids[i], cursor);
          cursor += effW[kids[i]];
        }
      }

      const validRoots = hRoots.filter((rk) => own(hNodes, rk));
      let newTotalW = 0;
      for (let i = 0; i < validRoots.length; i++) {
        if (i > 0) newTotalW += gapBetween(validRoots[i - 1], validRoots[i]);
        newTotalW += measure(validRoots[i]);
      }
      const startX = hTreeBand ? hTreeBand[0] : (validRoots.length ? hNodes[validRoots[0]].band[0] : 0);
      let rootCursor = startX;
      for (let i = 0; i < validRoots.length; i++) {
        if (i > 0) rootCursor += gapBetween(validRoots[i - 1], validRoots[i]);
        place(validRoots[i], rootCursor);
        rootCursor += effW[validRoots[i]];
      }

      for (const u of Object.keys(hNodeItems)) {
        const dx = own(dxMap, u) ? dxMap[u] : 0;
        for (const item of hNodeItems[u]) setTxXY(item, dx, 0);
      }

      for (const edge of hEdges) {
        const dxP = own(dxMap, edge.from) ? dxMap[edge.from] : 0;
        const dxC = own(dxMap, edge.to) ? dxMap[edge.to] : 0;
        const groups = hEdgeGroups[edge.key] || [];
        const labels = hEdgeLabels[edge.key] || [];
        const sameDx = Math.abs(dxP - dxC) <= 0.01;
        const noMove = Math.abs(dxP) <= 0.01 && Math.abs(dxC) <= 0.01;
        if (noMove || sameDx) {
          const shift = noMove ? 0 : dxP;
          for (const g of groups) {
            for (const mp of g.mainPaths) sa(mp.el, "d", mp.origD);
            for (const hd of g.heads) setTxXY(hd, 0, 0);
            setTxXY(g, shift, 0);
          }
          for (const lbl of labels) setTxXY(lbl, shift, 0);
        } else {
          const pN = hNodes[edge.from];
          const cN = hNodes[edge.to];
          if (!pN || !cN) continue;
          const x0 = (pN.port ? pN.port[0] : (pN.box[0] + pN.box[2]) / 2) - dxP;
          const y0 = pN.port ? pN.port[1] : pN.box[3] + ${TREE_PORT_OFFSET};
          const x1 = (cN.box[0] + cN.box[2]) / 2 - dxC;
          const y1 = cN.box[1];
          const midY = (y0 + y1) / 2;
          // An edge drawn with its parent's vertical stem keeps that stem: bottom-middle to port, then the curve.
          const stem = edge.stem ? "M" + r2(x0) + " " + r2(pN.box[3]) + "L" + r2(x0) + " " + r2(y0) : "M" + r2(x0) + " " + r2(y0);
          const d = stem + "C" + r2(x0) + " " + r2(midY) + " " + r2(x1) + " " + r2(midY) + " " + r2(x1) + " " + r2(y1);
          for (const g of groups) {
            setTxXY(g, 0, 0);
            for (const mp of g.mainPaths) sa(mp.el, "d", d);
            for (const hd of g.heads) {
              const atParent = edge.rev ? hd.end === "end" : hd.end === "start";
              setTxXY(hd, atParent ? dxP : dxC, 0);
            }
          }
          for (const lbl of labels) setTxXY(lbl, (dxP + dxC) / 2, 0);
        }
      }

      const origTotalW = hTreeBand ? hTreeBand[1] - hTreeBand[0] : 0;
      let totalShiftX = hTreeBand ? Math.max(0, origTotalW - newTotalW) : 0;
      if (hOtherRight !== null && hTreeBand) {
        totalShiftX = Math.max(0, Math.min(totalShiftX, hTreeBand[1] - hOtherRight));
      }
      let totalShiftY = hTreeVBand && maxVisBot > -Infinity ? Math.max(0, hTreeVBand[1] - maxVisBot) : 0;
      if (hOtherBottom !== null && hTreeVBand) {
        totalShiftY = Math.max(0, Math.min(totalShiftY, hTreeVBand[1] - hOtherBottom));
      }
      const activeY = totalShiftY > 0.01;
      // Only translate elements strictly below the tree rigidly; never resize foreign shapes beside/enclosing it.
      if (hOtherItems.length && hTreeVBand) {
        for (const item of hOtherItems) {
          if (item.top >= hTreeVBand[1] - 2) setTx(item, activeY ? totalShiftY : 0);
        }
      }
      applyReflowSize(totalShiftX, totalShiftY, totalShiftX > 0.01 || activeY);
    }

    function syncReflow() {
      if (isHorizReflow) {
        syncHorizontalReflow();
        return;
      }
      if (isTopDownReflow) {
        syncTopDownReflow();
        return;
      }
      if (!brSpans) return;
      const raw = [];
      col.forEach((pk) => {
        if (!own(brSpans, pk)) return;
        const sp = brSpans[pk];
        if (Array.isArray(sp) && sp.length === 2 && sp[1] > sp[0]) raw.push([sp[0], sp[1]]);
      });
      raw.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const ivs = [];
      for (const iv of raw) {
        const last = ivs[ivs.length - 1];
        if (last && iv[0] <= last[1] + 0.01) last[1] = Math.max(last[1], iv[1]);
        else ivs.push([iv[0], iv[1]]);
      }
      const sf = (y) => {
        let d = 0;
        for (const iv of ivs) {
          if (y >= iv[1]) d += iv[1] - iv[0];
          else if (y > iv[0]) d += y - iv[0];
          else break;
        }
        return d;
      };
      applyBandShift(reflowItems, sf, ivs.length > 0);
      const totalShift = ivs.length ? sf(by + bh) - sf(by) : 0;
      applyReflowHeight(totalShift, ivs.length > 0);
    }

    const brKeys = Object.keys(brs).filter((k) => Array.isArray(brs[k]) && brs[k].length > 0);
    function syncBrs() {
      const f = new Set();
      col.forEach((pk) => { for (const d of brs[pk] || []) f.add(d); });
      if (edgeEps) {
        for (const ek of Object.keys(edgeEps)) {
          const ep = edgeEps[ek];
          if (Array.isArray(ep) && ep.some((k) => f.has(k))) f.add(ek);
        }
      }
      for (const e of objEls) e.classList.toggle("ld-folded", f.has(ga(e, "data-locus-object")));
      for (const e of unboundEdgeEls) e.classList.toggle("ld-folded", f.has(ga(e, "data-ld-edge-to")));
      for (const e of unboundCrossEls) {
        const raw = ga(e, "data-ld-edge-ends") || "";
        let ends;
        if (raw.charCodeAt(0) === 91) {
          try { ends = JSON.parse(raw); } catch { ends = []; }
        } else {
          ends = raw.split(" ").filter(Boolean);
        }
        e.classList.toggle("ld-folded", Array.isArray(ends) && ends.some((k) => f.has(k)));
      }
      for (const e of stemEls) e.classList.toggle("ld-folded", f.has(ga(e, "data-ld-stem-owner")));
      for (const pk of brKeys) {
        const off = col.has(pk);
        const h = hitMap[pk];
        if (h) {
          sa(h, "aria-expanded", String(!off));
          // A chevron already shows the folded state; keep the dashed outline for nodes without one.
          if (off && !foldBtnMap[pk]) h.dataset.ldCollapsed = "true";
          else delete h.dataset.ldCollapsed;
        }
        const fb = foldBtnMap[pk];
        if (fb) {
          sa(fb, "aria-expanded", String(!off));
          const title = norm(objs[pk]?.title || objs[pk]?.id);
          const prefix = off ? t.expandBranch : t.collapseBranch;
          sa(fb, "aria-label", title ? prefix + " " + title : prefix);
        }
      }
      if (brB) {
        const any = col.size > 0;
        sa(brB, "data-ld-branches-toggle", any ? "expand" : "collapse");
        const lbl = any ? t.expandAria : t.foldAria;
        sa(brB, "aria-label", lbl);
        sa(brB, "title", lbl);
        if (!brB.classList?.contains?.("ld-tb-branch")) {
          brB.textContent = any ? t.expand : t.fold;
        }
      }
      if (dF && sel && brs[sel]?.length) dF.textContent = col.has(sel) ? t.expandBranch : t.collapseBranch;
      syncReflow();
    }

    function toggleBr(k) {
      if (!brs[k]?.length) return;
      if (col.has(k)) col.delete(k);
      else col.add(k);
      syncBrs();
    }

    // Fold all closes only owners nested in another owner, so the first level stays visible.
    const nestedKeys = (() => {
      const nested = new Set(brKeys.flatMap((k) => brs[k]));
      return brKeys.filter((k) => nested.has(k));
    })();
    if (brB && !nestedKeys.length) brB.hidden = true;
    if (brB && nestedKeys.length) {
      on(brB, "click", () => {
        if (col.size) col.clear();
        else for (const pk of nestedKeys) col.add(pk);
        syncBrs();
      });
    }

    function showTip(k, h) {
      if (!tip || !tipT || !tipS) return;
      const o = objs[k];
      const s = tipSummary(o);
      if (!o) { tip.hidden = true; return; }
      tipT.textContent = o.title || o.id || k;
      if (tipCode) {
        tipCode.textContent = o.code || "";
        tipCode.hidden = !o.code;
      }
      if (tipM) {
        tipM.textContent = [o.kindLabel, o.statusLabel].filter(Boolean).join(" · ");
        tipM.hidden = !tipM.textContent;
      }
      tipS.textContent = s;
      tipS.hidden = !s;
      const sr = st.getBoundingClientRect();
      const hr = h.getBoundingClientRect();
      const x0 = Math.max(0, -sr.left) + 8;
      const y0 = Math.max(0, -sr.top) + 8;
      const x1 = Math.min(st.clientWidth, (globalThis.innerWidth || sr.right) - sr.left) - 8;
      const y1 = Math.min(st.clientHeight, (globalThis.innerHeight || sr.bottom) - sr.top) - 8;
      tip.style.maxWidth = Math.max(0, x1 - x0) + "px";
      tip.style.maxHeight = Math.max(0, y1 - y0) + "px";
      tip.hidden = false;
      const tw = tip.offsetWidth || 360;
      const th = tip.offsetHeight || 48;
      const left = hr.left - sr.left + hr.width / 2 - tw / 2;
      let top = hr.top - sr.top - th - 8;
      if (top < y0) top = hr.bottom - sr.top + 8;
      tip.style.left = Math.round(st.scrollLeft + clamp(left, x0, Math.max(x0, x1 - tw))) + "px";
      tip.style.top = Math.round((st.scrollTop || 0) + clamp(top, y0, Math.max(y0, y1 - th))) + "px";
    }

    function appendConnections(body, key) {
      const neighbors = Array.isArray(adj[key]) ? adj[key] : [];
      const nodes = neighbors.filter(id => objs[id]?.kind === "node" && id !== key);
      if (!nodes.length) return;
      const incoming = new Set(), outgoing = new Set();
      for (const edge of neighbors) {
        const ends = edgeEps?.[edge];
        if (!Array.isArray(ends)) continue;
        if (ends[0] === key) outgoing.add(ends[1]);
        if (ends[1] === key) incoming.add(ends[0]);
      }
      const details = document.createElement("details");
      details.className = "ld-connections";
      const heading = document.createElement("summary");
      heading.textContent = "Connections";
      details.appendChild(heading);
      const list = document.createElement("ul");
      for (const id of nodes) {
        const item = document.createElement("li");
        const direction = incoming.has(id) ? (outgoing.has(id) ? "↔" : "←") : outgoing.has(id) ? "→" : "•";
        item.textContent = direction + " " + objs[id].title;
        list.appendChild(item);
      }
      details.appendChild(list);
      on(details, "toggle", clampPopover);
      body.appendChild(details);
    }

    const POP_PAD = 8;
    const POP_MIN_W = 240;
    const POP_MIN_H = 140;
    const POP_MAX_H = 420;
    let popW = null;
    let popH = null;
    let popMoved = false;
    let popOp = null;
    let popSuppressClick = false;
    let popSuppressTimer = null;

    function popBounds() {
      const br = blk.getBoundingClientRect();
      const ox = br.left + (blk.clientLeft || 0);
      const oy = br.top + (blk.clientTop || 0);
      const blkW = blk.clientWidth || br.width || 0;
      const blkH = blk.clientHeight || br.height || 0;
      const hasWin = typeof window === "object" && window;
      const vw = hasWin && Number.isFinite(window.innerWidth) && window.innerWidth > 0 ? window.innerWidth : 0;
      const vh = hasWin && Number.isFinite(window.innerHeight) && window.innerHeight > 0 ? window.innerHeight : 0;
      let minL = vw > 0 ? Math.max(POP_PAD, POP_PAD - ox) : POP_PAD;
      let maxR = vw > 0
        ? Math.min(blkW > 0 ? blkW - POP_PAD : vw - POP_PAD - ox, vw - POP_PAD - ox)
        : Math.max(POP_PAD, blkW - POP_PAD);
      if (maxR <= minL && vw > POP_PAD * 2) {
        minL = POP_PAD - ox;
        maxR = vw - POP_PAD - ox;
      }
      const availW = Math.max(1, maxR - minL);
      let minT = vh > 0 ? POP_PAD - oy : POP_PAD;
      let maxB = vh > 0 ? vh - POP_PAD - oy : Math.max(POP_PAD + POP_MIN_H, (blkH || 600) - POP_PAD);
      // Inline T3 frames size to their content, excluding absolutely positioned overlays.
      if (root?.dataset?.ldTarget === "t3" && blkH > 2 * POP_PAD) {
        minT = Math.max(POP_PAD, minT);
        maxB = Math.min(blkH - POP_PAD, maxB);
        if (maxB <= minT) { minT = POP_PAD; maxB = blkH - POP_PAD; }
      }
      const availH = Math.max(1, maxB - minT);
      return {
        ox,
        oy,
        minL,
        maxR,
        minT,
        maxB,
        availW,
        availH,
        minW: Math.min(POP_MIN_W, availW),
        minH: Math.min(POP_MIN_H, availH),
      };
    }

    function applyPopSize(b) {
      if (!dr) return;
      dr.style.maxWidth = Math.round(b.availW) + "px";
      if (popW !== null) {
        const w = Math.round(clamp(popW, b.minW, b.availW));
        dr.style.width = w + "px";
      } else {
        dr.style.width = "";
      }
      if (popH !== null) {
        const h = Math.round(clamp(popH, b.minH, b.availH));
        dr.style.height = h + "px";
        dr.style.maxHeight = Math.round(Math.max(h, b.availH)) + "px";
      } else {
        dr.style.height = "";
        dr.style.maxHeight = b.availH < POP_MAX_H ? Math.round(b.availH) + "px" : "";
      }
    }

    function clampPopover() {
      if (!isPopover || !dr || dr.hidden) return;
      const b = popBounds();
      applyPopSize(b);
      const drRect = typeof dr.getBoundingClientRect === "function" ? dr.getBoundingClientRect() : null;
      const pw = dr.offsetWidth || drRect?.width || 320;
      const ph = dr.offsetHeight || drRect?.height || 160;
      const curL = Number.isFinite(parseFloat(dr.style.left)) ? parseFloat(dr.style.left) : (drRect ? drRect.left - b.ox : b.minL);
      const curT = Number.isFinite(parseFloat(dr.style.top)) ? parseFloat(dr.style.top) : (drRect ? drRect.top - b.oy : Math.max(POP_PAD, b.minT));
      const maxL = Math.max(b.minL, b.maxR - pw);
      const maxT = Math.max(b.minT, b.maxB - ph);
      dr.style.left = Math.round(clamp(curL, b.minL, maxL)) + "px";
      dr.style.top = Math.round(clamp(curT, b.minT, maxT)) + "px";
    }

    function resetPopState() {
      if (popOp) {
        try { popOp.captureEl?.releasePointerCapture?.(popOp.id); } catch {}
        popOp = null;
      }
      if (dr) {
        dr.classList.remove("ld-popover-dragging");
        dr.classList.remove("ld-popover-resizing");
      }
      popH = null;
      popMoved = false;
    }

    function posPopover(h) {
      if (!isPopover || !dr || dr.hidden) return;
      const b = popBounds();
      applyPopSize(b);
      const pw = dr.offsetWidth || 320;
      const ph = dr.offsetHeight || 160;
      const maxL = Math.max(b.minL, b.maxR - pw);
      const prefMinT = b.maxB - POP_PAD >= ph ? Math.max(POP_PAD, b.minT) : b.minT;
      const maxT = Math.max(prefMinT, b.maxB - ph);
      if (!h || typeof h.getBoundingClientRect !== "function") {
        dr.style.left = Math.round(maxL) + "px";
        dr.style.top = Math.round(clamp(12, prefMinT, maxT)) + "px";
        return;
      }
      const hr = h.getBoundingClientRect();
      if (!hr.width && !hr.height) {
        dr.style.left = Math.round(maxL) + "px";
        dr.style.top = Math.round(clamp(12, prefMinT, maxT)) + "px";
        return;
      }
      const left = hr.left - b.ox + hr.width / 2 - pw / 2;
      let top = hr.bottom - b.oy + 10;
      if (top + ph > b.maxB && hr.top - b.oy - ph - 10 >= prefMinT) {
        top = hr.top - b.oy - ph - 10;
      }
      dr.style.left = Math.round(clamp(left, b.minL, maxL)) + "px";
      dr.style.top = Math.round(clamp(top, prefMinT, maxT)) + "px";
    }

    function openDr(k, tr) {
      const o = objs[k];
      if (!dr || !o || !hasDetails(o)) return;
      for (const h of hitEls) h.classList.toggle("ld-active", ga(h, "data-locus-hit") === k);
      sel = k;
      trig = tr || hitMap[k] || null;
      if (dCrumb) {
        dCrumb.textContent = "";
        const crumbs = Array.isArray(o.breadcrumb) ? o.breadcrumb : [];
        crumbs.forEach((seg, idx) => {
          if (idx > 0) {
            const sep = document.createElement("span");
            sep.className = "ld-crumb-sep";
            sa(sep, "aria-hidden", "true");
            sep.textContent = "/";
            dCrumb.appendChild(sep);
          }
          const sp = document.createElement("span");
          sp.className = "ld-crumb";
          sp.textContent = String(seg);
          dCrumb.appendChild(sp);
        });
        dCrumb.hidden = !crumbs.length;
      }
      if (dT) dT.textContent = o.title || o.id || k;
      if (dCode) {
        dCode.textContent = o.code || "";
        dCode.hidden = !o.code;
      }
      if (dK) dK.textContent = o.kindLabel || (own(t.kinds, o.kind) ? t.kinds[o.kind] : o.kind) || t.kinds.node;
      if (dSt) {
        const hasSt = Boolean(o.statusLabel);
        dSt.hidden = !hasSt;
        if (hasSt) {
          dSt.textContent = o.statusLabel;
          if (o.role) dSt.dataset.ldRole = o.role;
          else delete dSt.dataset.ldRole;
        } else {
          dSt.textContent = "";
          delete dSt.dataset.ldRole;
        }
      }
      if (dR) {
        dR.hidden = !o.role;
        if (o.role) { dR.textContent = (t.roles && own(t.roles, o.role) ? t.roles[o.role] : o.role); dR.dataset.ldRole = o.role; }
        else delete dR.dataset.ldRole;
      }
      if (dF) {
        const hb = Boolean(brs[k]?.length);
        dF.hidden = !hb;
        if (hb) dF.textContent = col.has(k) ? t.expandBranch : t.collapseBranch;
      }
      if (dB) {
        if (typeof o.detailsHtml === "string" && o.detailsHtml.trim().length) dB.innerHTML = o.detailsHtml;
        else {
          dB.textContent = "";
          const fb = extraSummary(o) || (typeof o.details === "string" ? o.details.trim() : "");
          if (fb) {
            const p = document.createElement("p");
            p.textContent = fb;
            dB.appendChild(p);
          }
        }
      }
      if (isPopover && dB) {
        appendConnections(dB, k);
        dB.scrollTop = 0;
      }
      if (dSrc) {
        dSrc.textContent = "";
        const list = Array.isArray(o.sources) ? o.sources : [];
        for (const s of list) {
          const sp = document.createElement("span");
          sp.className = "ld-source-pill";
          sp.textContent = String(s);
          dSrc.appendChild(sp);
        }
        dSrc.hidden = !list.length;
        if (dSrcWrap) dSrcWrap.hidden = !list.length;
      }
      if (dEmpty) dEmpty.hidden = true;
      if (dCont) dCont.hidden = false;
      if (isPopover && tip) tip.hidden = true;
      if (isPopover) resetPopState();
      dr.hidden = false;
      if (isPopover) posPopover(trig);
    }

    function closeDr(rf) {
      if (!dr) return;
      if (isSplit) {
        if (!sel) return;
        sel = null;
        for (const h of hitEls) h.classList.remove("ld-active");
        if (dEmpty) dEmpty.hidden = false;
        if (dCont) dCont.hidden = true;
        if (rf) trig?.focus?.();
        return;
      }
      if (dr.hidden) return;
      if (isPopover) resetPopState();
      dr.hidden = true;
      sel = null;
      for (const h of hitEls) h.classList.remove("ld-active");
      if (rf) trig?.focus?.();
    }

    on(dF, "click", () => { if (sel) toggleBr(sel); });
    on(dC, "click", () => {
      const o = sel && objs[sel];
      if (!o) return;
      const txt = o.summary ? o.id + ": " + o.summary : o.title ? o.id + " (" + o.title + ")" : o.id;
      navigator.clipboard?.writeText?.(txt).then(() => {
        dC.textContent = t.copied;
        clearTimeout(copyT);
        copyT = setTimeout(() => { dC.textContent = t.copy; }, 1200);
      }).catch(() => {});
    });
    on(dX, "click", () => closeDr(true));
    if (!isPopover) {
      on(blk, "keydown", (e) => {
        if (e.key === "Escape" && dr && (isSplit ? sel !== null : !dr.hidden)) { e.preventDefault(); closeDr(true); }
      });
    }
    if (isPopover) {
      const dHead = dr && q(dr, ".ld-drawer-header");
      const resizeEls = dr ? qa(dr, "[data-ld-resize]") : [];

      const clearSuppress = () => {
        popSuppressClick = false;
        if (popSuppressTimer) {
          clearTimeout(popSuppressTimer);
          popSuppressTimer = null;
        }
      };

      const startPopOp = (e, mode, dir, captureEl) => {
        if (!dr || dr.hidden || e.button !== 0) return;
        clearSuppress();
        const b = popBounds();
        const drRect = typeof dr.getBoundingClientRect === "function" ? dr.getBoundingClientRect() : null;
        const sl = drRect ? drRect.left - b.ox : (parseFloat(dr.style.left) || 0);
        const stTop = drRect ? drRect.top - b.oy : (parseFloat(dr.style.top) || 0);
        const sw = drRect?.width || dr.offsetWidth || 320;
        const sh = drRect?.height || dr.offsetHeight || 160;
        popOp = {
          mode,
          dir: dir || "",
          id: e.pointerId,
          sx: e.clientX,
          sy: e.clientY,
          sl,
          st: stTop,
          sw,
          sh,
          moved: false,
          captureEl,
        };
        e.preventDefault?.();
      };

      if (dHead) {
        on(dHead, "pointerdown", (e) => {
          if (e.target?.closest?.("button, a, input, select, textarea, [role='button'], [data-ld-resize]")) return;
          startPopOp(e, "drag", "", dHead);
        });
      }

      for (const rh of resizeEls) {
        on(rh, "pointerdown", (e) => {
          const dir = ga(rh, "data-ld-resize") || "";
          if (!dir) return;
          e.stopPropagation?.();
          startPopOp(e, "resize", dir, rh);
        });
      }

      const movePopOp = (e) => {
        if (!popOp || e.pointerId !== popOp.id || !dr || dr.hidden) return;
        const dx = e.clientX - popOp.sx;
        const dy = e.clientY - popOp.sy;
        const thresh = popOp.mode === "resize" ? 1 : 3;
        if (!popOp.moved && Math.hypot(dx, dy) > thresh) {
          popOp.moved = true;
          dr.classList.add(popOp.mode === "resize" ? "ld-popover-resizing" : "ld-popover-dragging");
          try { popOp.captureEl?.setPointerCapture?.(e.pointerId); } catch {}
        }
        if (!popOp.moved) return;
        const b = popBounds();
        popMoved = true;
        if (popOp.mode === "drag") {
          const pw = dr.offsetWidth || popOp.sw;
          const ph = dr.offsetHeight || popOp.sh;
          const maxL = Math.max(b.minL, b.maxR - pw);
          const maxT = Math.max(b.minT, b.maxB - ph);
          dr.style.left = Math.round(clamp(popOp.sl + dx, b.minL, maxL)) + "px";
          dr.style.top = Math.round(clamp(popOp.st + dy, b.minT, maxT)) + "px";
          return;
        }
        const dir = popOp.dir;
        const hasE = dir.includes("e");
        const hasW = dir.includes("w");
        const hasS = dir.includes("s");
        const hasN = dir.includes("n");
        let nl = popOp.sl;
        let nt = popOp.st;
        let nw = popOp.sw;
        let nh = popOp.sh;
        if (hasE) {
          const maxW = Math.max(b.minW, b.maxR - popOp.sl);
          nw = clamp(popOp.sw + dx, b.minW, maxW);
          nl = clamp(popOp.sl, b.minL, Math.max(b.minL, b.maxR - nw));
        } else if (hasW) {
          const anchorR = clamp(popOp.sl + popOp.sw, b.minL + b.minW, b.maxR);
          nl = clamp(popOp.sl + dx, b.minL, Math.max(b.minL, anchorR - b.minW));
          nw = anchorR - nl;
        }
        if (hasS) {
          const maxH = Math.max(b.minH, b.maxB - popOp.st);
          nh = clamp(popOp.sh + dy, b.minH, maxH);
          nt = clamp(popOp.st, b.minT, Math.max(b.minT, b.maxB - nh));
        } else if (hasN) {
          const anchorB = clamp(popOp.st + popOp.sh, b.minT + b.minH, b.maxB);
          nt = clamp(popOp.st + dy, b.minT, Math.max(b.minT, anchorB - b.minH));
          nh = anchorB - nt;
        }
        dr.style.maxWidth = Math.round(b.availW) + "px";
        if (hasE || hasW) {
          popW = Math.round(nw);
          dr.style.width = popW + "px";
        }
        if (hasN || hasS) {
          popH = Math.round(nh);
          dr.style.height = popH + "px";
          dr.style.maxHeight = Math.round(Math.max(popH, b.availH)) + "px";
        }
        dr.style.left = Math.round(nl) + "px";
        if (!hasN && !hasS) {
          const curPh = dr.offsetHeight || nh;
          nt = clamp(nt, b.minT, Math.max(b.minT, b.maxB - curPh));
        }
        dr.style.top = Math.round(nt) + "px";
      };

      const endPopOp = (e) => {
        if (!popOp || e.pointerId !== popOp.id) return;
        const wasMoved = popOp.moved;
        try { popOp.captureEl?.releasePointerCapture?.(e.pointerId); } catch {}
        popOp = null;
        if (dr) {
          dr.classList.remove("ld-popover-dragging");
          dr.classList.remove("ld-popover-resizing");
        }
        if (wasMoved) {
          clearSuppress();
          popSuppressClick = true;
          popSuppressTimer = setTimeout(clearSuppress, 80);
        }
      };

      const syncPopOnResize = () => {
        if (popOp) return;
        if (sel && dr && !dr.hidden) {
          if (popMoved) clampPopover();
          else posPopover(trig || hitMap[sel]);
        }
      };

      if (typeof window === "object" && window) {
        on(window, "pointermove", movePopOp);
        on(window, "pointerup", endPopOp);
        on(window, "pointercancel", endPopOp);
        on(window, "resize", syncPopOnResize);
        on(window, "blur", () => { if (dr && !dr.hidden) closeDr(false); });
      }
      if (typeof ResizeObserver === "function") {
        new ResizeObserver(syncPopOnResize).observe(blk);
      }
      if (typeof document.addEventListener === "function") {
        document.addEventListener("pointerdown", clearSuppress, true);
        document.addEventListener("click", (e) => {
          if (!popSuppressClick) return;
          clearSuppress();
          e.preventDefault?.();
          e.stopPropagation?.();
        }, true);
      }
      on(document, "pointerdown", (e) => {
        if (popOp) return;
        if (!dr || dr.hidden) return;
        const tgt = e.target;
        if (dr.contains?.(tgt)) return;
        if (blk.contains?.(tgt) && tgt && typeof tgt.closest === "function" && tgt.closest('[data-locus-hit][data-ld-clickable="true"]')) return;
        closeDr(false);
      });
      on(document, "keydown", (e) => {
        if (e.key === "Escape" && dr && !dr.hidden) { e.preventDefault(); closeDr(true); }
      });
    }

    if (searchIn) {
      on(searchIn, "input", () => {
        query = norm(searchIn.value).toLowerCase();
        syncDim();
      });
      on(searchIn, "keydown", (e) => {
        if (e.key === "Escape" && searchIn.value) {
          e.preventDefault();
          e.stopPropagation?.();
          searchIn.value = "";
          query = "";
          syncDim();
        } else if (e.key === "Enter" && query) {
          const matches = matchKeys(query);
          for (const mk of matches) {
            if (hasDetails(objs[mk])) {
              e.preventDefault();
              openDr(mk, hitMap[mk] || null);
              break;
            }
          }
        }
      });
    }

    for (const h of hitEls) {
      const k = ga(h, "data-locus-hit");
      if (!k) continue;
      const o = objs[k];
      const det = hasDetails(o);
      const hb = Boolean(brs[k]?.length);
      const nb = Array.isArray(adj[k]) && adj[k].length > 0;
      const click = det || hb;
      if (!click && !nb) continue;
      const enter = () => { hov = k; syncDim(); if (det) showTip(k, h); };
      const leave = () => { if (hov === k) { hov = null; syncDim(); if (tip) tip.hidden = true; } };
      on(h, "mouseenter", enter);
      on(h, "mouseleave", leave);
      if (click) {
        h.dataset.ldClickable = "true";
        sa(h, "tabindex", "0");
        sa(h, "role", "button");
        const activate = () => { if (det) openDr(k, h); else toggleBr(k); };
        on(h, "focusin", () => {
          let fv = true;
          try { fv = h.matches(":focus-visible"); } catch {}
          if (fv) enter();
        });
        on(h, "focusout", leave);
        on(h, "click", () => { if (Date.now() >= noClickUntil) activate(); });
        on(h, "dblclick", () => { if (hb && det) toggleBr(k); });
        on(h, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); } });
      }
    }

    for (const fb of foldBtns) {
      const k = ga(fb, "data-ld-fold-btn");
      if (!k) continue;
      on(fb, "pointerdown", (e) => { e.stopPropagation?.(); });
      on(fb, "click", (e) => {
        e.stopPropagation?.();
        if (Date.now() >= noClickUntil) toggleBr(k);
      });
      on(fb, "keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation?.();
          toggleBr(k);
        }
      });
    }

    const chips = qa(blk, "button.ld-chip[data-ld-role]");
    for (const c of chips) {
      on(c, "click", () => {
        const r = c.dataset.ldRole || null;
        role = role === r ? null : r;
        for (const x of chips) sa(x, "aria-pressed", String(x.dataset.ldRole === role));
        syncDim();
      });
    }
    if (brKeys.length) syncBrs();
    if (typeof data.initialSelection === "string" && own(objs, data.initialSelection) && hasDetails(objs[data.initialSelection])) {
      openDr(data.initialSelection, hitMap[data.initialSelection] || null);
    }
  }

  function initAll() {
    bindThemes();
    for (const r of qa(document, ".ld-root[data-ld-instance]")) {
      if (r.dataset.ldHydrated === "1") continue;
      r.dataset.ldHydrated = "1";
      for (const p of qa(r, ".ld-page-block")) initPage(p, r);
    }
  }

  if (document.readyState === "loading") on(document, "DOMContentLoaded", initAll);
  else initAll();
})();`.replace(/^\s+/gm, "").replace(/\n{2,}/g, "\n").trim();

export function buildViewerScript(): string {
  return VIEWER_SCRIPT;
}
