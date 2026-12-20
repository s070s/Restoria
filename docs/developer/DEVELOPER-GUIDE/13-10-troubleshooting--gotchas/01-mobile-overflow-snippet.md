# Mobile overflow snippet

Paste it into the browser console (or the Browser pane's `javascript_tool`) of the running
site in a phone-size emulation; its header comment lists the calls. `__mo.sweep` opens each
route in a hidden same-origin iframe of exactly the viewport width, and `true` injects the
fork's worst-case strings first (the 13-letter word, the longest service name, the worst
review caption). How to read a `FAIL` line: `poking` = elements that make the page scroll
sideways (`columns` shows a grid's computed track: a single px value wider than the parent is
an implicit auto column); `clipped` = elements cut off by an `overflow-hidden` ancestor,
invisible to `scrollWidth`; `spill` = a box whose content is wider than the box (a heading
word, a caption row); `header` must equal the viewport (`cw`), and a wider one is a
consequence of a `poking` element, never a cause. `fontsLoaded: 0` means the heading font
fell back, so the widths are not comparable.

```js
// snippet M - phone-width overflow: measure this page, optionally after the fork-string stress, or sweep routes.
// Paste into javascript_tool (it re-defines window.__mo every time). Then, in the same call or the next one:
//   __mo.measure(window)                                    this page as it is (top level: real viewport, real header)
//   (__mo.stress(document), __mo.measure(window))           this page with the fork strings injected
//   await __mo.sweep(['/el', '/el/contact'], 360, true)     other routes in hidden same-origin iframes (true = stress)
//   __mo.brief({ top: __mo.measure(window), ...await __mo.sweep(ROUTES, 360, false) })    one line per page
window.__mo = (() => {
  const FORK = {
    word: 'Επικοινωνήστε', // 13 letters: 373.9 px at 51 px, 280.5 px at 38.25 px (Manrope 700, measured on the live fork)
    service: 'Ηλεκτρονική συνταγογράφηση', // the fork's longest service name
    specialty: 'Ουρολόγος - Ανδρολόγος, MSc, MD, PhDc',
    authors: ['Βασίλειος', 'GEORGIOS', 'Alexandros P.'],
    date: '18/07/2026', // 10 characters, no break opportunity
    source: '· DoctorAnytime',
  };
  const stress = (doc) => {
    const all = (s) => [...doc.querySelectorAll(s)];
    const n = { headings: 0, h3: 0, captions: 0, specialty: 0 };
    all('main h1, main h2').forEach((h) => { if (!h.children.length) { h.textContent = FORK.word; n.headings++; } });
    all('main h3').forEach((h) => { if (!h.children.length) { h.textContent = FORK.service; n.h3++; } });
    all('main figure figcaption').forEach((c, i) => {
      const [a, m] = c.children;
      if (a) a.textContent = FORK.authors[i % FORK.authors.length];
      if (!m) return;
      const t = m.firstChild && m.firstChild.nodeType === 3 ? m.firstChild : m.insertBefore(doc.createTextNode(''), m.firstChild);
      t.textContent = FORK.date;
      const link = m.querySelector('a, span');
      if (link) link.textContent = FORK.source;
      n.captions++;
    });
    const p = doc.querySelector('main h1') && doc.querySelector('main h1').nextElementSibling;
    if (p && p.tagName === 'P') { p.textContent = FORK.specialty; n.specialty++; }
    return n;
  };
  const measure = (win) => {
    const doc = win.document, de = doc.documentElement, R = (e) => e.getBoundingClientRect(), S = (e) => win.getComputedStyle(e);
    const iw = win.innerWidth, cw = de.clientWidth, sw = de.scrollWidth;
    const cls = (e) => (typeof e.className === 'string' ? e.className : '').trim().split(/\s+/).slice(0, 6).join(' ');
    const nm = (e) => (e.tagName.toLowerCase() + (cls(e) ? '.' + cls(e).replace(/\s+/g, '.') : '')).slice(0, 90);
    const txt = (e) => e.textContent.trim().slice(0, 28);
    const clips = (p) => /hidden|clip|auto|scroll/.test(S(p).overflowX);
    const up = (e, f) => { for (let p = e.parentElement; p && p !== de; p = p.parentElement) if (f(p)) return p; return null; };
    const sized = (e) => { for (let p = e; p && p !== de; p = p.parentElement) { const s = S(p); if ((s.minWidth !== 'auto' && s.minWidth !== '0px') || /(^|\s)(min-w|w|size|basis)-(?!full\b|auto\b|screen\b|fit\b|min\b|max\b)\S+/.test(cls(p))) return nm(p) + ' [width ' + s.width + ', min-width ' + s.minWidth + ']'; } return null; };
    const els = [...doc.body.querySelectorAll('*')].filter((e) => { const s = S(e); const r = R(e); return s.position !== 'fixed' && s.display !== 'none' && s.visibility !== 'hidden' && (r.width > 1.5 || r.height > 1.5) && !up(e, (p) => S(p).position === 'fixed'); });
    // (1) makes the page scroll sideways: sticks out past the viewport and no ancestor clips it inside the viewport
    const poke = els.filter((e) => R(e).right > cw + 0.5 && !up(e, (p) => clips(p) && R(p).right <= cw + 0.5));
    const pokeSet = new Set(poke);
    const poking = poke.filter((e) => !pokeSet.has(e.parentElement)).slice(0, 5).map((e) => {
      const p = e.parentElement, ps = S(p);
      return { el: nm(e), text: txt(e), right: +R(e).right.toFixed(1), width: +R(e).width.toFixed(1), parent: nm(p), parentWidth: +R(p).width.toFixed(1), parentColumns: ps.display.includes('grid') ? ps.gridTemplateColumns : null, fixedOrMinWidthAncestor: sized(e) };
    });
    // (2) is cut off: sticks out past an ancestor that clips it (an overflow-hidden section) - invisible to scrollWidth
    const clipped = els.filter((e) => S(e).position !== 'absolute').map((e) => [e, up(e, clips)]).filter(([e, c]) => c && R(e).right > R(c).right + 0.5)
      .filter(([e], _, a) => !a.some(([o]) => o === e.parentElement)).slice(0, 5)
      .map(([e, c]) => ({ el: nm(e), text: txt(e), right: +R(e).right.toFixed(1), clippedBy: nm(c), clipperRight: +R(c).right.toFixed(1) }));
    // (3) text or children wider than their own box (bleeds into a card's padding, or is about to widen its parent)
    const isSpill = (e) => S(e).overflowX === 'visible' && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 0.5 && !/^(INPUT|SELECT|TEXTAREA|svg|IMG|IFRAME|VIDEO|CANVAS)$/i.test(e.tagName) && !up(e, (p) => /auto|scroll/.test(S(p).overflowX));
    const spillSet = new Set(els.filter(isSpill));
    const spill = [...spillSet].filter((e) => ![...e.children].some((c) => spillSet.has(c))).slice(0, 5).map((e) => ({ el: nm(e), text: txt(e), boxWidth: e.clientWidth, contentWidth: e.scrollWidth, fontSize: S(e).fontSize }));
    const hd = doc.querySelector('header');
    const overflowX = sw > cw + 0.5 || (cw < 768 && iw !== cw); // phone pass: scrollWidth === clientWidth === innerWidth (a wider window may have a classic scrollbar, iw - cw)
    const styled = [...doc.styleSheets].some((s) => { try { return s.cssRules.length > 50; } catch (e) { return false; } });
    return {
      page: win.location.pathname, iw, cw, sw, overflowX,
      headerWidth: hd ? +R(hd).width.toFixed(2) : null, headerEqualsClientWidth: hd ? Math.abs(R(hd).width - cw) < 0.5 : null,
      poking, clipped, spill, styled,
      fontsLoaded: [...doc.fonts].filter((f) => f.status === 'loaded').length, // 0 = the fallback font: widths are not comparable
      pass: styled && !overflowX && !poking.length && !clipped.length && !spill.length && !!doc.querySelector('main') && (!hd || Math.abs(R(hd).width - cw) < 0.5),
    };
  };
  const open = async (route, width, viaSrc) => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:absolute;left:0;top:0;height:900px;border:0;visibility:hidden;width:' + width + 'px';
    if (viaSrc) f.src = route; // a real navigation: scripts run and the page hydrates (next dev sends no X-Frame-Options)
    else { f.setAttribute('sandbox', 'allow-same-origin'); f.srcdoc = await fetch(route).then((x) => x.text()); } // no scripts: nothing rewrites what we measure
    document.body.appendChild(f);
    await new Promise((res) => f.addEventListener('load', res, { once: true }));
    await f.contentDocument.fonts.ready;
    await new Promise((res) => setTimeout(res, viaSrc ? 1500 : 300));
    return f;
  };
  const sweep = async (routes, width, withStress) => {
    const out = {};
    for (const r of routes) {
      try {
        let f = await open(r, width, false), m = measure(f.contentWindow);
        if (!m.styled) { f.remove(); f = await open(r, width, true); m = measure(f.contentWindow); } // the CSS was not linked in the HTML: use a real navigation
        const stressed = withStress ? stress(f.contentDocument) : null;
        if (withStress) m = measure(f.contentWindow);
        out[r] = m.pass ? { pass: true, sw: m.sw, stressed } : { ...m, stressed };
        f.remove();
      } catch (e) { out[r] = { pass: false, error: String(e) }; }
    }
    return out;
  };
  const brief = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.pass ? 'PASS' : v.error ? 'ERROR ' + v.error : 'FAIL sw ' + v.sw + '/' + v.cw + ', header ' + v.headerWidth + '; poking ' + v.poking.map((p) => p.el.slice(0, 18) + '@' + p.right + (p.parentColumns ? ' columns ' + p.parentColumns : '')).join(', ') + '; clipped ' + v.clipped.map((c) => c.el.slice(0, 18) + '@' + c.right + '>' + c.clipperRight).join(', ') + '; spill ' + v.spill.map((x) => x.el.slice(0, 24) + ' ' + x.boxWidth + '->' + x.contentWidth).join(' | ')])); // one line per page
  return { FORK, stress, measure, sweep, brief };
})();
'snippet M loaded'
```
