const VIEWER_SCRIPT = `(() => {
  "use strict";
  const q = (e, s) => e.querySelector(s);
  const qa = (e, s) => Array.from(e.querySelectorAll(s));
  const on = (e, t, f) => e && e.addEventListener(t, f);
  const sa = (e, k, v) => e && e.setAttribute(k, v);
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

  function bindThemes() {
    const m = ["auto", "light", "dark"];
    for (const b of qa(document, "[data-ld-theme-toggle]")) {
      if (b.dataset.ldThemeBound === "1") continue;
      b.dataset.ldThemeBound = "1";
      on(b, "click", () => {
        const d = document.documentElement.dataset;
        const n = m[(m.indexOf(d.ldColorScheme || "auto") + 1) % 3];
        if (n === "auto") delete d.ldColorScheme;
        else d.ldColorScheme = n;
        for (const x of qa(document, "[data-ld-theme-toggle]")) {
          const t = loc(x.dataset.ldLocale || d.ldLocale);
          x.textContent = t.theme[n];
        }
      });
    }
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
    const objs = data.objects && typeof data.objects === "object" ? data.objects : {};
    const adj = data.adjacency && typeof data.adjacency === "object" ? data.adjacency : {};
    const brs = data.branches && typeof data.branches === "object" ? data.branches : {};
    const minF = Number(data.minFontSize) || 0;
    const [bx, by, bw, bh] = parseVb(svg, data.viewBox);
    const cur = { x: bx, y: by, w: bw, h: bh };
    const fitB = q(st, '[data-ld-zoom="fit"]');
    const actB = q(st, '[data-ld-zoom="actual"]');
    const brB = q(st, "[data-ld-branches-toggle]");

    function applyVb() {
      cur.w = clamp(cur.w, Math.max(1, bw / 8), bw);
      cur.h = cur.w * (bh / bw);
      cur.x = clamp(cur.x, bx, bx + bw - cur.w);
      cur.y = clamp(cur.y, by, by + bh - cur.h);
      sa(svg, "viewBox", r2(cur.x) + " " + r2(cur.y) + " " + r2(cur.w) + " " + r2(cur.h));
      const z = bw / cur.w;
      st.dataset.ldZoomed = z > 1.01 ? "true" : "false";
      sa(fitB, "aria-pressed", String(z <= 1.01));
      if (actB) {
        const tw = Math.min(bw, Math.max(1, st.clientWidth || bw));
        sa(actB, "aria-pressed", String(z > 1.01 && Math.abs(cur.w - tw) <= 2));
      }
    }

    function checkRead() {
      const sw = st.clientWidth || 0;
      if (sw > 0 && minF > 0 && bw > 0) st.dataset.ldReadability = minF * Math.min(1, sw / bw) < 11 ? "dense" : "ok";
    }

    function zoomBy(m) {
      const cx = cur.x + cur.w / 2;
      const cy = cur.y + cur.h / 2;
      cur.w = bw / clamp((bw / cur.w) * m, 1, 8);
      cur.h = cur.w * (bh / bw);
      cur.x = cx - cur.w / 2;
      cur.y = cy - cur.h / 2;
      applyVb();
    }

    for (const b of qa(st, "[data-ld-zoom]")) {
      on(b, "click", () => {
        const a = b.dataset.ldZoom;
        if (a === "in") zoomBy(1.25);
        else if (a === "out") zoomBy(0.8);
        else if (a === "fit") { Object.assign(cur, { x: bx, y: by, w: bw, h: bh }); applyVb(); }
        else if (a === "actual") {
          const tw = Math.min(bw, Math.max(1, st.clientWidth || bw));
          const th = tw * (bh / bw);
          Object.assign(cur, { x: bx + (bw - tw) / 2, y: by + (bh - th) / 2, w: tw, h: th });
          applyVb();
        }
      });
    }

    let drag = null;
    let noClickUntil = 0;
    on(st, "pointerdown", (e) => {
      if (e.button !== 0 || e.target?.closest?.(".ld-toolbar") || bw / cur.w <= 1.01) return;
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
        const r = svg.getBoundingClientRect();
        cur.x = drag.ox - dx * (cur.w / (r.width || 1));
        cur.y = drag.oy - dy * (cur.h / (r.height || 1));
        applyVb();
      }
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moved) noClickUntil = Date.now() + 250;
      st.classList.remove("ld-dragging");
      drag = null;
    };
    on(st, "pointerup", endDrag);
    on(st, "pointercancel", endDrag);
    if (typeof ResizeObserver === "function") new ResizeObserver(checkRead).observe(st);
    checkRead();

    const objEls = qa(svg, "[data-locus-object]");
    const hitEls = qa(svg, "[data-locus-hit]");
    const hitMap = Object.create(null);
    for (const h of hitEls) {
      const k = ga(h, "data-locus-hit");
      if (k && !hitMap[k]) hitMap[k] = h;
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
    const tipS = tip && q(tip, ".ld-tooltip-summary");
    const dr = q(blk, ".ld-drawer");
    const dEmpty = dr && q(dr, ".ld-drawer-empty");
    const dCont = dr && q(dr, ".ld-drawer-content");
    const dCrumb = dr && q(dr, ".ld-drawer-breadcrumb");
    const dT = dr && q(dr, ".ld-drawer-title");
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
      if (norm(o.kindLabel).length > 0 || norm(o.statusLabel).length > 0) return true;
      return false;
    }
    function tipSummary(o) {
      if (!o) return "";
      const es = extraSummary(o);
      if (es) return trunc(es, 140);
      const pt = htmlText(o.detailsHtml) || norm(o.details);
      if (pt && pt !== norm(o.title)) return trunc(pt, 140);
      if (norm(o.statusLabel)) return trunc(o.statusLabel.trim(), 140);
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

    const brKeys = Object.keys(brs).filter((k) => Array.isArray(brs[k]) && brs[k].length > 0);
    function syncBrs() {
      const f = new Set();
      col.forEach((pk) => { for (const d of brs[pk] || []) f.add(d); });
      for (const e of objEls) e.classList.toggle("ld-folded", f.has(ga(e, "data-locus-object")));
      for (const pk of brKeys) {
        const h = hitMap[pk];
        if (!h) continue;
        const off = col.has(pk);
        sa(h, "aria-expanded", String(!off));
        if (off) h.dataset.ldCollapsed = "true";
        else delete h.dataset.ldCollapsed;
      }
      if (brB) {
        const any = col.size > 0;
        brB.textContent = any ? t.expand : t.fold;
        sa(brB, "aria-label", any ? t.expandAria : t.foldAria);
      }
      if (dF && sel && brs[sel]?.length) dF.textContent = col.has(sel) ? t.expandBranch : t.collapseBranch;
    }

    function toggleBr(k) {
      if (!brs[k]?.length) return;
      if (col.has(k)) col.delete(k);
      else col.add(k);
      syncBrs();
    }

    if (brB && brKeys.length) {
      on(brB, "click", () => {
        if (col.size) col.clear();
        else for (const pk of brKeys) col.add(pk);
        syncBrs();
      });
    }

    function hideTitle(h) {
      const tt = q(h, "title");
      if (tt && tt.textContent) { h.dataset.ldNativeTitle = tt.textContent; tt.textContent = ""; }
    }
    function restoreTitle(h) {
      if (!h.dataset.ldNativeTitle) return;
      const tt = q(h, "title");
      if (tt) tt.textContent = h.dataset.ldNativeTitle;
      delete h.dataset.ldNativeTitle;
    }

    function showTip(k, h) {
      if (!tip || !tipT || !tipS) return;
      const o = objs[k];
      const s = tipSummary(o);
      if (!o || !s) { tip.hidden = true; return; }
      tipT.textContent = o.title || o.id || k;
      tipS.textContent = s;
      tipS.hidden = false;
      tip.hidden = false;
      const sr = st.getBoundingClientRect();
      const hr = h.getBoundingClientRect();
      const tw = tip.offsetWidth || 200;
      const th = tip.offsetHeight || 48;
      const left = hr.left - sr.left + st.scrollLeft + hr.width / 2 - tw / 2;
      let top = hr.top - sr.top - th - 8;
      if (top < 8) top = hr.bottom - sr.top + 8;
      tip.style.left = Math.round(clamp(left, 8 + st.scrollLeft, Math.max(8, st.clientWidth - tw - 8 + st.scrollLeft))) + "px";
      tip.style.top = Math.round(clamp(top, 8, Math.max(8, st.clientHeight - th - 8))) + "px";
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
      dr.hidden = false;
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
    on(blk, "keydown", (e) => {
      if (e.key === "Escape" && dr && (isSplit ? sel !== null : !dr.hidden)) { e.preventDefault(); closeDr(true); }
    });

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
      const enter = () => { hideTitle(h); hov = k; syncDim(); if (det) showTip(k, h); };
      const leave = () => { restoreTitle(h); if (hov === k) { hov = null; syncDim(); if (tip) tip.hidden = true; } };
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
