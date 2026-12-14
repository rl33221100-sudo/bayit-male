/* Findly Pro – עמוד פרויקט משותף: קישור קנייה אחד לכל הפרויקט */
(() => {
  const { links, esc, safe, host, post } = window.FS;
  const $ = s => document.querySelector(s);
  const id = window.__PROJ;
  let P = null;

  async function load() {
    try { const r = await fetch('/api/proj/' + encodeURIComponent(id)); if (!r.ok) throw 0; P = await r.json(); draw(); }
    catch (e) { $('#pv').innerHTML = '<div class="empty">הפרויקט לא נמצא. בדקו את הקישור.</div>'; }
  }
  const rooms = () => [...new Set(P.items.map(i => i.r || 'כללי'))];
  function draw() {
    document.title = P.title + ' | Findly Pro';
    $('#pT').textContent = P.title;
    $('#pM').textContent = [P.by && ('מאת ' + P.by), P.client && ('עבור ' + P.client)].filter(Boolean).join(' · ');
    const total = P.items.length, done = P.items.filter(i => i.b).length;
    $('#prog').style.width = (total ? Math.round(done / total * 100) : 0) + '%';
    $('#progT').textContent = done + ' מתוך ' + total + ' פריטים נקנו · ' + P.items.reduce((a, b) => a + (+b.k || 1), 0) + ' יחידות';
    $('#pv').innerHTML = rooms().map(r => '<section class="room"><h3>' + esc(r) + '</h3>' +
      P.items.map((it, i) => (it.r || 'כללי') !== r ? '' :
        '<div class="row' + (it.b ? ' bought' : '') + '">' +
        '<label class="chk"><input type="checkbox" data-i="' + i + '"' + (it.b ? ' checked' : '') + '><span>נקנה</span></label>' +
        '<div class="nm"><b>' + esc(it.n) + '</b><span class="qty">× ' + (+it.k || 1) + '</span>' + (it.s ? '<small>' + esc(it.s) + '</small>' : '') + '</div>' +
        '<div class="stl" data-notr>' + (safe(it.u) ? '<a class="own" href="' + esc(it.u) + '" target="_blank" rel="noopener nofollow">' + esc(host(it.u)) + '</a>' : '') +
        links(it.q || it.n, P.country || 'US').map(([n, u]) => '<a href="' + esc(u) + '" target="_blank" rel="nofollow sponsored noopener">' + esc(n) + '</a>').join('') + '</div></div>').join('') + '</section>').join('');
  }
  $('#pv').addEventListener('change', async e => {
    const c = e.target.closest('input[data-i]'); if (!c) return;
    const i = +c.dataset.i; P.items[i].b = c.checked; draw();
    try { await post('/api/proj/' + encodeURIComponent(id) + '/mark', { i, b: c.checked }); } catch (err) {}
  });
  $('#csv').addEventListener('click', () => {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['חדר', 'פריט', 'כמות', 'מפרט', 'קישור', 'נקנה']].concat(P.items.map(i => [i.r || 'כללי', i.n, i.k || 1, i.s || '', safe(i.u) || links(i.q || i.n, P.country || 'US')[0][1], i.b ? 'כן' : '']));
    const blob = new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (P.title || 'project').replace(/[^\w֐-׿ -]/g, '') + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  });
  $('#copy').addEventListener('click', () => {
    const t = P.title + '\n\n' + P.items.map(i => '• ' + i.n + ' × ' + (i.k || 1) + ' – ' + (safe(i.u) || links(i.q || i.n, P.country || 'US')[0][1])).join('\n');
    navigator.clipboard && navigator.clipboard.writeText(t).then(() => { $('#copy').textContent = 'הועתק!'; }, () => {});
  });
  $('#wa').addEventListener('click', () => { window.open('https://wa.me/?text=' + encodeURIComponent(P.title + '\n' + location.href), '_blank', 'noopener'); });
  load();
})();
