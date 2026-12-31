/* Everything that moves on the page except the lens. No library. The page reads the same with this file missing. */
(() => {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const still = matchMedia("(prefers-reduced-motion: reduce)"), pointer = matchMedia("(hover: hover) and (pointer: fine)");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const on = (m, fn) => (m.addEventListener ? m.addEventListener("change", fn) : m.addListener(fn));

  /* ------------------------------------------------ the bar on top takes the colour of the section under it */
  const nav = $("#nav"), dark = $$(".room, .night"), links = $$(".nav-links a"), targets = links.map((a) => $(a.getAttribute("href")));
  function paintNav() {
    const y = nav.offsetHeight * 0.5; let onDark = false;
    for (const s of dark) { const r = s.getBoundingClientRect(); if (r.top <= y && r.bottom > y) { onDark = true; break; } }
    nav.classList.toggle("is-paper", !onDark); nav.classList.toggle("is-deep", onDark && scrollY > 24);
    let here = -1;
    targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= innerHeight * 0.45) here = i; });
    links.forEach((a, i) => (i === here ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  }

  /* ------------------------------------------------ the time where Vaibhav is */
  try {
    const f = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }), clock = $("#clock");
    const tell = () => { clock.textContent = f.format(new Date()); };
    tell(); setInterval(tell, 15000); $("#clock-line").hidden = false;
  } catch (e) { /* no time zone data: the line stays hidden */ }

  /* ------------------------------------------------ five to start with: pinned, and carried sideways by scrolling */
  const scene = $("#scene"), track = $("#track"), fill = $("#scene-fill"), nowEl = $("#scene-now");
  const roomy = matchMedia("(min-width: 1001px) and (min-height: 540px)");
  const panels = $$(".panel:not(.panel-more)", track);
  let pinned = false, reach = 0, want = 0, have = 0;
  function setScene() {
    pinned = roomy.matches && !still.matches;
    scene.classList.toggle("is-pinned", pinned); track.style.transform = "";
    reach = pinned ? Math.max(0, track.scrollWidth - document.documentElement.clientWidth) : 0;
    have = want = sceneAt() * reach; moveScene();
  }
  function sceneAt() { const r = scene.getBoundingClientRect(), span = r.height - innerHeight; return span > 0 ? clamp(-r.top / span, 0, 1) : 0; }
  function moveScene() {
    if (!pinned) return;
    track.style.transform = "translate3d(" + (-have).toFixed(1) + "px,0,0)";
    const p = reach ? have / reach : 0; fill.style.transform = "scaleX(" + p.toFixed(4) + ")";
    const mid = innerWidth / 2; let best = 0, gap = Infinity;
    panels.forEach((el, i) => { const r = el.getBoundingClientRect(), g = Math.abs(r.left + r.width / 2 - mid); if (g < gap) { gap = g; best = i; } });
    nowEl.textContent = String(best + 1);
  }
  /* a link inside the pinned row has no place to scroll to by itself: bring its panel to the middle when it takes focus */
  track.addEventListener("focusin", (e) => {
    if (!pinned) return;
    const el = e.target.closest(".panel"); if (!el) return;
    const span = scene.offsetHeight - innerHeight, x = clamp(el.offsetLeft - (document.documentElement.clientWidth - el.offsetWidth) / 2, 0, reach);
    const top = scene.getBoundingClientRect().top + scrollY + span * (reach ? x / reach : 0);
    $(".sticky", scene).scrollLeft = 0; track.scrollLeft = 0;
    if (Math.abs(top - scrollY) > 4) { scrollTo({ top: top, behavior: "instant" }); want = have = x; moveScene(); }
  });

  /* ------------------------------------------------ the three flows light up as they come into view */
  const flows = $$("[data-flow]").map((el) => ({ el: el, steps: $$("li", el) }));
  function paintFlows() {
    for (const f of flows) {
      const r = f.el.getBoundingClientRect(), p = still.matches ? 1 : clamp((innerHeight * 0.86 - r.top) / (innerHeight * 0.5), 0, 1);
      f.el.style.setProperty("--p", p.toFixed(3));
      f.steps.forEach((li, i) => li.classList.toggle("is-on", p >= i / (f.steps.length - 1) - 0.02));
    }
  }

  /* ------------------------------------------------ the last sentence opens out as it arrives (the typeface has a width axis) */
  const wide = $$("[data-stretch]");
  let linesAt = 0;
  function setLines(force) {      // the lines are fixed as they are when the letters are fully open: no word changes its line while they widen, and nothing below moves
    const w = document.documentElement.clientWidth; if (!force && w === linesAt) return; linesAt = w;
    for (const el of wide) {
      const words = (el.dataset.words || (el.dataset.words = el.textContent.trim().replace(/\s+/g, " "))).split(" ");
      el.style.setProperty("--open", "1"); el.textContent = "";
      const spans = words.map((t, i) => { const s = document.createElement("span"); s.textContent = t; if (i) el.append(" "); el.append(s); return s; });
      const lines = []; let top = null;
      for (const s of spans) { const t = s.getBoundingClientRect().top; if (top === null || Math.abs(t - top) > 3) { lines.push([]); top = t; } lines[lines.length - 1].push(s.textContent); }
      el.textContent = "";
      lines.forEach((l, i) => { const s = document.createElement("span"); s.className = "ln"; s.textContent = l.join(" "); if (i) el.append(" "); el.append(s); });
    }
  }
  function paintStretch() {
    for (const el of wide) {
      const r = el.getBoundingClientRect(), p = still.matches ? 1 : clamp((innerHeight - r.top) / (innerHeight * 0.75), 0, 1);
      el.style.setProperty("--open", (1 - Math.pow(1 - p, 3)).toFixed(3));
    }
  }

  /* ------------------------------------------------ one loop for everything that follows the scroll */
  let frame = 0;
  function step() {
    frame = 0;
    if (pinned) { have += (want - have) * 0.14; if (Math.abs(want - have) < 0.3) have = want; moveScene(); if (have !== want) kick(); }
    movePeek();
  }
  function kick() { if (!frame) frame = requestAnimationFrame(step); }
  function onScroll() { paintNav(); paintFlows(); paintStretch(); if (pinned) { want = sceneAt() * reach; kick(); } }
  addEventListener("scroll", onScroll, { passive: true });
  let later = 0;
  addEventListener("resize", () => { clearTimeout(later); later = setTimeout(() => { setScene(); setLines(); onScroll(); }, 140); });
  on(roomy, setScene); on(still, () => { setScene(); paintFlows(); paintStretch(); });

  /* ------------------------------------------------ all demos: show by kind, and a picture that follows the pointer */
  const rows = $$(".row"), chips = $$(".chip"), peek = $("#peek"), shot = $("img", peek), list = $("#rows");
  rows.forEach((r, i) => { r.style.viewTransitionName = "row-" + i; });
  function show(group) {
    rows.forEach((r) => { r.hidden = group !== "all" && r.dataset.groups.split(" ").indexOf(group) < 0; });
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.group === group)));
  }
  chips.forEach((c) => c.addEventListener("click", () => {
    const go = () => show(c.dataset.group);
    if (document.startViewTransition && !still.matches) document.startViewTransition(go); else go();
  }));

  let px = 0, py = 0, gx = 0, gy = 0, peeking = false;
  function movePeek() {
    if (!peeking) return;
    px += (gx - px) * 0.2; py += (gy - py) * 0.2;
    const w = peek.offsetWidth, h = peek.offsetHeight;
    const below = py + 26 + h <= innerHeight - 12;                                         // under the pointer, so the line being read stays readable; above it when there is no room
    const x = clamp(px + 24, 12, innerWidth - w - 12), y = clamp(below ? py + 26 : py - h - 26, 12, innerHeight - h - 12);
    peek.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
    if (Math.abs(gx - px) + Math.abs(gy - py) > 0.5) kick();
  }
  function openPeek(row, x, y, jump) {
    if (!pointer.matches) return;
    const src = row.dataset.shot; if (shot.getAttribute("src") !== src) shot.src = src;
    gx = x; gy = y; if (!peeking || jump) { px = gx; py = gy; }
    peeking = true; peek.classList.add("is-on"); kick();
  }
  function closePeek() { peeking = false; peek.classList.remove("is-on"); }
  list.addEventListener("pointermove", (e) => { const row = e.target.closest(".row"); if (row && e.pointerType !== "touch") openPeek(row, e.clientX, e.clientY, false); else closePeek(); });
  list.addEventListener("pointerleave", closePeek);
  list.addEventListener("focusin", (e) => { const row = e.target.closest(".row"); if (!row || !e.target.matches(":focus-visible")) return; const r = row.getBoundingClientRect(); openPeek(row, r.right - peek.offsetWidth - 60, r.top + r.height / 2, true); });
  list.addEventListener("focusout", closePeek);
  addEventListener("scroll", () => { if (peeking && !list.matches(":hover")) closePeek(); }, { passive: true });

  /* ------------------------------------------------ find: every section and every demo, from the keyboard */
  const box = $("#palette"), ask = $("#palette-q"), found = $("#palette-list"), find = $("#find");
  if (box && typeof box.showModal === "function") {
    const items = $$("a", found); let active = 0;
    const visible = () => items.filter((a) => !a.parentNode.hidden);
    const mark = () => { const v = visible(); items.forEach((a) => a.classList.remove("is-active")); if (v.length) { active = clamp(active, 0, v.length - 1); v[active].classList.add("is-active"); v[active].scrollIntoView({ block: "nearest" }); } };
    const sift = () => {
      const words = ask.value.toLowerCase().split(/\s+/).filter(Boolean);
      items.forEach((a) => { const hay = (a.textContent + " " + a.dataset.kind).toLowerCase(); a.parentNode.hidden = !words.every((w) => hay.indexOf(w) >= 0); });
      let none = $(".palette-none", box);
      if (!visible().length) { if (!none) { none = document.createElement("p"); none.className = "palette-none"; found.after(none); } none.textContent = "Nothing here is called \u201C" + ask.value + "\u201D. Try a shorter word."; } else if (none) none.remove();
      active = 0; mark();
    };
    const open = () => { if (box.open) return; ask.value = ""; box.showModal(); sift(); ask.focus(); };
    find.hidden = false; find.addEventListener("click", open);
    ask.addEventListener("input", sift);
    box.addEventListener("keydown", (e) => {
      const v = visible();
      if (e.key === "ArrowDown") { e.preventDefault(); active = (active + 1) % Math.max(1, v.length); mark(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = (active - 1 + v.length) % Math.max(1, v.length); mark(); }
      else if (e.key === "Enter") { e.preventDefault(); if (v[active]) v[active].click(); }
    });
    found.addEventListener("click", (e) => { if (e.target.closest("a")) box.close(); });
    box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
    addEventListener("keydown", (e) => {
      const typing = /^(input|textarea|select)$/i.test((e.target.tagName || "")) || e.target.isContentEditable;
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey)) { e.preventDefault(); open(); }
    });
  }

  /* ------------------------------------------------ how this very page did on the visitor's device */
  addEventListener("load", () => setTimeout(() => {
    try {
      const n = performance.getEntriesByType("navigation")[0], out = $("#vitals"); if (!n || !out) return;
      const ms = Math.round(n.domContentLoadedEventEnd); if (!(ms > 0)) return;
      const bytes = (n.transferSize || 0) + performance.getEntriesByType("resource").reduce((s, r) => s + (r.transferSize || 0), 0);
      out.textContent = "On your device this page was ready in " + (ms / 1000).toFixed(ms < 995 ? 2 : 1) + " s" + (bytes > 60000 ? ", and the first screen weighed " + Math.round(bytes / 1024) + " KB." : ".");
      out.hidden = false;
    } catch (e) { /* the browser does not say: the line stays hidden */ }
  }, 0));

  setScene(); setLines(); paintNav(); paintFlows(); paintStretch();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { setScene(); setLines(true); onScroll(); });
})();
