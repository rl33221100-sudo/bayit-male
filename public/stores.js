/* קישורי חנויות לפי מדינה – משותף לעמודי Findly Pro */
window.FS = (() => {
  const C = window.__CFG || {};
  const E = encodeURIComponent;
  const AMZ = { IL: 'com', US: 'com', GB: 'co.uk', CA: 'ca', AU: 'com.au', DE: 'de', FR: 'fr', IT: 'it', ES: 'es', NL: 'nl', BE: 'com.be', SE: 'se', PL: 'pl', TR: 'com.tr', AE: 'ae', SA: 'sa', EG: 'eg', IN: 'in', JP: 'co.jp', SG: 'sg', BR: 'com.br', MX: 'com.mx' };
  const EB = { US: 'com', IL: 'com', GB: 'co.uk', DE: 'de', FR: 'fr', IT: 'it', ES: 'es', CA: 'ca', AU: 'com.au', NL: 'nl', PL: 'pl' };
  const EB_ROT = { com: '711-53200', 'co.uk': '710-53481', de: '707-53477', fr: '709-53476', it: '724-53478', es: '1185-53479', ca: '706-53473', 'com.au': '705-53470', nl: '1346-53482', pl: '4908-226936', be: '1553-53471', at: '5221-53469', ch: '5222-53480', ie: '5282-53468' };
  const COUNTRIES = [['IL', 'ישראל'], ['US', 'ארצות הברית'], ['GB', 'בריטניה'], ['CA', 'קנדה'], ['AU', 'אוסטרליה'], ['DE', 'גרמניה'], ['FR', 'צרפת'], ['IT', 'איטליה'], ['ES', 'ספרד'], ['NL', 'הולנד'], ['BE', 'בלגיה'], ['SE', 'שוודיה'], ['PL', 'פולין'], ['TR', 'טורקיה'], ['AE', 'איחוד האמירויות'], ['SA', 'ערב הסעודית'], ['EG', 'מצרים'], ['IN', 'הודו'], ['JP', 'יפן'], ['SG', 'סינגפור'], ['BR', 'ברזיל'], ['MX', 'מקסיקו']];
  function links(q, country) {
    const c = AMZ[country] ? country : 'US';
    const d = AMZ[c], t = (C.tags || {})[d];
    const amz = 'https://www.amazon.' + d + '/s?k=' + E(q) + (t ? '&tag=' + E(t) : '');
    const ed = EB[c] || 'com';
    const eb = 'https://www.ebay.' + ed + '/sch/i.html?_nkw=' + E(q) + (C.ebayCamp ? '&mkcid=1&mkrid=' + EB_ROT[ed] + '-19255-0&campid=' + E(C.ebayCamp) + '&toolid=10001&mkevt=1' : '');
    const au = 'https://www.aliexpress.com/wholesale?SearchText=' + E(q);
    const ali = C.aliKey ? 'https://s.click.aliexpress.com/deep_link.htm?aff_short_key=' + E(C.aliKey) + '&dl_target_url=' + E(au) : au;
    const g = 'https://www.google.com/search?tbm=shop&gl=' + c.toLowerCase() + '&q=' + E(q);
    return [['Amazon', amz], ['eBay', eb], ['AliExpress', ali], ['כל החנויות', g]];
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const safe = u => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const post = async (u, b) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...b, lang: window.LANG || 'he' }) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; };
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  return { links, esc, safe, host, post, store, COUNTRIES };
})();
