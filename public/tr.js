/* מצב לילה: נטען מוקדם בכל עמוד, וכפתור החלפה בעמודים הפנימיים */
(() => {
  let t = null; try { t = JSON.parse(localStorage.getItem('fl-theme')); } catch (e) {}
  const R = document.documentElement; if (t === 'dark' || t === 'light') R.dataset.theme = t;
  const st = document.createElement('style'); st.textContent = ':root[data-theme=dark]{color-scheme:dark}:root[data-theme=light]{color-scheme:light}.thb2{flex:none;width:36px;height:36px;border-radius:50%;border:1px solid #ffffff44;background:none;color:#fff;cursor:pointer;display:grid;place-items:center;padding:0}.thb2 svg{width:18px;height:18px}';
  document.head.appendChild(st);
  const dark = () => R.dataset.theme ? R.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const ic = d => d ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const go = () => {
    if (document.getElementById('thB')) return;
    const sel = document.querySelector('header select[data-lang]'); if (!sel) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'thb2'; b.setAttribute('aria-label', 'מצב לילה'); b.innerHTML = ic(dark());
    b.onclick = () => { const n = dark() ? 'light' : 'dark'; R.dataset.theme = n; try { localStorage.setItem('fl-theme', JSON.stringify(n)); } catch (e) {} b.innerHTML = ic(dark()); };
    sel.after(b);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
/* Findly / בית מלא – שכבת תרגום אוטומטית לכל השפות.
   הטקסט באתר כתוב בעברית. בכל שפה אחרת, כל מחרוזת מתורגמת פעם אחת ע"י Claude,
   נשמרת בשרת ובדפדפן, ומוחלפת במקום. תוכן שהסוכן מוסיף מתורגם לבד. */
(() => {
  const LANGS = [['en','English'],['he','עברית'],['es','Español'],['fr','Français'],['de','Deutsch'],['it','Italiano'],['pt','Português'],['ru','Русский'],['ar','العربية'],['tr','Türkçe'],['nl','Nederlands'],['pl','Polski'],['uk','Українська'],['hi','हिन्दी'],['ja','日本語'],['ko','한국어'],['zh','中文']];
  const RTL = ['he', 'ar'];
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { try { localStorage.removeItem(k); } catch (_) {} } };
  const nav = (navigator.language || 'en').toLowerCase();
  const geo = window.__GEO || '';
  const qs = new URLSearchParams(location.search).get('lang');
  if (qs) set('bm-lang', qs);
  let L = window.__LANG || qs || get('bm-lang');
  if (!LANGS.some(l => l[0] === L)) L = (geo === 'IL' || (!geo && nav.startsWith('he'))) ? 'he' : ((LANGS.find(l => nav.startsWith(l[0])) || ['en'])[0]);
  window.LANG = L;
  window.LANGS = LANGS;
  const root = document.documentElement;
  if (L !== 'he') { root.lang = L; root.dir = RTL.includes(L) ? 'rtl' : 'ltr'; root.classList.add('trw'); setTimeout(() => root.classList.remove('trw'), 2500); }

  const ready = () => {
    for (const s of document.querySelectorAll('select[data-lang]')) {
      s.innerHTML = LANGS.map(l => '<option value="' + l[0] + '"' + (l[0] === L ? ' selected' : '') + '>' + l[1] + '</option>').join('');
      s.addEventListener('change', e => { set('bm-lang', e.target.value); location.reload(); });
    }
    if (L === 'he') return;
    for (const e of document.querySelectorAll('[data-logo]')) e.innerHTML = '<b>Find</b>ly';
    const C = get('bm-tr-' + L) || {};
    const HEB = /[֐-׿]/;
    const done = new WeakMap();
    const nodes = new Set(), attrs = new Set();
    const any = n => { const e = n.parentElement && n.parentElement.closest('[data-tra]'); return e && e.getAttribute('data-tra') !== L; };
    const want = (t, n) => t && t.trim() && (HEB.test(t) || (n && any(n)));
    const skip = e => !e || e.closest('script,style,textarea,[data-notr],select[data-lang]');
    function scan(r) {
      if (r.nodeType === 3) { if (!skip(r.parentElement) && want(r.nodeValue, r) && done.get(r) !== r.nodeValue) nodes.add(r); return; }
      if (r.nodeType !== 1 || skip(r)) return;
      const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) if (!skip(n.parentElement) && want(n.nodeValue, n) && done.get(n) !== n.nodeValue) nodes.add(n);
      for (const e of [r, ...r.querySelectorAll('[placeholder],[aria-label],[title],[alt]')])
        for (const a of ['placeholder', 'aria-label', 'title', 'alt']) { const v = e.getAttribute && e.getAttribute(a); if (v && HEB.test(v)) attrs.add([e, a]); }
    }
    function apply() {
      for (const n of [...nodes]) { const raw = n.nodeValue, k = raw.trim(); if (C[k] != null) { const v = raw.replace(k, C[k]); n.nodeValue = v; done.set(n, v); nodes.delete(n); } }
      for (const x of [...attrs]) { const v = x[0].getAttribute(x[1]); if (!v || !HEB.test(v)) { attrs.delete(x); continue; } if (C[v.trim()] != null) { x[0].setAttribute(x[1], C[v.trim()]); attrs.delete(x); } }
      if (HEB.test(document.title) && C[document.title.trim()]) document.title = C[document.title.trim()];
    }
    let busy = false, timer;
    async function flush() {
      apply();
      const need = [...new Set([...[...nodes].map(n => n.nodeValue.trim()), ...[...attrs].map(x => x[0].getAttribute(x[1]).trim()), ...(HEB.test(document.title) ? [document.title.trim()] : [])])].filter(k => C[k] == null).slice(0, 150);
      if (!need.length || busy) { root.classList.remove('trw'); return; }
      busy = true;
      try {
        const r = await fetch('/api/tr', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: L, items: need }) });
        if (r.ok) { const j = await r.json(); Object.assign(C, j.map || {}); if (JSON.stringify(C).length > 600000) for (const k of Object.keys(C).slice(0, 400)) delete C[k]; set('bm-tr-' + L, C); }
        else need.forEach(k => { C[k] = C[k] ?? k; });
      } catch (e) { need.forEach(k => { C[k] = C[k] ?? k; }); }
      busy = false; apply(); root.classList.remove('trw');
      if (nodes.size || attrs.size) schedule();
    }
    const schedule = () => { clearTimeout(timer); timer = setTimeout(flush, 120); };
    scan(document.body); schedule();
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') { if (done.get(m.target) !== m.target.nodeValue) scan(m.target); } else m.addedNodes.forEach(scan); } schedule(); })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  // מדידת קליקים לחנויות: רק שם האתר, בלי מידע אישי
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="http"]'); if (!a) return;
    try { const u = new URL(a.href); if (u.hostname === location.hostname) return;
      navigator.sendBeacon && navigator.sendBeacon('/api/click', JSON.stringify({ d: u.hostname, s: u.searchParams.get('q') || '' })); } catch (_) {}
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
