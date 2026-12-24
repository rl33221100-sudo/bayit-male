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
      s.addEventListener('change', e => { const v = e.target.value; set('bm-lang', v); const m = location.pathname.match(/^\/([a-z]{2})(\/.*)?$/); if (m && LANGS.some(l => l[0] === m[1])) location.href = (v === 'he' ? '' : '/' + v) + (m[2] || '/') + location.search; else if (window.__LANG && v !== window.__LANG) location.href = '/' + (v === 'he' ? '' : v + '/'); else location.reload(); });
    }
    const HE = L === 'he';
    if (!HE) for (const e of document.querySelectorAll('[data-logo]')) e.innerHTML = '<b>Find</b>ly';
    const C = get('bm-tr-' + L) || {};
    const HEB = /[֐-׿]/;
    const done = new WeakMap();
    const nodes = new Set(), attrs = new Set();
    const any = n => { const e = n.parentElement && n.parentElement.closest('[data-tra]'); return e && e.getAttribute('data-tra') !== L; };
    const want = (t, n) => t && t.trim() && (HE ? !!(n && any(n)) : (HEB.test(t) || (n && any(n))));
    const skip = e => !e || e.closest('script,style,textarea,[data-notr],select[data-lang]');
    function scan(r) {
      if (r.nodeType === 3) { if (!skip(r.parentElement) && want(r.nodeValue, r) && done.get(r) !== r.nodeValue) nodes.add(r); return; }
      if (r.nodeType !== 1 || skip(r)) return;
      const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) if (!skip(n.parentElement) && want(n.nodeValue, n) && done.get(n) !== n.nodeValue) nodes.add(n);
      for (const e of [r, ...r.querySelectorAll('[placeholder],[aria-label],[title],[alt]')])
        for (const a of ['placeholder', 'aria-label', 'title', 'alt']) { const v = !HE && e.getAttribute && e.getAttribute(a); if (v && HEB.test(v)) attrs.add([e, a]); }
    }
    function apply() {
      for (const n of [...nodes]) { const raw = n.nodeValue, k = raw.trim(); if (C[k] != null) { const v = raw.replace(k, C[k]); n.nodeValue = v; done.set(n, v); nodes.delete(n); } }
      for (const x of [...attrs]) { const v = x[0].getAttribute(x[1]); if (!v || !HEB.test(v)) { attrs.delete(x); continue; } if (C[v.trim()] != null) { x[0].setAttribute(x[1], C[v.trim()]); attrs.delete(x); } }
      if (HEB.test(document.title) && C[document.title.trim()]) document.title = C[document.title.trim()];
    }
    let busy = false, timer;
    async function flush() {
      apply();
      const need = [...new Set([...[...nodes].map(n => n.nodeValue.trim()), ...[...attrs].map(x => x[0].getAttribute(x[1]).trim()), ...(!HE && HEB.test(document.title) ? [document.title.trim()] : [])])].filter(k => C[k] == null).slice(0, 150);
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

/* ===== נגישות: תפריט נגישות, דלג לתוכן ומיקוד ברור – בכל עמוד ===== */
(() => {
  const R = document.documentElement;
  const KEY = 'fl-a11y';
  let st = {}; try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  const apply = () => {
    R.classList.toggle('a11y-f1', st.f === 1); R.classList.toggle('a11y-f2', st.f === 2);
    for (const k of ['hc', 'ul', 'rf', 'na']) R.classList.toggle('a11y-' + k, !!st[k]);
  };
  apply();
  const css = document.createElement('style');
  css.textContent = `
:focus-visible{outline:3px solid #febd69!important;outline-offset:2px!important}
.skipl{position:fixed;top:-60px;inset-inline-start:12px;z-index:200;background:#febd69;color:#111;font-weight:800;padding:10px 16px;border-radius:10px;text-decoration:none;transition:top .15s}.skipl:focus{top:12px}
html.a11y-f1 body{zoom:1.12}html.a11y-f2 body{zoom:1.25}
html.a11y-hc body{filter:contrast(1.35)}html.a11y-hc a{text-decoration:underline!important}
html.a11y-ul a{text-decoration:underline!important;text-underline-offset:3px}html.a11y-ul a:focus,html.a11y-ul a:hover{background:#febd69!important;color:#111!important}
html.a11y-rf body,html.a11y-rf body *:not(svg):not(path){font-family:Arial,Helvetica,sans-serif!important;letter-spacing:.02em!important;word-spacing:.08em!important}
html.a11y-na *,html.a11y-na *::before,html.a11y-na *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
#a11yB{position:fixed;bottom:18px;inset-inline-end:18px;z-index:95;width:48px;height:48px;border-radius:50%;border:2px solid #fff;background:#0a5cff;color:#fff;cursor:pointer;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.3)}#a11yB svg{width:28px;height:28px}
@media(max-width:760px){#a11yB{bottom:78px;width:42px;height:42px}}
#a11yP{position:fixed;bottom:76px;inset-inline-end:18px;z-index:96;width:min(300px,92vw);background:#fff;color:#111;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.35);padding:14px;display:none;font:15px/1.5 Arial,sans-serif}
#a11yP.on{display:block}@media(max-width:760px){#a11yP{bottom:128px}}
#a11yP h2{font-size:17px;margin:0 0 10px;color:#111}#a11yP h2::after{display:none}
#a11yP .g{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#a11yP button{font:inherit;font-size:14px;border:2px solid #d0d4dc;background:#f5f6f8;color:#111;border-radius:12px;padding:10px 8px;cursor:pointer;text-align:center}
#a11yP button[aria-pressed=true]{border-color:#0a5cff;background:#e7efff;font-weight:700}
#a11yP .ft2{display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:13px}#a11yP .ft2 a{color:#0a5cff}
`;
  document.head.appendChild(css);
  const go = () => {
    if (document.getElementById('a11yB')) return;
    // דלג לתוכן
    const tgt = document.querySelector('main') || document.getElementById('find') || document.querySelector('section');
    if (tgt) { if (!tgt.id) tgt.id = 'content'; const sk = document.createElement('a'); sk.className = 'skipl'; sk.href = '#' + tgt.id; sk.textContent = 'דלג לתוכן'; document.body.prepend(sk); if (!tgt.hasAttribute('tabindex')) tgt.setAttribute('tabindex', '-1'); }
    const b = document.createElement('button');
    b.id = 'a11yB'; b.type = 'button'; b.setAttribute('aria-label', 'תפריט נגישות'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'a11yP');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="4" r="2"/><path d="M19 8.5H5a1 1 0 0 0 0 2h4.2l-1.1 9.4a1 1 0 0 0 2 .2l.9-5.1h2l.9 5.1a1 1 0 0 0 2-.2l-1.1-9.4H19a1 1 0 0 0 0-2z"/></svg>';
    const p = document.createElement('div');
    p.id = 'a11yP'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'תפריט נגישות');
    const opts = [['f', 'הגדלת טקסט'], ['hc', 'ניגודיות גבוהה'], ['ul', 'הדגשת קישורים'], ['rf', 'גופן קריא'], ['na', 'עצירת אנימציות']];
    const draw = () => {
      p.innerHTML = '<h2>נגישות</h2><div class="g">' + opts.map(([k, t]) => '<button type="button" data-k="' + k + '" aria-pressed="' + (k === 'f' ? !!st.f : !!st[k]) + '">' + t + (k === 'f' && st.f ? ' (' + (st.f + 1) + ')' : '') + '</button>').join('') + '<button type="button" data-k="reset">איפוס</button></div><div class="ft2"><a href="/accessibility">הצהרת נגישות</a><button type="button" data-k="close" style="padding:4px 10px">סגירה</button></div>';
    };
    draw();
    p.addEventListener('click', e => {
      const x = e.target.closest('button'); if (!x) return; const k = x.dataset.k;
      if (k === 'close') { p.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); b.focus(); return; }
      if (k === 'reset') st = {}; else if (k === 'f') st.f = ((st.f || 0) + 1) % 3; else st[k] = !st[k];
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (_) {}
      apply(); draw(); const nb = p.querySelector('[data-k="' + k + '"]'); if (nb) nb.focus();
    });
    b.addEventListener('click', () => { const o = p.classList.toggle('on'); b.setAttribute('aria-expanded', String(o)); if (o) p.querySelector('button').focus(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && p.classList.contains('on')) { p.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); b.focus(); } });
    document.body.append(b, p);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* ===== הסכמה לעוגיות של רשתות השותפים (חובה לגולשים מאירופה ובריטניה) ===== */
(() => {
  const ui = force => {
    if (document.getElementById('ckB')) return;
    const d = document.createElement('div'); d.id = 'ckB'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'עוגיות');
    d.innerHTML = '<style>#ckB{position:fixed;bottom:14px;left:14px;right:14px;max-width:640px;margin:auto;z-index:97;background:#131921;color:#fff;border-radius:16px;padding:14px 16px;box-shadow:0 10px 40px rgba(0,0,0,.4);display:flex;gap:12px;align-items:center;flex-wrap:wrap;font:14px/1.5 Arial,sans-serif}#ckB p{margin:0;flex:1 1 260px}#ckB a{color:#febd69}#ckB button{font:inherit;font-weight:700;border-radius:99px;padding:8px 16px;cursor:pointer;border:1px solid #fff6;background:none;color:#fff}#ckB .y{background:#febd69;color:#111;border-color:#febd69}@media(max-width:760px){#ckB{bottom:70px}}</style><p>האתר לא משתמש בעוגיות מעקב. רשתות שותפים עשויות לשמור עוגייה כדי לייחס קנייה אלינו. <a href="/privacy">פרטים</a></p><button type="button" class="n">רק הכרחי</button><button type="button" class="y">מאשר</button>';
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const v = b.classList.contains('y') ? 'yes' : 'no'; try { localStorage.setItem('fl-consent', JSON.stringify(v)); } catch (_) {} if (v === 'yes' && window.flLoadAff) window.flLoadAff(); d.remove(); });
    document.body.appendChild(d);
  };
  window.flConsentUI = ui;
  const go = () => { let c = null; try { c = JSON.parse(localStorage.getItem('fl-consent')); } catch (e) {} if (!c && window.__EU && window.__AFF) ui(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* ===== הרשמה לניוזלטר (בפוטר של כל עמוד) + כפתור שיתוף בעמודי תוכן ===== */
(() => {
  const css = document.createElement('style');
  css.textContent = '.nlf{max-width:1100px;margin:0 auto 26px;padding:20px 22px;border-radius:18px;background:#8882;display:grid;gap:8px;color:inherit}.nlf b{font-size:19px}.nlf span,.nlf label{font-size:13px;opacity:.85}.nlf label{display:flex;gap:8px;align-items:center}.nlf label a{color:inherit;text-decoration:underline}.nlr{display:flex;gap:8px;flex-wrap:wrap}.nlr input{flex:1 1 220px;font:inherit;font-size:16px;padding:11px 14px;border-radius:99px;border:1px solid #8886;background:#fff;color:#111}.nlr button{background:#febd69;color:#111;border:0;border-radius:99px;padding:11px 22px;font:inherit;font-weight:800;cursor:pointer}.nlf output{font-weight:700}.shr2{display:inline-flex;align-items:center;gap:8px;background:#25d366;color:#fff;border:0;border-radius:99px;padding:9px 18px;font:inherit;font-weight:700;cursor:pointer;margin:4px 0 18px}';
  document.head.appendChild(css);
  const go = () => {
    for (const f of document.querySelectorAll('form[data-news]')) f.addEventListener('submit', async e => {
      e.preventDefault(); const o = f.querySelector('output');
      if (!/@/.test(f.email.value)) { o.textContent = 'בדקו את כתובת המייל.'; return; }
      if (!f.agree.checked) { o.textContent = 'צריך לסמן את ההסכמה.'; return; }
      o.textContent = 'שולח...';
      try {
        const r = await fetch('/api/sub', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: f.email.value, agree: true, news: true, lang: document.documentElement.lang || 'he' }) });
        const j = await r.json(); if (!r.ok) throw j.error;
        o.textContent = j.confirmed ? 'אתם כבר רשומים ✓' : j.sent ? 'שלחנו מייל לאישור. לחצו על הקישור שבו.' : 'נרשמתם ✓'; f.email.value = '';
      } catch (err) { o.textContent = err === 'email' ? 'בדקו את כתובת המייל.' : 'משהו השתבש. נסו שוב.'; }
    });
    // כפתור שיתוף בעמודי השוואה ומדריכים
    if (/^\/(?:[a-z]{2}\/)?(best|maamar)\//.test(location.pathname)) {
      const h = document.querySelector('main') ; if (!h || document.querySelector('.shr2')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'shr2';
      b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-3.3-.8-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.6 2.1 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.2 1.3z"/></svg>שיתוף בוואטסאפ';
      b.onclick = () => { const t = document.title.split(' | ')[0]; if (navigator.share) navigator.share({ title: t, url: location.href }).catch(() => {}); else open('https://wa.me/?text=' + encodeURIComponent(t + ' ' + location.href), '_blank', 'noopener'); };
      h.prepend(b);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* מחלקה נוכחית גלויה בפס המחלקות */
(() => { const go = () => document.querySelector('.dnav [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go(); })();

// ===== נקודות Findly: על ביקורים ופעולות באתר (בלי ערך כספי, לא על קניות בחנויות) =====
(function () {
  try {
    if (location.pathname.startsWith('/admin')) return;
    const K = 'fl-pts', T = new Date().toISOString().slice(0, 10);
    const rd = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
    const wr = o => { try { localStorage.setItem(K, JSON.stringify(o)); } catch {} };
    const he = (document.documentElement.lang || 'he').startsWith('he');
    const LV = [[0, he ? 'מתחיל' : 'Starter', '🌱'], [100, he ? 'כסף' : 'Silver', '🥈'], [300, he ? 'זהב' : 'Gold', '🥇'], [800, he ? 'יהלום' : 'Diamond', '💎']];
    const lv = p => LV.filter(l => p >= l[0]).pop();
    const nx = p => LV.find(l => l[0] > p);
    function add(n, why) {
      const o = rd(); if (o.d !== T) { o.d = T; o.v = 0; o.s = 0; }
      if (why === 'view') { if (o.v >= 20) return; o.v++; }
      if (why === 'search') { if (o.s >= 15) return; o.s++; }
      const before = lv(o.p || 0)[1]; o.p = (o.p || 0) + n; wr(o); draw(n, before !== lv(o.p)[1]);
    }
    const css = document.createElement('style');
    css.textContent = '#ptsB{position:fixed;bottom:18px;inset-inline-start:18px;z-index:94;border:2px solid #fff;background:#131921;color:#febd69;border-radius:99px;padding:8px 14px;font:700 15px system-ui;cursor:pointer;box-shadow:0 4px 14px #0004;min-height:44px}#ptsB small{color:#fff;font-weight:600;margin-inline-start:4px}#ptsP{position:fixed;bottom:72px;inset-inline-start:18px;z-index:96;background:#fff;color:#111;border-radius:16px;padding:18px;width:min(320px,calc(100vw - 36px));box-shadow:0 10px 40px #0005;font:15px/1.6 system-ui}#ptsP h3{margin:0 0 6px;font-size:19px}#ptsP ul{margin:8px 0;padding-inline-start:18px}#ptsP .bar{height:10px;background:#eee;border-radius:9px;overflow:hidden;margin:8px 0}#ptsP .bar i{display:block;height:100%;background:#febd69}#ptsP button{border:0;background:#131921;color:#fff;border-radius:10px;padding:8px 14px;cursor:pointer}.ptsT{position:fixed;bottom:74px;inset-inline-start:24px;z-index:97;background:#febd69;color:#111;font:800 16px system-ui;padding:6px 12px;border-radius:99px;animation:ptsU 1.6s forwards}@keyframes ptsU{to{transform:translateY(-30px);opacity:0}}@media(max-width:760px){#ptsB{bottom:78px}#ptsP{bottom:132px}}';
    document.head.appendChild(css);
    function draw(n, up) {
      let b = document.getElementById('ptsB');
      if (!b) { b = document.createElement('button'); b.id = 'ptsB'; b.setAttribute('aria-haspopup', 'dialog'); b.onclick = panel; document.body.appendChild(b); }
      const p = rd().p || 0, l = lv(p);
      b.innerHTML = l[2] + ' ' + p + '<small>' + (he ? 'נקודות' : 'pts') + '</small>';
      b.setAttribute('aria-label', (he ? 'הנקודות שלי: ' : 'My points: ') + p);
      if (n) { const t = document.createElement('div'); t.className = 'ptsT'; t.setAttribute('aria-live', 'polite'); t.textContent = '+' + n + (up ? (he ? ' · עלית לרמת ' : ' · Level up: ') + l[1] + ' ' + l[2] : ''); document.body.appendChild(t); setTimeout(() => t.remove(), 1700); }
    }
    function panel() {
      let d = document.getElementById('ptsP'); if (d) { d.remove(); return; }
      const p = rd().p || 0, l = lv(p), x = nx(p);
      d = document.createElement('div'); d.id = 'ptsP'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', he ? 'הנקודות שלי' : 'My points');
      d.innerHTML = '<h3>' + l[2] + ' ' + p + (he ? ' נקודות · רמת ' : ' points · ') + l[1] + '</h3>' +
        (x ? '<div class="bar"><i style="width:' + Math.round((p - l[0]) / (x[0] - l[0]) * 100) + '%"></i></div>' + (he ? 'עוד ' + (x[0] - p) + ' נקודות לרמת ' : (x[0] - p) + ' more to ') + x[1] + ' ' + x[2] : '') +
        '<ul>' + (he ? '<li>כניסה יומית: 10</li><li>כל דף שאתם קוראים: 1</li><li>חיפוש והשוואה: 3</li><li>שמירה למועדפים: 2</li><li>שיתוף עם חבר: 10</li>' : '<li>Daily visit: 10</li><li>Each page you read: 1</li><li>Search & compare: 3</li><li>Save a favorite: 2</li><li>Share with a friend: 10</li>') + '</ul>' +
        '<small style="color:#555">' + (he ? 'הנקודות הן משחק של האתר ושמורות במכשיר שלכם. אין להן ערך כספי.' : 'Points are just for fun, kept on your device, and have no cash value.') + '</small><br><button type="button">' + (he ? 'סגירה' : 'Close') + '</button>';
      d.querySelector('button').onclick = () => d.remove(); document.body.appendChild(d);
    }
    const o = rd();
    if (o.d !== T) add(10, 'day'); else draw(0);
    setTimeout(() => add(1, 'view'), 8000);
    document.addEventListener('submit', e => { if (!e.target.closest('#ptsP')) add(3, 'search'); }, true);
    document.addEventListener('click', e => {
      if (e.target.closest('.heart:not(.on)')) add(2, 'fav');
      else if (e.target.closest('.shb,[data-share],#shareB,.wa')) add(10, 'share');
    }, true);
  } catch {}
})();

// ===== ספירת אנשים אמיתיים: נספר רק מי שהדף פתוח אצלו 3 שניות ועשה משהו (גלילה, תנועה, נגיעה, הקלדה) =====
(function () {
  try {
    if (location.pathname.startsWith('/admin') || /[?&]w(=|&|$)/.test(location.search) || navigator.webdriver) return;
    let done = false, act = false, t0 = Date.now();
    const go = () => {
      if (done || !act || Date.now() - t0 < 3000 || document.visibilityState !== 'visible') return; done = true;
      const T = new Date().toISOString().slice(0, 10); let u = 0;
      try { if (localStorage.getItem('fl-hv') !== T) { localStorage.setItem('fl-hv', T); u = 1; } } catch {}
      const r = document.referrer || ''; let s = 'direct';
      if (r && !r.includes(location.host)) s = /google\./.test(r) ? 'google' : /bing\.|duckduckgo|yahoo\./.test(r) ? 'bing' : /facebook|instagram|t\.co|twitter|x\.com|whatsapp|tiktok|linkedin|reddit|pinterest|youtube/.test(r) ? 'social' : /chatgpt|openai|claude|perplexity|gemini|copilot/.test(r) ? 'ai' : 'other';
      try { navigator.sendBeacon('/api/hv', JSON.stringify({ u, s })); } catch {}
    };
    ['scroll', 'pointermove', 'touchstart', 'keydown', 'click'].forEach(e => addEventListener(e, () => { act = true; setTimeout(go, 3100); go(); }, { passive: true, once: false }));
  } catch {}
})();
