/* Findly Pro – בונה פרויקטים למעצבים, אדריכלים וקבלנים */
(() => {
  const { esc, safe, host, post, store, COUNTRIES } = window.FS;
  const $ = s => document.querySelector(s);
  const AI_ON = /^https?:$/.test(location.protocol) && !/claude|anthropic|usercontent/.test(location.hostname);
  let items = [];           // {r, n, k, s, q, u}
  let editId = null, editKey = null;

  $('#pCountry').innerHTML = COUNTRIES.map(([c, n]) => '<option value="' + c + '">' + esc(n) + '</option>').join('');
  const geo = window.__GEO || '';
  if (COUNTRIES.some(c => c[0] === geo)) $('#pCountry').value = geo;

  const rooms = () => [...new Set(items.map(i => i.r || 'כללי'))];
  function draw() {
    $('#rlist').innerHTML = rooms().map(r => '<option value="' + esc(r) + '">').join('');
    const box = $('#items');
    if (!items.length) { box.innerHTML = '<div class="empty">עדיין אין פריטים. תארו את הפרויקט, או הוסיפו פריט ידנית.</div>'; $('#count').textContent = ''; return; }
    box.innerHTML = rooms().map(r => '<section class="room"><h3>' + esc(r) + ' <small>' + items.filter(i => (i.r || 'כללי') === r).length + ' פריטים</small></h3>' +
      items.map((it, i) => (it.r || 'כללי') !== r ? '' :
        '<div class="it" data-i="' + i + '">' +
        '<input class="k" type="number" min="1" max="9999" value="' + (it.k || 1) + '" aria-label="כמות">' +
        '<div class="tx"><input class="n" value="' + esc(it.n) + '" aria-label="שם הפריט" maxlength="120"><input class="s" value="' + esc(it.s || '') + '" placeholder="מפרט: מידה, חומר, צבע" aria-label="מפרט" maxlength="200">' +
        (it.u ? '<a href="' + esc(it.u) + '" target="_blank" rel="noopener nofollow" class="lk" data-notr>' + esc(host(it.u)) + '</a>' : '') + '</div>' +
        '<button class="x" type="button" aria-label="הסרה">×</button></div>').join('') + '</section>').join('');
    $('#count').textContent = items.length + ' פריטים · ' + items.reduce((a, b) => a + (+b.k || 1), 0) + ' יחידות';
  }
  $('#items').addEventListener('input', e => {
    const row = e.target.closest('.it'); if (!row) return; const it = items[+row.dataset.i];
    if (e.target.classList.contains('k')) it.k = Math.max(1, Math.min(9999, parseInt(e.target.value) || 1));
    if (e.target.classList.contains('n')) it.n = e.target.value;
    if (e.target.classList.contains('s')) it.s = e.target.value;
    $('#count').textContent = items.length + ' פריטים · ' + items.reduce((a, b) => a + (+b.k || 1), 0) + ' יחידות';
  });
  $('#items').addEventListener('click', e => { const b = e.target.closest('.x'); if (!b) return; items.splice(+b.closest('.it').dataset.i, 1); draw(); });

  // ===== AI: תיאור פרויקט -> רשימה לפי חדרים =====
  $('#aiForm').addEventListener('submit', async e => {
    e.preventDefault();
    const brief = $('#brief').value.trim(); if (!brief) return;
    const o = $('#aiOut');
    if (!AI_ON) { o.textContent = 'בניית רשימה אוטומטית עובדת באתר החי. כאן אפשר להוסיף פריטים ידנית.'; return; }
    o.innerHTML = '<span class="ld"><i></i>Findly בונה רשימת רכש לפי חדרים...</span>';
    try {
      const j = await post('/api/pro/ai', { brief, country: $('#pCountry').value });
      let n = 0;
      for (const room of j.rooms || []) for (const x of room.items || []) { items.push({ r: room.room || 'כללי', n: x.n, k: x.k || 1, s: x.s || '', q: x.q || x.n, u: '' }); n++; }
      if (j.title && !$('#pTitle').value) $('#pTitle').value = j.title;
      o.textContent = n ? 'נוספו ' + n + ' פריטים. אפשר לערוך כמויות, למחוק ולהוסיף.' : 'לא הצלחתי לבנות רשימה. נסו לפרט יותר.';
      draw();
    } catch (err) { o.textContent = 'משהו השתבש. נסו שוב בעוד רגע.'; }
  });

  // ===== הוספה ידנית, כולל קישור מכל חנות בעולם =====
  $('#addForm').addEventListener('submit', e => {
    e.preventDefault();
    const n = $('#aN').value.trim(), u = safe($('#aU').value.trim());
    if (!n && !u) return;
    items.push({ r: $('#aR').value.trim() || 'כללי', n: n || host(u), k: Math.max(1, parseInt($('#aK').value) || 1), s: $('#aS').value.trim(), q: n || host(u), u });
    ['#aN', '#aU', '#aS'].forEach(s => $(s).value = ''); $('#aK').value = 1;
    draw(); $('#aN').focus();
  });

  // ===== שמירה ושיתוף =====
  $('#save').addEventListener('click', async () => {
    const o = $('#saveOut');
    if (!items.length) { o.textContent = 'הוסיפו לפחות פריט אחד.'; return; }
    if (!AI_ON) { o.textContent = 'שמירה ושיתוף של פרויקט עובדים באתר החי.'; return; }
    const proj = { title: $('#pTitle').value.trim() || 'פרויקט חדש', by: $('#pBy').value.trim(), client: $('#pClient').value.trim(), country: $('#pCountry').value, items };
    o.innerHTML = '<span class="ld"><i></i>שומר...</span>';
    try {
      let id = editId;
      if (editId) await post('/api/proj/' + editId + '/update', { key: editKey, proj });
      else { const j = await post('/api/proj/create', { proj }); id = j.id; const mine = store.get('fp-mine', []); mine.unshift({ id, key: j.key, title: proj.title }); store.set('fp-mine', mine.slice(0, 50)); editId = id; editKey = j.key; }
      const link = location.origin + '/p/' + id;
      o.innerHTML = '<div class="done"><b>הפרויקט מוכן! קישור קנייה אחד לכל הפרויקט:</b><div class="lnk" data-notr dir="ltr">' + esc(link) + '</div>' +
        '<div class="sh"><a class="wa" href="https://wa.me/?text=' + encodeURIComponent(proj.title + '\n' + link) + '" target="_blank" rel="noopener">שליחה בוואטסאפ</a><button type="button" id="cp">העתקת קישור</button><a class="op" href="/p/' + esc(id) + '">לצפייה בפרויקט</a></div></div>';
      $('#cp').onclick = () => navigator.clipboard && navigator.clipboard.writeText(link).then(() => { $('#cp').textContent = 'הועתק!'; }, () => {});
      mineList();
    } catch (err) { o.textContent = 'השמירה נכשלה. נסו שוב.'; }
  });

  // ===== הפרויקטים שלי (נשמרים בדפדפן) =====
  function mineList() {
    const m = store.get('fp-mine', []);
    $('#mine').hidden = !m.length;
    $('#mineL').innerHTML = m.map(x => '<li><a href="/p/' + esc(x.id) + '">' + esc(x.title) + '</a> · <a href="/pro?edit=' + esc(x.id) + '">עריכה</a></li>').join('');
  }
  mineList();
  const ed = new URLSearchParams(location.search).get('edit');
  if (ed && AI_ON) {
    const m = store.get('fp-mine', []).find(x => x.id === ed);
    if (m) fetch('/api/proj/' + encodeURIComponent(ed)).then(r => r.json()).then(p => {
      if (!p.items) return; editId = ed; editKey = m.key; items = p.items.map(({ b, ...x }) => x);
      $('#pTitle').value = p.title || ''; $('#pBy').value = p.by || ''; $('#pClient').value = p.client || ''; if (p.country) $('#pCountry').value = p.country;
      $('#save').textContent = 'שמירת השינויים'; draw();
    }).catch(() => {});
  }
  draw();
})();
