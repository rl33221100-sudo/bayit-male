// בית מלא – Cloudflare Worker
// מגיש את האתר, מאמרי SEO, מפת אתר לגוגל ועוזר קנייה שמחובר ל-Claude.
import POD from "../content/pod.json";
import AOP from "../content/pod_aop.json";
import ARTICLES from "../content/articles.json";
import IMAGES from "../content/images.json";
import STORES from "../content/stores.json";
import DEALS from "../content/deals.json";
import CATEG from "../content/categories.json";
import BEST from "../content/best.json";
import VS from "../content/vs.json";
import CARS from "../content/cars.json";
import GIFTS from "../content/gifts.json";
import GUIDES from "../content/guides.json";
import UNDER from "../content/under.json";
import SEASON from "../content/season.json";

const MODEL = "claude-haiku-5-5";
const LIMIT = 20, WINDOW = 10 * 60e3;
const hits = new Map();
const CATS = { baby: "תינוקות", home: "עיצוב הבית", sport: "ספורט", tools: "כלי עבודה ושיפוץ", fashion: "אופנה" };

const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const cut = (v, n) => String(v ?? "").slice(0, n);
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8" } });
const html = (h, s = 200) => new Response(h, { status: s, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
const DAY_LIMIT = 30;
const amz = (env, q) => "https://www.amazon.com/s?k=" + encodeURIComponent(q) + (env.AMAZON_TAG ? "&tag=" + encodeURIComponent(env.AMAZON_TAG) : "");
const sorted = () => [...ARTICLES].sort((a, b) => b.date.localeCompare(a.date));

export default {
  async email(message, env, ctx) { await inboundEmail(message, env); },
  async scheduled(event, env, ctx) {
    // כל יום: התראות מחיר. ביום ראשון: גם הניוזלטר השבועי
    const t = new Date(event.scheduledTime);
    ctx.waitUntil((async () => {
      try { await runDeals(env); } catch {}
      if (env.PRINTIFY_TOKEN) { try { await podSync(env, 8); } catch {} }
      if (t.getUTCHours() % 6 === 0) { try { await runAlerts(env); } catch {} }
      try { await processWants(env); } catch {}
      if (t.getUTCHours() === 6) { if (t.getUTCDay() === 0) { try { await runNewsletter(env); } catch {} try { await pingIndexNow(env); } catch {} } else { try { await pingIndexNow(env, ["/deals", "/deals/50-plus", ...Object.keys(BCATS).map(c => "/deals/" + c), "/trending", "/price", "/shop", ...Object.entries((await podState(env)).ext || {}).filter(([k, v]) => v.u).map(([k]) => "/shop/" + pslug(k))]); } catch {} } }
    })());
  },
  async fetch(req, env, ctx) {
    // מעבר לכתובת הראשית (למשל fin-dly.com): פעיל רק כשמוגדר CANONICAL_HOST ב-Cloudflare
    const canon = String(env.CANONICAL_HOST || "").toLowerCase().replace(/[^a-z0-9.-]/g, "");
    if (canon) {
      const u0 = new URL(req.url);
      if (u0.hostname === canon && u0.protocol === "http:") { u0.protocol = "https:"; u0.port = ""; return Response.redirect(u0.toString(), 301); }
      if (u0.hostname !== canon && (u0.hostname.endsWith(".workers.dev") || u0.hostname === "www." + canon)) {
        u0.hostname = canon; u0.protocol = "https:"; u0.port = "";
        return Response.redirect(u0.toString(), 301);
      }
    }
    TAGS_JSON = JSON.stringify(tags(env));
    CFG_JSON = JSON.stringify({ tags: tags(env), aliKey: String(env.ALI_SHORTKEY || "").replace(/[^A-Za-z0-9_-]/g, ""), ebayCamp: String(env.EBAY_CAMPID || "").replace(/[^0-9]/g, "") }).replace(/</g, "\\u003c");
    GEO_NOW = String(req.cf?.country || "").replace(/[^A-Z]/g, "").slice(0, 2);
    {
      const sk = /^[0-9]{3,8}X[0-9]{3,10}$/.test(env.SKIMLINKS_ID || "") ? env.SKIMLINKS_ID : "";
      const sv = /^[a-f0-9]{32}$/.test(env.SOVRN_KEY || "") ? env.SOVRN_KEY : "";
      const aw = /^[0-9]{4,10}$/.test(env.AWIN_ID || "") ? env.AWIN_ID : "";
      let aff = sv ? { src: "https://cdn.viglink.com/api/vglnk.js", vg: sv } : sk ? { src: `https://s.skimresources.com/js/${sk}.skimlinks.js` } : null;
      if (aw) aff = { ...(aff || {}), aw: `https://www.dwin2.com/pub.${aw}.min.js` };
      // סקריפטים של רשתות שותפים נטענים רק לפי הסכמה לעוגיות (באירופה: רק אחרי אישור)
      SKIM = (aff ? `<script>window.__AFF=${JSON.stringify(aff)};(function(){var c;try{c=JSON.parse(localStorage.getItem('fl-consent'))}catch(e){}var eu=/^(AT|BE|BG|HR|CY|CZ|DK|EE|FI|FR|DE|GR|HU|IE|IT|LV|LT|LU|MT|NL|PL|PT|RO|SK|SI|ES|SE|GB|IS|LI|NO|CH)$/.test(window.__GEO||'');window.__EU=eu;window.flLoadAff=function(){if(window.__affOn)return;window.__affOn=1;var a=window.__AFF;if(a.aw){var w=document.createElement('script');w.async=true;w.src=a.aw;document.head.appendChild(w);}if(!a.src)return;if(a.vg)window.vglnk={key:a.vg};var s=document.createElement('script');s.async=true;s.src=a.src;document.head.appendChild(s);};if(c==='no'||(eu&&c!=='yes'))return;window.flLoadAff();})();</script>` : "")
        + (/^[a-f0-9]{32}$/.test(env.CF_BEACON || "") ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${env.CF_BEACON}"}'></script>` : "");
    }
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, "") || "/";
    // ספירת כניסות לעמודים (רק מספרים, בלי מידע אישי, בלי בוטים)
    if (ctx && req.method === "GET" && !url.searchParams.has("w") && (req.headers.get("sec-fetch-dest") || "document") === "document" && !p.startsWith("/api/") && !p.startsWith("/admin") && !/\.[a-z0-9]{2,5}$/i.test(p) && !/bot|crawl|spider|slurp|preview|monitor|curl|wget|python|headless|lighthouse|facebookexternalhit|whatsapp/i.test(req.headers.get("user-agent") || "")) {
      const pk = p === "/" ? "/" : "/" + p.split("/").filter(Boolean).slice(0, 2).join("/").slice(0, 60);
      ctx.waitUntil(doJSON(env, "vinc", { d: new Date().toISOString().slice(0, 10), p: pk, q: url.searchParams.has("q") ? 1 : 0 }).catch(() => {}));
    }
    if (req.method === "POST" && /^\/api\/(chat|room|list|compare|find|offers|identify|pro\/ai)$/.test(p)) {
      const n = await doJSON(env, "rlinc", { k: new Date().toISOString().slice(0, 10) + ":" + (req.headers.get("cf-connecting-ip") || "x") }).then(r => r.n || 0).catch(() => 0);
      if (n > DAY_LIMIT) return p === "/api/chat" ? json({ reply: "הגעתם למספר השאלות המרבי להיום. אפשר להמשיך לחפש ולהשוות בחנויות כרגיל, ומחר העוזר יחזור לענות." }) : json({ error: "daily" }, 429);
    }
    if (p === "/api/chat" && req.method === "POST") return chat(req, env);
    if (p === "/api/room" && req.method === "POST") return room(req, env);
    if (p === "/api/list" && req.method === "POST") return smartList(req, env);
    if (p === "/api/compare" && req.method === "POST") return compare(req, env);
    if (p === "/api/q2en" && req.method === "POST") return q2en(req, env);
    if (p === "/api/tr" && req.method === "POST") return translate(req, env);
    if (p === "/api/hv" && req.method === "POST") {
      const ip = req.headers.get("cf-connecting-ip") || "x", now = Date.now();
      const l = (clickHits.get("hv" + ip) || []).filter(t => now - t < 60e3); l.push(now); clickHits.set("hv" + ip, l);
      if (l.length <= 20 && !/bot|crawl|spider|headless|lighthouse/i.test(req.headers.get("user-agent") || "")) {
        let b = {}; try { b = JSON.parse(await req.text()); } catch {}
        const src = ["google", "bing", "social", "ai", "other", "direct"].includes(b.s) ? b.s : "direct";
        if (ctx) ctx.waitUntil(doJSON(env, "hinc", { d: new Date().toISOString().slice(0, 10), u: b.u ? 1 : 0, s: b.u ? src : "" }).catch(() => {}));
      }
      return new Response(null, { status: 204 });
    }
    if (p === "/api/find" && req.method === "POST") { if (ctx) { ctx.waitUntil(doJSON(env, "vinc", { d: new Date().toISOString().slice(0, 10), f: 1 }).catch(() => {})); const rc = req.clone(); ctx.waitUntil(rc.json().then(b => { const q = String(b.q || "").toLowerCase().replace(/[^\p{L}\p{N} \-]/gu, " ").replace(/\s+/g, " ").trim(); if (q.length >= 2 && q.length <= 40 && !/\d{5,}|@/.test(q) && !/^המוצרים הכי מומלצים/.test(q)) return doJSON(env, "qinc", { w: isoWeek(), q }); }).catch(() => {})); } return find(req, env); }
    if (p === "/api/offers" && req.method === "POST") return offers(req, env);
    if (p === "/api/identify" && req.method === "POST") return identify(req, env);
    if (p === "/api/sup/create" && req.method === "POST") return supCreate(req, env);
    if (p === "/api/admin/list" && req.method === "POST") return admin(req, env, "list");
    if (p === "/api/admin/act" && req.method === "POST") return admin(req, env, "act");
    if (p === "/suppliers") return suppliersPage(url);
    if (p === "/pro") return proPage(url, req);
    { const ml = p.match(/^\/([a-z]{2})(\/(?:deals(?:\/[a-z0-9-]{2,30})?|stores|shop|shop\/c\/[a-z-]{3,40}|shop\/[a-z0-9-]{3,90}))?$/); if (ml && LN[ml[1]] && !(ml[2] || "").startsWith("/shop/go")) return localized(req, env, url, ml[1], ml[2] || "/", ctx); }
    if (p === "/stores") return storesPage(url);
    if (p === "/deals") return dealsPage(url, env);
    { const m = p.match(/^\/deals\/([a-z0-9-]{2,30})$/); if (m) { if (m[1] === "50-plus" || BCATS[m[1]]) return dealsPage(url, env, m[1]); return Response.redirect(url.origin + "/deals", 301); } }
    if (p === "/shop") return trResp(env, await shopPage(url, env), "he");
    { const mc = p.match(/^\/shop\/c\/([a-z-]{3,40})$/); if (mc && SHOPCATS[mc[1]]) return trResp(env, await shopCat(url, env, mc[1]), "he"); }
    { const lk = luxKey(p); if (lk) return luxPage(url, env, lk); }
    { const ms2 = p.match(/^\/shop\/([a-z0-9-]{3,90})$/); if (ms2 && ms2[1] !== "go") return trResp(env, await shopItem(url, env, ms2[1]), "he"); }
    { const mg = p.match(/^\/shop\/go\/((?:aop:)?[a-z0-9-]{2,60}:[a-z0-9]{2,12})$/); if (mg) { const x = (await podExt(env))[mg[1]]; try { await doJSON(env, "cinc", { m: "shopclk", d: mg[1] }); } catch {} return x && x.u ? Response.redirect(x.u, 302) : Response.redirect(url.origin + "/shop", 302); } }
    if (p === "/price") return priceIndex(url);
    { const m = p.match(/^\/price\/([a-z0-9-]{2,80})$/); if (m) return priceCountry(url, env, m[1]); }
    if (p === "/trending") return trendingPage(url, env);
    if (p === "/best") return bestIndex(url);
    { const mb = p.match(/^\/([a-z]{2})\/best$/); if (mb && LN[mb[1]]) return bestIndexL(env, url, mb[1]); }
    { const mn = p.match(/^(?:\/([a-z]{2}))?\/under(?:\/([a-z0-9-]{2,80}))?$/); if (mn && (!mn[1] || LN[mn[1]])) return mn[2] ? underPage(env, url, mn[2], mn[1] || "") : underIndex(url, mn[1] || ""); }
    { const mu = p.match(/^(?:\/([a-z]{2}))?\/guide(?:\/([a-z0-9-]{2,80}))?$/); if (mu && (!mu[1] || LN[mu[1]])) return mu[2] ? guidePage(env, url, mu[2], mu[1] || "") : guideIndex(url, mu[1] || ""); }
    { const ms = p.match(/^(?:\/([a-z]{2}))?\/season(?:\/([a-z0-9-]{2,60}))?$/); if (ms && (!ms[1] || LN[ms[1]])) return ms[2] ? giftPage(env, url, ms[2], ms[1] || "", SEASON, "/season", "📅") : await giftIndex(url, ms[1] || "", SEASON, "/season", "📅", ["מדריכי עונה: מה לקנות לפני כל עונה", "Seasonal shopping guides", "חזרה לבית ספר, קיץ, חורף, חגים ומבצעים גדולים. רשימות מוכנות עם השוואת מחירים.", "Back to school, summer, winter, holidays and big sales, with prices compared across stores."], env); }
    { const mg = p.match(/^(?:\/([a-z]{2}))?\/gifts(?:\/([a-z0-9-]{2,60}))?$/); if (mg && (!mg[1] || LN[mg[1]])) return mg[2] ? giftPage(env, url, mg[2], mg[1] || "") : await giftIndex(url, mg[1] || "", GIFTS, "/gifts", "🎁", null, env); }
    if (p === "/car-vs" || p === "/en/car-vs") return carVsIndex(url, p.startsWith("/en"));
    { const mcv = p.match(/^(\/en)?\/car-vs\/([a-z0-9-]{3,90})$/); if (mcv) return carVsPage(env, url, mcv[2], !!mcv[1]); }
    if (p === "/car" || p === "/en/car") return carIndex(url, p.startsWith("/en"));
    { const mc = p.match(/^(\/en)?\/car\/([a-z0-9-]{1,40})(?:\/([a-z0-9-]{1,40}))?$/); if (mc) return mc[3] ? carModel(env, url, mc[2], mc[3], !!mc[1]) : carMake(url, mc[2], !!mc[1]); }
    if (p === "/vs") return vsIndex(url, "");
    { const mv = p.match(/^\/([a-z]{2})\/vs$/); if (mv && LN[mv[1]]) return vsIndex(url, mv[1]); }
    if (p === "/b2b") return Response.redirect(url.origin + "/d/b2b", 302);
    if (p === "/api/sub" && req.method === "POST") return subscribe(req, env);
    if (p === "/api/want" && req.method === "POST") return wantCreate(req, env);
    if (p === "/api/want/get") return wantGet(url, env);
    if (p === "/want/ok" || p === "/want/off") return wantPage(url, env, p.endsWith("ok") ? "ok" : "off");
    if (p === "/api/sub/set" && req.method === "POST") return subSet(req, env);
    if (p === "/sub/ok") return subPage(url, env, "ok");
    if (p === "/sub/off") return subPage(url, env, "off");
    if (p === "/sub/me") return subPage(url, env, "me");
    if (p === "/api/deals") return new Response(JSON.stringify(await ebayDeals(env)), { headers: { "content-type": "application/json", "cache-control": "public, max-age=600" } });
    if (p === "/api/trending") { const top = await doJSON(env, "ctop", { m: new Date().toISOString().slice(0, 7) }); return new Response(JSON.stringify(top.filter(([, n]) => n >= 3).slice(0, 8).map(([d]) => d)), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } }); }
    if (p === "/api/click" && req.method === "POST") return click(req, env);
    if (p === "/api/clicks" && req.method === "GET") return clicks(url, env);
    if (p === "/api/pro/ai" && req.method === "POST") return proAI(req, env);
    if (p === "/api/proj/create" && req.method === "POST") return projWrite(req, env, "pcreate");
    if (p === "/privacy" || p === "/terms" || p === "/about" || p === "/contact" || p === "/accessibility") return legalPage(p.slice(1), url);
    if (p === "/api/contact" && req.method === "POST") return contact(req, env);
    if (p === "/admin") { const a = await env.ASSETS.fetch(req); const h = new Headers(a.headers); h.set("Cache-Control", "no-store"); h.set("Content-Security-Policy", "frame-ancestors 'self' https://shisha1.neocities.org https://klinish.neocities.org"); h.set("X-Robots-Tag", "noindex, nofollow"); h.set("Cache-Control", "no-store"); return new Response(a.body, { status: a.status, headers: h }); }
    if (p === "/api/reg/create" && req.method === "POST") return regCreate(req, env);
    let m;
    if (p === "/api/sync" && req.method === "POST") return syncApi(req, env, "");
    if ((m = p.match(/^\/api\/sync\/([a-z0-9]{6,20})$/)) && req.method === "POST") return syncApi(req, env, m[1]);
    if ((m = p.match(/^\/api\/reg\/([a-z0-9]{6,12})$/)) && req.method === "GET") return regDO(env, "get", { id: m[1] });
    if ((m = p.match(/^\/api\/reg\/([a-z0-9]{6,12})\/take$/)) && req.method === "POST") return regTake(req, env, m[1]);
    if ((m = p.match(/^\/r\/([a-z0-9]{6,12})$/))) return home(req, env, url, m[1]);
    if ((m = p.match(/^\/c\/([a-z0-9]{6,12})$/))) return catalogPage(env, url, m[1]);
    if ((m = p.match(/^\/p\/([a-z0-9]{6,12})$/))) return projPage(url, m[1]);
    if ((m = p.match(/^\/d\/([a-z0-9-]{2,20})$/))) return await deptPage(url, m[1], env);
    if ((m = p.match(/^\/best\/([a-z0-9-]{2,80})$/))) return bestPage(env, url, m[1]);
    if ((m = p.match(/^\/([a-z]{2})\/best\/([a-z0-9-]{2,80})$/)) && LN[m[1]]) return bestPageL(env, url, m[2], m[1]);
    if ((m = p.match(/^\/vs\/([a-z0-9-]{2,120})$/))) return vsPage(env, url, m[1], "");
    if ((m = p.match(/^\/([a-z]{2})\/vs\/([a-z0-9-]{2,120})$/)) && LN[m[1]]) return vsPage(env, url, m[2], m[1]);
    if ((m = p.match(/^\/api\/proj\/([a-z0-9]{6,12})$/)) && req.method === "GET") return regDO(env, "pget", { id: m[1] });
    if ((m = p.match(/^\/api\/proj\/([a-z0-9]{6,12})\/update$/)) && req.method === "POST") return projWrite(req, env, "pupdate", m[1]);
    if ((m = p.match(/^\/api\/proj\/([a-z0-9]{6,12})\/mark$/)) && req.method === "POST") return projMark(req, env, m[1]);
    if (p === "/" && LN[url.searchParams.get("lang")] && [...url.searchParams.keys()].length === 1) return Response.redirect(url.origin + "/" + url.searchParams.get("lang") + "/", 301);
    if (p === "/" || p === "/index.html") return home(req, env, url);
    if (p === "/maamarim") return list(url);
    if (p.startsWith("/maamar/")) return article(decodeURIComponent(p.slice(8)), env, url);
    if (p === "/sitemap.xml") {
      const sk = new Request(url.origin + "/__sm/v1"); try { const hit = await caches.default.match(sk); if (hit) return hit; } catch {}
      const r = await sitemap(url, env); if (r.status !== 200) return r;
      const body = await r.text(); const out = new Response(body, { headers: { "content-type": r.headers.get("content-type") || "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
      ctx.waitUntil(caches.default.put(sk, out.clone()).catch(() => {})); return out;
    }
    if (p === "/feeds/pinterest.tsv") return productFeed(url, env);
    if (p === "/" + INDEXNOW_KEY + ".txt") return new Response(INDEXNOW_KEY, { headers: { "content-type": "text/plain" } });
    if (p === "/robots.txt") return new Response(robots(url), { headers: { "content-type": "text/plain" } });
    if (p === "/llms.txt") return llms(url, env);
    if ((m = p.match(/^\/([a-z]{2})\/maamar\/([a-z0-9-]+)$/)) && LN[m[1]]) return article(m[2], env, url, m[1]);
    if ((m = p.match(/^\/([a-z]{2})\/maamarim$/)) && LN[m[1]]) return list(url, m[1], env);
    if ((m = p.match(/^\/([a-z]{2})$/)) && LN[m[1]]) return Response.redirect(url.origin + "/?lang=" + m[1], 302);
    return env.ASSETS.fetch(req);
  }
};

async function home(req, env, url, reg = null) {
  const r = await env.ASSETS.fetch(new Request(url.origin + "/index.html"));
  let h = await r.text();
  const art = sorted().map(a => ({ slug: a.slug, title: a.title, desc: a.desc, cat: a.cat, season: !!a.season }));
  h = h.replace("amazonTag:''", "amazonTag:" + JSON.stringify(env.AMAZON_TAG || ""))
       .replace("aliParams:''", "aliParams:" + JSON.stringify(env.ALI_PARAMS || ""))
       .replace("/*IMG*/{}", JSON.stringify(IMAGES))
       .replace("/*ART*/[]", JSON.stringify(art))
       .replace("/*REG*/null", JSON.stringify(reg))
       .replace("/*TAGS*/{}", JSON.stringify(tags(env)))
       .replace("/*ALIKEY*/''", JSON.stringify(String(env.ALI_SHORTKEY || "").replace(/[^A-Za-z0-9_-]/g, "")))
       .replace("/*EBAY*/''", JSON.stringify(String(env.EBAY_CAMPID || "").replace(/[^0-9]/g, "")))
       .replace("/*GEO2*/''", JSON.stringify(String(req.cf?.country || "").slice(0, 2)))
       .replace("/*OFFERS*/false", String(!!(env.EBAY_CLIENT_ID && env.EBAY_CLIENT_SECRET)))
       .replace("/*CARS*/[]", JSON.stringify(CARS.makes.map(mk => [mk.m, CAR_HE[mk.m] || mk.m, mk.s, mk.models.map(m => [m.n, m.s])])))
       .replace("/*CATEG*/[]", JSON.stringify(CATEG.map(c => ({ slug: c.slug, n: c.n, d: c.d, icon: c.icon }))))
       .replace("/*DEALS*/[]", JSON.stringify(liveDeals().slice(0, 12)).replace(/</g, "\\u003c"))
       .replace("/*STORES*/[]", JSON.stringify(STORES).replace(/</g, "\\u003c"))
       .replace("/*SUP*/[]", JSON.stringify(await supShowcase(env)).replace(/</g, "\\u003c"))
       .replace("/*GEO*/''", JSON.stringify(String(req.cf?.country || "").slice(0, 2)))
       .replace("</head>", `${THEME}${MOBAPP}${SKIM}<script type="application/ld+json">${JSON.stringify([{ "@context": "https://schema.org", "@type": "WebSite", name: "Findly", url: url.origin + "/", potentialAction: { "@type": "SearchAction", target: url.origin + "/?q={search_term_string}", "query-input": "required name=search_term_string" } }, { "@context": "https://schema.org", "@type": "Organization", name: "Findly", url: url.origin + "/" }])}</script>
<link rel="alternate" hreflang="he" href="${url.origin}/">${Object.keys(LN).map(l => `<link rel="alternate" hreflang="${l === "zh" ? "zh-Hans" : l}" href="${url.origin}/${l}/">`).join("")}<link rel="alternate" hreflang="x-default" href="${url.origin}/en/">
<link rel="canonical" href="${url.origin}/">\n<meta property="og:image" content="${url.origin}/brand/findly-cover.png">\n<meta property="og:image:width" content="1640">\n<meta property="og:image:height" content="624">\n</head>`);
  if (reg) h = h.replace("</head>", '<meta name="robots" content="noindex">\n</head>');
  return html(h);
}

// ===== גרסאות שפה מלאות בצד השרת: /en/, /en/deals, /en/stores, /en/shop ... (כל 16 השפות) =====
const LOC_PATHS = /^(?!shop\/go\/)(?:deals|stores|shop|best|vs|gifts|guide|season|under|maamarim|maamar)(?:[\/?#]|$)/;
// ===== תרגום טקסטים מסומנים (תיאורי מוצרים ושמות סוגים באנגלית) =====
async function trMarked(env, h, lang, budget = { n: 120 }) {
  if (!lang || lang === "en") return h;
  const want = [...new Set([...h.matchAll(/data-tr>([^<]{2,600})</g)].map(m => m[1].trim()).filter(t => /[a-z]{3}/i.test(t)))];
  if (!want.length) return h;
  let map = {};
  try { map = await translateStrings(env, lang, want, true, budget); } catch { return h; }
  return h.replace(/data-tr>([^<]{2,600})</g, (a, t) => { const v = map[t.trim()]; return v ? "data-tr>" + String(v).replace(/&(?![a-z#0-9]+;)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "<" : a; });
}
async function trResp(env, r, lang) {
  try { if (!r || r.status !== 200 || !(r.headers.get("content-type") || "").includes("text/html")) return r; const h = await trMarked(env, await r.text(), lang); const n = new Response(h, r); return n; } catch { return r; }
}
// דף שפה: קודם מהמטמון. דף שפג תוקפו מוגש מיד ומתעדכן ברקע. דף חדש שהתרגום שלו לוקח יותר מ-7 שניות מקבל 503 זמני (גוגל חוזר אחר כך), והתרגום ממשיך ברקע ונשמר.
async function localized(req, env, url, lang, path, ctx) {
  const cache = caches.default, key = new Request(url.origin + "/__loc/v26/" + lang + path);
  try { const hit = await cache.match(key); if (hit) return hit; } catch {}
  const dkey = "lph21:" + lang + path, ttl = path.startsWith("/deals") ? 3 * 3600e3 : path.startsWith("/shop") ? 6 * 3600e3 : 24 * 3600e3;
  const mk = (h, age) => new Response(h, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=" + age, "content-language": lang } });
  let stale = null;
  try { const g = await doJSON(env, "tget", { keys: [dkey] }); const v = g[dkey] && JSON.parse(g[dkey]); if (v && v.h) { if (Date.now() - v.at < ttl) { const res = mk(v.h, 900); if (ctx) ctx.waitUntil(cache.put(key, res.clone()).catch(() => {})); return res; } stale = v.h; } } catch {}
  const job = localizedBuild(req, env, url, lang, path, ctx);
  if (stale) { if (ctx) ctx.waitUntil(job.catch(() => {})); return mk(stale, 300); }
  let to; const r = await Promise.race([job.catch(() => null), new Promise(ok => { to = setTimeout(() => ok("slow"), 7000); })]); clearTimeout(to);
  if (r && r !== "slow") return r;
  if (ctx) ctx.waitUntil(job.catch(() => {}));
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="20"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Findly</title></head><body style="font-family:system-ui,sans-serif;max-width:520px;margin:60px auto;padding:0 20px;text-align:center"><h1>One moment…</h1><p>This page is being prepared in your language. It will open by itself in a few seconds.</p><p><a href="${url.origin}${path}">Open it now</a></p></body></html>`, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "retry-after": "120", "cache-control": "no-store" } });
}
async function localizedBuild(req, env, url, lang, path, ctx) {
  const cache = caches.default, key = new Request(url.origin + "/__loc/v26/" + lang + path);
  const dkey = "lph21:" + lang + path;
  const inner = new URL(url.origin + path);
  let r, m;
  if (path === "/") r = await home(req, env, inner);
  else if (path === "/stores") r = storesPage(inner);
  else if (path === "/deals") r = await dealsPage(inner, env, "", true);
  else if ((m = path.match(/^\/deals\/([a-z0-9-]+)$/))) { if (m[1] !== "50-plus" && !BCATS[m[1]]) return Response.redirect(url.origin + "/" + lang + "/deals", 301); r = await dealsPage(inner, env, m[1], true); }
  else if (path === "/shop") r = await shopPage(inner, env);
  else if ((m = path.match(/^\/shop\/c\/([a-z-]+)$/))) { if (!SHOPCATS[m[1]]) return Response.redirect(url.origin + "/" + lang + "/shop", 301); r = await shopCat(inner, env, m[1]); }
  else if (luxKey(path)) r = await luxPage(inner, env, luxKey(path), lang);
  else if ((m = path.match(/^\/shop\/([a-z0-9-]+)$/))) r = await shopItem(inner, env, m[1]);
  if (!r || r.status !== 200 || !(r.headers.get("content-type") || "").includes("text/html")) return r || new Response("Not found", { status: 404 });
  let h = await r.text();
  h = h.replace(/<span class="il">[^<]*<\/span>/g, "");
  h = await trMarked(env, h, lang);
  { let fx = null; try { fx = await fxRates(env); } catch {} const ils = fx && fx.ILS; if (ils) h = h.replace(/(\d[\d,]*(?:\.\d+)?)\s*₪/g, (a, n) => "≈ $" + Math.round(parseFloat(n.replace(/,/g, "")) / ils)).replace(/₪\s*(\d[\d,]*(?:\.\d+)?)/g, (a, n) => "≈ $" + Math.round(parseFloat(n.replace(/,/g, "")) / ils)); }
  const HE = /[\u0590-\u05FF]/;
  const parts = h.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->)/i);
  const want = new Set();
  parts.forEach((x, i) => { if (i % 2) return;
    for (const mm of x.matchAll(/>([^<>]*)</g)) if (HE.test(mm[1])) want.add(mm[1].trim());
    for (const mm of x.matchAll(/\s(?:content|alt|title|placeholder|aria-label)="([^"]*)"/g)) if (HE.test(mm[1])) want.add(mm[1].trim()); });
  const list = [...want].filter(Boolean), map = {};
  const budget = { n: 180 };
  for (let i = 0; i < list.length; i += 250) { try { Object.assign(map, await translateStrings(env, lang, list.slice(i, i + 250), true, budget)); } catch {} }
  const missing = list.filter(t => map[t] == null).length;
  if (list.length > 5 && missing === list.length) {
    const back = url.origin + (path === "/" ? "/" : path);
    return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Findly – back soon</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:60px auto;padding:0 20px;text-align:center"><h1>Findly</h1><p>This language version is being updated and will be back shortly.</p><p><a href="${back}">Continue to the site</a></p></body></html>`, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "retry-after": "3600", "cache-control": "no-store" } });
  }
  const tx = (raw, attr) => { const t = raw.trim(); const v = map[t]; if (v == null) return raw; const out = attr ? esc(v) : String(v).replace(/&(?![a-z#0-9]+;)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); return raw.replace(t, () => out); };
  h = parts.map((x, i) => i % 2 ? x : x.replace(/>([^<>]*)</g, (all, t) => HE.test(t) ? ">" + tx(t) + "<" : all).replace(/(\s(?:content|alt|title|placeholder|aria-label)=")([^"]*)"/g, (all, a, t) => HE.test(t) ? a + tx(t, 1) + '"' : all)).join("");
  const self = url.origin + "/" + lang + (path === "/" ? "/" : path);
  const alts = `<link rel="alternate" hreflang="he" href="${url.origin}${path}">` + Object.keys(LN).map(l => `<link rel="alternate" hreflang="${l === "zh" ? "zh-Hans" : l}" href="${url.origin}/${l}${path === "/" ? "/" : path}">`).join("") + `<link rel="alternate" hreflang="x-default" href="${url.origin}/en${path === "/" ? "/" : path}">`;
  h = h.replace(/<html[^>]*>/i, `<html lang="${lang === "zh" ? "zh-Hans" : lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`)
       .replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">/g, "")
       .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${self}">${alts}`)
       .replace(/<meta property="og:locale" content="[^"]*">/, "")
       .replace(/href="\/(#[^"]*)?"/g, (a, hash) => `href="/${lang}/${hash || ""}"`)
       .replace(/href="\/([^"\/][^"]*)"/g, (a, rest) => LOC_PATHS.test(rest) || (lang === "en" && /^car(?:-vs)?(?:[\/?#]|$)/.test(rest)) ? `href="/${lang}/${rest}"` : a);
  if (!/window\.__LANG=/.test(h)) h = h.replace(/<head>/i, `<head><script>window.__LANG=${JSON.stringify(lang)};</script>`);
  if (!/rel="canonical"/.test(h)) h = h.replace("</head>", `<link rel="canonical" href="${self}">${alts}</head>`);
  const bad = list.length && missing / list.length > 0.2;
  if (bad) h = h.replace("</head>", '<meta name="robots" content="noindex"></head>');
  const res = new Response(h, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": `public, max-age=${missing ? 120 : 900}`, "content-language": lang } });
  if (!missing && ctx) ctx.waitUntil(doJSON(env, "tput", { map: { [dkey]: JSON.stringify({ at: Date.now(), h }) } }).catch(() => {}));
  if (!missing && ctx) { const c2 = new Response(h, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": `public, max-age=${path.startsWith("/deals") ? 1800 : 21600}` } }); ctx.waitUntil(cache.put(key, c2).catch(() => {})); }
  return res;
}

// ===== "מחלקת יוקרה": חנות האופנה בכחול כהה וזהב =====
const COUTURE = `<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,700;1,500&family=Cormorant+Garamond:wght@500&display=swap" rel="stylesheet"><style id="couture-theme">
html:root,html body{--bg:#0a1226;--page:#0a1226;--panel:#0f1a35;--card:#111d3b;--line:#2a3a63;--ink:#f3ecdd;--mut:#b9b2a3;--acc:#d4af6a;--hi:#d4af6a;--sup:#13214a}
html body{background:radial-gradient(1200px 600px at 50% -10%,#1b2b57 0%,transparent 60%),#0a1226!important;color:#f3ecdd!important}
html body h1,html body h2,html body h3{font-family:"Playfair Display",Georgia,serif!important;color:#e9cf8f!important;font-weight:500!important;letter-spacing:.01em}
html body h1{font-size:clamp(32px,5vw,48px)!important}
html body .pc{background:linear-gradient(180deg,#14224a,#0f1a35)!important;border:1px solid #3a4a75!important;border-radius:18px!important;box-shadow:0 12px 30px #0007;color:#f3ecdd!important}
html body .pc h3,html body .pc b{color:#f0d48c!important}
html body .pc p{color:#c9c1b0!important}
html body .pc img{background:#f6f1e7!important;border-radius:14px}
html body .pb a{background:linear-gradient(135deg,#b8892f,#f0d48c 50%,#b8892f)!important;color:#1a1305!important;border:0!important;border-radius:999px!important;font-weight:600;box-shadow:0 4px 14px #d4af6a33}
html body a[href^="/shop/c/"],html body a[href^="/en/shop/c/"],html body .chips a{background:#13214a!important;color:#f0d48c!important;border:1px solid #3a4a75!important;border-radius:999px!important}
html body footer,html body .ft{background:#081022!important;color:#b9b2a3!important}
html body header:not(.zz),html body header.mk,html body .mk2,html body nav{background:linear-gradient(120deg,#081022,#13214a)!important;border-color:#d4af6a55!important}
html body header:not(.zz) .hs button,html body header button[type=submit]{background:linear-gradient(135deg,#b8892f,#f0d48c 50%,#b8892f)!important;color:#1a1305!important;border:0!important}
</style>`;
// ===== שפת עיצוב Findly (בהשראת סרטון המותג): שמנת, ירוק אמרלד, זכוכית רכה, פונט Poppins/Heebo =====
const MOBAPP = `<style>@media (max-width:760px){body{padding-bottom:calc(72px + env(safe-area-inset-bottom))!important}nav.mapp{position:fixed;left:0;right:0;bottom:0;z-index:9999;display:grid;grid-template-columns:repeat(4,1fr);background:rgba(255,255,255,.96);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid #e7dfd2;padding:6px 0 calc(8px + env(safe-area-inset-bottom));box-shadow:0 -6px 20px rgba(20,32,28,.06)}nav.mapp a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:48px;font:600 11.5px Heebo,Poppins,system-ui,sans-serif;color:#6b7a74;text-decoration:none}nav.mapp a[aria-current]{color:#0e139f}nav.mapp svg{width:23px;height:23px}html body header,html body header.mk{position:sticky;top:0;z-index:999}}@media (min-width:761px){nav.mapp{display:none}}</style><script>addEventListener("DOMContentLoaded",function(){try{if(document.querySelector("nav.mapp,#bn"))return;var m=location.pathname.match(new RegExp("^/([a-z]{2})(/|$)")),px=m?"/"+m[1]:"",he=!m,T=he?["בית","חיפוש","מבצעים","אופנה"]:["Home","Search","Deals","Fashion"],P=location.pathname,I=['<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>','<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>','<path d="M20 12l-8 8-8-8V4h8z"/><circle cx="8" cy="8" r="1.3"/>','<path d="M9 3l3 3 3-3 5 3-2 5h-2v10H8V11H6L4 6z"/>'],H=[px+"/","#s",px+"/deals",px+"/shop"],cur=P.indexOf("/shop")>=0?3:P.indexOf("/deals")>=0?2:(P===px+"/"||P===px||P==="/")?0:-1,n=document.createElement("nav");n.className="mapp";n.setAttribute("aria-label",he?"תפריט ראשי":"Main menu");n.innerHTML=T.map(function(t,i){return '<a href="'+H[i]+'"'+(i===cur?' aria-current="page"':'')+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+I[i]+'</svg>'+t+'</a>'}).join("");n.children[1].addEventListener("click",function(e){e.preventDefault();var q=document.querySelector('header input[name=q],form[role=search] input,input[type=search]');if(q){scrollTo({top:0,behavior:"smooth"});setTimeout(function(){q.focus()},250)}else location.href=px+"/"});document.body.appendChild(n)}catch(e){}});</script>`;
const THEME = `<meta name="p:domain_verify" content="c533b859b2c72de178ad76c1c8509da0"/><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700&family=Heebo:wght@400;500;700;800&display=swap" rel="stylesheet">
<style id="fl-theme">html:root{--acc:#0f14a3;--srch:#2f1fc2;--hi:#0f14a3;--plum:#0e0f2a;--bg:light-dark(#fbf8f3,#0c1311);--page:light-dark(#f6f1e9,#0a100e);--panel:light-dark(#fffdf9,#131b18);--card:light-dark(#ffffff,#17211d);--line:light-dark(#ece4d6,#25322c);--ink:light-dark(#1a1f1c,#f2efe8);--mut:light-dark(#6a6860,#a6ada7);--sup:light-dark(#eef8f3,#101121)}
body{font-family:"Heebo","Poppins",system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
h1,h2,h3,.logo,.fl{font-family:"Poppins","Heebo",system-ui,sans-serif;letter-spacing:-.01em}
.logo{font-weight:600!important;gap:8px!important}.logo b,.fl b{background:none!important;color:inherit!important;padding:0!important;font-weight:inherit}
.logo::before{background-image:url(/favicon.svg?v=3)!important;width:36px!important;height:36px!important;border-radius:10px;box-shadow:0 4px 14px #0fa37a55}
a.btn,.btn,button.go,.cta a,.bg,.bob{background:linear-gradient(135deg,#2f1fc2,#0a0e8f)!important;color:#fff!important;border:0!important;box-shadow:0 6px 18px #0fa37a40}
.sg a,.bt a,.bo a,.hgr>a,.pc,.fq details{border-radius:18px!important;box-shadow:0 2px 14px #0000000d;border:1px solid var(--line)!important;background:var(--card)}
.tag{background:#ffffffb3;color:#0e0f2a;backdrop-filter:blur(8px);border-radius:999px}
.logo{gap:0!important}.logo::before{margin-inline-end:9px!important}
body{background:light-dark(#f6f1e9,#0a100e)!important}
header.mk{background:linear-gradient(120deg,#0c0d24,#121339)!important}.mk2{background:#121333!important}
section.sh{background:radial-gradient(900px 420px at 50% 0%,#dfdff5 0%,transparent 70%),linear-gradient(180deg,light-dark(#fbf8f3,#0f1a16),light-dark(#f6f1e9,#0a100e))!important;color:light-dark(#1a1f1c,#f2efe8)!important}
section.sh h1,section.sh p,section.sh .shw>*:not(form){color:light-dark(#1a1f1c,#f2efe8)!important}
section.sh h1{font-weight:700;letter-spacing:-.02em}
section.sh button:not(.go),section.sh a.chip{background:#ffffffcc!important;color:#1a1b3a!important;border:1px solid #d9d9ee!important;box-shadow:0 2px 10px #0fa37a14;backdrop-filter:blur(8px)}
.srch{border:1px solid #d9d9ee!important;box-shadow:0 10px 30px #0fa37a22!important;border-radius:16px!important;overflow:hidden}
button.go,.btn{background:linear-gradient(135deg,#2f1fc2,#0a0e8f)!important;color:#fff!important;font-weight:600}
a.gfb{background:linear-gradient(90deg,#0f14a3,#2414b8)!important;color:#fff!important}
section.guides{background:linear-gradient(135deg,#0c0d24,#121339)!important}
header:not(.mk){background:linear-gradient(120deg,#0c0d24,#121339)!important;border-bottom-color:#2f1fc2!important}header .hs button,header form[role=search] button{background:linear-gradient(135deg,#2f1fc2,#0a0e8f)!important;color:#fff!important;border:0!important}
header.mk button.go,form.srch button,section.sh form button{background:linear-gradient(135deg,#2f1fc2,#0a0e8f)!important;color:#fff!important;border:0!important}
html body,html body main,html body section{--acc:#0f14a3;--hi:#0f14a3;--srch:#2f1fc2}
html body .dg .di{color:#0f14a3!important;background:linear-gradient(135deg,#effaf5,#e6e6f6)!important;border:1px solid #cfcfee!important}
form.shf button,#shf button{background:linear-gradient(135deg,#2f1fc2,#0a0e8f)!important;color:#fff!important;font-weight:600;border:0!important}
.slide.s1{background:linear-gradient(120deg,#0c0e3b,#0f14a3)!important}.slide.s2{background:linear-gradient(120deg,#12133c,#2414b8)!important}.slide.s3{background:linear-gradient(120deg,#1b1d4d,#3d2fb9)!important}.slide.s4{background:linear-gradient(120deg,#0c0d24,#2d2e5a)!important}
.di{color:#0f14a3!important;border-color:#cfcfee!important;background:light-dark(#f3fbf7,#121324)!important}
</style>`;
let TAGS_JSON = "{}", SKIM = "", CFG_JSON = "{}", GEO_NOW = "";
function shell(title, desc, url, body, extraHead = "", lang = "") {
  const dir = !lang || lang === "ar" ? "rtl" : "ltr";
  return `<!DOCTYPE html><html lang="${lang || "he"}" dir="${dir}"><head>${lang ? `<script>window.__LANG=${JSON.stringify(lang)};</script>` : ""}<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Findly</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(url)}">
${THEME}${MOBAPP}${/\/shop(\/|$)/.test(url) ? COUTURE : ""}<script>window.__GEO=${JSON.stringify(GEO_NOW)};window.__CFG=${CFG_JSON};</script><script src="/tr.js?v=20261224b"></script>${SKIM}<style>html.trw body{opacity:0}</style>
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><meta name="theme-color" content="#080d1b"><meta property="og:site_name" content="Findly"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">${/og:image/.test(extraHead || "") ? "" : `<meta property="og:image" content="${(() => { try { return new URL(url).origin; } catch { return ""; } })()}/brand/findly-cover.png"><meta property="og:image:width" content="1640"><meta property="og:image:height" content="624"><meta name="twitter:card" content="summary_large_image">`}${extraHead}
<link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#121212);--ink:light-dark(#141414,#f2efe9);--mut:light-dark(#5b5b5b,#a9a49b);--acc:#ff4747;--hi:#ff4747;--plum:#131921;--card:light-dark(#f5f5f7,#1c1c1e);--bg:light-dark(#fff,#000);--ink:light-dark(#1d1d1f,#f5f5f7);--mut:light-dark(#6e6e73,#a1a1a6)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.75 Heebo,Arial,sans-serif}
a{color:inherit}h1,h2{font-weight:700;letter-spacing:-.01em;line-height:1.12;margin:0}
@view-transition{navigation:auto}
header{background:#131921;color:#fff;position:sticky;top:0;z-index:5}header select option{color:#111}
.h1r{max-width:1200px;margin:auto;padding:10px 16px;display:flex;gap:14px;align-items:center}
.hs{flex:1;display:flex;background:#fff;border-radius:10px;overflow:hidden;max-width:640px}.hs input{flex:1;min-width:0;border:0;font:inherit;font-size:16px;padding:10px 14px;color:#111;outline:0}.hs button{border:0;background:#22d3ee;color:#111;font-weight:800;padding:0 18px;cursor:pointer;font:inherit;font-weight:800}
.hcart{color:#fff;width:40px;height:40px;border-radius:50%;border:1px solid #ffffff44;display:grid;place-items:center;flex:none}.hcart svg{width:20px;height:20px}
.dnav{background:#232f3e;display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;padding:0 10px;white-space:nowrap}.dnav::-webkit-scrollbar{display:none}
.dnav a{flex:none;color:#fff;text-decoration:none;font-size:14px;padding:10px 12px;border-bottom:3px solid transparent}.dnav a:hover{border-color:#22d3ee}.dnav a[aria-current=page]{border-color:#22d3ee;color:#22d3ee;font-weight:800}.dnav .all{font-weight:800}
@media(max-width:700px){.h1r{flex-wrap:wrap}.hs{order:3;flex-basis:100%;max-width:none}.logo{font-size:22px}}
.logo{font-size:26px;font-weight:800;text-decoration:none;color:#fff;display:inline-flex;align-items:center;gap:0}.logo::before{content:"";width:32px;height:32px;flex:none;background:url(/favicon.svg) center/contain no-repeat;margin-inline-end:8px}.logo b{color:#22d3ee}
header nav{display:flex;gap:6px;flex:1;overflow-x:auto;white-space:nowrap;scrollbar-width:none}header nav::-webkit-scrollbar{display:none}header nav a{flex:none}header div{flex-wrap:nowrap!important}header nav a{text-decoration:none;opacity:.85;padding:6px 10px;border-radius:8px}header nav a:hover{background:#ffffff1a;opacity:1}
.hero{position:relative;color:#fff;background:#1d1d1f center/cover no-repeat;min-height:420px;display:flex;align-items:end}
.hero{background-color:#232f3e;background-image:linear-gradient(135deg,#ff4747,#7a1663 55%,#131921)}.hero::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.72))}
.hero div{position:relative;max-width:1000px;margin:auto;width:100%;padding:48px 20px}.hero h1{font-size:clamp(34px,5.6vw,60px)}.hero p{margin:10px 0 0;opacity:.9}
.tag{display:inline-block;background:var(--acc);color:#fff;border-radius:6px;padding:2px 10px;font-weight:700;font-size:14px;margin-bottom:12px}
main{max-width:760px;margin:auto;padding:32px 20px 60px}main h2{font-size:30px;margin:40px 0 12px}
main h2::after{content:"";display:block;width:48px;height:5px;background:var(--acc);border-radius:3px;margin-top:10px}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
.lead{font-size:21px;font-weight:600}
ul.l{padding-inline-start:22px}ul.l li{margin:6px 0}
.pr{display:grid;gap:12px;margin-top:14px}.pr div{background:var(--card);border-radius:24px;padding:16px 18px;display:flex;gap:14px;align-items:center;flex-wrap:wrap}
.pr b{font-size:19px;display:block}.pr span{flex:1 1 260px;color:var(--mut)}.pr span b{color:var(--ink)}
.pr a{background:var(--acc);color:#fff;text-decoration:none;font-weight:700;border-radius:99px;padding:10px 20px;white-space:nowrap}
.cta{background:var(--card);color:var(--ink);border-radius:28px;padding:28px;margin-top:40px}.cta a{background:var(--acc);color:#fff;display:inline-block;margin-top:10px;padding:10px 20px;border-radius:99px;font-weight:700;text-decoration:none}
.grid{max-width:1000px;margin:auto;padding:32px 20px 60px;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:18px}
.grid a{background:var(--card);border-radius:28px;transition:transform .2s}.grid a:hover{transform:translateY(-4px)}.grid a{overflow:hidden;text-decoration:none;display:flex;flex-direction:column}
.grid .im{height:190px;background:#e3e3e8 center/cover}.grid div.t{padding:16px 18px 20px}.grid b{font-size:21px;line-height:1.3;display:block;margin:6px 0}.grid p{margin:0;color:var(--mut);font-size:16px}
footer{border-top:1px solid #8883;padding:40px 20px 30px;font-size:14px;color:var(--mut);background:var(--card)}
/* ===== עיצוב פנימי משופר ונגיש ===== */
:root{--page:light-dark(#f2f3f5,#0b0b0c);--panel:light-dark(#fff,#151517);--card:light-dark(#f5f6f8,#1f1f22);--mut:light-dark(#4a4f57,#b4b0a8);--line:light-dark(#e3e6ea,#2b2b2f)}
body{background:var(--page);font-size:17px;line-height:1.75}
main{background:var(--panel);border-radius:22px;margin:24px auto 40px;box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 30px rgba(0,0,0,.05);padding:28px clamp(18px,4vw,40px) 44px}
main p a,main li a,.lead a{text-decoration:underline;text-underline-offset:3px}
main h2{font-size:clamp(22px,3vw,28px)}
.hero{min-height:340px}.hero::before{background:linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,.78))}
.hero h1{text-shadow:0 2px 12px rgba(0,0,0,.35)}
.cta{border:1px solid var(--line)}
.cta a,.pr a{min-height:44px;display:inline-flex;align-items:center}
.grid a,.sub a,.sg a{border:1px solid var(--line)}
@media(max-width:700px){main{border-radius:0;margin:0 0 24px;box-shadow:none}body{font-size:16.5px}.h1r{flex-wrap:wrap!important;gap:10px}.hs{order:3;flex-basis:100%!important;max-width:none}.h1r .logo{margin-inline-end:auto}}
.logo{direction:ltr}.hs,.hs input{background:#fff!important;color:#111!important;color-scheme:light}
/* ===== עיצוב יד2 + אמזון, עם כתום ===== */
:root{--acc:#7c3aed;--page:light-dark(#eaeded,#0b0c0c);--panel:light-dark(#fff,#1a1d1f);--card:light-dark(#f7f8f8,#22262a);--line:light-dark(#d5d9d9,#2f3336)}
header{border-bottom:3px solid #7c3aed}
.hero,.hero.ph{background:linear-gradient(135deg,#232f3e 0,#37475a 70%,#4a3a2a 100%)!important;min-height:250px!important;border-bottom:0}
.hero::before{background:linear-gradient(90deg,rgba(255,113,0,.18),transparent 60%)!important}
.hero h1{font-weight:800}
.tag{background:#7c3aed!important;border-radius:99px!important;padding:3px 12px!important}
main{border-radius:12px!important;box-shadow:0 2px 10px rgba(0,0,0,.08)!important}
main h2::after{background:#7c3aed!important;width:40px!important;height:4px!important}
.pr a,.cta a,.vc a span,.ds button{background:#ffd814!important;color:#0f1111!important;border-radius:99px!important}
.pr a:hover,.cta a:hover{background:#f7ca00!important}
.pr div,.vp div,.fq details{background:var(--card)!important;border:1px solid var(--line);border-radius:12px!important}
.cta{background:light-dark(#fff4eb,#2a1d12)!important;border:1px solid light-dark(#ffd9bf,#4a3220)!important;border-radius:14px!important}
.sub a,.sg a,.grid a{background:var(--panel)!important;border:1px solid var(--line)!important;border-radius:12px!important}
.sub a{border-radius:99px!important}.sub a:hover,.sg a:hover,.grid a:hover{border-color:#7c3aed!important;color:#7c3aed}
.sg a b{color:inherit}
.dh{background:linear-gradient(135deg,#232f3e,#37475a)!important;color:#fff!important;border-bottom:0}
.dh h1,.dh p{color:#fff!important}.dh .dic{background:#fff4eb!important;color:#7c3aed!important;border-radius:50%!important}
.ds{background:#fff!important;border-radius:10px!important;overflow:hidden}.ds input{color:#111!important}
.vt{border-radius:12px!important}.vh span{background:#7c3aed!important;color:#fff!important}
footer{background:var(--panel)!important;border-top:3px solid #7c3aed!important}
footer a:hover{color:#7c3aed}
</style><link rel="stylesheet" href="/future.css?v=3"></head><body>
<header><div class="h1r"><a class="logo" href="/" data-logo><b>Find</b>ly</a><form class="hs" action="/" method="get" role="search"><input name="q" placeholder="חפשו כל דבר: אייפון, שואב, עגלה..." aria-label="חיפוש"><button aria-label="השוואה">השוואה</button></form><a class="hcart" href="/?cart=open" aria-label="הסל שלי"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l3 12h11l2-8H6"/></svg></a><select data-lang aria-label="שפה" style="background:none;color:#fff;border:1px solid #ffffff66;border-radius:99px;padding:6px 10px"></select></div>
<nav class="dnav" aria-label="מחלקות"><a href="/#deps" class="all">☰ כל המחלקות</a><a href="/deals">מבצעים</a><a href="/price">🌍 איפה הכי זול</a><a href="/shop">👗 Findly Fashion</a><a href="/best">השוואות</a><a href="/vs">מה עדיף?</a><a href="/gifts">🎁 מתנות</a><a href="/trending">🔥 הכי מחפשים</a><a href="/season">📅 לפי עונה</a><a href="/under">עד מחיר</a><a href="/guide">איך לבחור</a><a href="/car">אביזרים לרכב שלי</a><a href="/car-vs">רכב מול רכב</a>${CATEG.map(c => `<a href="/d/${c.slug}"${url.endsWith("/d/" + c.slug) ? ' aria-current="page"' : ""}>${esc(c.n)}</a>`).join("")}<a href="/maamarim">מדריכים</a><a href="/stores">כל החנויות</a><a href="/pro">למעצבים וקבלנים</a></nav></header>
${body}
<script>{try{const m=JSON.parse(localStorage.getItem("bm-mkt")||"null");const D={IL:"com",US:"com",GB:"co.uk",CA:"ca",AU:"com.au",DE:"de",FR:"fr",IT:"it",ES:"es",NL:"nl",BE:"com.be",SE:"se",PL:"pl",TR:"com.tr",AE:"ae",SA:"sa",EG:"eg",IN:"in",JP:"co.jp",SG:"sg",BR:"com.br",MX:"com.mx"};const d=D[m];const T=${TAGS_JSON.replace(/</g, "\\u003c")};if(d&&d!=="com")for(const a of document.querySelectorAll('a[href^="https://www.amazon.com/s"]')){const u=new URL(a.href);const k=u.searchParams.get("k");a.href="https://www.amazon."+d+"/s?k="+encodeURIComponent(k)+(T[d]?"&tag="+encodeURIComponent(T[d]):"");}}catch(e){}}</script>
${FOOTER}
</body></html>`;
}

async function article(slug, env, url, lang = "") {
  let a = ARTICLES.find(x => x.slug === slug);
  if (a && lang) a = await trArticle(env, a, lang);
  if (!a) return html(shell("לא נמצא", "", url.href, `<main><h1>העמוד לא נמצא</h1><p><a href="/maamarim">לכל המדריכים</a></p></main>`), 404);
  const img = IMAGES[a.cat] || {};
  const sec = a.sections.map(s => `<h2>${esc(s.h)}</h2>` +
    (s.p ? `<p>${esc(s.p)}</p>` : "") +
    (s.list ? `<ul class="l">${s.list.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "") +
    (s.shop ? `<p style="display:flex;flex-wrap:wrap;gap:8px">${s.shop.map(x => `<a href="${esc(x.href)}" style="background:#22d3ee;color:#111;padding:10px 16px;border-radius:22px;font-weight:700;text-decoration:none">${esc(x.n)} ←</a>`).join("")}</p>` : "") +
    (s.items ? `<div class="pr">${s.items.map(i => `<div><span><b>${esc(i.n)}</b>${esc(i.why)}</span><a href="${esc(amz(env, i.q))}" target="_blank" rel="nofollow sponsored noopener">לראות מחירים באמזון</a></div>`).join("")}</div>` : "")).join("");
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.desc, datePublished: a.date, inLanguage: "he", image: img.src, publisher: { "@type": "Organization", name: "בית מלא" } };
  const body = `<section class="hero" style="background-image:url('${esc(img.src)}')"><div><span class="tag">${esc(CATS[a.cat])}</span><h1>${esc(a.title)}</h1><p>${esc(a.desc)}</p></div></section>
<main><p class="lead">${esc(a.intro)}</p>${sec}
<div class="cta"><b style="font-size:22px">צריכים עזרה לבחור?</b><br>העוזר האישי של Findly ימליץ לכם בדיוק מה לקנות.<br><a href="${a.cat === "fashion" ? "/shop" : "/#" + esc(a.cat)}">לכל המוצרים ב${esc(CATS[a.cat])}</a></div>
<p style="font-size:13px;color:var(--mut);margin-top:24px">צילום: ${esc(img.credit || "")}</p></main>`;
  const alt = `<link rel="alternate" hreflang="he" href="${url.origin}/maamar/${a.slug}">${Object.keys(LN).map(l => `<link rel="alternate" hreflang="${l}" href="${url.origin}/${l}/maamar/${a.slug}">`).join("")}<link rel="alternate" hreflang="x-default" href="${url.origin}/en/maamar/${a.slug}">`;
  if (lang) ld.inLanguage = lang;
  return html(shell(a.title, a.desc, url.origin + (lang ? "/" + lang : "") + "/maamar/" + a.slug, body, `${alt}<meta property="og:image" content="${esc(img.src)}"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`, lang));
}

async function list(url, lang = "", env = null) {
  let arts = sorted();
  if (lang) arts = await Promise.all(arts.map(a => trArticle(env, a, lang, true)));
  const pre = lang ? "/" + lang : "";
  const body = `<section class="hero" style="background-image:url('${esc(IMAGES.home.src)}')"><div><h1>מדריכי קנייה</h1><p>כל מה שצריך לדעת לפני שקונים לתינוק, לבית, לאימון ולשיפוץ.</p></div></section>
<div class="grid">${arts.map(a => `<a href="${pre}/maamar/${esc(a.slug)}"><div class="im" style="background-image:url('${esc((IMAGES[a.cat] || {}).src)}')"></div><div class="t"><span class="tag">${esc(CATS[a.cat])}</span><b>${esc(a.title)}</b><p>${esc(a.desc)}</p></div></a>`).join("")}</div>`;
  return html(shell("מדריכי קנייה", "מדריכי קנייה לתינוק, לעיצוב הבית, לספורט ולשיפוץ.", url.origin + pre + "/maamarim", body, "", lang));
}

// ===== IndexNow: מודיע ל-Bing, Yandex ועוד על כל הדפים, כל שבוע, אוטומטית =====
const INDEXNOW_KEY = "f1nd1y5aa76f63c33f58bcf4eee4b7b4";
async function pingIndexNow(env, only) {
  const host = SITE(env).slice(8);
  if (only) return fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: SITE(env) + "/" + INDEXNOW_KEY + ".txt", urlList: only.map(p => SITE(env) + p) }) });
  const xml = await (await sitemap(new URL(SITE(env) + "/sitemap.xml"), env)).text();
  const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).slice(0, 9000);
  await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: SITE(env) + "/" + INDEXNOW_KEY + ".txt", urlList }) });
}
async function sitemap(url, env) {
  const cats = (await supShowcase(env, 500)).map(c => ["/c/" + c.id, new Date(c.created || Date.now()).toISOString().slice(0, 10)]);
  let shopU = []; try { shopU = Object.entries(await podExt(env)).filter(([k, v]) => v.u).map(([k]) => ["/shop/" + pslug(k), new Date().toISOString().slice(0, 10)]); } catch {}
  const u = [["/", "2026-12-13"], ["/deals", new Date().toISOString().slice(0, 10)], ["/shop", new Date().toISOString().slice(0, 10)], ["/deals/50-plus", new Date().toISOString().slice(0, 10)], ...Object.keys(BCATS).map(c => ["/deals/" + c, new Date().toISOString().slice(0, 10)]), ["/price", "2026-12-20"], ...BEST.map(b => ["/price/" + b.slug, "2026-12-20"]), ["/trending", new Date().toISOString().slice(0, 10)], ["/maamarim", sorted()[0]?.date || "2026-12-13"], ...ARTICLES.map(a => ["/maamar/" + a.slug, a.date]), ["/en/maamarim", sorted()[0]?.date || "2026-12-13"], ...ARTICLES.map(a => ["/en/maamar/" + a.slug, a.date]), ["/suppliers", "2026-12-13"], ["/pro", "2026-12-14"], ["/stores", "2026-12-14"], ["/deals", new Date().toISOString().slice(0, 10)], ...CATEG.map(c => ["/d/" + c.slug, "2026-12-14"]), ["/best", "2026-12-14"], ...BEST.map(b => ["/best/" + b.slug, "2026-12-14"]), ...Object.keys(LN).flatMap(l => [["/" + l + "/best", "2026-12-15"], ...BEST.map(b => ["/" + l + "/best/" + b.slug, "2026-12-15"])]), ["/vs", "2026-12-15"], ["/season", "2026-12-20"], ...SEASON.map(g => ["/season/" + g.slug, "2026-12-20"]), ...Object.keys(LN).flatMap(l => [["/" + l + "/season", "2026-12-20"], ...SEASON.map(g => ["/" + l + "/season/" + g.slug, "2026-12-20"])]), ["/under", "2026-12-20"], ...UNDER.map(u => ["/under/" + u.slug, "2026-12-20"]), ...Object.keys(LN).flatMap(l => [["/" + l + "/under", "2026-12-20"], ...UNDER.map(u => ["/" + l + "/under/" + u.slug, "2026-12-20"])]), ["/guide", "2026-12-16"], ...GUIDES.map(g => ["/guide/" + g.slug, "2026-12-16"]), ...Object.keys(LN).flatMap(l => [["/" + l + "/guide", "2026-12-16"], ...GUIDES.map(g => ["/" + l + "/guide/" + g.slug, "2026-12-16"])]), ["/gifts", "2026-12-16"], ...GIFTS.map(g => ["/gifts/" + g.slug, "2026-12-16"]), ...Object.keys(LN).flatMap(l => [["/" + l + "/gifts", "2026-12-16"], ...GIFTS.map(g => ["/" + l + "/gifts/" + g.slug, "2026-12-16"])]), ["/car", "2026-12-15"], ["/car-vs", "2026-12-20"], ["/en/car-vs", "2026-12-20"], ...CARVS.flatMap(v => [["/car-vs/" + v.slug, "2026-12-20"], ["/en/car-vs/" + v.slug, "2026-12-20"]]), ["/en/car", "2026-12-15"], ...CARS.makes.flatMap(mk => ["", "/en"].flatMap(b => [[b + "/car/" + mk.s, "2026-12-15"], ...mk.models.map(md => [b + "/car/" + mk.s + "/" + md.s, "2026-12-15"])])), ...VS.map(v => ["/vs/" + v.slug, "2026-12-15"]), ...Object.keys(LN).flatMap(l => [["/" + l + "/vs", "2026-12-15"], ...VS.map(v => ["/" + l + "/vs/" + v.slug, "2026-12-15"])]), ["/about", "2026-12-14"], ["/privacy", "2026-12-14"], ["/terms", "2026-12-14"], ["/contact", "2026-12-14"], ["/accessibility", "2026-12-14"], ...cats];
  u.push(...shopU, ...Object.keys(SHOPCATS).map(c => ["/shop/c/" + c, new Date().toISOString().slice(0, 10)])); u.push(...Object.keys(LUX).map(k => [k === "diamonds" ? "/shop/diamonds" : "/shop/lux-" + k, new Date().toISOString().slice(0, 10)]));
  // דפי פירוט בשפות זרות (מלבד אנגלית) יוצאים מהמפה: הם קיימים ומקושרים ב-hreflang, אבל המפה נשארת ממוקדת בדפים החזקים
  const today = new Date().toISOString().slice(0, 10);
  for (let i = u.length - 1; i >= 0; i--) { const mm = u[i][0].match(/^\/([a-z]{2})\/(best|guide|under|vs|gifts|season)\/./); if (mm && LN[mm[1]] && mm[1] !== "en") u.splice(i, 1); }
  for (const l of Object.keys(LN)) u.push(["/" + l + "/", today], ["/" + l + "/deals", today], ["/" + l + "/stores", "2026-12-24"], ["/" + l + "/shop", today], ...Object.keys(LUX).map(k => ["/" + l + (k === "diamonds" ? "/shop/diamonds" : "/shop/lux-" + k), today]), ...Object.keys(SHOPCATS).map(c => ["/" + l + "/shop/c/" + c, today]));
  { const seen = new Set(); for (let i = u.length - 1; i >= 0; i--) { if (seen.has(u[i][0])) u.splice(i, 1); else seen.add(u[i][0]); } }
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${u.map(([p, d]) => `<url><loc>${url.origin}${encodeURI(p)}</loc><lastmod>${d}</lastmod></url>`).join("\n")}\n</urlset>`, { headers: { "content-type": "application/xml" } });
}

function limited(ip) {
  const now = Date.now();
  const l = (hits.get(ip) || []).filter(t => now - t < WINDOW);
  l.push(now); hits.set(ip, l);
  return l.length > LIMIT;
}

async function chat(req, env) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: "no key" }, 500);
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const catalog = (Array.isArray(body.catalog) ? body.catalog : []).slice(0, 150)
    .map(p => `${cut(p.q, 80)} | ${cut(p.n, 80)} | ${cut(p.c, 30)} | ${cut(p.t, 140)}${p.tr ? " | מחפשים עכשיו" : ""}`).join("\n");
  const guides = sorted().map(a => `/maamar/${a.slug} | ${a.title}`).join("\n");
  let messages = (Array.isArray(body.messages) ? body.messages : []).slice(-8)
    .filter(m => (m.role === "user" || m.role === "assistant") && m.content)
    .map(m => ({ role: m.role, content: cut(m.content, 600) }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages.at(-1).role !== "user") return json({ error: "no message" }, 400);

  const system = langLine(body.lang) + `אתה העוזר לקנייה של "Findly", אתר השוואת מחירים והמלצות למוצרי תינוקות, עיצוב הבית, ספורט וכלי עבודה לשיפוץ.
תפקידך: להבין מה הלקוח צריך (למי, למה, תקציב, מקום) ולהמליץ על 1–3 מוצרים מתוך הקטלוג בלבד.
כללים:
- ענה בעברית פשוטה וחמה, 2–4 משפטים. אם חסר פרט חשוב, שאל שאלה אחת קצרה.
- המלץ רק על מוצרים מהקטלוג. אל תמציא מחירים, דירוגים, מותגים או ביקורות.
- אם יש מדריך שמתאים לשאלה, אפשר להפנות אליו בכתובת שלו.
- אם שואלים על משהו שלא קשור לקניות לבית, החזר בעדינות לנושא.
- השורה הראשונה של התשובה חייבת להיות בדיוק: PICKS: ואחריה מזהי המוצרים (העמודה הראשונה) מופרדים ב-|. אם אין המלצה כתוב PICKS: ריק. אחריה, בשורה חדשה, התשובה ללקוח.

הקטלוג (מזהה | שם | מחלקה | מה לבדוק):
${catalog}

מדריכים באתר:
${guides}`;

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 900, system, messages })
  });
  if (!r.ok) return json({ error: "upstream " + r.status }, 502);
  const data = await r.json();
  const raw = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("\n").trim();
  const m = raw.match(/PICKS:[ \t]*([^\n]*)/);
  const picks = m ? m[1].split("|").map(s => s.trim()).filter(s => s && s !== "ריק") : [];
  return json({ reply: raw.replace(/PICKS:[^\n]*\n?/, "").trim(), picks, raw });
}

const catLines = body => (Array.isArray(body.catalog) ? body.catalog : []).slice(0, 150)
  .map(p => `${cut(p.q, 80)} | ${cut(p.n, 80)} | ${cut(p.c, 30)}`).join("\n");

async function claude(env, payload) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 1400, ...payload })
  });
  if (!r.ok) throw new Error("upstream " + r.status + " " + (await r.text().catch(() => "")).slice(0, 300));
  const d = await r.json();
  return (d.content || []).filter(b => b.type === "text").map(b => b.text).join("\n").trim();
}

function pickJSON(t) {
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  const raw = t.slice(a, b + 1);
  try { return JSON.parse(raw); } catch {}
  // תיקון: גרשיים בתוך טקסט (ס"מ, "מילה במרכאות") שוברים JSON. גרשיים שלא סוגרים מחרוזת מקבלים escape.
  let out = "", inStr = false;
  for (let k = 0; k < raw.length; k++) {
    const c = raw[k];
    if (inStr && c === "\\") { out += c + (raw[k + 1] || ""); k++; continue; }
    if (c === '"') {
      if (!inStr) { inStr = true; out += c; continue; }
      let m = k + 1; while (m < raw.length && /\s/.test(raw[m])) m++;
      let close = m >= raw.length || "}]".includes(raw[m]);
      if (!close && (raw[m] === "," || raw[m] === ":")) { let n = m + 1; while (n < raw.length && /\s/.test(raw[n])) n++; close = n >= raw.length || /["{\[\]}\d\-tfn]/.test(raw[n]); }
      if (close) { inStr = false; out += c; } else out += '\\"';
      continue;
    }
    out += (inStr && (c === "\n" || c === "\r")) ? " " : c;
  }
  try { return JSON.parse(out.replace(/,\s*([\]}])/g, "$1")); } catch {}
  // תשובה שנחתכה באמצע: סוגרים את המערכים והאובייקטים שנשארו פתוחים
  let cut2 = out.slice(0, out.lastIndexOf("}") + 1), st = [], q = false;
  for (let k = 0; k < cut2.length; k++) { const c = cut2[k]; if (q) { if (c === "\\") k++; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === "{" || c === "[") st.push(c); else if (c === "}" || c === "]") st.pop(); }
  return JSON.parse((cut2 + st.reverse().map(c => c === "{" ? "}" : "]").join("")).replace(/,\s*([\]}])/g, "$1"));
}

async function guard(req, env) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: "no key" }, 500);
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  try { return await req.json(); } catch { return json({ error: "bad json" }, 400); }
}

// סורק חדר: הלקוח מעלה תמונה של חדר ומקבל הצעת שדרוג ממוצרי הקטלוג
async function room(req, env) {
  const body = await guard(req, env);
  if (body instanceof Response) return body;
  const m = String(body.image || "").match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m || m[2].length > 2_000_000) return json({ error: "bad image" }, 400);
  const system = langLine(body.lang) + `אתה מעצב פנים ומומחה קניות של "Findly". הלקוח שלח תמונה של חדר בבית.
החזר JSON בלבד, בלי טקסט נוסף, במבנה:
{"room":"איזה חדר זה, 2-4 מילים","vibe":"משפט קצר ומחמיא על מה שכבר טוב בחדר","ideas":["3 רעיונות שדרוג קצרים ומעשיים"],"picks":[{"q":"מזהה מהקטלוג","why":"למה זה מתאים לחדר הזה, משפט אחד"}]}
כללים: עברית פשוטה. 2-4 מוצרים, רק מזהים שמופיעים בקטלוג. בלי מחירים, מותגים או הבטחות. אם התמונה אינה חדר או חלל בבית, החזר {"room":"","vibe":"","ideas":[],"picks":[]}. אל תתאר אנשים שמופיעים בתמונה.
הקטלוג (מזהה | שם | מחלקה):
${catLines(body)}`;
  try {
    const t = await claude(env, { system, messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } },
      { type: "text", text: "מה אפשר לשדרג בחדר הזה?" }] }] });
    return json(pickJSON(t));
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}

// רשימת קניות חכמה: הלקוח כותב מטרה ומקבל רשימה מלאה מהקטלוג
async function smartList(req, env) {
  const body = await guard(req, env);
  if (body instanceof Response) return body;
  const goal = cut(body.goal, 200).trim();
  if (!goal) return json({ error: "no goal" }, 400);
  const system = langLine(body.lang) + `אתה מומחה קניות של "Findly". הלקוח מתאר מטרה (למשל לידה ראשונה, דירה חדשה, חדר כושר בבית).
בנה לו רשימת קניות מסודרת מתוך הקטלוג בלבד. החזר JSON בלבד:
{"title":"כותרת קצרה לרשימה","items":[{"q":"מזהה מהקטלוג","why":"למה צריך את זה, עד 10 מילים"}],"tip":"טיפ אחד חשוב, משפט אחד"}
4-10 פריטים, מסודרים מהחשוב ביותר. רק מזהים מהקטלוג. בלי מחירים ומותגים. עברית פשוטה.
הקטלוג (מזהה | שם | מחלקה):
${catLines(body)}`;
  try {
    const t = await claude(env, { system, messages: [{ role: "user", content: goal }] });
    return json(pickJSON(t));
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}

// ===== השוואת מוצרים =====
async function compare(req, env) {
  const body = await guard(req, env);
  if (body instanceof Response) return body;
  const f = x => `${cut(x?.n, 80)} (${cut(x?.c, 30)}): ${cut(x?.d, 200)} | מה לבדוק: ${cut(x?.t, 160)}`;
  const system = langLine(body.lang) + `אתה מומחה קניות של "Findly". השווה בין שני סוגי מוצרים לקונה ישראלי, בעברית פשוטה.
החזר JSON בלבד: {"diff":["2-4 הבדלים עיקריים, משפט קצר כל אחד"],"a_for":"למי מתאים המוצר הראשון, משפט אחד","b_for":"למי מתאים המוצר השני, משפט אחד","verdict":"המלצה קצרה איך להחליט"}
בלי מחירים, מותגים, דירוגים או עובדות שאינך בטוח בהן.`;
  try {
    const t = await claude(env, { system, messages: [{ role: "user", content: `מוצר ראשון: ${f(body.a)}\nמוצר שני: ${f(body.b)}` }] });
    return json(pickJSON(t));
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}

// ===== רשימת מתנות (נשמרת ב-Durable Object) =====
const regStub = env => env.REG.get(env.REG.idFromName("main"));
async function regDO(env, op, data) {
  const r = await regStub(env).fetch("https://reg/" + op, { method: "POST", body: JSON.stringify(data) });
  return new Response(r.body, { status: r.status, headers: { "content-type": "application/json; charset=utf-8" } });
}
async function regCreate(req, env) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const items = [...new Set((Array.isArray(b.items) ? b.items : []).map(q => cut(q, 100)).filter(Boolean))].slice(0, 60);
  if (!items.length) return json({ error: "no items" }, 400);
  return regDO(env, "create", { title: cut(b.title, 60), name: cut(b.name, 40), occasion: cut(b.occasion, 30), items });
}
async function regTake(req, env, id) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  return regDO(env, "take", { id, q: cut(b.q, 100) });
}
const rid = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("");

export class Registry {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(req) {
    const op = new URL(req.url).pathname.slice(1);
    const b = await req.json();
    const s = this.ctx.storage;
    if (op === "create") {
      let id; do { id = rid(8); } while (await s.get("l:" + id));
      const key = rid(20);
      await s.put("l:" + id, { title: b.title, name: b.name, occasion: b.occasion, key, created: Date.now(), items: b.items.map(q => ({ q, t: 0 })) });
      return json({ id, key });
    }
    if (["qinc", "qtop", "hinc", "rlinc", "ptall", "ptset", "tget", "tput", "screate", "sget", "slist", "sact", "ssearch", "madd", "mlist", "pcreate", "pget", "pupdate", "pmark", "cinc", "cget", "ctop", "uadd", "uconf", "uget", "uset", "ulist", "useen", "unl", "ustats", "ycreate", "ysync", "vinc", "vstats", "eadd", "elist", "eget", "eupd", "edel", "eunread", "oadd", "cfgget", "cfgset", "uall", "dput", "dget"].includes(op)) return this.more(op, b);
    const L = await s.get("l:" + b.id);
    if (!L) return json({ error: "not found" }, 404);
    if (op === "get") return json({ title: L.title, name: L.name, occasion: L.occasion, items: L.items.map(i => ({ q: i.q, t: !!i.t })) });
    if (op === "take") {
      const it = L.items.find(i => i.q === b.q);
      if (!it) return json({ error: "no item" }, 404);
      if (it.t) return json({ error: "taken" }, 409);
      it.t = Date.now();
      await s.put("l:" + b.id, L);
      return json({ ok: true });
    }
    return json({ error: "bad op" }, 400);
  }
  async more(op, b) {
    const s = this.ctx.storage;
    if (op === "tget") { const keys = (b.keys || []).slice(0, 128); const m = await s.get(keys); return json(Object.fromEntries(m)); }
    if (op === "tput") { const e = Object.entries(b.map || {}).slice(0, 128); if (e.length) await s.put(Object.fromEntries(e)); return json({ ok: true }); }
    if (op === "screate") {
      let id; do { id = rid(8); } while (await s.get("s:" + id));
      const key = rid(20);
      await s.put("s:" + id, { ...b.cat, id, key, approved: false, created: Date.now() });
      return json({ id, key });
    }
    if (op === "sget") { const c = await s.get("s:" + b.id); return c ? json(c) : json({ error: "not found" }, 404); }
    if (op === "slist") {
      const out = [];
      for (const [, c] of await s.list({ prefix: "s:", limit: 2000 })) if (b.all || c.approved) out.push(c);
      out.sort((x, y) => y.created - x.created);
      return json(out.slice(0, b.limit || 50));
    }
    if (op === "sact") {
      const c = await s.get("s:" + b.id);
      if (!c) return json({ error: "not found" }, 404);
      if (b.act === "approve") { c.approved = true; await s.put("s:" + b.id, c); }
      else if (b.act === "hide") { c.approved = false; await s.put("s:" + b.id, c); }
      else if (b.act === "delete") await s.delete("s:" + b.id);
      return json({ ok: true });
    }
    if (op === "rlinc") { const k = "rl:" + b.k, n = ((await s.get(k)) || 0) + 1; await s.put(k, n); if (Math.random() < 0.002) { const today = "rl:" + b.k.slice(0, 10); const old = [...(await s.list({ prefix: "rl:", limit: 1000 })).keys()].filter(x => !x.startsWith(today)); if (old.length) await s.delete(old.slice(0, 128)); } return json({ n }); }
    if (op === "ptall") { const o = {}; for (const [k, v] of await s.list({ prefix: "pt:", limit: 2000 })) o[k.slice(3)] = v; return json(o); }
    if (op === "ptset") { if (b.v) await s.put("pt:" + b.d, b.v); else await s.delete("pt:" + b.d); return json({ ok: true }); }
    if (op === "cinc") { const k = "c:" + b.m + ":" + b.d; await s.put(k, ((await s.get(k)) || 0) + 1); return json({ ok: true }); }
    if (op === "cget") { const out = {}; for (const m of b.months) out[m] = (await s.get("c:" + m + ":" + b.d)) || 0; return json(out); }
    if (op === "ctop") { const out = []; for (const [k, v] of await s.list({ prefix: "c:" + b.m + ":", limit: 5000 })) out.push([k.split(":").slice(2).join(":"), v]); return json(out.sort((a, c) => c[1] - a[1]).slice(0, 100)); }
    if (op === "pcreate") { let id; do { id = rid(8); } while (await s.get("p:" + id)); const key = rid(20); await s.put("p:" + id, { ...b.proj, key, created: Date.now() }); return json({ id, key }); }
    if (op === "pget") { const P = await s.get("p:" + b.id); if (!P) return json({ error: "not found" }, 404); const { key, ...pub } = P; return json(pub); }
    if (op === "pupdate") { const P = await s.get("p:" + b.id); if (!P) return json({ error: "not found" }, 404); if (P.key !== b.key) return json({ error: "denied" }, 403); const old = new Map(P.items.map(i => [i.n + "|" + i.r, i.b])); b.proj.items.forEach(i => { if (old.get(i.n + "|" + i.r)) i.b = true; }); await s.put("p:" + b.id, { ...P, ...b.proj, key: P.key, updated: Date.now() }); return json({ ok: true }); }
    if (op === "pmark") { const P = await s.get("p:" + b.id); if (!P) return json({ error: "not found" }, 404); const it = P.items[b.i]; if (!it) return json({ error: "no item" }, 404); it.b = !!b.b; await s.put("p:" + b.id, P); return json({ ok: true }); }
    if (op === "qinc") { const k = "q:" + b.w, m = (await s.get(k)) || {}; m[b.q] = (m[b.q] || 0) + 1; const e = Object.entries(m); if (e.length > 600) { e.sort((a, c) => c[1] - a[1]); await s.put(k, Object.fromEntries(e.slice(0, 400))); } else await s.put(k, m); return json({ ok: true }); }
    if (op === "qtop") { const m1 = (await s.get("q:" + b.w)) || {}, m0 = (await s.get("q:" + b.pw)) || {}; const all = {}; for (const [k, v] of Object.entries(m0)) all[k] = (all[k] || 0) + v * 0.5; for (const [k, v] of Object.entries(m1)) all[k] = (all[k] || 0) + v; return json(Object.entries(all).filter(([, v]) => v >= 2).sort((a, c) => c[1] - a[1]).slice(0, 40)); }
    if (op === "vinc") {
      if (!(await s.get("fix1"))) { // ניקוי חד-פעמי: ביקורים של בדיקות אוטומטיות שנספרו בטעות
        await s.delete(["v:2026-12-14", "v:2026-12-15"]);
        const bad = []; for (const [k] of await s.list({ prefix: "vp:2026-12:", limit: 5000 })) if (/\/best|^vp:2026-12:\/(robots|admin)/.test(k)) bad.push(k);
        for (let i = 0; i < bad.length; i += 128) await s.delete(bad.slice(i, i + 128));
        await s.put("fix1", 1);
      }
      const k = "v:" + b.d, v = (await s.get(k)) || { v: 0, f: 0, q: 0 };
      if (b.f) v.f++; else { v.v++; if (b.q) v.q++; }
      await s.put(k, v);
      if (b.p) { const pk = "vp:" + b.d.slice(0, 7) + ":" + b.p; await s.put(pk, ((await s.get(pk)) || 0) + 1); }
      return json({ ok: true });
    }
    if (op === "hinc") { const k = "h:" + b.d, v = (await s.get(k)) || { h: 0, u: 0, s: {} }; v.h++; if (b.u) { v.u++; if (b.s) v.s[b.s] = (v.s[b.s] || 0) + 1; } await s.put(k, v); return json({ ok: true }); }
    if (op === "vstats") {
      const days = []; for (let i = 0; i < 30; i++) days.push(new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10));
      const m = await s.get(days.map(d => "v:" + d));
      const pages = []; for (const [k, v] of await s.list({ prefix: "vp:" + days[0].slice(0, 7) + ":", limit: 3000 })) pages.push([k.split(":").slice(2).join(":"), v]);
      const hm = await s.get(days.map(d => "h:" + d));
      return json({ human: days.map(d => [d, hm.get("h:" + d) || { h: 0, u: 0, s: {} }]), days: days.map(d => [d, m.get("v:" + d) || { v: 0, f: 0, q: 0 }]), pages: pages.sort((a, c) => c[1] - a[1]).slice(0, 25) });
    }
    if (op === "eadd") { const k = "e:" + String(9e15 - Date.now()).padStart(16, "0") + ":" + b.m.id; await s.put(k, b.m); await s.put("ei:" + b.m.id, k); return json({ ok: true }); }
    if (op === "elist") { const out = []; for (const [, m] of await s.list({ prefix: b.sent ? "o:" : "e:", limit: 200 })) out.push({ id: m.id, from: m.from, to: m.to, subject: m.subject, date: m.date, read: !!m.read, snip: (m.text || "").slice(0, 140), hs: m.he ? m.he.s : "", hsum: m.he ? m.he.sum : "" }); return json(out); }
    if (op === "eget") { const k = await s.get((b.sent ? "oi:" : "ei:") + b.id); if (!k) return json({ error: "nf" }); const m = await s.get(k); if (m && !b.sent && !m.read) { m.read = true; await s.put(k, m); } return json(m || { error: "nf" }); }
    if (op === "eupd") { const k = await s.get("ei:" + b.id); if (!k) return json({ error: "nf" }); const m = await s.get(k); if (m) { m.he = b.he; await s.put(k, m); } return json({ ok: true }); }
    if (op === "edel") { const ik = (b.sent ? "oi:" : "ei:") + b.id; const k = await s.get(ik); if (k) await s.delete([k, ik]); return json({ ok: true }); }
    if (op === "eunread") { let n = 0; for (const [, m] of await s.list({ prefix: "e:", limit: 300 })) if (!m.read) n++; return json({ n }); }
    if (op === "oadd") { const k = "o:" + String(9e15 - Date.now()).padStart(16, "0") + ":" + b.m.id; await s.put(k, b.m); await s.put("oi:" + b.m.id, k); return json({ ok: true }); }
    if (op === "cfgget") return json((await s.get("cfg")) || {});
    if (op === "cfgset") { const c = (await s.get("cfg")) || {}; Object.assign(c, b.cfg); await s.put("cfg", c); return json(c); }
    if (op === "uall") { const out = []; for (const [, u] of await s.list({ prefix: "u:", limit: 5000 })) out.push({ email: u.email, confirmed: !!u.confirmed, confAt: u.confAt || 0, news: !!u.news, lang: u.lang || "", alerts: (u.alerts || []).map(a => ({ n: a.n || a.q, max: a.max || 0, cur: a.cur || "", last: a.last || 0, created: a.created || 0 })), created: u.created }); return json(out.sort((a, c) => (c.created || 0) - (a.created || 0))); }
    if (op === "dput") { const now = Date.now(); const cur = ((await s.get("dl")) || []).filter(d => now - d.at < 36 * 3600e3); const ids = new Set(b.list.map(d => d.id)); const out = [...b.list, ...cur.filter(d => !ids.has(d.id))].slice(0, 60); await s.put("dl", out); return json({ n: out.length }); }
    if (op === "dget") { const now = Date.now(); return json(((await s.get("dl")) || []).filter(d => now - d.at < 36 * 3600e3)); }
    if (op === "wadd") { const n = (await s.get("wcount")) || 0; if (n > 20000) return json({ error: "full" }); let id; do { id = rid(10); } while (await s.get("wq:" + id)); const it = { id, t: rid(24), q: b.q, email: b.email, lang: b.lang || "he", country: b.country || "US", confirmed: false, status: "new", tries: 0, created: Date.now() }; await s.put("wq:" + id, it); await s.put("wcount", n + 1); return json(it); }
    if (op === "wget") { const it = await s.get("wq:" + b.id); if (!it || (b.t !== undefined && it.t !== b.t)) return json({ error: "bad" }); return json(it); }
    if (op === "wupd") { const it = await s.get("wq:" + b.id); if (!it || (b.t !== undefined && it.t !== b.t)) return json({ error: "bad" }); Object.assign(it, b.set || {}); await s.put("wq:" + b.id, it); return json(it); }
    if (op === "wlist") { const out = []; for (const [, it] of await s.list({ prefix: "wq:", limit: 3000 })) out.push(it); return json(out.sort((a, c) => c.created - a.created)); }
    if (op === "uadd") {
      const ek = "ue:" + b.email; let id = await s.get(ek); let u = id ? await s.get("u:" + id) : null;
      if (!u) { const n = (await s.get("ucount")) || 0; if (n > 50000) return json({ error: "full" }); do { id = rid(10); } while (await s.get("u:" + id)); u = { id, email: b.email, t: rid(24), confirmed: false, news: false, alerts: [], lang: b.lang || "he", created: Date.now() }; await s.put(ek, id); await s.put("ucount", n + 1); }
      if (b.news) u.news = true;
      if (b.alert) { u.alerts = u.alerts.filter(a => a.q !== b.alert.q); u.alerts.unshift({ id: rid(6), ...b.alert, created: Date.now() }); u.alerts = u.alerts.slice(0, 30); }
      await s.put("u:" + id, u); return json({ id, t: u.t, confirmed: u.confirmed });
    }
    if (op === "uconf") { const u = await s.get("u:" + b.id); if (!u || u.t !== b.t) return json({ error: "bad" }); const was = !!u.confirmed; if (!was) { u.confirmed = true; u.confAt = Date.now(); await s.put("u:" + b.id, u); } return json({ ok: true, email: u.email, was }); }
    if (op === "uget") { const u = await s.get("u:" + b.id); if (!u || u.t !== b.t) return json({ error: "bad" }); return json({ email: u.email, news: u.news, alerts: u.alerts.map(a => ({ id: a.id, q: a.q, n: a.n, max: a.max, cur: a.cur })) }); }
    if (op === "uset") {
      const u = await s.get("u:" + b.id); if (!u || u.t !== b.t) return json({ error: "bad" });
      if (b.off) { await s.delete(["u:" + b.id, "ue:" + u.email]); await s.put("ucount", Math.max(0, ((await s.get("ucount")) || 1) - 1)); return json({ ok: true }); }
      if (typeof b.news === "boolean") u.news = b.news;
      if (b.del) u.alerts = u.alerts.filter(a => a.id !== b.del);
      await s.put("u:" + b.id, u); return json({ ok: true });
    }
    if (op === "ulist") { const out = []; for (const [, u] of await s.list({ prefix: "u:", limit: 5000 })) if (u.confirmed) out.push(u); return json(out); }
    if (op === "useen") { const u = await s.get("u:" + b.id); if (!u) return json({ ok: false }); const a = u.alerts.find(x => x.id === b.aid); if (a) { a.seen = a.seen ? Math.min(a.seen, b.seen) : b.seen; if (b.last) { a.last = b.last; a.seen = b.seen; } } await s.put("u:" + b.id, u); return json({ ok: true }); }
    if (op === "unl") { const u = await s.get("u:" + b.id); if (u) { u.nl = Date.now(); await s.put("u:" + b.id, u); } return json({ ok: true }); }
    if (op === "ustats") { let n = 0, c = 0, a = 0, nw = 0; for (const [, u] of await s.list({ prefix: "u:", limit: 5000 })) { n++; if (u.confirmed) { c++; a += u.alerts.length; if (u.news) nw++; } } return json({ total: n, confirmed: c, alerts: a, newsletter: nw }); }
    if (op === "ycreate") { let id; do { id = rid(10); } while (await s.get("y:" + id)); const key = rid(24); await s.put("y:" + id, { key, data: b.data, at: Date.now() }); return json({ id, key }); }
    if (op === "ysync") { const y = await s.get("y:" + b.id); if (!y || y.key !== b.key) return json({ error: "denied" }); if (b.data) { y.data = b.data; y.at = Date.now(); await s.put("y:" + b.id, y); } return json({ data: y.data, at: y.at }); }
    if (op === "madd") { await s.put("m:" + Date.now() + ":" + rid(4), { ...b.msg, at: Date.now() }); return json({ ok: true }); }
    if (op === "mlist") { const out = []; for (const [, m] of await s.list({ prefix: "m:", reverse: true, limit: 200 })) out.push(m); return json(out); }
    if (op === "ssearch") {
      const words = (b.words || []).map(w => String(w).toLowerCase()).filter(w => w.length > 1).slice(0, 8);
      const hits = [];
      for (const [, c] of await s.list({ prefix: "s:", limit: 2000 })) {
        if (!c.approved) continue;
        for (const it of c.items || []) {
          const t = (it.n + " " + (it.d || "")).toLowerCase();
          const sc = words.filter(w => t.includes(w)).length;
          if (sc) hits.push([sc, { n: it.n, p: it.p, u: it.u, i: it.i, store: c.store, cid: c.id, lang: c.lang }]);
        }
      }
      return json(hits.sort((a, b) => b[0] - a[0]).slice(0, 8).map(h => h[1]));
    }
    return json({ error: "bad op" }, 400);
  }
}

// ===== קודי שותף לפי מדינה =====
// AMAZON_TAGS (Text) ב-Cloudflare, למשל: {"co.uk":"bayitmale-21","de":"bayitmale0b-21"}
function tags(env) {
  let t = {};
  try { t = JSON.parse(env.AMAZON_TAGS || "{}") || {}; } catch {}
  if (env.AMAZON_TAG && !t.com) t.com = env.AMAZON_TAG;
  const out = {};
  for (const [k, v] of Object.entries(t)) if (/^[a-z.]{2,8}$/.test(k) && /^[\w-]{1,40}$/.test(String(v))) out[k] = String(v);
  return out;
}

// ===== תרגום חיפוש לאנגלית (לחיפוש באמזון) =====
async function q2en(req, env) {
  const body = await guard(req, env);
  if (body instanceof Response) return body;
  const q = cut(body.q, 80).trim();
  if (!q) return json({ en: "" });
  try {
    const t = await claude(env, { max_tokens: 40, system: "Translate the Hebrew shopping search into a short English Amazon search query (2-6 words). Reply with the query only, no quotes.", messages: [{ role: "user", content: q }] });
    return json({ en: cut(t.split("\n")[0].replace(/["']/g, ""), 80) });
  } catch (e) { return json({ en: "" }); }
}

// ===== שפות =====
const LN = { en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", ru: "Russian", ar: "Arabic", tr: "Turkish", nl: "Dutch", pl: "Polish", uk: "Ukrainian", hi: "Hindi", ja: "Japanese", ko: "Korean", zh: "Chinese (Simplified)" };
const langLine = l => (!l || l === "he") ? `IMPORTANT: Write every text meant for the shopper in Hebrew, including product names (brand names may stay in Latin letters). Inside Hebrew text never use the ASCII double quote character; for abbreviations use the Hebrew gershayim ״ (for example ס״מ, ארה״ב). Keep the JSON keys and the PICKS line exactly as specified.\n` : LN[l] ? `IMPORTANT: Write every text meant for the shopper in ${LN[l]}, including product names. Keep the JSON keys and the PICKS line exactly as specified.\n` : "";
const doJSON = async (env, op, data) => (await regStub(env).fetch("https://reg/" + op, { method: "POST", body: JSON.stringify(data) })).json();
async function sha(t) { const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(t)); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 24); }

// ===== תרגום אוטומטי של האתר (נשמר לתמיד) =====
const trHits = new Map();
async function translate(req, env) {
  const ip = req.headers.get("cf-connecting-ip") || "x", now = Date.now();
  const l = (trHits.get(ip) || []).filter(t => now - t < WINDOW); l.push(now); trHits.set(ip, l);
  if (l.length > 80) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const lang = String(b.lang || "");
  if (!LN[lang] && lang !== "he") return json({ error: "lang" }, 400);
  return json({ map: await translateStrings(env, lang, Array.isArray(b.items) ? b.items : []) });
}
const heShare = t => { const L = (String(t).match(/[\p{L}]/gu) || []).length; return L ? (String(t).match(/[\u0590-\u05FF]/g) || []).length / L : 0; };
// גיבוב מהיר (בלי crypto) למפתחות תרגום של דפים שלמים – חוסך זמן מעבד
const fnv = t => { let a = 0x811c9dc5, b = 0x01000193 ^ t.length; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519); } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + t.length.toString(36); };
async function translateStrings(env, lang, list, fast = false, budget = null) {
  const items = [...new Set(list.map(x => cut(x, 400).trim()).filter(Boolean))].slice(0, 300);
  const keys = fast ? items.map(t => "lx2:" + lang + ":" + fnv(t)) : await Promise.all(items.map(t => sha(t).then(h => (lang === "he" ? "t2:" : "t:") + lang + ":" + h)));
  const map = {}, miss = [];
  for (let i = 0; i < items.length; i += 128) {
    const got = await doJSON(env, "tget", { keys: keys.slice(i, i + 128) });
    items.slice(i, i + 128).forEach((t, j) => { const v = got[keys[i + j]]; if (v != null) map[t] = v; else miss.push(i + j); });
  }
  if (miss.length && env.ANTHROPIC_API_KEY) {
    for (let i = 0; i < miss.length; i += 60) {
      if (budget && budget.n <= 0) break;
      const part = miss.slice(i, i + 60);
      if (budget) budget.n -= part.length;
      try {
        const t = await claude(env, { max_tokens: 6000, system: `Translate each string in the JSON array into ${LN[lang] || "Hebrew"}. These are UI texts and product texts of an online shopping site. Only where the text literally contains "בית מלא", write "Findly" instead. Never add the word "Findly" anywhere else. Keep every product brand and model name exactly as written in the source (for example "BalanceFrom", "LG", "Heyday"); never replace or invent a brand. Keep numbers, symbols, URLs and emoji. Keep it short and natural. Reply with a JSON array of the same length and order, nothing else.`, messages: [{ role: "user", content: JSON.stringify(part.map(k => items[k])) }] });
        const arr = JSON.parse(t.slice(t.indexOf("["), t.lastIndexOf("]") + 1));
        if (Array.isArray(arr) && arr.length === part.length) {
          const put = {};
          part.forEach((k, j) => { const src = items[k]; let v = cut(arr[j], 800); if (/findly/i.test(v) && !/findly|בית מלא/i.test(src)) v = src; if (lang !== "he" && heShare(v) > 0.3) return; map[src] = v; put[keys[k]] = v; });
          await doJSON(env, "tput", { map: put });
        }
      } catch (e) {}
    }
  }
  return map;
}

// ===== חיפוש AI לכל מוצר =====
async function find(req, env) {
  const body = await guard(req, env);
  if (body instanceof Response) return body;
  const q = cut(body.q, 120).trim();
  if (!q) return json({ error: "no q" }, 400);
  const country = cut(body.country, 2).replace(/[^A-Z]/g, "") || "US";
  const words = q.toLowerCase().split(/\s+/);
  const b2b = !!body.b2b;
  const localP = doJSON(env, "ssearch", { words }).catch(() => []);
  const system = langLine(body.lang || "he") + (b2b ? `You are Findly's B2B sourcing expert. A business (country: ${country}) is looking for wholesale suppliers or manufacturers. In "why" say who it fits (order size, use); in "check" list what to verify with suppliers (MOQ, certifications, samples, lead time, shipping terms). "shops" must be B2B marketplaces or well-known manufacturers' directories.
` : "") + `You are the shopping expert of Findly, a global AI shopping search. The shopper (country: ${country}) searches for something.
Return JSON only: {"dept":"the single best matching department name, copied exactly from this list: ${CATEG.filter(c => !c.b2b).map(c => c.n).join(" | ")}","intro":"one helpful sentence","related":["3-6 short names of accessories or complementary products people usually buy with it"],"shops":[{"name":"store name","domain":"store domain, e.g. example.com"}],"items":[{"name":"specific product type (you may use a well-known product category or model family)","why":"who it fits, one sentence","check":"what to check before buying, one sentence","level":"budget, mid or premium (price level of this option compared to the others)","pro":"main advantage, up to 6 words","con":"main drawback, up to 6 words","query":"short English search query for online stores"}]}
3-6 items, ordered from best fit. "shops": 3-8 real, well-known online stores that sell this kind of product and serve shoppers in ${country} (specialty stores first; local stores of that country are welcome). Only include stores you are highly confident really exist with exactly that domain; never guess a domain; fewer is better than wrong.. No prices, ratings, reviews or facts you are not sure of. If the language is not specified above, write in Hebrew.`;
  try {
    const [t, local] = await Promise.all([claude(env, { max_tokens: 3200, system, messages: [{ role: "user", content: q }] }), localP]);
    const j = pickJSON(t);
    const shops0 = (j.shops || []).slice(0, 8).map(x => ({ name: cut(x.name, 40), domain: cut(String(x.domain || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0], 60) })).filter(x => x.name && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x.domain));
    const known = d => STORES.some(x => d === x.d || d.endsWith("." + x.d));
    const alive = async d => { if (known(d)) return true; try { const r = await fetch("https://" + d, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(1800) }); return r.status < 500; } catch { try { const r = await fetch("https://www." + d, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(1500) }); return r.status < 500; } catch { return false; } } };
    const ok = await Promise.all(shops0.map(x => alive(x.domain)));
    const shops = shops0.filter((x, i) => ok[i]).sort((a, b) => known(b.domain) - known(a.domain));
    return json({ dept: CATEG.some(c => c.n === j.dept) ? j.dept : "", intro: cut(j.intro, 300), related: (j.related || []).slice(0, 6).map(x => cut(x, 60)), shops, items: (j.items || []).slice(0, 6).map(x => ({ name: cut(x.name, 100), why: cut(x.why, 240), check: cut(x.check, 240), level: ["budget", "mid", "premium"].includes(x.level) ? x.level : "", pro: cut(x.pro, 80), con: cut(x.con, 80), query: cut(x.query, 100) })), local });
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}

// ===== פורטל ספקים: קטלוג אוטומטי =====
const okUrl = u => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href.slice(0, 500) : ""; } catch { return ""; } };
async function supShowcase(env, limit = 8) {
  try { return (await doJSON(env, "slist", { limit })).map(c => ({ id: c.id, store: c.store, intro: c.intro || c.desc, country: c.country, lang: c.lang, img: (c.items || []).find(i => i.i)?.i || "", created: c.created })); }
  catch { return []; }
}
async function supCreate(req, env) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 100).map(x => ({ n: cut(x.n, 120).trim(), p: cut(x.p, 30).trim(), u: okUrl(x.u), i: okUrl(x.i), d: cut(x.d, 300).trim() })).filter(x => x.n && x.u);
  const cat = { store: cut(b.store, 80).trim(), site: okUrl(b.site), country: cut(b.country, 2).replace(/[^A-Z]/g, ""), email: cut(b.email, 120).trim(), desc: cut(b.desc, 500).trim(), items };
  if (!cat.store || !cat.site || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cat.email)) return json({ error: "missing" }, 400);
  if (!items.length) return json({ error: "no items" }, 400);
  if (env.ANTHROPIC_API_KEY) {
    try {
      const t = await claude(env, { max_tokens: 400, system: `You write a short catalog intro for an online store listed on Findly. Return JSON only: {"lang":"ISO 639-1 code of the store's own text","intro":"2 short inviting sentences about the store, in the store's language, based only on the given info"}`, messages: [{ role: "user", content: JSON.stringify({ store: cat.store, desc: cat.desc, products: items.slice(0, 15).map(i => i.n) }) }] });
      const j = pickJSON(t); cat.lang = cut(j.lang, 5).replace(/[^a-z-]/g, ""); cat.intro = cut(j.intro, 400);
    } catch {}
  }
  return json(await doJSON(env, "screate", { cat }));
}
async function admin(req, env, act) {
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const ak = String(env.ADMIN_KEY || "").trim();
  if (!ak || String(b.key || "").trim() !== ak) return json({ error: "denied" }, 403);
  if (act === "list" && b.what === "msgs") return json(await doJSON(env, "mlist", {}));
  if (act === "list" && b.what === "mails") return json(await doJSON(env, "elist", { sent: !!b.sent }));
  if (act === "list" && b.what === "mail") {
    const m = await doJSON(env, "eget", { id: cut(b.id, 12), sent: !!b.sent });
    if (m && !m.error && !b.sent && m.he === undefined) {
      const txt = m.text || String(m.html || "").replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, "").replace(/<br\s*\/?>|<\/p>|<\/div>|<\/tr>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ");
      try { m.he = await heMail(env, m.subject || "", txt); await doJSON(env, "eupd", { id: m.id, he: m.he }); } catch {}
    }
    return json(m);
  }
  if (act === "list" && b.what === "subs") return json(await doJSON(env, "uall", {}));
  if (act === "list" && b.what === "wants") { const l = await doJSON(env, "wlist", {}); return json((Array.isArray(l) ? l : []).map(x => ({ id: x.id, q: x.q, email: x.email, status: x.status, confirmed: x.confirmed, created: x.created, tries: x.tries || 0, found: (x.found || []).length }))); }
  if (act === "list" && b.what === "cfg") { const c = await doJSON(env, "cfgget", {}); const u = await doJSON(env, "eunread", {}); return json({ ...c, unread: u.n, mail: mailOn(env), ebay: !!env.EBAY_CLIENT_ID, amazon: env.AMAZON_TAG || "", skim: env.SKIMLINKS_ID || "", sovrn: !!env.SOVRN_KEY, ali: !!env.ALI_SHORTKEY, ai: !!env.ANTHROPIC_API_KEY }); }
  if (act === "act" && b.act === "maildel") return json(await doJSON(env, "edel", { id: cut(b.id, 12), sent: !!b.sent }));
  if (act === "act" && b.act === "tr") {
    const to = b.to === "en" ? "English" : "Hebrew", txt = cut(String(b.text || ""), 12000);
    if (!txt.trim()) return json({ text: "" });
    try { const t = await claude(env, { max_tokens: 4000, system: `Translate the user's email into natural, polite ${to}. Keep names, email addresses, links, numbers and line breaks. Reply with the translation only, no notes.`, messages: [{ role: "user", content: txt }] }); return json({ text: t }); }
    catch (e) { return json({ error: "tr" }, 502); }
  }
  if (act === "act" && b.act === "send") return json(await adminSend(env, b));
  if (act === "act" && b.act === "campaign") return json(await adminCampaign(env, b));
  if (act === "act" && b.act === "cfg") { const f = cut(b.fwd, 200).trim().toLowerCase(); if (f && !okEmail(f)) return json({ error: "email" }, 400); const c = { fwd: f }; if (typeof b.autoreply === "boolean") c.autoreply = b.autoreply; return json(await doJSON(env, "cfgset", { cfg: c })); }
  if (act === "list" && b.what === "stats") { const [v, u] = await Promise.all([doJSON(env, "vstats", {}), doJSON(env, "ustats", {})]); return json({ ...v, subs: u, mail: mailOn(env) }); }
  if (act === "list" && b.what === "social") {
    let log = []; try { const g = await doJSON(env, "tget", { keys: ["social:log"] }); log = JSON.parse(g["social:log"] || "null") || SOCIAL_SEED; } catch { log = SOCIAL_SEED; }
    let fb = null;
    const tok = String(env.FB_PAGE_TOKEN || "").trim(), pid = String(env.FB_PAGE_ID || "1510753868794283").replace(/\D/g, "");
    if (tok) {
      try {
        const f = "id,message,created_time,permalink_url,is_published,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)";
        const [r1, r2] = await Promise.all([
          fetch(`https://graph.facebook.com/v21.0/${pid}/posts?fields=${f}&limit=50&access_token=${encodeURIComponent(tok)}`, { signal: AbortSignal.timeout(8000) }).then(r => r.json()),
          fetch(`https://graph.facebook.com/v21.0/${pid}/scheduled_posts?fields=id,message,scheduled_publish_time&limit=50&access_token=${encodeURIComponent(tok)}`, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).catch(() => ({}))
        ]);
        if (r1.error) fb = { error: cut(r1.error.message || "fb", 200) };
        else {
          const posts = (r1.data || []).map(x => ({ id: x.id, text: cut(x.message || "", 300), at: Date.parse(x.created_time) || 0, url: x.permalink_url || "", likes: x.reactions?.summary?.total_count || 0, comments: x.comments?.summary?.total_count || 0, shares: x.shares?.count || 0 }));
          let views = {};
          try {
            const ids = posts.slice(0, 25).map(x => x.id);
            await Promise.all(ids.map(async id => { const r = await fetch(`https://graph.facebook.com/v21.0/${id}/insights?metric=post_impressions_unique,post_clicks&access_token=${encodeURIComponent(tok)}`, { signal: AbortSignal.timeout(6000) }).then(r => r.json()); const m = {}; for (const d of r.data || []) m[d.name] = d.values?.[0]?.value || 0; views[id] = m; }));
          } catch {}
          fb = { posts: posts.map(x => ({ ...x, reach: views[x.id]?.post_impressions_unique || 0, clicks: views[x.id]?.post_clicks || 0 })), scheduled: (r2.data || []).map(x => ({ text: cut(x.message || "", 300), at: (x.scheduled_publish_time || 0) * 1000 })) };
        }
      } catch (e) { fb = { error: "fb" }; }
    }
    let queue = []; try { const q = await doJSON(env, "tget", { keys: ["social:queue"] }); queue = JSON.parse(q["social:queue"] || "[]"); } catch {}
    return json({ log, fb, connected: !!tok, queue });
  }
  if (act === "act" && b.act === "podredo") { const st = await podState(env); let n = 0; for (const [k, id] of Object.entries(st.done || {})) { if (!k.endsWith(":" + b.type)) continue; if (id && id !== "skip") { try { await pf(env, `/shops/${st.shop}/products/${id}.json`, "DELETE"); n++; } catch {} } delete st.done[k]; if (st.ext) delete st.ext[k]; } if (st.cat) delete st.cat[b.type]; await podSave(env, st); return json({ ok: true, deleted: n }); }
  if (act === "act" && b.act === "podreset") { const st = await podState(env); let n = 0; for (const [k, id] of Object.entries(st.done || {})) { if (id && id !== "skip") { try { await pf(env, `/shops/${st.shop}/products/${id}.json`, "DELETE"); n++; } catch {} } } await podSave(env, { shop: st.shop, shopName: st.shopName, bps: st.bps }); return json({ ok: true, deleted: n }); }
  if (act === "act" && b.act === "podreprice") { const st = await podState(env); const out = []; const keys = Object.entries(st.done || {}).filter(([k, id]) => id && id !== "skip" && (!b.premium || podMult(k) > 2)).slice(b.from || 0, (b.from || 0) + 8); for (const [k, id] of keys) { try { const p0 = await podReprice(env, st, id, k); out.push(k + ": " + (p0 / 100)); if (st.ext && st.ext[k]) st.ext[k].p = p0; } catch (e) { out.push(k + ": ✗ " + e.message.slice(0, 120)); } } await podSave(env, st); return json({ ok: true, out, total: Object.entries(st.done || {}).filter(([k, id]) => id && id !== "skip" && (!b.premium || podMult(k) > 2)).length }); }
  if (act === "act" && b.act === "artest") return json(await autoReply(env, { from: cut(b.from, 200), to: "contact@" + SITE(env).slice(8), subject: cut(b.subject, 200), text: cut(b.text, 4000) }, new Uint8Array(0), {}, true) || { skipped: true });
  if (act === "act" && b.act === "podfixdesc") {
    // מתקן תיאורי מוצרים ישנים: מוריד "כולל מע״מ" וזמני משלוח שלא תואמים למדיניות, ושם נוסח אחד שתואם ל-Merchant Center
    const st = await podState(env); if (!st.shop) return json({ error: "no shop" });
    const page = Math.max(1, Math.min(2000, b.page | 0 || 1));
    const l = await pf(env, `/shops/${st.shop}/products.json?limit=50&page=${page}`);
    const BAD = /VAT|all taxes|business days \+ shipping|3[–-]10 business days|כולל מע/i;
    const NEW = "<p>Made to order: production takes about 2–5 business days, then shipping takes about 5–15 days to the US and about 12–35 days to Israel and other countries. The exact shipping cost is shown at checkout before you pay. If your item arrives damaged or wrong, contact us within 30 days for a replacement or refund.</p>";
    let hit = 0, fixed = 0; const errs = [];
    for (const pr of (l.data || [])) {
      const d = String(pr.description || ""); if (!BAD.test(d)) continue; hit++;
      if (b.dry) { if (hit <= 2) errs.push(d.replace(/<[^>]+>/g, " ").slice(0, 300)); continue; }
      const parts = d.split(/(?=<p>)/); const keep = parts.filter(x => !BAD.test(x)); const nd = keep.join("") + NEW;
      try { await pf(env, `/shops/${st.shop}/products/${pr.id}.json`, "PUT", { description: nd }); await pf(env, `/shops/${st.shop}/products/${pr.id}/publish.json`, "POST", { title: false, description: true, images: false, variants: false, tags: false, keyFeatures: false, shipping_template: false }); fixed++; } catch (e) { errs.push(String(e.message).slice(0, 120)); }
    }
    return json({ page, n: (l.data || []).length, last: l.last_page, hit, fixed, errs: errs.slice(0, 3) });
  }
  if (act === "act" && b.act === "podship") {
    // מחירי משלוח אמיתיים מ-Printify לכל סוג מוצר שלנו, לפי מדינה (פריט ראשון ופריט נוסף, בדולר)
    const st = await podState(env); const CC = String(b.cc || "US,IL,AU,AT,BE,CA,DE,FR,GB,IE,IT,NL,ES,CH,SE,DK,NO,NZ,PL,PT").split(",").map(x => x.trim().toUpperCase()).filter(x => /^[A-Z]{2}$/.test(x)).slice(0, 30);
    const pairs = {}; for (const [ty, c] of Object.entries({ ...(st.cat || {}), ...(st.acat || {}) })) if (c && c.bp && c.pp) { const k = c.bp + ":" + c.pp; (pairs[k] = pairs[k] || []).push(ty); }
    const keys = Object.keys(pairs).slice(b.from || 0, (b.from || 0) + 40), out = {};
    for (const k of keys) { const [bp, pp] = k.split(":"); try { const sh = await pf(env, `/catalog/blueprints/${bp}/print_providers/${pp}/shipping.json`); const r = {}; for (const c of CC) { const pr = (sh.profiles || []).find(x => (x.countries || []).includes(c)) || (sh.profiles || []).find(x => (x.countries || []).includes("REST_OF_THE_WORLD")); r[c] = pr ? [pr.first_item?.cost ?? null, pr.additional_items?.cost ?? null, pr.first_item?.currency || sh.currency || ""] : null; } out[k] = { types: pairs[k], r, days: sh.handling_time || null }; } catch (e) { out[k] = { types: pairs[k], err: String(e.message).slice(0, 80) }; } }
    return json({ total: Object.keys(pairs).length, from: b.from || 0, out });
  }
  if (act === "act" && b.act === "podcat") { const st = await podState(env); if (!st.bps) { const l = await pf(env, "/catalog/blueprints.json"); st.bps = (l || []).map(x => [x.id, x.title]); await podSave(env, st); } const re = new RegExp(String(b.q || "").slice(0, 80), "i"); const hits = st.bps.filter(x => re.test(x[1])).slice(0, 60); if (b.bp) { const pps = await pf(env, `/catalog/blueprints/${b.bp}/print_providers.json`); const out = []; for (const pp of (pps || []).slice(0, 3)) { const v = await pf(env, `/catalog/blueprints/${b.bp}/print_providers/${pp.id}/variants.json`); out.push({ pp: pp.id, t: pp.title, n: (v.variants || []).length, ex: (v.variants || []).slice(0, 2).map(x => ({ t: x.title, ph: x.placeholders })) }); } return json({ hits, pps: out }); } return json({ hits }); }
  if (act === "act" && b.act === "podcost") { const st = await podState(env); const fx = await podFx(env); const seen = {}; const out = [];
    for (const [k, id] of Object.entries(st.done || {})) { if (!id || id === "skip") continue; const ty = k.split(":").pop(); const grp = (k.startsWith("aop:") ? "aop:" : "") + ty + ":" + (podMult(k) > 2 ? "P" : "B"); if (seen[grp]) continue; seen[grp] = 1;
      try { const pr = await pf(env, `/shops/${st.shop}/products/${id}.json`); const vs = (pr.variants || []).filter(v => v.is_enabled && v.cost);
        let ship = null; try { const sh = await pf(env, `/catalog/blueprints/${pr.blueprint_id}/print_providers/${pr.print_provider_id}/shipping.json`); const pick = c => { const p = (sh.profiles || []).find(x => (x.countries || []).includes(c)) || (sh.profiles || []).find(x => (x.countries || []).includes("REST_OF_THE_WORLD")); return p ? p.first_item.cost : null; }; ship = { US: pick("US"), IL: pick("IL") }; } catch {}
        out.push({ k, ty, prem: podMult(k) > 2, n: vs.length, cost: [Math.min(...vs.map(v => v.cost)), Math.max(...vs.map(v => v.cost))], price: [Math.min(...vs.map(v => v.price)), Math.max(...vs.map(v => v.price))], ship }); } catch (e) { out.push({ k, err: e.message }); }
      if (out.length >= (b.max || 14)) break; }
    return json({ fx, out }); }
  if (act === "act" && b.act === "podsync") return json(await podSync(env, Math.min(6, parseInt(b.max) || 3)));
  if (act === "list" && b.what === "pod") { const st = await podState(env);
    const clk = {}; for (const k of Object.keys(st.done || {})) { try { const r = await doJSON(env, "cget", { months: ["shopclk"], d: k }); if (r.shopclk) clk[k] = r.shopclk; } catch {} }
    const views = {}; for (let i = 0; i < 7; i++) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); try { const r = await doJSON(env, "cget", { months: ["shopview"], d }); views[d] = r.shopview || 0; } catch {} }
    let orders = null;
    if (env.PRINTIFY_TOKEN && st.shop) { try { const o = await pf(env, `/shops/${st.shop}/orders.json?limit=50`); const fx = await podFx(env); const L = (o.data || []).map(x => { const items = x.line_items || []; const rev = items.reduce((t, i) => t + (i.metadata?.price || 0) * (i.quantity || 1), 0); const cost = items.reduce((t, i) => t + ((i.cost || 0) + (i.shipping_cost || 0)), 0) * fx; return { id: x.id, at: x.created_at, status: x.status, items: items.map(i => (i.metadata?.title || "") + " ×" + (i.quantity || 1)), rev, cost: Math.round(cost), profit: Math.round(rev - cost) }; }); orders = { list: L, n: L.length, rev: L.reduce((t, x) => t + x.rev, 0), cost: L.reduce((t, x) => t + x.cost, 0), profit: L.reduce((t, x) => t + x.profit, 0) }; } catch (e) { orders = { error: String(e.message).slice(0, 200) }; } }
    return json({ orders, aop: AOP.map(d => ({ s: d.s, t: d.t, k: d.k })), clk, views, ext: st.ext || {}, token: !!env.PRINTIFY_TOKEN, shop: st.shopName || "", done: st.done || {}, err: st.err || [], designs: POD.map(d => ({ s: d.s, t: d.t, k: d.k })), cat: Object.fromEntries(Object.entries(st.cat || {}).map(([k, v]) => [k, v.none ? "—" : v.bpn + " · " + v.ppn + " · " + v.vs.length + " וריאנטים"])) }); }
  if (act === "act" && (b.act === "sqadd" || b.act === "sqset" || b.act === "sqdel")) {
    let q = []; try { const g = await doJSON(env, "tget", { keys: ["social:queue"] }); q = JSON.parse(g["social:queue"] || "[]"); } catch {}
    if (b.act === "sqadd") { q = q.filter(x => !(x.url === b.url && x.status === "approved")); q.unshift({ id: rid(8), url: okUrl(b.url) || "", where: cut(b.where, 160), lang: cut(b.lang, 20), text: cut(b.text, 1500), mode: cut(b.mode, 20) || "post", status: "approved", at: Date.now() }); }
    if (b.act === "sqset") q = q.map(x => x.id === b.id ? { ...x, status: cut(b.status, 20) || x.status, note: cut(b.note ?? x.note ?? "", 300), postUrl: b.postUrl ? (okUrl(b.postUrl) || x.postUrl) : x.postUrl, doneAt: b.status === "done" ? Date.now() : x.doneAt } : x);
    if (b.act === "sqdel") q = q.filter(x => x.id !== b.id);
    await doJSON(env, "tput", { map: { "social:queue": JSON.stringify(q.slice(0, 300)) } });
    return json({ ok: true });
  }
  if (act === "act" && (b.act === "slogadd" || b.act === "slogdel" || b.act === "slogset")) {
    let log = []; try { const g = await doJSON(env, "tget", { keys: ["social:log"] }); log = JSON.parse(g["social:log"] || "null") || SOCIAL_SEED; } catch { log = SOCIAL_SEED.slice(); }
    if (b.act === "slogadd") log.unshift({ id: rid(8), where: cut(b.where, 120), kind: cut(b.kind, 20) || "group", url: okUrl(b.url) || "", text: cut(b.text, 500), at: Number(b.at) || Date.now(), status: cut(b.status, 40) || "פורסם", likes: Math.max(0, parseInt(b.likes) || 0), comments: Math.max(0, parseInt(b.comments) || 0) });
    if (b.act === "slogdel") log = log.filter(x => x.id !== b.id);
    if (b.act === "slogset") log = log.map(x => x.id === b.id ? { ...x, status: cut(b.status ?? x.status, 40), likes: Math.max(0, parseInt(b.likes ?? x.likes) || 0), comments: Math.max(0, parseInt(b.comments ?? x.comments) || 0), url: b.url ? (okUrl(b.url) || x.url) : x.url } : x);
    await doJSON(env, "tput", { map: { "social:log": JSON.stringify(log.slice(0, 500)) } });
    return json({ ok: true });
  }
  if (act === "list" && b.what === "post") {
    let H = []; try { H = await ebayDeals(env); } catch {}
  { const seen = new Set(); H = H.filter(d => { const k = String(d.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 45); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; }); }
    let fx = null; try { fx = await fxRates(env); } catch {}
    H = H.slice().sort((x, y) => y.pct - x.pct).slice(0, 8);
    let M = {}; try { M = await translateStrings(env, "he", H.map(d => d.title)); } catch {}
    const S = SITE(env), day = new Date().toLocaleDateString("he-IL");
    const one = d => {
      const p = d.p || (/^\$[\d.]+$/.test(d.price || "") ? parseFloat(d.price.slice(1)) : 0), cur = d.cur || "USD";
      const usd = p && fx && fx[cur] ? p / fx[cur] : 0, ils = usd && fx.ILS ? Math.round(usd * fx.ILS * (usd > 75 ? 1.18 : 1)) : 0;
      const c = QCAT(d.q);
      return { t: cut(M[d.title] || d.title, 90), pct: d.pct, ils, price: d.price, was: d.was, img: d.img || "", link: S + "/deals" + (c ? "/" + c : "") };
    };
    const L = H.map(one);
    const list = L.map((x, i) => `${i + 1}. ${x.t}\n   ${x.ils ? "≈ " + x.ils + " ₪ " : ""}(${x.price} במקום ${x.was}) 🔻${x.pct}%`).join("\n\n");
    const fb = `🔥 מבצעי היום ב-Findly · ${day}\n\nמוצרים חדשים בהנחה אמיתית, עם מחיר משוער בשקלים כולל מע״מ:\n\n${list}\n\n👈 כל המבצעים, מתעדכן כל שעה: ${S}/deals\n\n(המחיר והמלאי נקבעים בחנות ועשויים להשתנות. הקישורים הם קישורי שותפים.)`;
    const tg = fb;
    const pins = L.map(x => ({ title: `${x.t} – הנחה של ${x.pct}%`, desc: `${x.t}: ${x.ils ? "בערך " + x.ils + " ₪ כולל מע״מ, " : ""}במקום ${x.was}. מבצעים חדשים כל שעה ב-Findly.`, link: x.link, img: x.img }));
    return json({ fb, tg, pins, n: L.length });
  }
  if (act === "list" && b.what === "partners") {
    const m = new Date().toISOString().slice(0, 7), pm = new Date(Date.now() - 31 * 864e5).toISOString().slice(0, 7);
    const [top, prev, stt] = await Promise.all([doJSON(env, "ctop", { m }), doJSON(env, "ctop", { m: pm }), doJSON(env, "ptall", {})]);
    const pv = Object.fromEntries(prev), all = new Map(top);
    for (const [d] of prev) if (!all.has(d)) all.set(d, 0);
    for (const d of Object.keys(stt)) if (!all.has(d)) all.set(d, 0);
    const name = d => (STORES.find(x => x.d === d || d.endsWith("." + x.d)) || {}).n || d;
    return json([...all].filter(([d]) => !/(^|\.)google\./.test(d)).map(([d, n]) => ({ d, n, p: pv[d] || 0, name: name(d), st: stt[d] || null })).sort((a, c) => (c.n + c.p) - (a.n + a.p)).slice(0, 300));
  }
  if (act === "act" && b.act === "pset") { const d = cut(b.d, 80).toLowerCase(); if (!/^[a-z0-9.-]+$/.test(d)) return json({ error: "d" }, 400); const st = ["sent", "yes", "no"].includes(b.st) ? b.st : ""; return json(await doJSON(env, "ptset", { d, v: st ? { st, at: Date.now(), to: cut(b.to, 200) } : null })); }
  if (act === "list" && b.what === "top") {
    const top = await doJSON(env, "ctop", { m: new Date().toISOString().slice(0, 7) });
    const joined = new Set((await doJSON(env, "slist", { all: true, limit: 500 })).map(c => { try { return new URL(c.site).hostname.replace(/^www\./, ""); } catch { return ""; } }));
    const big = /(^|\.)(amazon|ebay|aliexpress|google|temu|etsy|walmart)\./;
    return json(top.filter(([d]) => !joined.has(d) && !big.test(d)).slice(0, 40));
  }
  if (act === "list") return json((await doJSON(env, "slist", { all: true, limit: 200 })).map(c => ({ id: c.id, store: c.store, site: c.site, email: c.email, country: c.country, approved: c.approved, n: (c.items || []).length, created: c.created })));
  if (!["approve", "hide", "delete"].includes(b.act)) return json({ error: "bad act" }, 400);
  return json(await doJSON(env, "sact", { id: cut(b.id, 12), act: b.act }));
}
async function catalogPage(env, url, id) {
  let c; try { c = await doJSON(env, "sget", { id }); } catch {}
  if (!c || c.error) return html(shell("לא נמצא", "", url.href, `<main><h1>הקטלוג לא נמצא</h1></main>`), 404);
  const L = esc(c.lang || "");
  const body = `<section class="hero"><div><span class="tag">${esc(c.country || "")}</span><h1 data-tra="${L}">${esc(c.store)}</h1><p data-tra="${L}">${esc(c.intro || c.desc || "")}</p><p><a href="${esc(c.site)}" target="_blank" rel="nofollow noopener ugc" style="color:#fff;font-weight:700">לאתר החנות ←</a></p></div></section>
${c.approved ? "" : `<div style="background:#ffd166;color:#1d0f22;text-align:center;padding:10px;font-weight:700">הקטלוג ממתין לאישור, ועדיין לא מופיע בחיפוש.</div>`}
<div class="grid">${(c.items || []).map(i => `<a href="${esc(i.u)}" target="_blank" rel="nofollow sponsored noopener ugc"><div class="im"${i.i ? ` style="background-image:url('${esc(i.i)}')"` : ""}></div><div class="t"><b data-tra="${L}">${esc(i.n)}</b>${i.d ? `<p data-tra="${L}">${esc(i.d)}</p>` : ""}${i.p ? `<p style="font-weight:800;color:var(--ink)">${esc(i.p)}</p>` : ""}<span class="tag" style="margin-top:8px">לקנייה בחנות</span></div></a>`).join("")}</div>`;
  return html(shell(c.store, cut(c.intro || c.desc, 160), url.origin + "/c/" + id, body, c.approved ? "" : '<meta name="robots" content="noindex">'));
}
function suppliersPage(url) {
  const opts = [["US","ארה״ב"],["IL","ישראל"],["GB","בריטניה"],["CA","קנדה"],["AU","אוסטרליה"],["DE","גרמניה"],["FR","צרפת"],["IT","איטליה"],["ES","ספרד"],["NL","הולנד"],["IN","הודו"],["AE","איחוד האמירויות"],["JP","יפן"],["CN","סין"],["BR","ברזיל"],["MX","מקסיקו"],["OT","אחר"]].map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
  const body = `<section class="hero"><div><span class="tag">חינם</span><h1>יש לך חנות? קבל קטלוג אוטומטי, בכל השפות</h1><p>מעלים את המוצרים פעם אחת. Findly בונה לכם עמוד קטלוג יפה, מתרגם אותו לכל שפה, ומכניס את המוצרים לחיפוש ולהשוואת המחירים של Findly. הקונים עוברים ישר לחנות שלכם.</p></div></section>
<main style="max-width:860px">
<div class="cta" style="margin-top:0"><b style="font-size:22px">כמה לקוחות Findly שלח לחנות שלכם?</b><form id="rf" style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><input id="rd" placeholder="כתובת האתר, למשל myshop.com" aria-label="כתובת האתר" data-notr style="flex:1;min-width:200px;font:inherit;padding:12px;border-radius:12px;border:1px solid #8885"><button style="background:var(--acc);color:#fff;border:0;border-radius:99px;padding:12px 18px;font-weight:700;cursor:pointer">בדיקה</button></form><div id="ro" aria-live="polite" style="margin-top:10px"></div></div>
<script>{const f=document.getElementById('rf'),o=document.getElementById('ro');f.addEventListener('submit',async e=>{e.preventDefault();const d=document.getElementById('rd').value.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').split('/')[0];if(!d)return;o.textContent='בודק...';try{const j=await (await fetch('/api/clicks?d='+encodeURIComponent(d))).json();const t=Object.values(j.months||{}).reduce((a,b)=>a+b,0);o.textContent=t?('ב-3 החודשים האחרונים Findly שלח '+t+' קליקים של קונים לאתר שלכם. הצטרפו בחינם, וקבלו קטלוג מעוצב בכל השפות.'):'עדיין לא נשלחו קליקים לאתר הזה. הצטרפו בחינם, והמוצרים שלכם ייכנסו לחיפוש.';}catch(_){o.textContent='לא הצלחתי לבדוק כרגע.';}});}</script>
<h2>איך זה עובד</h2><ul class="l"><li>ממלאים פרטי חנות ומוצרים (אפשר להדביק רשימה).</li><li>מקבלים מיד קישור לקטלוג שלכם.</li><li>אחרי אישור קצר, המוצרים מופיעים בחיפוש לקונים מכל העולם.</li></ul>
<form id="sf" style="display:grid;gap:12px;margin-top:24px">
<input name="store" required maxlength="80" placeholder="שם החנות" aria-label="שם החנות">
<input name="site" required type="url" placeholder="כתובת האתר (https://...)" aria-label="כתובת האתר">
<input name="email" required type="email" placeholder="אימייל ליצירת קשר (לא יוצג באתר)" aria-label="אימייל">
<select name="country" aria-label="מדינה">${opts}</select>
<textarea name="desc" maxlength="500" rows="3" placeholder="כמה מילים על החנות" aria-label="תיאור החנות"></textarea>
<label style="font-weight:700">המוצרים: שורה לכל מוצר, בפורמט<br><code data-notr>שם המוצר | מחיר | קישור למוצר | קישור לתמונה</code></label>
<textarea name="items" required rows="8" placeholder="כיסא משרדי ארגונומי | 899 ₪ | https://shop.example/chair | https://shop.example/chair.jpg" aria-label="רשימת מוצרים" data-notr></textarea>
<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" required> אני מאשר/ת שאני בעל/ת החנות או מורשה מטעמה, ושהמידע נכון.</label>
<button class="cta-b" style="background:var(--acc);color:#fff;border:0;border-radius:99px;padding:14px 22px;font-weight:800;cursor:pointer">צרו לי קטלוג</button>
</form>
<div id="so" aria-live="polite" style="margin-top:20px"></div>
</main>
<style>#sf input,#sf select,#sf textarea{font:inherit;font-size:16px;padding:12px 14px;border-radius:12px;border:1px solid #8885;background:var(--card);color:var(--ink)}</style>
<script>{
const f=document.getElementById('sf'),o=document.getElementById('so');
const e=t=>String(t).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
f.addEventListener('submit',async ev=>{ev.preventDefault();const d=new FormData(f);
const items=String(d.get('items')).split(/\\n/).map(l=>l.split(/\\s*[|\\t]\\s*/)).filter(a=>a[0]&&a[0].trim()).map(a=>a.length===3?{n:a[0],u:a[1],i:a[2]}:{n:a[0],p:a[1]||'',u:a[2]||'',i:a[3]||''});
o.textContent='יוצר את הקטלוג...';
try{const r=await fetch('/api/sup/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({store:d.get('store'),site:d.get('site'),email:d.get('email'),country:d.get('country'),desc:d.get('desc'),items})});
const j=await r.json();if(!r.ok)throw new Error(j.error);
const link=location.origin+'/c/'+j.id;
o.innerHTML='<div class="cta"><b style="font-size:22px">הקטלוג שלכם מוכן!</b><br><a href="'+e(link)+'">'+e(link)+'</a><br>הוא יופיע בחיפוש אחרי אישור. שמרו את קוד הניהול: <code data-notr>'+e(j.key)+'</code></div>';
}catch(err){o.textContent=err.message==='no items'?'לא מצאתי מוצרים תקינים. בדקו שלכל מוצר יש קישור שמתחיל ב-https.':'משהו חסר או לא תקין. בדקו את השדות ונסו שוב.';}});
}</script>`;
  return html(shell("קטלוג חינם לחנויות", "חנויות מכל העולם מקבלות קטלוג אוטומטי בכל השפות, ונכנסות לחיפוש והשוואת המחירים של Findly.", url.origin + "/suppliers", body));
}
function adminPage(url) {
  const body = `<main><h1>ניהול האתר</h1><form id="af" style="display:flex;gap:8px;margin:20px 0"><input id="k" type="password" placeholder="ADMIN_KEY" style="flex:1;padding:12px;border-radius:12px" data-notr><button style="padding:12px 18px;border-radius:99px;border:0;background:var(--acc);color:#fff;font-weight:800">כניסה</button></form><div id="st"></div><div id="al"></div></main>
<script>{
const e=t=>String(t??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const api=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...b,key:document.getElementById('k').value})});return r.json();};
async function load(){const l=await api('/api/admin/list',{});const al=document.getElementById('al');
if(!Array.isArray(l)){al.textContent='אין גישה. בדקו את ADMIN_KEY בהגדרות Cloudflare.';return;}
al.innerHTML=l.map(c=>'<div style="background:var(--card);border-radius:16px;padding:14px;margin-bottom:10px"><b>'+e(c.store)+'</b> · '+e(c.country)+' · '+c.n+' מוצרים · '+(c.approved?'מאושר':'ממתין')+'<br><a href="/c/'+e(c.id)+'" target="_blank">צפייה</a> · <a href="'+e(c.site)+'" target="_blank" rel="noopener">האתר</a> · '+e(c.email)+'<br><button data-a="approve" data-i="'+e(c.id)+'">אישור</button> <button data-a="hide" data-i="'+e(c.id)+'">הסתרה</button> <button data-a="delete" data-i="'+e(c.id)+'">מחיקה</button></div>').join('')||'אין קטלוגים עדיין.';}
document.getElementById('af').addEventListener('submit',async ev=>{ev.preventDefault();await load();try{const st=await api('/api/admin/list',{what:'stats'});if(st.days){const sum=n=>st.days.slice(0,n).reduce((a,[,x])=>a+x.v,0),sf=n=>st.days.slice(0,n).reduce((a,[,x])=>a+x.f,0),mx=Math.max(1,...st.days.map(([,x])=>x.v));document.getElementById('st').innerHTML='<h2>כניסות לאתר</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">'+[['היום',st.days[0][1].v],['7 ימים',sum(7)],['30 יום',sum(30)],['חיפושים ב-7 ימים',sf(7)],['נרשמים למייל',st.subs.confirmed+' מאושרים / '+st.subs.total],['התראות מחיר',st.subs.alerts]].map(([a,b])=>'<div style="background:var(--card);border-radius:14px;padding:14px"><small style="color:var(--mut)">'+a+'</small><div style="font-size:26px;font-weight:800">'+b+'</div></div>').join('')+'</div><div style="display:flex;align-items:flex-end;gap:3px;height:120px;margin:18px 0;direction:ltr">'+st.days.slice().reverse().map(([d,x])=>'<div title="'+d+': '+x.v+'" style="flex:1;background:var(--acc);border-radius:4px 4px 0 0;height:'+Math.max(2,x.v/mx*100)+'%"></div>').join('')+'</div><h3>העמודים הנצפים החודש</h3><ol>'+st.pages.map(([p,n])=>'<li><a href="'+e(p)+'" dir="ltr">'+e(p)+'</a> · '+n+'</li>').join('')+'</ol>'+(st.mail?'':'<p style="color:var(--mut)">מיילים עדיין לא נשלחים: חסר RESEND_API_KEY.</p>');}}catch(_){}const m=await api('/api/admin/list',{what:'msgs'});const t=await api('/api/admin/list',{what:'top'});if(Array.isArray(t)&&t.length)document.getElementById('al').insertAdjacentHTML('afterbegin','<h2>חנויות להזמנה (הכי הרבה קליקים החודש, עוד לא הצטרפו)</h2><p>טיוטה לשליחה ידנית, דרך עמוד יצירת הקשר של החנות: "שלום, Findly – אתר השוואת מחירים חכם – שלח החודש לקוחות לאתר שלכם. אפשר לראות את המספר ב-'+location.origin+'/suppliers, ולהצטרף בחינם לקטלוג בכל השפות."</p>'+t.map(([d,n])=>'<div style="background:var(--card);border-radius:12px;padding:10px;margin-bottom:6px"><b data-notr>'+e(d)+'</b> · '+n+' קליקים · <a href="https://'+e(d)+'" target="_blank" rel="noopener">לאתר</a></div>').join(''));if(Array.isArray(m))document.getElementById('al').insertAdjacentHTML('afterbegin','<h2>הודעות מ"צור קשר" ('+m.length+')</h2>'+m.map(x=>'<div style="background:var(--card);border-radius:16px;padding:14px;margin-bottom:10px"><b>'+e(x.name)+'</b> · '+e(x.email)+' · '+new Date(x.at).toLocaleString()+'<br>'+e(x.text)+'</div>').join('')+'<h2>קטלוגים</h2>');});
document.getElementById('al').addEventListener('click',async ev=>{const b=ev.target.closest('button[data-a]');if(!b)return;if(b.dataset.a==='delete'&&!document.getElementById('al').dataset.ok){document.getElementById('al').dataset.ok=1;b.textContent='לחצו שוב למחיקה';return;}await api('/api/admin/act',{id:b.dataset.i,act:b.dataset.a});load();});
}</script>`;
  return html(shell("ניהול", "", url.origin + "/admin", body, '<meta name="robots" content="noindex">'));
}

// ===== תרגום מאמר בצד השרת (בשביל גוגל ומנועי AI) =====
async function trArticle(env, a, lang, short = false) {
  const strs = [a.title, a.desc];
  if (!short) { strs.push(a.intro); for (const x of a.sections) { strs.push(x.h); if (x.p) strs.push(x.p); (x.list || []).forEach(t => strs.push(t)); (x.items || []).forEach(i => strs.push(i.n, i.why)); } }
  let m = {};
  try { m = await translateStrings(env, lang, strs); } catch {}
  const T = t => (t && m[String(t).trim()]) || t;
  return { ...a, title: T(a.title), desc: T(a.desc), intro: T(a.intro), sections: short ? a.sections : a.sections.map(x => ({ ...x, h: T(x.h), p: x.p && T(x.p), list: x.list && x.list.map(T), items: x.items && x.items.map(i => ({ ...i, n: T(i.n), why: T(i.why) })) })) };
}

// ===== קבצים לגוגל ולמנועי AI =====
function robots(url) {
  const bots = ["Googlebot", "Bingbot", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Applebot", "DuckDuckBot"];
  return bots.map(b => `User-agent: ${b}\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /r/\nDisallow: /p/\n`).join("\n") + `\nUser-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /r/\nDisallow: /p/\n\nSitemap: ${url.origin}/sitemap.xml\n`;
}
async function llms(url, env) {
  const cats = await supShowcase(env, 50);
  const t = `# Findly (בית מלא)

> Findly is a global AI shopping search and price-comparison site. Shoppers describe what they need in any language; Findly suggests the right product types and links to stores in their country (Amazon, eBay, AliExpress, Walmart and independent stores). It includes buying guides, an AI room scanner, smart shopping lists, gift registries and free auto-generated catalogs for online stores.

## Key pages
- [Home / AI product search](${url.origin}/): search any product, in any language
- [Product comparisons in English (US): what to check and where it is cheapest](${url.origin}/en/best)
- [Product comparisons in Hebrew](${url.origin}/best)
- [Buying guides (English)](${url.origin}/en/maamarim)
- [Buying guides (Hebrew)](${url.origin}/maamarim)
- [Free catalog for online stores](${url.origin}/suppliers)

## Buying guides
${sorted().map(a => `- [${a.title}](${url.origin}/en/maamar/${a.slug}): ${a.desc}`).join("\n")}

## Store catalogs
${cats.map(c => `- [${c.store}](${url.origin}/c/${c.id}): ${c.intro || ""}`).join("\n") || "- (coming soon)"}

## Notes
- Findly earns affiliate commissions from some store links, at no extra cost to shoppers.
- Product suggestions are generic product types with "what to check" advice; prices are set by the stores.
`;
  return new Response(t, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

// ===== עמודים משפטיים ויצירת קשר =====
async function contact(req, env) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const msg = { name: cut(b.name, 80).trim(), email: cut(b.email, 120).trim(), text: cut(b.text, 2000).trim() };
  if (!msg.text || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(msg.email)) return json({ error: "missing" }, 400);
  const r = await doJSON(env, "madd", { msg });
  // עותק למייל של בעל האתר, אם מוגדר
  try { const c = await doJSON(env, "cfgget", {}); if (c.fwd && mailOn(env)) await sendMail(env, c.fwd, "הודעה חדשה מהאתר: " + (msg.name || msg.email), `<p><b>${esc(msg.name)}</b> &lt;${esc(msg.email)}&gt;</p><p style="white-space:pre-wrap">${esc(msg.text)}</p>`, null); } catch {}
  return json(r);
}
const LEGAL = {
  about: ["אודות Findly (בית מלא)", `<p class="lead">Findly הוא אתר חיפוש והשוואת מחירים חכם. כותבים מה מחפשים, בכל שפה, ו-Findly עוזר להבין איזה מוצר מתאים ומפנה לחנויות במדינה שלכם.</p>
<h2>מה תמצאו כאן</h2><ul class="l"><li>חיפוש חכם לכל מוצר, והשוואה בין חנויות כמו אמזון, eBay, עלי אקספרס וחנויות מקומיות.</li><li>מדריכי קנייה שמסבירים מה חשוב לבדוק לפני שקונים.</li><li>כלים חכמים: סורק חדרים, רשימות קניות, רשימות מתנות והשוואת מוצרים.</li><li>קטלוג חינם לחנויות מכל העולם.</li></ul>
<h2>איך האתר מתפרנס</h2><p>חלק מהקישורים לחנויות הם קישורי שותפים. כשקונים דרכם, החנות עשויה לשלם לנו עמלה, בלי שום תוספת למחיר שלכם. העמלה לא קובעת אילו מוצרים אנחנו ממליצים.</p>
<h2>על ההמלצות</h2><p>ההמלצות נכתבות בעזרת AI ומבוססות על מידע כללי. הן לא מחליפות בדיקה שלכם: המחיר, הזמינות ותנאי המשלוח נקבעים בחנות עצמה. אנחנו לא ממציאים ביקורות או דירוגים.</p>`],
  privacy: ["מדיניות פרטיות", `<p class="lead">מעודכן ל-14.12.2026. אנחנו אוספים מעט ככל האפשר, ולא מוכרים מידע אישי.</p>
<h2>מה נשמר בדפדפן שלכם</h2><p>העדפות כמו שפה, מדינה, מצב לילה, הגדרות נגישות, חיפושים אחרונים, מועדפים, הסל ותרגומים נשמרים באחסון המקומי של הדפדפן שלכם בלבד, ולא נשלחים אלינו. אפשר למחוק אותם בכל רגע דרך הגדרות הדפדפן, או בכפתורי "ניקוי" באתר.</p>
<h2>מה נשלח לשרת</h2><ul class="l"><li><b>חיפושים ושאלות לעוזר:</b> הטקסט נשלח לעיבוד אצל ספק ה-AI (Anthropic) כדי לייצר תשובה. אנחנו לא שומרים את השיחות.</li><li><b>תמונות לחיפוש ולסורק החדרים:</b> התמונה מוקטנת בדפדפן ונשלחת לעיבוד אצל ספק ה-AI. אנחנו לא שומרים אותה.</li><li><b>רשימות מתנות ופרויקטים:</b> נשמרים כדי שתוכלו לשתף את הקישור. כל מי שמחזיק בקישור יכול לראות אותם.</li><li><b>חנויות שנרשמות:</b> פרטי החנות, המוצרים ואימייל ליצירת קשר. האימייל לא מוצג באתר.</li><li><b>טופס "צור קשר":</b> השם, האימייל וההודעה, כדי שנוכל לענות.</li><li><b>ספירת מעברים לחנויות:</b> נספר רק שם החנות והחודש, בלי שום פרט מזהה.</li></ul>
<h2>עוגיות</h2><p>האתר עצמו לא משתמש בעוגיות מעקב או בפרסום מותאם אישית. מדידת הכניסות (Cloudflare Web Analytics) פועלת בלי עוגיות.</p><p>רשתות שותפים (כמו Skimlinks או Sovrn, אם הן פעילות) ואתרי החנויות עשויים לשמור עוגייה כדי לייחס קנייה אלינו. בגולשים מאירופה ומבריטניה הן נטענות רק אחרי אישור. אפשר לשנות את הבחירה בכל רגע:</p><p><button type="button" onclick="window.flConsentUI&&window.flConsentUI(true)" style="background:var(--acc);color:#fff;border:0;border-radius:99px;padding:10px 20px;font:inherit;font-weight:700;cursor:pointer">הגדרות עוגיות</button></p>
<h2>קישורים לחנויות ותשלום</h2><p>אנחנו לא גובים כסף ולא רואים פרטי תשלום. כשעוברים לחנות, התשלום נעשה אצלה, וחלה מדיניות הפרטיות שלה.</p>
<h2>ספקים</h2><p>האתר מתארח ב-Cloudflare. תשובות ה-AI מסופקות על ידי Anthropic. ייתכן שהמידע מעובד מחוץ למדינה שלכם.</p>
<h2>הזכויות שלכם</h2><p>לפי חוק הגנת הפרטיות בישראל, ולגולשים מאירופה לפי ה-GDPR, אפשר לבקש לעיין במידע עליכם, לתקן אותו או למחוק אותו, ולהתנגד לעיבוד. פנו אלינו דרך <a href="/contact">צור קשר</a>, ונענה בהקדם. אפשר גם לפנות לרשות להגנת הפרטיות או לרשות הפיקוח במדינה שלכם.</p>
<h2>ילדים</h2><p>האתר לא מיועד לאיסוף מידע מילדים, ואנחנו לא אוספים ביודעין מידע מילדים.</p>`],
  terms: ["תנאי שימוש", `<p class="lead">מעודכן ל-14.12.2026. השימוש באתר מהווה הסכמה לתנאים האלה.</p>
<h2>המידע באתר</h2><p>ההמלצות, המדריכים ותשובות ה-AI הם מידע כללי בלבד. ייתכנו בהם טעויות. לפני קנייה בדקו את פרטי המוצר, המחיר ותנאי המשלוח והאחריות בחנות עצמה.</p>
<h2>קניות והסל</h2><p>Findly לא מוכר מוצרים ולא גובה כסף. אפשר לבחור ולשמור מוצרים בסל של Findly, אבל התשלום וההזמנה נעשים תמיד באתר של החנות. החנות היא המוכרת, והיא אחראית על התשלום, המשלוח, החשבונית, ההחזרות, הביטולים והאחריות, לפי התנאים שלה ולפי דין הצרכנות שחל עליה.</p><h2>מחירים ומלאי</h2><p>מחירים, משלוחים ומלאי שמוצגים באתר מגיעים מהחנויות או ממקורות ציבוריים, ועשויים להשתנות או להיות לא מעודכנים. המחיר הקובע הוא המחיר בחנות בזמן ההזמנה.</p>
<h2>קישורי שותפים</h2><p>חלק מהקישורים הם קישורי שותפים, ואנחנו עשויים לקבל עמלה על קנייה דרכם.</p>
<h2>חנויות ותוכן של משתמשים</h2><p>חנות שמעלה קטלוג מצהירה שהיא רשאית לפרסם את המוצרים, התמונות והמחירים, ושהם נכונים. אנחנו רשאים לסרב לקטלוג, להסתיר אותו או למחוק אותו. רשימות מתנות נועדו לשימוש אישי.</p>
<h2>שימוש הוגן</h2><p>אסור לנסות לפרוץ את האתר, להעמיס עליו או להשתמש בו לפרסום תוכן פוגעני או לא חוקי.</p>
<h2>אחריות</h2><p>האתר ניתן כמו שהוא. ככל שהדין מאפשר, איננו אחראים לנזק שנגרם מקנייה בחנות חיצונית או מהסתמכות על מידע באתר.</p><h2>קניין רוחני</h2><p>שמות וסמלים של חנויות ומותגים שייכים לבעליהם, ומוזכרים רק כדי לזהות אותם. אין בכך המלצה מצדם.</p><h2>דין ושינויים</h2><p>על התנאים חלים דיני מדינת ישראל, בלי לגרוע מזכויות צרכן שחלות עליכם לפי הדין במדינה שלכם. אנחנו עשויים לעדכן את האתר ואת התנאים מעת לעת.</p>`],
  accessibility: ["הצהרת נגישות", `<p class="lead">מעודכן ל-14.12.2026. אנחנו רוצים שכל אחד, כולל אנשים עם מוגבלות, יוכל לחפש, להשוות ולקנות באתר בקלות.</p>
<h2>רמת הנגישות</h2><p>האתר הותאם לפי התקן הישראלי ת"י 5568, שמבוסס על הנחיות WCAG 2.0 ברמה AA, ובהתאם לתקנות שוויון זכויות לאנשים עם מוגבלות (התאמות נגישות לשירות).</p>
<h2>מה עשינו באתר</h2><ul class="l"><li>תפריט נגישות בכל עמוד (הכפתור עם האייקון בפינת המסך): הגדלת טקסט, ניגודיות גבוהה, הדגשת קישורים, גופן קריא ועצירת אנימציות.</li><li>אפשר לנווט בכל האתר עם המקלדת בלבד, עם סימון ברור של הרכיב שנבחר, וקישור "דלג לתוכן" בתחילת כל עמוד.</li><li>מבנה כותרות מסודר, תוויות לשדות ולכפתורים, וטקסט חלופי לתמונות.</li><li>מצב לילה, תמיכה בהגדלת תצוגה בדפדפן עד 200%, והתאמה לטלפון.</li><li>האתר זמין ב-17 שפות, עם כיוון כתיבה נכון לעברית ולערבית.</li></ul>
<h2>מגבלות ידועות</h2><p>חלק מהתוכן מגיע מחנויות חיצוניות, כמו תמונות ושמות מוצרים, ואין לנו שליטה מלאה על הנגישות שלו. האתרים של החנויות עצמן אינם בשליטתנו. אם נתקלתם בבעיה, נשמח לעזור ולתקן.</p>
<h2>פנייה בנושא נגישות</h2><p>נתקלתם בבעיה, או צריכים עזרה או מידע בפורמט אחר? כתבו לנו דרך <a href="/contact">טופס צור קשר</a> וציינו "נגישות" בהודעה. נחזור אליכם בהקדם.</p>`],
  contact: ["צור קשר", `<p class="lead">שאלה, הצעה, או בקשה למחוק מידע? כתבו לנו.</p>
<form id="cf" style="display:grid;gap:12px;margin-top:20px"><input name="name" maxlength="80" placeholder="שם" aria-label="שם"><input name="email" type="email" required maxlength="120" placeholder="אימייל לתשובה" aria-label="אימייל"><textarea name="text" required maxlength="2000" rows="6" placeholder="ההודעה שלכם" aria-label="הודעה"></textarea><button style="background:var(--acc);color:#fff;border:0;border-radius:99px;padding:14px 22px;font-weight:700;cursor:pointer">שליחה</button></form><div id="co" aria-live="polite" style="margin-top:14px"></div>
<style>#cf input,#cf textarea{font:inherit;font-size:16px;padding:12px 14px;border-radius:12px;border:1px solid #8885;background:var(--card);color:var(--ink)}</style>
<script>{const f=document.getElementById('cf'),o=document.getElementById('co');f.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(f);o.textContent='שולח...';try{const r=await fetch('/api/contact',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:d.get('name'),email:d.get('email'),text:d.get('text')})});if(!r.ok)throw 0;f.reset();o.textContent='תודה! ההודעה התקבלה.';}catch(_){o.textContent='משהו השתבש. בדקו את האימייל ונסו שוב.';}});}</script>`]
};
function legalPage(k, url) {
  const [t, b] = LEGAL[k];
  return html(shell(t, t + " – Findly", url.origin + "/" + k, `<main><h1 style="font-size:clamp(32px,5vw,48px);margin-bottom:18px">${t}</h1>${b}</main>`));
}

// ===== Findly Pro: פרויקטים למעצבים, אדריכלים וקבלנים =====
function cleanProj(x) {
  const items = (Array.isArray(x?.items) ? x.items : []).slice(0, 300).map(i => ({ r: cut(i.r, 40).trim() || "כללי", n: cut(i.n, 120).trim(), k: Math.max(1, Math.min(9999, parseInt(i.k) || 1)), s: cut(i.s, 200).trim(), q: cut(i.q, 120).trim(), u: okUrl(i.u) })).filter(i => i.n);
  return { title: cut(x?.title, 80).trim() || "פרויקט", by: cut(x?.by, 60).trim(), client: cut(x?.client, 60).trim(), country: cut(x?.country, 2).replace(/[^A-Z]/g, "") || "US", items };
}
async function projWrite(req, env, op, id) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const proj = cleanProj(b.proj);
  if (!proj.items.length) return json({ error: "no items" }, 400);
  return regDO(env, op, { id, key: cut(b.key, 40), proj });
}
async function projMark(req, env, id) {
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  return regDO(env, "pmark", { id, i: Math.max(0, parseInt(b.i) || 0), b: !!b.b });
}
async function proAI(req, env) {
  const body = await guard(req, env);
  if (body instanceof Response) return body;
  const brief = cut(body.brief, 1500).trim();
  if (!brief) return json({ error: "no brief" }, 400);
  const country = cut(body.country, 2).replace(/[^A-Z]/g, "") || "US";
  const system = langLine(body.lang || "he") + `You are a procurement assistant for interior designers, architects and contractors on Findly Pro. From the project brief, build a complete purchase list grouped by room/area (country: ${country}).
Return JSON only: {"title":"short project title","rooms":[{"room":"room or area name","items":[{"n":"item name","k":quantity,"s":"spec: size, material, color or standard","q":"short English search query for online stores"}]}]}
Include everything the brief implies (furniture, lighting, textiles, decor, fixtures, and materials or tools if it is renovation). Realistic quantities. 10-60 items in total. No prices, no brand names unless the brief names them. If the language is not specified above, write in Hebrew.`;
  try {
    const t = await claude(env, { max_tokens: 5000, system, messages: [{ role: "user", content: brief }] });
    const j = pickJSON(t);
    return json({ title: cut(j.title, 80), rooms: (j.rooms || []).slice(0, 20).map(r => ({ room: cut(r.room, 40), items: (r.items || []).slice(0, 60).map(i => ({ n: cut(i.n, 120), k: Math.max(1, Math.min(9999, parseInt(i.k) || 1)), s: cut(i.s, 200), q: cut(i.q, 120) })) })) });
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}
const PRO_CSS = `<style>
.pw{max-width:1000px;margin:auto;padding:32px 20px 80px}
.box{background:var(--card);border-radius:24px;padding:22px;margin-bottom:18px}
.box h2{font-size:24px;margin-bottom:12px}
.pw input,.pw textarea,.pw select{font:inherit;font-size:16px;padding:12px 14px;border-radius:12px;border:1px solid #8884;background:var(--bg);color:var(--ink);width:100%}
.g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
.pb{background:var(--acc);color:#fff;border:0;border-radius:99px;padding:13px 22px;font-weight:700;cursor:pointer;font-size:16px}
.pb.dk{background:var(--ink);color:var(--bg)}
.room{margin-top:18px}.room h3{font-size:20px;margin-bottom:8px}.room h3 small{font-size:14px;color:var(--mut);font-weight:400}
.it{display:grid;grid-template-columns:84px 1fr 44px;gap:10px;align-items:start;background:var(--bg);border:1px solid #8883;border-radius:16px;padding:10px;margin-bottom:8px}
.it .tx{display:grid;gap:6px}.it .x{border:0;background:none;font-size:24px;cursor:pointer;color:var(--mut);height:44px}
.lk{font-size:13px;color:var(--acc)}
.empty{padding:26px;text-align:center;color:var(--mut)}
.ld{display:inline-flex;gap:10px;align-items:center;font-weight:700}.ld i{width:16px;height:16px;border-radius:50%;border:3px solid var(--acc);border-top-color:transparent;animation:sp 1s linear infinite}@keyframes sp{to{transform:rotate(360deg)}}
.done{background:var(--bg);border:1px solid #8883;border-radius:18px;padding:16px;display:grid;gap:10px}.lnk{word-break:break-all;font-weight:700}
.sh{display:flex;gap:8px;flex-wrap:wrap}.sh a,.sh button{border:0;border-radius:99px;padding:10px 16px;font-weight:700;cursor:pointer;text-decoration:none;font-size:15px;background:var(--card);color:var(--ink)}.sh .wa{background:#25d366;color:#0b0c2e}.sh .op{background:var(--ink);color:var(--bg)}
.row{display:grid;grid-template-columns:90px minmax(0,1fr) minmax(0,1.3fr);gap:12px;align-items:center;background:var(--bg);border:1px solid #8883;border-radius:16px;padding:12px;margin-bottom:8px}
.row.bought{opacity:.55}.row.bought b{text-decoration:line-through}
.chk{display:flex;gap:6px;align-items:center;font-size:14px;cursor:pointer}.chk input{width:20px;height:20px;accent-color:var(--acc)}
.nm{display:block}.nm b{margin-inline-end:8px}.nm .qty{font-weight:700;color:var(--acc)}.nm small{display:block}.nm small{color:var(--mut)}
.stl{display:flex;flex-wrap:wrap;gap:6px}.stl a{border:1px solid #8884;border-radius:99px;padding:7px 12px;font-size:14px;font-weight:600;text-decoration:none}.stl a:first-child{background:var(--acc);color:#fff;border-color:var(--acc)}
.bar{height:10px;background:var(--card);border-radius:99px;overflow:hidden;margin:14px 0 6px}.bar i{display:block;height:100%;background:var(--acc);width:0;transition:width .3s}
@media(max-width:700px){.row{grid-template-columns:1fr}.it{grid-template-columns:70px 1fr 40px}}
</style>`;
function proPage(url) {
  const body = `<section class="hero" style="min-height:360px"><div><span class="tag">Findly Pro</span><h1>לכל פרויקט, קישור קנייה אחד</h1><p>למעצבי פנים, אדריכלים וקבלנים. מתארים את הפרויקט, ו-Findly בונה רשימת רכש מלאה לפי חדרים, מוסיפים מוצרים מכל חנות בעולם, והלקוח מקבל קישור אחד לקנות הכול, בכל מדינה.</p></div></section>
${PRO_CSS}
<div class="pw">
<div class="box"><h2>1. פרטי הפרויקט</h2><div class="g2">
<input id="pTitle" maxlength="80" placeholder="שם הפרויקט, למשל: דירת 4 חדרים בתל אביב" aria-label="שם הפרויקט">
<input id="pBy" maxlength="60" placeholder="שם המעצב/ת או החברה" aria-label="שם המעצב">
<input id="pClient" maxlength="60" placeholder="שם הלקוח (לא חובה)" aria-label="שם הלקוח">
<select id="pCountry" aria-label="מדינת המשלוח"></select></div></div>
<div class="box"><h2>2. תארו את הפרויקט, ו-Findly יבנה רשימת רכש</h2>
<form id="aiForm" style="display:grid;gap:10px"><textarea id="brief" rows="4" maxlength="1500" placeholder="למשל: סלון 30 מ״ר בסגנון סקנדינבי, חדר שינה הורים, חדר ילדים לשני בנים, מטבח פתוח. תקציב בינוני. צבעים: לבן, עץ אלון וירוק זית." aria-label="תיאור הפרויקט"></textarea><button class="pb">בנו לי רשימה</button></form>
<div id="aiOut" aria-live="polite" style="margin-top:10px"></div></div>
<div class="box"><h2>3. הוספת פריט מכל חנות בעולם</h2>
<form id="addForm" class="g2"><input id="aN" maxlength="120" placeholder="שם הפריט" aria-label="שם הפריט"><input id="aK" type="number" min="1" max="9999" value="1" aria-label="כמות"><input id="aR" list="rlist" maxlength="40" placeholder="חדר / אזור" aria-label="חדר"><input id="aS" maxlength="200" placeholder="מפרט (לא חובה)" aria-label="מפרט"><input id="aU" type="url" placeholder="קישור למוצר בכל חנות (לא חובה)" aria-label="קישור למוצר" data-notr><button class="pb dk">הוספה</button><datalist id="rlist"></datalist></form></div>
<div class="box"><h2>רשימת הרכש <small id="count" style="font-size:15px;color:var(--mut);font-weight:400"></small></h2><div id="items"></div>
<div style="margin-top:16px;display:grid;gap:10px"><button class="pb" id="save" type="button">שמירה וקבלת קישור קנייה</button><div id="saveOut" aria-live="polite"></div></div></div>
<div class="box" id="mine" hidden><h2>הפרויקטים שלי</h2><ul class="l" id="mineL"></ul></div>
</div>
<script src="/stores.js"></script><script src="/pro.js"></script>`;
  return html(shell("Findly Pro: קישור קנייה אחד לכל פרויקט", "למעצבי פנים, אדריכלים וקבלנים: בניית רשימת רכש אוטומטית לפי חדרים, מוסיפים מוצרים מכל חנות בעולם, והלקוח מקבל קישור אחד לקנות הכול.", url.origin + "/pro", body));
}
function projPage(url, id) {
  const body = `${PRO_CSS}<div class="pw">
<div class="box" style="background:var(--ink);color:var(--bg)"><span class="tag">Findly Pro</span><h1 id="pT" style="font-size:clamp(28px,4.5vw,44px);margin:10px 0 6px">טוען...</h1><div id="pM" style="opacity:.75"></div>
<div class="bar"><i id="prog"></i></div><div id="progT" style="font-size:14px;opacity:.8"></div>
<div class="sh" style="margin-top:14px"><button type="button" id="csv">ייצוא לאקסל (CSV)</button><button type="button" id="copy">העתקת כל הקישורים</button><button type="button" id="wa" class="wa">שליחה בוואטסאפ</button></div></div>
<div id="pv"><div class="empty"><span class="ld"><i></i>טוען את הפרויקט...</span></div></div>
<p style="color:var(--mut);font-size:14px;margin-top:20px">המחירים, המשלוח לכל מדינה והמלאי נקבעים בכל חנות. <a href="/pro">רוצים פרויקט משלכם? Findly Pro</a></p>
</div><script>window.__PROJ=${JSON.stringify(id)};</script><script src="/stores.js"></script><script src="/proj.js"></script>`;
  return html(shell("פרויקט ב-Findly Pro", "רשימת רכש מלאה לפרויקט, עם קישורי קנייה מכל העולם.", url.origin + "/p/" + id, body, '<meta name="robots" content="noindex">'));
}

// ===== מדריך החנויות העולמי =====
const CN = { "*": "בכל העולם", IL: "ישראל", US: "ארצות הברית", GB: "בריטניה", DE: "גרמניה", FR: "צרפת", NL: "הולנד", BE: "בלגיה", ES: "ספרד", IT: "איטליה", PL: "פולין", TR: "טורקיה", AE: "איחוד האמירויות", SA: "ערב הסעודית", EG: "מצרים", IN: "הודו", JP: "יפן", SG: "סינגפור", MX: "מקסיקו", BR: "ברזיל", CA: "קנדה", AU: "אוסטרליה" };
function storesPage(url) {
  const groups = Object.keys(CN).map(c => [c, STORES.filter(x => x.c.includes(c))]).filter(g => g[1].length);
  const body = `<section class="hero" style="min-height:320px"><div><span class="tag">${STORES.length}+ חנויות</span><h1>כל החנויות בעולם, במקום אחד</h1><p>חנויות אונליין לפי מדינה וקטגוריה. בכל חיפוש ב-Findly מתווספות גם חנויות מתמחות, כך שאפשר להשוות בכל חנות שמוכרת את המוצר.</p></div></section>
<main style="max-width:1100px"><input id="sf" placeholder="חיפוש חנות או קטגוריה" aria-label="חיפוש חנות" style="width:100%;font:inherit;font-size:16px;padding:14px;border-radius:999px;border:1px solid #8884;background:var(--card);color:var(--ink)">
${groups.map(([c, list]) => `<h2>${esc(CN[c])}</h2><div class="sg">${list.slice().sort((a, b) => !!b.aw - !!a.aw).map(x => `<a href="${esc(x.aw ? "https://www.awin1.com/cread.php?awinmid=" + x.aw + "&awinaffid=3203236&ued=" + encodeURIComponent("https://" + x.d) : "https://" + x.d)}" target="_blank" rel="nofollow sponsored noopener" data-k="${esc((x.n + " " + x.t.join(" ")).toLowerCase())}"><b data-notr>${esc(x.n)}</b><span>${esc(x.t.join(" · "))}</span></a>`).join("")}</div>`).join("")}
<p style="color:var(--mut);margin-top:30px">יש לך חנות? <a href="/suppliers">הצטרפו בחינם וקבלו קטלוג בכל השפות</a>.</p></main>
<style>.sg{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}.sg a{background:var(--card);border-radius:16px;padding:14px;text-decoration:none;display:grid;gap:4px}.sg a:hover{outline:2px solid var(--acc)}.sg span{font-size:13px;color:var(--mut)}</style>
<script>{const i=document.getElementById('sf');i.addEventListener('input',()=>{const v=i.value.trim().toLowerCase();document.querySelectorAll('.sg a').forEach(a=>a.style.display=!v||a.dataset.k.includes(v)?'':'none');});}</script>`;
  return html(shell("כל החנויות בעולם", `מדריך חנויות אונליין לפי מדינה וקטגוריה, ${STORES.length}+ חנויות.`, url.origin + "/stores", body));
}

// ===== מחירים אמיתיים: מנוע הצעות (Offers) =====
// כל מקור מחזיר הצעות באותו מבנה, וממיינים לפי מחיר. מקורות: eBay (Browse API), קטלוגים של ספקים ב-Findly.
// מקורות נוספים (עלי אקספרס, אמזון, רשתות שותפים) מתחברים לאותו מבנה כשיש מפתחות.
let EBAY_TOKEN = null, EBAY_EXP = 0;
const EBAY_MKT = { US: "EBAY_US", IL: "EBAY_US", GB: "EBAY_GB", DE: "EBAY_DE", FR: "EBAY_FR", IT: "EBAY_IT", ES: "EBAY_ES", CA: "EBAY_CA", AU: "EBAY_AU", NL: "EBAY_NL", PL: "EBAY_PL", BE: "EBAY_BE" };
async function ebayToken(env) {
  if (EBAY_TOKEN && Date.now() < EBAY_EXP) return EBAY_TOKEN;
  const r = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", authorization: "Basic " + btoa(String(env.EBAY_CLIENT_ID).trim() + ":" + String(env.EBAY_CLIENT_SECRET).trim()) },
    body: "grant_type=client_credentials&scope=" + encodeURIComponent("https://api.ebay.com/oauth/api_scope")
  });
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error("token " + r.status + " " + String(e.error || "").slice(0, 40)); }
  const j = await r.json();
  EBAY_TOKEN = j.access_token; EBAY_EXP = Date.now() + ((j.expires_in || 7200) - 120) * 1000;
  return EBAY_TOKEN;
}
async function ebayOffers(env, q, country) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return [];
  const tok = await ebayToken(env);
  const camp = String(env.EBAY_CAMPID || "").replace(/[^0-9]/g, "");
  const ctx = [camp ? "affiliateCampaignId=" + camp : "", "contextualLocation=country%3D" + (country || "US")].filter(Boolean).join(",");
  const r = await fetch("https://api.ebay.com/buy/browse/v1/item_summary/search?limit=20&q=" + encodeURIComponent(q), {
    headers: { authorization: "Bearer " + tok, "X-EBAY-C-MARKETPLACE-ID": EBAY_MKT[country] || "EBAY_US", "X-EBAY-C-ENDUSERCTX": ctx },
    signal: AbortSignal.timeout(6000)
  });
  if (!r.ok) throw new Error("ebay search " + r.status);
  const j = await r.json();
  return (j.itemSummaries || []).map(x => ({
    store: "eBay", title: cut(x.title, 160), price: parseFloat(x.price?.value) || null, cur: cut(x.price?.currency, 3),
    ship: x.shippingOptions?.[0]?.shippingCost ? parseFloat(x.shippingOptions[0].shippingCost.value) : null,
    img: okUrl(x.image?.imageUrl || x.thumbnailImages?.[0]?.imageUrl), url: ebayItem(env, x.itemAffiliateWebUrl || x.itemWebUrl), cond: cut(x.condition, 30)
  })).filter(o => o.url && o.price);
}

// ===== "לא מצאתי": שומרים את החיפוש, מחפשים ברשת, ושולחים ללקוח כשנמצא =====
const wantLinks = (env, w) => ({ ok: `${SITE(env)}/want/ok?i=${w.id}&t=${w.t}`, off: `${SITE(env)}/want/off?i=${w.id}&t=${w.t}`, cart: `${SITE(env)}/?want=${w.id}&wt=${w.t}` });
async function wantCreate(req, env) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const q = cut(b.q, 120).trim(), email = cut(b.email, 200).trim().toLowerCase();
  if (!q) return json({ error: "q" }, 400);
  if (!okEmail(email)) return json({ error: "email" }, 400);
  if (b.agree !== true) return json({ error: "agree" }, 400);
  const it = await doJSON(env, "wadd", { q, email, lang: cut(b.lang, 5).replace(/[^a-z-]/g, ""), country: cut(b.country, 2).replace(/[^A-Z]/g, "") || "US" });
  if (it.error) return json(it, 400);
  const L = wantLinks(env, it);
  const sent = await sendMail(env, email, "נחפש בשבילכם: " + q, `<h1 style="font-size:22px;margin:0 0 12px">נחפש בשבילכם את "${esc(q)}"</h1><p>אשרו את המייל, ואנחנו נחפש בחנויות ברשת. כשנמצא, נשלח לכם מייל עם ההצעות, וקישור שמכניס אותן לסל שלכם ב-Findly.</p><p><a href="${L.ok}" style="display:inline-block;background:#4f46e5;color:#fff;font-weight:800;padding:12px 24px;border-radius:99px;text-decoration:none">כן, חפשו לי</a></p><p style="color:#666;font-size:13px">לא ביקשתם? פשוט התעלמו מהמייל, ולא נשלח לכם כלום.</p>`, L.off).catch(() => false);
  return json({ ok: true, sent, mail: mailOn(env) });
}
async function wantGet(url, env) {
  const id = cut(url.searchParams.get("i"), 20).replace(/[^a-z0-9]/g, ""), t = cut(url.searchParams.get("t"), 40).replace(/[^a-z0-9]/g, "");
  const it = id && t ? await doJSON(env, "wget", { id, t }) : { error: "bad" };
  if (it.error) return json({ error: "bad" }, 404);
  return json({ q: it.q, items: it.found || [] });
}
async function wantSearch(env, it) {
  const res = await Promise.allSettled([ebayOffers(env, it.q, it.country || "US"), supplierOffers(env, it.q)]);
  const list = res.flatMap(r => r.status === "fulfilled" ? r.value : []).filter(o => o.url && o.price && o.img);
  list.sort((a, b) => (a.price + (a.ship || 0)) - (b.price + (b.ship || 0)));
  const top = list.slice(0, 3).map(o => ({ id: "o:" + o.url, k: "o", n: o.title, url: o.url, st: o.store, p: o.price, cur: o.cur, sh: o.ship, img: o.img }));
  const tries = (it.tries || 0) + 1;
  if (!top.length) { await doJSON(env, "wupd", { id: it.id, set: { tries, lastTry: Date.now(), status: tries >= 7 ? "nf" : "open" } }); return false; }
  await doJSON(env, "wupd", { id: it.id, set: { tries, lastTry: Date.now(), status: "found", foundAt: Date.now(), found: top } });
  const L = wantLinks(env, it);
  const rows = top.map(o => `<tr><td style="padding:8px 0;width:84px"><img src="${esc(o.img)}" width="72" height="72" style="object-fit:contain;border:1px solid #eee;border-radius:8px" alt=""></td><td style="padding:8px 10px"><a href="${esc(o.url)}" style="color:#111;text-decoration:none;font-weight:700">${esc(o.n)}</a><div style="color:#555;font-size:14px">${esc(o.st)} · ${esc(o.cur)} ${(+o.p).toFixed(2)}${o.sh ? " + " + (+o.sh).toFixed(2) + " משלוח" : ""}</div></td></tr>`).join("");
  await sendMail(env, it.email, "מצאנו: " + it.q, `<h1 style="font-size:22px;margin:0 0 12px">מצאנו את "${esc(it.q)}"</h1><p>אלה ההצעות הכי משתלמות שמצאנו כרגע. המחיר הקובע הוא המחיר בחנות ברגע הקנייה.</p><table style="width:100%;border-collapse:collapse">${rows}</table><p><a href="${L.cart}" style="display:inline-block;background:#4f46e5;color:#fff;font-weight:800;padding:12px 24px;border-radius:99px;text-decoration:none">הוספה לסל שלי ב-Findly</a></p><p style="color:#666;font-size:13px">חלק מהקישורים הם קישורי שותפים: אם קונים דרכם, ייתכן שנקבל עמלה, בלי תוספת מחיר עבורכם.</p>`, L.off).catch(() => {});
  return true;
}
async function processWants(env) {
  if (!mailOn(env)) return;
  const all = await doJSON(env, "wlist", {});
  const now = Date.now();
  const due = (Array.isArray(all) ? all : []).filter(w => w.confirmed && w.status === "open" && now - (w.lastTry || 0) > 20 * 3600e3).slice(0, 6);
  for (const it of due) { try { await wantSearch(env, it); } catch {} }
}
async function wantPage(url, env, kind) {
  const id = cut(url.searchParams.get("i"), 20).replace(/[^a-z0-9]/g, ""), t = cut(url.searchParams.get("t"), 40).replace(/[^a-z0-9]/g, "");
  const page = (h, inner) => html(shell(h, "", url.origin + "/want", `<main style="max-width:720px"><h1 style="font-size:clamp(28px,4vw,40px)">${h}</h1>${inner}</main>`, `<meta name="robots" content="noindex">`));
  if (!id || !t) return page("הקישור לא תקין", `<p><a href="/">לדף הבית</a></p>`);
  if (kind === "off") { const r = await doJSON(env, "wupd", { id, t, set: { status: "off" } }); return page(r.error ? "הקישור לא תקין" : "הבקשה בוטלה", `<p>לא נשלח לכם יותר מיילים על החיפוש הזה.</p><p><a href="/">לדף הבית</a></p>`); }
  const it = await doJSON(env, "wget", { id, t });
  if (it.error) return page("הקישור לא תקין או שפג תוקפו", `<p><a href="/">לדף הבית</a></p>`);
  if (!it.confirmed) { await doJSON(env, "wupd", { id, t, set: { confirmed: true, confAt: Date.now(), status: "open" } }); try { await wantSearch(env, { ...it, confirmed: true }); } catch {} }
  return page("תודה! אנחנו מחפשים בשבילכם", `<p class="lead">חיפשנו את "${esc(it.q)}". אם מצאנו, המייל כבר בדרך. אם לא, נמשיך לחפש פעם ביום עד שבוע, ונעדכן אתכם כשנמצא.</p><p><a href="/">לדף הבית</a></p>`);
}
async function supplierOffers(env, q) {
  try {
    const hits = await doJSON(env, "ssearch", { words: q.toLowerCase().split(/\s+/) });
    return hits.map(h => ({ store: h.store, title: h.n, price: parseFloat(String(h.p).replace(/[^\d.]/g, "")) || null, cur: (String(h.p).match(/[₪$€£]|[A-Z]{3}/) || [""])[0], ship: null, img: h.i, url: h.u, cond: "" })).filter(o => o.url);
  } catch { return []; }
}
async function offers(req, env) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const q = cut(b.q, 100).trim(); if (!q) return json({ error: "no q" }, 400);
  const country = cut(b.country, 2).replace(/[^A-Z]/g, "") || "US";
  const res = await Promise.allSettled([ebayOffers(env, q, country), supplierOffers(env, q)]);
  const list = res.flatMap(r => r.status === "fulfilled" ? r.value : []);
  list.sort((a, b) => (a.cur || "").localeCompare(b.cur || "") || (a.price ?? 1e12) + (a.ship || 0) - ((b.price ?? 1e12) + (b.ship || 0)));
  return json({ offers: list.slice(0, 40), sources: res.map((r, i) => [["eBay", "Findly"][i], r.status === "fulfilled" ? "ok" : "error: " + String(r.reason?.message || "").slice(0, 60)]) });
}

// ===== מדידת קליקים לחנויות (רק מספרים, בלי מידע אישי) =====
const clickHits = new Map();
async function click(req, env) {
  const ip = req.headers.get("cf-connecting-ip") || "x", now = Date.now();
  const l = (clickHits.get(ip) || []).filter(t => now - t < 60e3); l.push(now); clickHits.set(ip, l);
  if (l.length > 30) return new Response(null, { status: 204 });
  let b; try { b = JSON.parse(await req.text()); } catch { return new Response(null, { status: 204 }); }
  let d = String(b.d || "").toLowerCase().replace(/^www\./, "").slice(0, 80);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return new Response(null, { status: 204 });
  if (/(^|\.)google\./.test(d) && b.s) { const m = String(b.s).match(/site:([a-z0-9.-]+\.[a-z]{2,})/i); if (m) d = m[1].toLowerCase().replace(/^www\./, ""); }
  try { await doJSON(env, "cinc", { m: new Date().toISOString().slice(0, 7), d }); } catch {}
  return new Response(null, { status: 204 });
}
async function clicks(url, env) {
  const d = String(url.searchParams.get("d") || "").toLowerCase().replace(/^www\./, "").slice(0, 80);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return json({ error: "bad domain" }, 400);
  const now = new Date(), months = [0, 1, 2].map(i => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  return json({ domain: d, months: await doJSON(env, "cget", { d, months }) });
}

// ===== מנויים: התראות מחיר וניוזלטר. מיילים נשלחים דרך Resend רק כשמוגדר RESEND_API_KEY =====
const mailOn = env => /^re_[A-Za-z0-9_]{8,}$/.test(env.RESEND_API_KEY || "");
const okEmail = e => /^[^\s@<>"'(),;:]{1,64}@[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})*\.[a-z]{2,}$/i.test(e) && e.length < 200;
const SITE = env => "https://" + (String(env.CANONICAL_HOST || "fin-dly.com").replace(/[^a-z0-9.-]/gi, "") || "fin-dly.com");
async function sendMail(env, to, subject, inner, offUrl, bcc, fromBox) {
  if (!mailOn(env)) return false;
  const dom = SITE(env).slice(8);
  const from = fromBox ? `Findly <${fromBox}@${dom}>` : /^[^<>]{1,60}<[^@\s]+@[^>\s]+>$|^[^@\s]+@[^@\s]+$/.test(env.MAIL_FROM || "") ? env.MAIL_FROM : "Findly <hello@" + SITE(env).slice(8) + ">";
  const body = `<!DOCTYPE html><html dir="rtl" lang="he"><body style="margin:0;background:#f2f3f5;font-family:Arial,Helvetica,sans-serif;color:#111"><div style="max-width:600px;margin:0 auto;background:#fff">
<div style="background:#131921;padding:18px 22px"><a href="${SITE(env)}" style="color:#fff;font-size:24px;font-weight:800;text-decoration:none">Find<span style="color:#22d3ee">ly</span></a></div>
<div style="padding:22px;font-size:16px;line-height:1.6">${inner}</div>
<div style="padding:16px 22px;background:#f7f7f8;color:#666;font-size:12px;line-height:1.6">${offUrl ? `קיבלתם את המייל כי נרשמתם ב-Findly. <a href="${offUrl}" style="color:#666">להסרה מכל המיילים בלחיצה אחת</a>. Findly לא מוכר מוצרים. המחיר הקובע הוא המחיר בחנות.` : `Findly Designs · <a href="https://shop.fin-dly.com" style="color:#666">shop.fin-dly.com</a> · contact@fin-dly.com`}</div></div></body></html>`;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ from, to: [to], ...(bcc && bcc.length ? { bcc } : {}), reply_to: fromBox ? `${fromBox}@${dom}` : "contact@" + SITE(env).slice(8), subject, html: body, headers: offUrl ? { "List-Unsubscribe": `<${offUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined }) });
  return r.ok;
}
const subLinks = (env, id, t) => ({ ok: `${SITE(env)}/sub/ok?i=${id}&t=${t}`, me: `${SITE(env)}/sub/me?i=${id}&t=${t}`, off: `${SITE(env)}/sub/off?i=${id}&t=${t}` });
async function subscribe(req, env) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const email = cut(b.email, 200).trim().toLowerCase();
  if (!okEmail(email)) return json({ error: "email" }, 400);
  if (b.agree !== true) return json({ error: "agree" }, 400);
  const a = b.alert && cut(b.alert.q, 120).trim() ? { q: cut(b.alert.q, 120).trim(), n: cut(b.alert.n, 120).trim(), max: Math.max(0, Math.min(1e7, parseFloat(b.alert.max) || 0)), cur: cut(b.alert.cur, 3).replace(/[^A-Z]/g, ""), mkt: cut(b.alert.mkt, 2).replace(/[^A-Z]/g, "") || "US" } : null;
  const r = await doJSON(env, "uadd", { email, news: !!b.news, alert: a, lang: cut(b.lang, 5) });
  if (r.error) return json(r, 400);
  let sent = false;
  if (!r.confirmed) {
    const L = subLinks(env, r.id, r.t);
    sent = await sendMail(env, email, "אישור הרשמה ל-Findly", `<h1 style="font-size:22px;margin:0 0 12px">כמעט סיימנו</h1><p>כדי להתחיל לקבל ${a ? "התראות מחיר" : ""}${a && b.news ? " ו" : ""}${b.news ? "את המבצעים השבועיים" : ""} מ-Findly, אשרו את כתובת המייל:</p><p><a href="${L.ok}" style="display:inline-block;background:#22d3ee;color:#111;font-weight:800;padding:12px 24px;border-radius:99px;text-decoration:none">אישור המייל</a></p><p style="color:#666;font-size:13px">לא נרשמתם? פשוט התעלמו מהמייל, ולא נשלח לכם כלום.</p>`, null).catch(() => false);
  }
  return json({ ok: true, confirmed: !!r.confirmed, mail: mailOn(env), sent });
}
async function subPage(url, env, kind) {
  const id = cut(url.searchParams.get("i"), 20).replace(/[^a-z0-9]/g, ""), t = cut(url.searchParams.get("t"), 40).replace(/[^a-z0-9]/g, "");
  const page = (h, inner) => html(shell(h, "", url.origin + "/sub", `<main style="max-width:720px"><h1 style="font-size:clamp(28px,4vw,40px)">${h}</h1>${inner}</main>`, `<meta name="robots" content="noindex">`));
  if (!id || !t) return page("הקישור לא תקין", `<p><a href="/">לדף הבית</a></p>`);
  if (kind === "ok") {
    const r = await doJSON(env, "uconf", { id, t });
    if (r.error) return page("הקישור לא תקין או שפג תוקפו", `<p><a href="/">לדף הבית</a></p>`);
    const L = subLinks(env, id, t);
    if (!r.was) await sendMail(env, r.email, "ברוכים הבאים ל-Findly", `<h1 style="font-size:22px;margin:0 0 12px">נרשמתם בהצלחה</h1><p>מעכשיו נשלח לכם רק מה שביקשתם. אפשר לנהל את ההתראות או להסיר את עצמכם בכל רגע.</p><p><a href="${L.me}">ניהול ההתראות שלי</a></p>`, L.off).catch(() => {});
    return page("המייל אושר, תודה!", `<p class="lead">מעכשיו תקבלו רק מה שביקשתם.</p><p><a href="/sub/me?i=${id}&t=${t}">לניהול ההתראות שלי</a> · <a href="/">לדף הבית</a></p>`);
  }
  if (kind === "off") {
    await doJSON(env, "uset", { id, t, off: true });
    return page("הוסרתם מכל המיילים", `<p class="lead">לא נשלח לכם יותר שום מייל, והפרטים שלכם נמחקו.</p><p><a href="/">לדף הבית</a></p>`);
  }
  const u = await doJSON(env, "uget", { id, t });
  if (u.error) return page("הקישור לא תקין", `<p><a href="/">לדף הבית</a></p>`);
  return page("ההתראות שלי", `<p class="lead" dir="ltr" style="text-align:right">${esc(u.email)}</p>
<h2>התראות מחיר</h2>${u.alerts.length ? `<div style="display:grid;gap:8px">${u.alerts.map(a => `<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;background:var(--card);border-radius:14px;padding:12px 16px"><span><b>${esc(a.n || a.q)}</b>${a.max ? ` <small style="color:var(--mut)">· עד ${esc(a.cur)} ${a.max}</small>` : ""}</span><button data-a="${esc(a.id)}" style="border:0;background:none;color:var(--acc);cursor:pointer;font:inherit">מחיקה</button></div>`).join("")}</div>` : `<p style="color:var(--mut)">אין התראות פעילות.</p>`}
<h2>מבצעי השבוע במייל</h2><label style="display:flex;gap:10px;align-items:center;font-size:17px"><input type="checkbox" id="nw" ${u.news ? "checked" : ""} style="width:22px;height:22px"> לקבל פעם בשבוע את המבצעים וההשוואות החדשות</label>
<p style="margin-top:30px"><a href="/sub/off?i=${id}&t=${t}" style="color:var(--acc)">הסרה מכל המיילים ומחיקת הפרטים</a></p><div id="ms" aria-live="polite"></div>
<script>{const P=b=>fetch('/api/sub/set',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.assign({i:${JSON.stringify(id)},t:${JSON.stringify(t)}},b))}).then(r=>r.json());document.querySelectorAll('[data-a]').forEach(x=>x.onclick=async()=>{await P({del:x.dataset.a});x.parentElement.remove();});document.getElementById('nw').onchange=async e=>{await P({news:e.target.checked});document.getElementById('ms').textContent='נשמר ✓';};}</script>`);
}
async function subSet(req, env) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  return json(await doJSON(env, "uset", { id: cut(b.i, 20), t: cut(b.t, 40), news: typeof b.news === "boolean" ? b.news : undefined, del: cut(b.del, 20) }));
}

// ===== סנכרון בין מכשירים: סל ומועדפים בקישור אישי, בלי סיסמה =====
async function syncApi(req, env, id) {
  if (limited(req.headers.get("cf-connecting-ip") || "x")) return json({ error: "rate" }, 429);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const data = b.data && typeof b.data === "object" ? b.data : null;
  if (data && JSON.stringify(data).length > 60000) return json({ error: "too big" }, 413);
  const clean = data ? { cart: Array.isArray(data.cart) ? data.cart.slice(0, 100) : [], fav: Array.isArray(data.fav) ? data.fav.slice(0, 300).map(x => cut(x, 120)) : [] } : null;
  if (!id) return json(await doJSON(env, "ycreate", { data: clean || { cart: [], fav: [] } }));
  return json(await doJSON(env, "ysync", { id: cut(id, 20), key: cut(b.key, 40), data: clean }));
}

// ===== תיבת המייל של האתר: מיילים שנכנסים ל-fin-dly.com נשמרים כאן, ומועברים גם ל-Gmail =====
async function inboundEmail(message, env) {
  let cfg = {}; try { cfg = await doJSON(env, "cfgget", {}); } catch {}
  const fwd = okEmail(String(cfg.fwd || env.FORWARD_TO || "")) ? (cfg.fwd || env.FORWARD_TO) : "";
  const fw = [...new Set([fwd, env.FORWARD_TO].map(x => String(x || "").trim().toLowerCase()).filter(okEmail))];
  let raw = null; try { raw = await new Response(message.raw).arrayBuffer(); } catch {}
  for (const f of fw) { try { await message.forward(f); } catch {} }
  if (!raw) return;
  try {
    const { default: PostalMime } = await import("postal-mime");
    const e = await new PostalMime().parse(raw);
    const addr = a => a ? (a.name ? a.name + " <" + a.address + ">" : a.address) : "";
    const sub = e.subject || "(ללא נושא)", txt = e.text || (e.html ? String(e.html).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, "").replace(/<br\s*\/?>|<\/p>|<\/div>|<\/tr>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ") : "");
    let he; try { he = await heMail(env, sub, txt); } catch {}
    const mm = { id: rid(10), he, from: cut(addr(e.from) || message.from, 200), to: cut(message.to, 200), subject: cut(e.subject || "(ללא נושא)", 300), date: Date.now(), text: cut(e.text || "", 20000), html: cut(e.html || "", 60000), att: (e.attachments || []).slice(0, 10).map(a => cut(a.filename || "קובץ", 120)), read: false };
    await doJSON(env, "eadd", { m: mm });
    await autoReply(env, mm, new Uint8Array(raw), cfg);
  } catch {}
}
// מענה אוטומטי: רק ללקוחות ששואלים שאלה שיש לה תשובה קבועה (משלוח, החזרות, מידות, מעקב, יצירת קשר). כל השאר נשאר לבעלים.
const AR_SKIP = /no-?reply|mailer-daemon|postmaster|notifications?@|newsletter|bounce|@(?:[a-z0-9-]+\.)*(?:shopify|google|googlemail|awin|awin1|judge\.me|printify|facebook|facebookmail|meta|instagram|pinterest|linkedin|cloudflare|resend|github|paypal|stripe|amazon|ebay|sovrn|viglink|skimlinks|customer\.io|mailchimp|sendgrid|klaviyo)\.[a-z.]+$/i;
async function autoReply(env, m, raw, cfg, dry) {
  try {
    if (cfg.autoreply === false || !env.ANTHROPIC_API_KEY || !mailOn(env)) return;
    const addr = ((m.from.match(/<([^>]+)>/) || [0, m.from])[1] || "").trim().toLowerCase();
    if (!okEmail(addr) || AR_SKIP.test(addr)) return;
    const own = SITE(env).slice(8).toLowerCase(); if (addr.endsWith("@" + own)) return;
    const hdr = new TextDecoder().decode(raw.slice(0, 20000)).toLowerCase();
    if (/^(auto-submitted: auto|precedence: (bulk|list|junk)|list-unsubscribe:|list-id:|x-autoreply|x-auto-response-suppress)/m.test(hdr)) return;
    const box = String(m.to || "").toLowerCase().split("@")[0]; if (!["contact", "support", "orders", "info", "hello"].includes(box)) return;
    const seen = dry ? {} : await doJSON(env, "tget", { keys: ["ar:" + addr] }); if (seen["ar:" + addr] && Date.now() - Number(seen["ar:" + addr]) < 86400e3) return;
    const t = await claude(env, { max_tokens: 1200, system: `You answer customer emails for Findly Designs (shop.fin-dly.com), an online store of original print-on-demand clothing, bags and gifts, run by a small team in Jerusalem, Israel. Facts you may use, and nothing else:
- Every item is printed to order. Production takes about 2-5 business days. Shipping then takes about 5-15 days to the US and about 12-35 days to Israel and other countries.
- The exact shipping cost is shown at checkout before payment. We ship worldwide.
- Damaged, defective or wrong item: contact us within 30 days with the order number and a photo, and we replace it or refund it. Because items are made to order, we do not accept returns for change of mind or wrong size, unless the consumer law in the customer's country gives a right to cancel.
- Size charts are on each product page.
- Order tracking: a tracking link is emailed when the order ships.
- Contact: contact@fin-dly.com, phone +972 58-514-8244, Sunday-Thursday 09:00-17:00 Israel time.
Return JSON only: {"reply": true or false, "subject": "...", "body": "..."}.
Set reply to true ONLY if the email is from a real customer or shopper asking a question that these facts fully answer. Set reply to false for anything else: business offers, partnerships, advertising, SEO or marketing pitches, invoices, legal or press matters, complaints that need a decision, requests about a specific order's status or changes, refunds already requested, anything you are not sure about, and any email that is not a question.
When reply is true: write in the same language as the customer, be short, warm and plain, never invent anything beyond the facts, never promise a refund or a date for a specific order, and end with: "A member of our team will also read your message and follow up if needed." followed by "Findly Designs". Subject: "Re: " + the original subject.`, messages: [{ role: "user", content: "From: " + m.from + "\nSubject: " + m.subject + "\n\n" + cut(m.text || "", 6000) }] });
    const j = pickJSON(t); if (dry) return j || { error: "parse" }; if (!j || j.reply !== true || !j.body) return;
    const body = cut(String(j.body), 4000), subject = cut(String(j.subject || "Re: " + m.subject), 200);
    const ok = await sendMail(env, addr, subject, `<div style="font-size:16px;line-height:1.7">${esc(body).replace(/\n/g, "<br>")}</div>`, null, [], box).catch(() => false);
    if (!ok) return;
    await doJSON(env, "tput", { map: { ["ar:" + addr]: String(Date.now()) } });
    await doJSON(env, "oadd", { m: { id: rid(10), from: box + "@" + own, to: addr, subject: "🤖 " + subject, text: body, date: Date.now(), read: true, auto: true } });
  } catch {}
}
// תרגום אוטומטי של מייל נכנס לעברית: נושא, תקציר קצר ותרגום מלא. מייל שכבר בעברית לא מתורגם.
async function heMail(env, subject, text) {
  if (!env.ANTHROPIC_API_KEY) return null;
  const body = cut(String(text || "").replace(/\n{3,}/g, "\n\n"), 8000);
  if (heShare(subject + " " + body.slice(0, 2000)) > 0.4) return null;
  if (!(subject + body).trim()) return null;
  const t = await claude(env, { max_tokens: 3500, system: "You translate incoming business emails for an Israeli site owner who reads only Hebrew. Return JSON only: {\"s\":\"subject in Hebrew\",\"sum\":\"1-2 short plain Hebrew sentences: who wrote, what they want, and whether action is needed\",\"t\":\"full natural Hebrew translation of the email body, keep names, emails, links, codes and numbers exactly, keep line breaks, drop long legal footers and unsubscribe text\"}", messages: [{ role: "user", content: "Subject: " + subject + "\n\n" + body }] });
  const j = pickJSON(t);
  return j && j.t ? { s: cut(j.s || "", 300), sum: cut(j.sum || "", 500), t: cut(j.t, 20000) } : null;
}
const MAIL_BOXES = ["contact", "partners", "support", "orders", "info", "hello"];
async function adminSend(env, b) {
  const to = cut(b.to, 200).trim().toLowerCase();
  if (!okEmail(to)) return { error: "to" };
  const subject = cut(b.subject, 200).trim() || "Findly";
  const text = cut(b.text, 20000);
  const inner = esc(text).replace(/\n/g, "<br>");
  if (!mailOn(env)) return { error: "nomail" };
  const stt = await doJSON(env, "ptall", {}).catch(() => ({}));
  const tod = to.split("@")[1] || "";
  const pd = cut(b.partner, 80).toLowerCase();
  if (Object.entries(stt).some(([d, v]) => v && v.st === "no" && (d === pd || tod === d || tod.endsWith("." + d)))) return { error: "blocked" };
  if (pd && stt[pd] && stt[pd].st === "sent") return { error: "already" };
  let cfg = {}; try { cfg = await doJSON(env, "cfgget", {}); } catch {}
  const bcc = [...new Set([cfg.fwd, env.FORWARD_TO].map(x => String(x || "").trim().toLowerCase()).filter(x => okEmail(x) && x !== to))];
  const box = MAIL_BOXES.includes(String(b.from || "")) ? b.from : "contact";
  const ok = await sendMail(env, to, subject, `<div style="font-size:16px;line-height:1.7">${inner}</div>`, null, bcc, box).catch(() => false);
  if (ok && pd && /^[a-z0-9.-]+$/.test(pd)) await doJSON(env, "ptset", { d: pd, v: { st: "sent", at: Date.now(), to } });
  if (!ok) return { error: "send" };
  await doJSON(env, "oadd", { m: { id: rid(10), from: box + "@" + SITE(env).slice(8), to, subject, text, date: Date.now(), read: true } });
  return { ok: true };
}
async function adminCampaign(env, b) {
  if (!mailOn(env)) return { error: "nomail" };
  const subject = cut(b.subject, 200).trim(), text = cut(b.text, 20000);
  if (!subject || !text) return { error: "empty" };
  const subs = (await doJSON(env, "ulist", {})).filter(u => u.news);
  if (b.test) { const r = await adminSend(env, { to: b.test, subject: "[בדיקה] " + subject, text }); return r.error ? r : { ok: true, sent: 1, total: subs.length }; }
  let sent = 0;
  for (const u of subs.slice(0, 90)) {
    const L = subLinks(env, u.id, u.t);
    if (await sendMail(env, u.email, subject, `<div style="font-size:16px;line-height:1.7">${esc(text).replace(/\n/g, "<br>")}</div><p style="font-size:13px;color:#666"><a href="${L.me}">ניהול ההרשמה</a></p>`, L.off).catch(() => false)) sent++;
  }
  await doJSON(env, "oadd", { m: { id: rid(10), from: "Findly", to: "כל הנרשמים לניוזלטר (" + sent + ")", subject, text, date: Date.now(), read: true } });
  return { ok: true, sent, total: subs.length };
}

// ===== מנוע מבצעים אוטומטי: כל שעה מחפש ב-eBay מוצרים מבוקשים עם הנחה אמיתית (מחיר מקורי מול מחיר עכשיו) =====
async function runDeals(env) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return;
  const tok = await ebayToken(env);
  const camp = String(env.EBAY_CAMPID || "").replace(/[^0-9]/g, "");
  const hour = new Date().getUTCHours();
  const pool = BEST.map(b => b.q);
  const qs = Array.from({ length: 8 }, (_, i) => pool[(hour * 8 + i) % pool.length]);
  const found = [];
  for (const q of qs) {
    try {
      const r = await fetch("https://api.ebay.com/buy/browse/v1/item_summary/search?limit=50&filter=" + encodeURIComponent("conditions:{NEW},buyingOptions:{FIXED_PRICE},deliveryCountry:US") + "&q=" + encodeURIComponent(q), {
        headers: { authorization: "Bearer " + tok, "X-EBAY-C-MARKETPLACE-ID": "EBAY_US", "X-EBAY-C-ENDUSERCTX": camp ? "affiliateCampaignId=" + camp : "" }, signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) continue;
      const j = await r.json();
      for (const x of j.itemSummaries || []) {
        const mp = x.marketingPrice, pct = parseFloat(mp?.discountPercentage);
        const price = parseFloat(x.price?.value), was = parseFloat(mp?.originalPrice?.value);
        const fb = parseFloat(x.seller?.feedbackPercentage);
        if (!(pct >= 25 && pct <= 85 && price > 5 && was > price && (!fb || fb >= 97))) continue;
        if (!dealSane(x.title, q, price)) continue;
        const url = ebayItem(env, x.itemAffiliateWebUrl || x.itemWebUrl); if (!url) continue;
        found.push({ id: "e" + cut(x.itemId, 60).replace(/[^\w|-]/g, ""), title: cut(x.title, 140), store: "eBay", url, img: okUrl(x.image?.imageUrl || x.thumbnailImages?.[0]?.imageUrl), price: x.price.currency === "USD" ? "$" + price.toFixed(2) : price.toFixed(2) + " " + cut(x.price.currency, 3), was: x.price.currency === "USD" ? "$" + was.toFixed(2) : was.toFixed(2), pct: Math.round(pct), p: price, cur: cut(x.price.currency, 3), q, at: Date.now() });
      }
    } catch {}
  }
  found.sort((a, b) => b.pct - a.pct);
  const seenQ = {}; const pick = found.filter(d => (seenQ[d.q] = (seenQ[d.q] || 0) + 1) <= 2).slice(0, 12);
  if (pick.length) {
    try {
      const day = new Date().toISOString().slice(0, 10), keys = pick.map(d => "ph:" + d.id);
      const got = await doJSON(env, "tget", { keys }), put = {};
      pick.forEach((d, i) => {
        let h = []; try { h = JSON.parse(got[keys[i]] || "[]"); } catch {}
        if (h.length && h[h.length - 1][0] === day) h[h.length - 1][1] = Math.min(h[h.length - 1][1], d.p); else h.push([day, d.p]);
        h = h.slice(-60); put[keys[i]] = JSON.stringify(h);
        d.h = h.slice(-30).map(x => x[1]); d.lo = Math.min(...h.map(x => x[1])); d.since = h[0][0];
      });
      await doJSON(env, "tput", { map: put });
    } catch {}
    await doJSON(env, "dput", { list: pick });
  }
}

// ===== משימות מתוזמנות: התראות מחיר (כל יום) וניוזלטר (כל שבוע) =====
async function runAlerts(env) {
  if (!mailOn(env) || !env.EBAY_CLIENT_ID) return;
  const subs = await doJSON(env, "ulist", {});
  let sent = 0;
  for (const u of subs) {
    for (const a of u.alerts) {
      if (sent >= 80) return;
      if (a.last && Date.now() - a.last < 3 * 86400e3) continue;
      let offs = []; try { offs = await ebayOffers(env, a.q, a.mkt); } catch { continue; }
      if (a.cur) offs = offs.filter(o => o.cur === a.cur);
      if (!offs.length) continue;
      offs.sort((x, y) => (x.price + (x.ship || 0)) - (y.price + (y.ship || 0)));
      const best = offs[0], tot = best.price + (best.ship || 0);
      const hit = a.max ? tot <= a.max : (a.seen && tot <= a.seen * 0.95);
      await doJSON(env, "useen", { id: u.id, aid: a.id, seen: tot, last: hit ? Date.now() : a.last || 0 });
      if (!hit) continue;
      const L = subLinks(env, u.id, u.t);
      if (await sendMail(env, u.email, `ירידת מחיר: ${a.n || a.q}`, `<h1 style="font-size:22px;margin:0 0 12px">המחיר ירד!</h1><p><b>${esc(a.n || a.q)}</b></p>${best.img ? `<p><img src="${esc(best.img)}" alt="" width="220" style="border-radius:12px;border:1px solid #eee"></p>` : ""}<p>${esc(best.title)}</p><p style="font-size:24px;font-weight:800;margin:6px 0">${esc(best.cur)} ${tot.toFixed(2)} <span style="font-size:14px;font-weight:400;color:#666">כולל משלוח, ב-${esc(best.store)}</span></p><p><a href="${esc(best.url)}" style="display:inline-block;background:#22d3ee;color:#111;font-weight:800;padding:12px 24px;border-radius:99px;text-decoration:none">לצפייה ולקנייה</a></p><p style="font-size:13px;color:#666">המחיר נבדק עכשיו ועשוי להשתנות. <a href="${L.me}">ניהול ההתראות</a></p>`, L.off).catch(() => false)) sent++;
    }
  }
}
async function runNewsletter(env) {
  if (!mailOn(env)) return;
  const subs = (await doJSON(env, "ulist", {})).filter(u => u.news && (!u.nl || Date.now() - u.nl > 6 * 86400e3)).slice(0, 90);
  if (!subs.length) return;
  const D = liveDeals().slice(0, 6), B = BEST.filter(b => b.tr).slice(0, 6), A = ARTICLES.slice(-3).reverse();
  const S = SITE(env);
  let H = []; try { H = (await ebayDeals(env)).slice(0, 8); } catch {}
  try { const M = await translateStrings(env, "he", H.map(d => d.title)); H = H.map(d => ({ ...d, title: M[d.title] || d.title })); } catch {}
  const hot = H.length ? `<h2 style="font-size:19px;margin:22px 0 8px">🔥 הנחות חמות עכשיו</h2><table role="presentation" style="width:100%;border-collapse:collapse">${H.map(d => `<tr><td style="padding:6px 0;width:76px;vertical-align:top">${d.img ? `<img src="${esc(d.img)}" alt="" width="68" style="border-radius:8px;background:#fff">` : ""}</td><td style="padding:6px 8px;vertical-align:top"><a href="${esc(d.url)}" style="color:#c7511f;font-weight:700">${esc(d.title)}</a><br><b>${esc(d.price)}</b> <s style="color:#888">${esc(d.was)}</s> <span style="color:#fff;background:#c7511f;border-radius:99px;padding:1px 7px;font-size:12px">-${d.pct}%</span></td></tr>`).join("")}</table><p style="font-size:12px;color:#888">המחיר והמלאי נכונים לזמן השליחה ונקבעים בחנות.</p><p><a href="${S}/deals" style="color:#0a5cff">לכל מבצעי היום ←</a></p>` : "";
  const inner = `<h1 style="font-size:24px;margin:0 0 8px">מה חדש השבוע ב-Findly</h1>${hot}
${D.length ? `<h2 style="font-size:19px;margin:22px 0 8px">מבצעים שבדקנו</h2>${D.map(d => `<p style="margin:0 0 10px"><a href="${esc(d.url)}" style="color:#c7511f;font-weight:700">${esc(d.title || d.n || "")}</a>${d.until ? `<br><span style="color:#666;font-size:14px">עד ${esc(d.until)}</span>` : ""}</p>`).join("")}` : ""}
<h2 style="font-size:19px;margin:22px 0 8px">המוצרים שכולם מחפשים</h2>${B.map(b => `<p style="margin:0 0 8px">• <a href="${S}/best/${b.slug}" style="color:#0a5cff">${esc(b.n)}</a> <span style="color:#666;font-size:14px">– מה לבדוק ואיפה הכי זול</span></p>`).join("")}
${A.length ? `<h2 style="font-size:19px;margin:22px 0 8px">מדריכי קנייה</h2>${A.map(a => `<p style="margin:0 0 8px">• <a href="${S}/maamar/${a.slug}" style="color:#0a5cff">${esc(a.title)}</a></p>`).join("")}` : ""}
<p style="margin-top:24px"><a href="${S}/" style="display:inline-block;background:#22d3ee;color:#111;font-weight:800;padding:12px 24px;border-radius:99px;text-decoration:none">לחיפוש והשוואה</a></p>`;
  for (const u of subs) {
    const L = subLinks(env, u.id, u.t);
    if (await sendMail(env, u.email, "המבצעים וההשוואות של השבוע", inner.replace('<p style="margin-top:24px">', `<p style="font-size:13px;color:#666"><a href="${L.me}">ניהול ההרשמה</a></p><p style="margin-top:24px">`), L.off).catch(() => false)) await doJSON(env, "unl", { id: u.id });
  }
}

// ===== מבצעים (הסוכן השבועי מעדכן את content/deals.json) =====
const liveDeals = () => DEALS.filter(x => !x.until || x.until >= new Date().toISOString().slice(0, 10));
const QCAT = q => (BEST.find(b => b.q === q) || {}).c || "";
function dealCard(d, fx, S) {
  if (!d.p && /^\$[\d.]+$/.test(d.price || "")) d = { ...d, p: parseFloat(d.price.slice(1)), cur: "USD" };
  const usd = d.p && fx && fx[d.cur] ? d.p / fx[d.cur] : null;
  let il = "";
  if (usd && fx.ILS) {
    const base = usd * fx.ILS, tax = usd > 75, est = tax ? base * 1.18 : base;
    il = `<span class="il">≈ ${Math.round(est).toLocaleString("he-IL")} ₪ בישראל${tax ? " כולל מע״מ 18%" : " · פטור ממע״מ"}${usd > 500 ? " + ייתכן מכס" : ""}, לפני משלוח</span>`;
  }
  let hist = "";
  if (d.h && d.h.length >= 3) {
    const mx = Math.max(...d.h), mn = Math.min(...d.h), W = 120, Hh = 28, pts = d.h.map((v, i) => `${(i / (d.h.length - 1) * W).toFixed(1)},${(Hh - 2 - (mx === mn ? 0.5 : (v - mn) / (mx - mn)) * (Hh - 4)).toFixed(1)}`).join(" ");
    hist = `<span class="hs"><svg viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/></svg>${d.p <= d.lo ? "הכי זול מאז " : "הכי זול שראינו: " + esc(d.cur === "USD" ? "$" + d.lo.toFixed(2) : d.lo.toFixed(2)) + " · מעקב מ-"}${esc(new Date(d.since).toLocaleDateString("he-IL"))}</span>`;
  }
  const c = QCAT(d.q), share = encodeURIComponent(`🔥 -${d.pct}% ${d.title}\n${S}/deals${c ? "/" + c : ""}`);
  return `<div class="dc"><a class="dm" href="${esc(d.url)}" target="_blank" rel="nofollow sponsored noopener"><span class="pc">-${d.pct}%</span>${d.img ? `<img src="${esc(d.img)}" alt="" loading="lazy">` : ""}<b data-tra="en">${esc(d.title)}</b><span class="pp" data-notr>${esc(d.price)} <s>${esc(d.was)}</s></span>${il}${hist}</a><div class="da"><a href="https://wa.me/?text=${share}" target="_blank" rel="noopener">💬 וואטסאפ</a><a href="/?alert=${encodeURIComponent(d.title)}${d.p ? "&p=" + Math.floor(d.p) : ""}">🔔 התראה</a></div></div>`;
}
const DEAL_CSS = `<style>.hgr{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}.dc{display:flex;flex-direction:column;background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden}.dm{position:relative;display:grid;gap:6px;align-content:start;padding:12px;text-decoration:none;flex:1}.dm img{width:100%;aspect-ratio:1;object-fit:contain;background:#fff;border-radius:10px}.dm b{font-size:14px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.pp{font-weight:800;color:var(--acc)}.pp s{color:var(--mut);font-weight:400;font-size:13px}.pc{position:absolute;top:8px;inset-inline-start:8px;background:var(--acc);color:#fff;font-weight:800;font-size:13px;border-radius:99px;padding:2px 9px}.il{font-size:12.5px;color:var(--mut)}.hs{display:grid;gap:2px;font-size:12px;color:#0a0e7d}.hs svg{color:#0a0e7d}.da{display:flex;border-top:1px solid var(--line)}.da a{flex:1;text-align:center;padding:9px 4px;font-size:13px;font-weight:700;text-decoration:none}.da a+a{border-inline-start:1px solid var(--line)}.da a:hover{background:#fff4e5;color:var(--acc)}.dcat{display:flex;gap:8px;overflow-x:auto;padding-bottom:8px;margin:4px 0 16px}.dcat a{flex:none;background:var(--card);border:1px solid var(--line);border-radius:99px;padding:7px 14px;text-decoration:none;font-size:14px;white-space:nowrap}.dcat a[aria-current]{background:var(--acc);color:#fff;border-color:var(--acc)}</style>`;
const LUXE_EV = [
  { t: "תכשיטי יהלומים", d: "עד 70% הנחה ב-eBay", e: "💎", u: "https://www.ebay.com/e/fashion/diamond-jewelry-110121?mkcid=1&mkrid=711-53200-19255-0&siteid=0&campid=5339289751&toolid=20014&customid=&mkevt=1" },
  { t: "תיקי CELINE", d: "עד 25% הנחה ב-eBay", e: "👜", u: "https://www.ebay.com/e/fashion/celine-handbags-110121?mkcid=1&mkrid=711-53200-19255-0&siteid=0&campid=5339289751&toolid=20014&customid=&mkevt=1" },
  { t: "קולקציית יהלומים", d: "עגילים, טבעות וצמידי טניס · מחירים עדכניים", e: "✨", u: "/shop/diamonds", own: 1 },
  { t: "עוד יוקרה", d: "תיקי מעצבים, זהב, שעונים, משקפי שמש וסניקרס", e: "🛍️", u: "/shop/lux-handbags", own: 1 }
];
function luxeBanner() {
  return `<section class="lxb" style="margin:18px 0"><h2 style="margin:0 0 10px">✨ מבצעי יוקרה</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">${LUXE_EV.map(x => `<a href="${x.u}"${x.own ? "" : ' target="_blank" rel="nofollow sponsored noopener"'} style="display:flex;gap:14px;align-items:center;padding:16px 18px;border-radius:16px;background:linear-gradient(135deg,#0b1d3a,#13294f);color:#f3e6c4;text-decoration:none;border:1px solid #c9a24a"><span style="font-size:34px">${x.e}</span><span><b style="display:block;font-size:18px;color:#e9c46a">${x.t}</b><span style="font-size:14px">${x.d} · לצפייה במבצע ←</span></span></a>`).join("")}</div><p style="font-size:12px;color:var(--mut);margin:6px 0 0">קישורי שותפים. תנאי המבצע, המחיר והמלאי נקבעים ב-eBay.</p></section>`;
}
// דפי המבצעים הרשמיים של eBay לפי קטגוריה (הכתובות נלקחו מהתפריט של ebay.com/deals)
const EBAY_DEALS = { "": "", baby: "home-garden/baby", home: "home-garden", sport: "sporting-goods", tools: "home-garden/tools", electronics: "tech", phones: "tech/cell-phones", computers: "tech/laptops-netbooks", gaming: "tech/video-games-consoles", appliances: "home-garden/major-appliances", kitchen: "home-garden/kitchen-dining-bar", beauty: "fashion/beauty", health: "fashion/health", toys: "other-deals/toys", pets: "home-garden/pet-supplies", garden: "home-garden/yard-garden-outdoor-living", office: "other-deals/office-furniture-supplies", travel: "other-deals/luggage-travel", car: "automotive", restaurant: "other-deals/restaurant-catering", jewelry: "fashion/fine-jewelry", crafts: "home-garden/crafts", industrial: "other-deals/light-equipment-tools" };
function ebayDealsLink(env, c = "") {
  const aff = ebayAff(env, "com"), path = EBAY_DEALS[c] || "";
  return "https://www.ebay.com/deals" + (path ? "/" + path : "") + (aff ? "?" + aff.slice(1) + "&siteid=0&customid=findly-deals" + (c ? "-" + c : "") : "");
}
async function dealsPage(url, env, sub = "", intl = false) {
  const L = sub ? [] : liveDeals();
  let H = []; try { H = await ebayDeals(env); } catch {}
  let fx = null; try { fx = await fxRates(env); } catch {}
  const S = url.origin, cnt = {}; H.forEach(d => { const c = QCAT(d.q); if (c) cnt[c] = (cnt[c] || 0) + 1; });
  const n50 = H.filter(d => d.pct >= 50).length;
  const F = sub === "50-plus" ? H.filter(d => d.pct >= 50) : sub ? H.filter(d => QCAT(d.q) === sub) : H;
  const name = sub === "50-plus" ? "הנחות של 50% ומעלה" : sub ? "מבצעים ב" + BCATS[sub] : "";
  const nav = `<nav class="dcat"><a href="/deals"${sub ? "" : ' aria-current="page"'}>הכול (${H.length})</a>${n50 ? `<a href="/deals/50-plus"${sub === "50-plus" ? ' aria-current="page"' : ""}>🔥 50%+ (${n50})</a>` : ""}${Object.keys(BCATS).filter(c => cnt[c] || c === sub).map(c => `<a href="/deals/${c}"${sub === c ? ' aria-current="page"' : ""}>${esc(BCATS[c])} (${cnt[c] || 0})</a>`).join("")}</nav>`;
  const hot = F.length ? `<h2>🔥 ${sub ? esc(name) : "הנחות חמות עכשיו"} <small style="font-size:15px;color:var(--mut);font-weight:400">מתעדכן כל שעה</small></h2><div class="hgr">${F.map(d => dealCard(d, fx, S)).join("")}</div>${DEAL_CSS}` : `<p class="lead">אין כרגע מבצעים ${sub ? "בקטגוריה הזו" : "חדשים"}. הבדיקה הבאה בעוד פחות משעה. <a href="/deals">לכל המבצעים</a></p>`;
  const ebCats = sub && sub !== "50-plus" ? [sub] : ["", "electronics", "home", "sport", "car", "toys"];
  const ebBox = `<section style="margin:26px 0 0;padding:18px;background:var(--card);border:1px solid var(--line);border-radius:16px"><h2 style="margin:0 0 10px;font-size:20px">עוד מבצעים בחנות eBay</h2><nav class="dcat" style="flex-wrap:wrap;margin:0;padding:0">${ebCats.map(c => `<a href="${esc(ebayDealsLink(env, c))}" target="_blank" rel="nofollow sponsored noopener">${c ? esc(BCATS[c]) : "כל המבצעים"} ↗</a>`).join("")}</nav><p style="margin:10px 0 0;font-size:13px;color:var(--mut)">קישורי שותפים: ייתכן שנקבל עמלה על קנייה, בלי תוספת מחיר.</p></section>${F.length ? "" : DEAL_CSS}`;
  const day = new Date().toLocaleDateString("he-IL");
  const h1 = sub ? `${name} היום` : "מבצעי היום: הנחות חמות מכל העולם";
  const body = `<section class="hero" style="min-height:280px"><div><span class="tag">מתעדכן כל שעה · ${day}</span><h1>${esc(h1)}</h1><p>${intl ? "מוצרים חדשים בהנחה אמיתית מחנויות בכל העולם, עם מעקב מחיר והתראה כשהמחיר יורד." : "מוצרים חדשים בהנחה אמיתית, עם מחיר משוער בשקלים כולל מע״מ, מעקב מחיר והתראה כשהמחיר יורד."}</p></div></section>
<main style="max-width:1100px">${nav}${sub ? "" : luxeBanner()}${hot}${L.length ? `<div class="grid" style="padding:0;margin-top:24px">${L.map(d => `<a href="${esc(d.url)}" target="_blank" rel="nofollow sponsored noopener"><div class="t"><span class="tag">${esc(CN[d.country] || d.country || "")}</span><b>${esc(d.title)}</b>${d.until ? `<p>עד ${esc(d.until)}</p>` : ""}${d.note ? `<p>${esc(d.note)}</p>` : ""}</div></a>`).join("")}</div>` : ""}${ebBox}
<p style="color:var(--mut);font-size:14px;margin-top:24px">${intl ? "המחירים בדולרים, לפני משלוח ומסים מקומיים. תנאי המבצע, המחיר והמלאי נקבעים בחנות." : "המחיר בשקלים משוער: לפי השער היומי, עם מע״מ 18% על הזמנה מעל 75$ (ומעל 500$ ייתכן גם מכס), לפני משלוח. תנאי המבצע, המחיר והמלאי נקבעים בחנות."}</p></main>`;
  const t = sub ? (intl ? `${name} היום ${day}` : `${name} היום ${day}: מחירים בשקלים כולל מע״מ`) : "מבצעי היום " + day + ": הנחות חמות שמתעדכנות כל שעה";
  const ld = { "@context": "https://schema.org", "@type": "ItemList", name: t, itemListElement: F.slice(0, 30).map((d, i) => { const pr = d.p || (/^\$[\d.]+$/.test(d.price || "") ? parseFloat(d.price.slice(1)) : 0); return { "@type": "ListItem", position: i + 1, item: { "@type": "Product", name: d.title, ...(d.img ? { image: d.img } : {}), ...(pr ? { offers: { "@type": "Offer", price: pr.toFixed(2), priceCurrency: d.cur || "USD", availability: "https://schema.org/InStock", url: d.url } } : {}) } }; }) };
  return html(shell(t, `${sub ? name : "מבצעי היום"}: מוצרים חדשים בהנחה של 25% עד 85%${intl ? ", מחנויות בכל העולם" : ", עם מחיר משוער בשקלים כולל מע״מ"} ומעקב מחיר. מתעדכן כל שעה.`, url.origin + "/deals" + (sub ? "/" + sub : ""), body, F.length ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""));
}



// יומן פרסומים ברשתות (קבוצות פייסבוק לא נותנות נתונים דרך API, אז נרשמים כאן)

// ===== Printify: יצירת מוצרים אוטומטית מהעיצובים ב-/pod =====
const PF = "https://api.printify.com/v1";
async function pf(env, path, method = "GET", body) {
  const r = await fetch(PF + path, { method, headers: { Authorization: "Bearer " + env.PRINTIFY_TOKEN, "Content-Type": "application/json", "User-Agent": "Findly/1.0" }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  if (!r.ok) throw new Error(method + " " + path + " → " + r.status + " " + t.slice(0, 200));
  return j;
}
// סוגי מוצרים: חיפוש לפי שם בקטלוג, צבעים בהירים בלבד (הדיו כהה)
const POD_TYPES = {
  tee: { find: [/unisex heavy cotton tee/i, /unisex jersey short sleeve tee/i], price: 6990, big: 1000, fw: 0.88, fh: 0.8, y: 0.42, for: "adult", label: "T-Shirt" },
  hoodie: { find: [/^unisex heavy blend™? hooded sweatshirt$/i, /^unisex heavy blend(?!.*zip).*hooded sweatshirt/i], price: 13990, big: 1000, fw: 0.9, fh: 0.85, y: 0.4, for: "adult", label: "Hoodie" },
  mug: { find: [/^ceramic mug.*11oz/i, /^ceramic mug/i, /accent coffee mug/i], price: 3990, big: 0, fw: 0.42, fh: 0.88, y: 0.5, for: "adult", label: "Mug" },
  bodysuit: { find: [/infant fine jersey bodysuit/i, /baby short sleeve bodysuit/i, /bodysuit/i], price: 5990, big: 0, fw: 0.72, fh: 0.62, y: 0.44, for: "baby", label: "Baby Bodysuit" },
  kidtee: { find: [/kids heavy cotton.*tee/i, /youth.*short sleeve tee/i], price: 5990, big: 0, fw: 0.8, fh: 0.72, y: 0.42, for: "baby", label: "Kids T-Shirt" }
};
const LIGHT = /^(white|natural|sport grey|ash|light blue|light pink|heather grey|athletic heather|pink|baby blue|cream|soft cream|oatmeal)/i;
async function podState(env) { try { const g = await doJSON(env, "tget", { keys: ["pod:state"] }); return JSON.parse(g["pod:state"] || "null") || {}; } catch { return {}; } }
async function podSave(env, st) {
  st.err = (st.err || []).slice(0, 60);
  const slim = {}; for (const [k, v] of Object.entries(st.ext || {})) if (v && v.u) slim[k] = { u: v.u, img: v.img || "", t: v.t || "", p: v.p || 0 };
  await doJSON(env, "tput", { map: { "pod:state": JSON.stringify(st), "pod:ext": JSON.stringify(slim) } });
}
// עותק קל של רשימת המוצרים לדפי החנות (בלי הקטלוגים הכבדים) – חוסך זמן מעבד
async function productFeed(url, env) {
  const E = await podExt(env), cl = x => String(x || "").replace(/[\t\r\n]+/g, " ").trim();
  const rows = [["id", "title", "description", "link", "image_link", "price", "availability", "condition", "brand", "item_group_id"].join("\t")];
  for (const [k, v] of Object.entries(E)) {
    if (!v || !v.u || !v.img || !v.p || !v.t) continue;
    const ds = k.replace(/^aop:/, "").split(":")[0], d = (k.startsWith("aop:") ? AOP : POD).find(x => x.s === ds) || {};
    rows.push([pslug(k).slice(0, 120), cl(v.t).slice(0, 500), cl(d.d || v.t).slice(0, 2000), v.u.replace("aqf6bz-zx.myshopify.com", "shop.fin-dly.com"), v.img, (v.p / 100).toFixed(2) + " ILS", "in stock", "new", "Findly", ds].join("\t"));
  }
  return new Response(rows.join("\n"), { headers: { "content-type": "text/tab-separated-values; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
async function podExt(env) { try { const g = await doJSON(env, "tget", { keys: ["pod:ext"] }); if (g["pod:ext"]) return JSON.parse(g["pod:ext"]); } catch {} const st = await podState(env); return st.ext || {}; }
function podIdx(E) { const I = new Map(); for (const [k, v] of Object.entries(E)) { if (!v || !v.u) continue; const a = k.split(":"); const base = a[0] === "aop" ? "aop:" + a[1] : a[0]; if (!I.has(base)) I.set(base, []); I.get(base).push([k, v]); } return I; }
async function podCatalog(env, st, type) {
  st.cat = st.cat || {};
  if (st.cat[type] && (st.cat[type].none || st.cat[type].pw !== undefined)) return st.cat[type];
  if (!st.bps) { const l = await pf(env, "/catalog/blueprints.json"); st.bps = (l || []).map(b => [b.id, b.title]); }
  const T = POD_TYPES[type]; let bp = null;
  for (const re of T.find) { const m = st.bps.find(b => re.test(b[1])); if (m) { bp = m; break; } }
  if (!bp) { st.cat[type] = { none: true }; return st.cat[type]; }
  const pps = await pf(env, `/catalog/blueprints/${bp[0]}/print_providers.json`);
  let best = null;
  for (const pp of (pps || []).filter(x => !/printify choice/i.test(x.title || "")).slice(0, 4)) {
    const v = await pf(env, `/catalog/blueprints/${bp[0]}/print_providers/${pp.id}/variants.json`);
    const vs = (v.variants || []).filter(x => !x.options?.color || LIGHT.test(x.options.color));
    if (vs.length && (!best || vs.length > best.vs.length)) best = { pp: pp.id, ppn: pp.title, vs };
  }
  if (!best) { st.cat[type] = { none: true }; return st.cat[type]; }
  const ph = (best.vs[0].placeholders || []).map(p => p.position);
  const pos = ph.includes("front") ? "front" : (ph.find(p => /front/i.test(p)) || ph[0] || "front");
  const vs = best.vs.filter(x => !x.placeholders || x.placeholders.some(p => p.position === pos)).slice(0, 100).map(x => ({ id: x.id, t: x.title, big: /2xl|3xl|4xl|5xl/i.test(x.options?.size || x.title || "") }));
  const P0 = (best.vs[0].placeholders || []).find(p => p.position === pos) || {};
  st.cat[type] = { bp: bp[0], bpn: bp[1], pp: best.pp, ppn: best.ppn, vs, pos, phs: ph, pw: P0.width || 0, phh: P0.height || 0 };
  return st.cat[type];
}
async function podSync(env, max = 3) {
  if (!env.PRINTIFY_TOKEN) return { error: "חסר PRINTIFY_TOKEN ב-Cloudflare" };
  const st = await podState(env); st.done = st.done || {}; st.img = st.img || {}; st.err = st.err || [];
  const log = [];
  try {
    if (!st.shop) { const sh = await pf(env, "/shops.json"); const s0 = (sh || []).find(x => /shopify/i.test(x.sales_channel || "")) || (sh || [])[0]; if (!s0) return { error: "לא נמצאה חנות מחוברת ב-Printify" }; st.shop = s0.id; st.shopName = s0.title; }
    if (st.cat?.hoodie?.bpn && /zip/i.test(st.cat.hoodie.bpn)) {
      for (const k of Object.keys(st.done)) if (k.endsWith(":hoodie")) { try { if (st.done[k] !== "skip") await pf(env, `/shops/${st.shop}/products/${st.done[k]}.json`, "DELETE"); } catch {} delete st.done[k]; }
      delete st.cat.hoodie; log.push("hoodie: הוחלף לקפוצ׳ון רגיל");
    }
    let n = 0;
    const COUT = AOP.filter(x => (x.tags || []).includes("couture print"));
    const jobs = [];
    for (const d of AOP.filter(x => (x.tags || []).includes("bag print"))) for (const ty of BAG_T) jobs.push([ty, d]);
    for (const d of AOP.filter(x => (x.tags || []).includes("studio print"))) for (const ty of STUDIO_T) jobs.push([ty, d]);
    for (const ty of ["dance", "dress", "skirt", "kimono", "pencil", "tdress"]) for (const d of COUT) jobs.push([ty, d]);
    const RES = AOP.filter(x => (x.tags || []).includes("resort print"));
    for (const ty of ["kimono", "tdress", "hawaii", "wshorts", "mshorts", "skirt", "tote", "scarf"]) for (const d of RES) jobs.push([ty, d]);
    for (const ty of ["hawaii", "tie", "satinpj", "puffer", "varsity", "leggings", "sbra", "hoodie2", "joggers", "wsweat", "wshorts", "mpj"]) for (const d of COUT) jobs.push([ty, d]);
    for (const ty of ["dance", "dress", "robe", "hawaii", "tie", "skirt", "kimono", "mbomber", "sundress", "pjset", "tdress", "pencil", "scarf", "bomber", "tote"])
      for (const d of AOP.filter(x => x.k === AOPT[ty].for || (x.k === "fashion" && FASHION_T.includes(ty)))) jobs.push([ty, d]);
    for (const [ty, d] of jobs) {
      {
        const key = "aop:" + d.s + ":" + ty;
        if (st.done[key]) continue;
        if (n >= max) { try { await podInfo(env, st, 8); } catch {} await podSave(env, st); return { ok: true, more: true, log, done: Object.keys(st.done).length }; }
        n++;
        try { await aopOne(env, st, d, ty, log); } catch (e) { st.err.unshift({ key, at: Date.now(), e: String(e.message || e).slice(0, 300) }); st.err = st.err.slice(0, 30); log.push(key + ": ✗ " + String(e.message || e).slice(0, 160)); }
      }
    }
    for (const d of POD) {
      const types = d.k.includes("baby") ? ["bodysuit", "kidtee"] : ["tee", "hoodie", "mug"];
      for (const ty of types) {
        const key = d.s + ":" + ty;
        if (st.done[key]) continue;
        if (n >= max) { try { await podInfo(env, st, 8); } catch {} await podSave(env, st); return { ok: true, more: true, log, done: Object.keys(st.done).length }; }
        n++;
        try {
          const c = await podCatalog(env, st, ty);
          if (c.none) { st.done[key] = "skip"; log.push(key + ": אין מוצר מתאים בקטלוג"); continue; }
          if (!st.img[d.s]) { const up = await pf(env, "/uploads/images.json", "POST", { file_name: d.s + ".png", url: `https://fin-dly.com/pod/${d.s}.png` }); st.img[d.s] = up.id; }
          const T = POD_TYPES[ty];
          const body = {
            title: `${d.t} – ${T.label}`,
            description: `<p>${d.d}</p><p>Original design by Findly. Printed on demand and shipped to you.</p>`,
            blueprint_id: c.bp, print_provider_id: c.pp,
            variants: c.vs.map(v => ({ id: v.id, price: T.price + (v.big ? T.big : 0), is_enabled: true })),
            print_areas: [{ variant_ids: c.vs.map(v => v.id), placeholders: [{ position: c.pos || "front", images: [{ id: st.img[d.s], x: 0.5, y: T.y, scale: +(c.pw && c.phh && d.w ? Math.min(T.fw, T.fh * (c.phh / c.pw) / (d.h / d.w)) : T.fw).toFixed(3), angle: 0 }] }] }],
            tags: [...d.tags, "findly"]
          };
          const pr = await pf(env, `/shops/${st.shop}/products.json`, "POST", body);
          try { await podFx(env); const vs = (pr.variants || []).filter(v => v.is_enabled && v.cost).map(v => ({ id: v.id, price: podPrice(v.cost, podMult(key)), is_enabled: true })); if (vs.length) await pf(env, `/shops/${st.shop}/products/${pr.id}.json`, "PUT", { variants: vs }); } catch (e) { log.push(key + ": תמחור " + e.message); }
          try { await pf(env, `/shops/${st.shop}/products/${pr.id}/publish.json`, "POST", { title: true, description: true, images: true, variants: true, tags: true, keyFeatures: true, shipping_template: true }); } catch (e) { log.push(key + ": נוצר, פרסום נכשל " + e.message); st.err.unshift({ key: key + " publish", at: Date.now(), e: String(e.message).slice(0, 300) }); }
          st.done[key] = pr.id; log.push(key + ": ✓");
        } catch (e) { st.err.unshift({ key, at: Date.now(), e: String(e.message || e).slice(0, 300) }); st.err = st.err.slice(0, 30); log.push(key + ": ✗ " + String(e.message || e).slice(0, 160)); if (/→ 4(01|03)/.test(String(e.message))) break; }
      }
    }
  } catch (e) { log.push("✗ " + String(e.message || e).slice(0, 200)); }
  try { await podInfo(env, st, 10); } catch {}
  await podSave(env, st);
  return { ok: true, more: false, log, done: Object.keys(st.done).length };
}



// מחיר לפי העלות האמיתית ב-Printify (במטבע החנות): עלות × 1.9, מעוגל ל-X9.90
// העלות מ-Printify בדולר (סנטים), החנות ב-Shopify בשקלים: עלות × שער × 1.9, מעוגל ל-X9.90 ₪
let POD_FX = 0;
async function podFx(env) { if (!POD_FX) { try { const f = await fxRates(env); POD_FX = f && f.ILS ? f.ILS : 3.7; } catch { POD_FX = 3.7; } } return POD_FX; }
const podPrice = (cost, m = 1.9) => { const ils = cost * (POD_FX || 3.7) * m; return Math.ceil(ils / 1000) * 1000 - 10; };
// פרימיום: הדפסי Couture ובגדי ערב/חלוקים/ג׳קטים – מרווח גבוה יותר
const PREMIUM_T = ["dance", "dress", "kimono", "robe", "satinpj", "puffer", "varsity", "hawaii"];
const podMult = key => { if (!key || !key.startsWith("aop:")) return 1.9; const [, s, ty] = key.split(":"); const d = AOP.find(x => x.s === s); return ((d && (d.tags || []).includes("couture print")) || PREMIUM_T.includes(ty)) ? 2.4 : 1.9; };
async function podReprice(env, st, id, key) {
  await podFx(env);
  const pr = await pf(env, `/shops/${st.shop}/products/${id}.json`);
  const vs = (pr.variants || []).filter(v => v.is_enabled && v.cost).map(v => ({ id: v.id, price: podPrice(v.cost, podMult(key)), is_enabled: true }));
  if (!vs.length) return 0;
  await pf(env, `/shops/${st.shop}/products/${id}.json`, "PUT", { variants: vs });
  try { await pf(env, `/shops/${st.shop}/products/${id}/publish.json`, "POST", { title: false, description: false, images: false, variants: true, tags: false, keyFeatures: false, shipping_template: true }); } catch {}
  return Math.min(...vs.map(v => v.price));
}
// פרטי מוצר מ-Printify: תמונת הדמיה וקישור למוצר בחנות
async function podInfo(env, st, max = 4) {
  st.ext = st.ext || {}; st.err = st.err || []; let n = 0;
  for (const [k, id] of Object.entries(st.done || {})) {
    if (id === "skip" || (st.ext[k] && (st.ext[k].u || st.ext[k].stuck))) continue;
    if (n++ >= max) break;
    try {
      const pr = await pf(env, `/shops/${st.shop}/products/${id}.json`);
      const img = (pr.images || []).find(i => i.is_default) || (pr.images || [])[0];
      let u = pr.external?.handle || "";
      if (u && !/^https?:/.test(u) && st.domain) u = `https://${st.domain}/products/${u}`;
      const pr0 = Math.min(...(pr.variants || []).filter(v => v.is_enabled).map(v => v.price));
      st.ext[k] = { u, img: img?.src || "", t: pr.title, p: isFinite(pr0) ? pr0 : 0 };
      if (!u) { const tries = (st.pubTry = st.pubTry || {})[k] || 0; if (tries < 4) { st.pubTry[k] = tries + 1; try { await pf(env, `/shops/${st.shop}/products/${id}/publish.json`, "POST", { title: true, description: true, images: true, variants: true, tags: true, keyFeatures: true, shipping_template: true }); } catch (e) { st.err.unshift({ key: k + " publish", at: Date.now(), e: String(e.message).slice(0, 300) }); } } else st.ext[k].stuck = { locked: pr.is_locked, visible: pr.visible }; }
    } catch {}
  }
}

const pslug = k => k.replace(/^aop:/, "").replace(/:/g, "-");
async function shopItem(url, env, sl) {
  const E = await podExt(env), IDX = podIdx(E);
  const k = Object.keys(E).find(x => pslug(x) === sl && E[x].u);
  if (!k) return new Response("Not found", { status: 404 });
  const v = E[k]; const isA = k.startsWith("aop:"); const ds = k.replace(/^aop:/, "").split(":")[0];
  const d = (isA ? AOP : POD).find(x => x.s === ds) || {};
  const sib = Object.entries(E).filter(([x, y]) => x !== k && y.u && x.replace(/^aop:/, "").split(":")[0] === ds).slice(0, 8);
  const price = v.p ? (v.p / 100).toFixed(2) : "";
  const ld = { "@context": "https://schema.org", "@type": "Product", name: v.t, image: v.img, description: d.d || v.t, brand: { "@type": "Brand", name: "Findly" }, offers: price ? { "@type": "Offer", price, priceCurrency: "ILS", availability: "https://schema.org/InStock", url: url.origin + "/shop/go/" + k } : undefined };
  const body = `<p><a href="/shop">→ Findly Fashion</a> · <a href="/">חזרה לחנות Findly</a></p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px;align-items:start"><img src="${esc(v.img)}" alt="${esc(v.t)}" style="width:100%;border-radius:12px;background:#f3f3f3"><div><h1 style="margin-top:0" data-tr>${esc(v.t)}</h1><p data-tr>${esc(d.d || "")}</p>${price ? `<p style="font-size:24px;font-weight:700">${price} ₪</p>` : ""}<p><a href="/shop/go/${esc(k)}" rel="nofollow" style="display:inline-block;background:#22d3ee;color:#111;padding:12px 22px;border-radius:24px;font-weight:700;text-decoration:none">לרכישה בחנות ←</a></p><ul style="list-style:none;padding:12px 14px;margin:12px 0;border:1px solid var(--line,#ddd);border-radius:12px;font-size:14px;line-height:1.9"><li>✓ <span data-tr>Printed to order in your size, XS–3XL</span></li><li>✓ <span data-tr>Secure checkout in our Shopify store</span></li><li>✓ <span data-tr>Worldwide shipping – delivery time and cost are shown at checkout</span></li><li>📏 <a href="${esc(v.u.replace("aqf6bz-zx.myshopify.com", "shop.fin-dly.com"))}" rel="nofollow"><span data-tr>Size chart on the product page</span></a> · <a href="https://shop.fin-dly.com/policies/shipping-policy" rel="nofollow"><span data-tr>Shipping</span></a> · <a href="https://shop.fin-dly.com/policies/refund-policy" rel="nofollow"><span data-tr>Returns</span></a></li></ul><p class="note">מודפס במיוחד לפי הזמנה ונשלח אליכם. ${(d.tags || []).map(t => "#" + esc(t.replace(/\s+/g, ""))).join(" ")}</p></div></div>${sib.length ? `<h2>באותו עיצוב</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px">${sib.map(([x, y]) => `<a href="/shop/${pslug(x)}" style="text-decoration:none;color:inherit"><img src="${esc(y.img)}" alt="${esc(y.t)}" loading="lazy" style="width:100%;border-radius:8px;background:#f3f3f3"><div style="font-size:13px" data-tr>${esc(y.t)}</div></a>`).join("")}</div>` : ""}`;
  return html(shell(`${v.t} | Findly Fashion`, `${v.t}: ${d.d || ""} ${price ? price + " ₪." : ""}`.slice(0, 160), url.origin + "/shop/" + sl, body, `<meta property="og:image" content="${esc(v.img)}"><script type="application/ld+json">${JSON.stringify(ld)}</script>`));
}
const LUX = {
  diamonds: { he: "קולקציית יהלומים", en: "Diamond Jewelry Deals", enD: "Diamond stud earrings, engagement rings, tennis bracelets, pendants and lab-grown diamonds at today's prices.", e: "💎", d: "עגילים, טבעות, צמידי טניס ותליונים עם יהלומים, כולל יהלומי מעבדה.", ev: 0, s: [["dia-studs", "עגילי יהלום צמודים", "diamond stud earrings 14k gold", "Diamond Stud Earrings"], ["dia-rings", "טבעות יהלום", "diamond engagement ring 14k gold", "Diamond Rings"], ["dia-tennis", "צמידי טניס", "diamond tennis bracelet", "Tennis Bracelets"], ["dia-pendant", "תליונים ושרשראות", "diamond pendant necklace 14k gold", "Pendants & Necklaces"], ["dia-lab", "יהלומי מעבדה", "lab grown diamond ring", "Lab-Grown Diamonds"], ["dia-band", "טבעות נישואין ואטרניטי", "diamond eternity band ring", "Wedding & Eternity Bands"]] },
  handbags: { he: "תיקי מעצבים", en: "Designer Handbags", enD: "New designer handbags from CELINE, Gucci, Prada, Coach, Michael Kors and Kate Spade at today's prices.", e: "👜", d: "תיקים של מותגי יוקרה כמו CELINE, Gucci, Prada ו-Coach, חדשים, במחירים העדכניים מ-eBay.", ev: 1, s: [["lux-celine", "CELINE", "celine handbag"], ["lux-gucci", "Gucci", "gucci handbag"], ["lux-prada", "Prada", "prada handbag"], ["lux-coach", "Coach", "coach leather handbag"], ["lux-mk", "Michael Kors", "michael kors leather handbag"], ["lux-kate", "Kate Spade", "kate spade handbag"]] },
  gold: { he: "תכשיטי זהב", en: "Gold Jewelry", enD: "14K and 18K gold chains, bracelets, hoop earrings, rings and pearl jewelry at today's prices.", e: "✨", d: "שרשראות, צמידים, עגילים וטבעות מזהב 14K ו-18K.", s: [["gold-chain", "שרשראות זהב", "14k gold chain necklace", "Gold Chains"], ["gold-bracelet", "צמידי זהב", "14k gold bracelet", "Gold Bracelets"], ["gold-hoops", "עגילי חישוק", "14k gold hoop earrings", "Gold Hoop Earrings"], ["gold-ring", "טבעות זהב", "14k gold ring women", "Gold Rings"], ["pearl", "פנינים", "freshwater pearl necklace 14k", "Pearls"], ["gold-18k", "זהב 18K", "18k gold necklace", "18K Gold"]] },
  watches: { he: "שעוני יוקרה", en: "Luxury Watches", enD: "New watches from Seiko, Tissot, Citizen, Hamilton and Longines, plus women's watches, at today's prices.", e: "⌚", d: "שעונים של מותגים כמו Seiko, Tissot, Citizen, Hamilton ו-Longines, חדשים.", s: [["w-seiko", "Seiko", "seiko automatic watch"], ["w-tissot", "Tissot", "tissot watch men"], ["w-citizen", "Citizen", "citizen eco-drive watch"], ["w-hamilton", "Hamilton", "hamilton khaki watch"], ["w-longines", "Longines", "longines watch"], ["w-women", "שעוני נשים", "women luxury watch", "Women's Watches"]] },
  sunglasses: { he: "משקפי שמש של מעצבים", en: "Designer Sunglasses", enD: "New Ray-Ban, Oakley, Prada and Gucci sunglasses at today's prices.", e: "🕶️", d: "Ray-Ban, Oakley, Prada, Gucci ועוד, חדשים.", s: [["sg-rayban", "Ray-Ban", "ray-ban sunglasses"], ["sg-oakley", "Oakley", "oakley sunglasses"], ["sg-prada", "Prada", "prada sunglasses"], ["sg-gucci", "Gucci", "gucci sunglasses"]] },
  sneakers: { he: "סניקרס ונעלי מעצבים", en: "Sneakers", enD: "New Nike, Adidas, New Balance and On running sneakers at today's prices.", e: "👟", d: "נייקי, אדידס, ניו באלאנס ועוד, חדשות.", s: [["sn-nike", "Nike", "nike air max sneakers new"], ["sn-adidas", "Adidas", "adidas samba sneakers"], ["sn-nb", "New Balance", "new balance 550 sneakers"], ["sn-onrun", "On Running", "on cloud running shoes"]] }
};
async function luxPage(url, env, key, lang = "") {
  const C = LUX[key], EN = lang === "en";
  const T = EN ? { view: "View on eBay", load: "Loading products. Please try again in a few minutes.", auto: "Products and prices are pulled automatically from eBay and refreshed several times a day.", ev: "eBay sale", deals: "Deals", aff: "Affiliate links: Findly may earn a commission on purchases. Prices in USD from eBay US, before shipping and taxes. Description, price, authenticity, quality and stock are set by the seller." } : { view: "לצפייה ב-eBay", load: "המוצרים נטענים. נסו שוב בעוד כמה דקות.", auto: "המוצרים והמחירים נמשכים אוטומטית מ-eBay ומתעדכנים כמה פעמים ביום.", ev: "מבצע eBay", deals: "מבצעים", aff: "קישורי שותפים: Findly עשויה לקבל עמלה על רכישה. המחירים בדולרים מ-eBay ארה״ב, לפני משלוח ומסים. התיאור, המחיר, המקוריות, האיכות והמלאי נקבעים אצל המוכר." };
  const secs = await Promise.all(C.s.map(async ([slug, he, q, en]) => [EN ? (en || he) : he, await bestOffers(env, { slug, q })]));
  const card = x => `<a class="dmc" href="${esc(x.u)}" target="_blank" rel="nofollow sponsored noopener">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : ""}<span class="dt" dir="ltr" data-notr>${esc(x.t)}</span><b dir="ltr" data-notr>$${x.p.toFixed(2)}</b><span class="db">${T.view}</span></a>`;
  const nav = Object.entries(LUX).map(([k, v]) => `<a href="/shop/${k === "diamonds" ? "diamonds" : "lux-" + k}" style="padding:7px 14px;border-radius:20px;border:1px solid #c9a24a;text-decoration:none;${k === key ? "background:#c9a24a;color:#0b1d3a;font-weight:700" : "color:#e9c46a"}">${v.e} ${esc(EN ? v.en : v.he)}</a>`).join("");
  const E = C.ev != null ? LUXE_EV[C.ev] : null, evTxt = E ? (EN ? (C.ev === 0 ? "Diamond jewelry – up to 70% off" : "CELINE handbags – up to 25% off") : `${E.t} – ${E.d}`) : "";
  const ev = E ? `<p><a href="${E.u}" target="_blank" rel="nofollow sponsored noopener" style="display:inline-block;background:linear-gradient(90deg,#c9a24a,#e9c46a);color:#0b1d3a;font-weight:700;padding:10px 18px;border-radius:12px;text-decoration:none">${T.ev}: ${esc(evTxt)} ${EN ? "→" : "←"}</a></p>` : "";
  const css = `<style>.dg2{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;margin:12px 0 28px}.dmc{display:flex;flex-direction:column;gap:6px;background:linear-gradient(160deg,#0b1d3a,#13294f);border:1px solid #c9a24a;border-radius:16px;padding:12px;text-decoration:none;color:#f3e6c4}.dmc img{width:100%;aspect-ratio:1;object-fit:contain;background:#fff;border-radius:10px}.dmc .dt{font-size:13px;line-height:1.35;height:52px;overflow:hidden}.dmc b{color:#e9c46a;font-size:19px}.dmc .db{font-size:12px;opacity:.85}</style>`;
  const h1 = EN ? C.en : C.he, intro = EN ? C.enD : C.d;
  const body = `${css}<p><a href="/shop" style="font-weight:700">${EN ? "← " : "→ "}Findly Fashion</a> · <a href="/deals">${T.deals}</a></p><h1${EN ? " data-notr" : ""}>${C.e} ${esc(h1)}</h1><div style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0">${nav}</div><p>${esc(intro)} ${T.auto}</p>${ev}${secs.filter(([, l]) => l.length).map(([h, l]) => `<h2>${esc(h)}</h2><div class="dg2">${l.map(card).join("")}</div>`).join("") || `<p>${T.load}</p>`}<p style="font-size:12px;color:var(--mut)">${T.aff}</p>`;
  const path = key === "diamonds" ? "/shop/diamonds" : "/shop/lux-" + key;
  const title = EN ? `${C.en} – Live Prices from eBay` : `${C.he} – ${C.en}`;
  return html(shell(title, EN ? `${C.enD} Compare live eBay prices on Findly.` : `${C.d} מחירים עדכניים מ-eBay.`, url.origin + path, body));
}
function luxKey(p) { const m = p.match(/^\/shop\/(?:lux-([a-z]+)|(diamonds))$/); const k = m && (m[1] || m[2]); return k && LUX[k] ? k : null; }
async function shopPage(url, env) {
  const E = await podExt(env), IDX = podIdx(E);
  try { await doJSON(env, "cinc", { m: "shopview", d: new Date().toISOString().slice(0, 10) }); } catch {}
  const cards = POD.map(d => {
    const items = IDX.get(d.s) || [];
    if (!items.length) return "";
    const main = items[0][1];
    return `<div class="pc"><a href="/shop/${pslug(items[0][0])}"><img src="${esc(main.img || "/pod/" + d.s + ".png")}" alt="${esc(d.t)}" loading="lazy"></a><h3>${esc(d.t)}</h3><p data-tr>${esc(d.d)}</p><div class="pb">${items.map(([k, v]) => `<a href="/shop/go/${esc(k)}" rel="nofollow"><span data-tr>${esc(v.t.split(" – ").pop())}</span>${v.p ? " · " + (v.p / 100).toFixed(2) + " ₪" : ""}</a>`).join("")}</div></div>`;
  }).join("");
  const MEN = ["hawaii", "mbomber", "tie", "mpj"], SPORT = ["leggings", "sbra", "hoodie2", "joggers", "wsweat", "wshorts", "biker", "capri", "yogapants", "plusleg", "workout", "wlounge", "mlounge", "mjshorts"], WARM = ["puffer", "varsity", "satinpj"];
  const aopCard = (d, keep) => {
    const items = (IDX.get("aop:" + d.s) || []).filter(([k]) => keep(k.split(":").pop()));
    if (!items.length) return "";
    const main = items[0][1];
    return `<div class="pc"><a href="/shop/${pslug(items[0][0])}"><img src="${esc(main.img)}" alt="${esc(d.t)}" loading="lazy"></a><h3>${esc(d.t)}</h3><p data-tr>${esc(d.d)}</p><div class="pb">${items.map(([k, v]) => `<a href="/shop/go/${esc(k)}" rel="nofollow"><span data-tr>${esc(v.t.split(" – ").pop())}</span>${v.p ? " · " + (v.p / 100).toFixed(2) + " ₪" : ""}</a>`).join("")}</div></div>`;
  };
  const isCout = d => (d.tags || []).includes("couture print");
  const isRes = d => (d.tags || []).includes("resort print");
  const isStu = d => (d.tags || []).includes("studio print");
  const studio = AOP.filter(isStu).map(d => aopCard(d, t => !BAG_T.includes(t))).join("");
  const bags = AOP.filter(d => (d.tags || []).includes("bag print")).map(d => aopCard(d, t => BAG_T.includes(t))).join("");
  const bagBan = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:14px 0">${[["bags-weekender", "Weekender"], ["bags-mesh", "Summer Tote"], ["bags-everyday", "Everyday"], ["bags-leather", "Faux Leather"], ["bags-travel", "Travel"], ["bags-mix", "The Mix"]].map(([f, t]) => `<a href="/shop/c/bags" style="position:relative;display:block;border-radius:16px!important;padding:0!important;background:none!important;border:0!important;overflow:hidden;text-decoration:none;color:#fff;aspect-ratio:3/4"><img src="/studio/${f}.jpg" alt="${t} – תמונת השראה" loading="lazy" style="width:100%;height:100%;object-fit:cover"><span style="position:absolute;top:10px;left:10px;background:rgba(0,0,0,.55);font-size:11px;padding:3px 8px;border-radius:10px">תמונת השראה (AI)</span><span style="position:absolute;inset:auto 0 0 0;padding:14px;background:linear-gradient(transparent,rgba(0,0,0,.65))"><b style="display:block;font-size:19px">${t}</b></span></a>`).join("")}</div><p style="font-size:12px;color:var(--mut)">תמונות ההשראה נוצרו ב-AI ומראות את הסגנון והצבעים. התיקים שלנו מודפסים על הבד לפי הזמנה, והמראה המדויק, החומרים והרצועות מופיעים בתמונות המוצר האמיתיות מתחת.</p>`;
  const women = t => !MEN.includes(t) && !SPORT.includes(t) && !WARM.includes(t) && !BAG_T.includes(t);
  const couture = AOP.filter(d => isCout(d) && !isStu(d)).map(d => aopCard(d, women)).join("");
  const resort = AOP.filter(isRes).map(d => aopCard(d, () => true)).join("");
  const aop = AOP.filter(d => !isCout(d) && !isRes(d) && !isStu(d)).map(d => aopCard(d, women)).join("");
  const men = AOP.filter(d => !isRes(d) && !isStu(d)).map(d => aopCard(d, t => MEN.includes(t))).join("");
  const sport = AOP.filter(d => !isStu(d)).map(d => aopCard(d, t => SPORT.includes(t))).join("");
  const warm = AOP.filter(d => !isStu(d)).map(d => aopCard(d, t => WARM.includes(t))).join("");
  const stuBan = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin:14px 0">${[["studio-set", "סט אומברה מרווה", "טייץ וחזיית ספורט באומברה ירוק־מרווה לקרם"], ["studio-marble", "שיש זורם", "ג׳קט בומבר והדפס שיש במרווה, טאופ וקרם"], ["studio-essentials", "Essentials", "קפוצ׳ונים, ג׳וגרים וסווטשירטים בצבעים אחידים"]].map(([f, t, x]) => `<a href="/shop/c/studio" style="position:relative;display:block;border-radius:16px!important;padding:0!important;background:none!important;border:0!important;overflow:hidden;text-decoration:none;color:#fff;aspect-ratio:3/4"><img src="/studio/${f}.jpg" alt="${t} – תמונת השראה" loading="lazy" style="width:100%;height:100%;object-fit:cover"><span style="position:absolute;top:10px;left:10px;background:rgba(0,0,0,.55);font-size:11px;padding:3px 8px;border-radius:10px">תמונת השראה (AI)</span><span style="position:absolute;inset:auto 0 0 0;padding:16px;background:linear-gradient(transparent,rgba(0,0,0,.65))"><b style="display:block;font-size:20px">${t}</b><span style="font-size:13px">${x}</span></span></a>`).join("")}</div><p style="font-size:12px;color:var(--mut)">תמונות ההשראה נוצרו ב-AI. המוצרים עצמם, עם תמונות המוצר האמיתיות, מופיעים מתחת.</p>`;
  const css = `<style>.pg{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px;margin:16px 0}.pc{background:#fff;border:1px solid #e3e6e6;border-radius:12px;padding:10px;text-align:center}.pc img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;background:#f3f3f3}.pc h3{margin:8px 0 4px;font-size:17px}.pc p{font-size:13px;color:#555;margin:0 0 8px}.pb{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.pb a{background:#22d3ee;color:#111;padding:6px 10px;border-radius:20px;font-size:13px;text-decoration:none;font-weight:700}</style>`;
  const body = `${css}<p><a href="/" style="font-weight:700">→ חזרה לחנות Findly הרגילה</a> · <a href="/deals">מבצעים</a></p><h1>👗 Findly Fashion</h1><div style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0">${Object.entries(SHOPCATS).map(([k, x]) => `<a href="/shop/c/${k}" style="background:#f1ece3;padding:6px 12px;border-radius:20px;text-decoration:none;color:#333;font-size:13px">${esc(x.he)}</a>`).join("")}</div>${luxeBanner()}<p>שמלות ערב, חצאיות, קימונו, חלוקי כלה, ועוד חולצות וספלים, בעיצובים מקוריים. כל פריט מודפס במיוחד לפי הזמנה ונשלח אליכם ישירות.</p>${bags ? `<h2>👜 קולקציית התיקים של Findly</h2><p>טוטים, תיקי וויקנד ודאפל, תרמילים, תיקי סלינג ופאוני, שרוולי לפטופ, תיקי כתף מעור סינטטי ופאוצ׳ים, בצבעי קוניאק, קאמל, זית, מרווה ושחור, בשיש זורם ובציורי בוטניקה עדינים.</p>${bagBan}<div class="pg">${bags}</div>` : ""}${studio ? `<h2>🧘‍♀️ Findly Studio – אומברה, שיש ובייסיק</h2><p>סטים תואמים: טייצים, חזיות ספורט, מכנסי יוגה, ג׳וגרים, קפוצ׳ונים, סווטשירטים ובומבר, בהדפסי אומברה, שיש זורם וצבעים אחידים.</p>${stuBan}<div class="pg">${studio}</div>` : ""}${couture ? `<h2>✨ Findly Couture – קולקציית ערב חדשה</h2><p>הדפסי פרחים בצבעי מים, פיוניות על שחור ועיטורי זהב מלכותיים, על שמלות ארוכות, שמלות סקייטר, חצאיות וקימונו.</p><div class="pg">${couture}</div>` : ""}${resort ? `<h2>🏝️ קולקציית נופש – טרופי, הדרים, אריחים וים</h2><p>קימונו לחוף, שמלות קיץ, חולצות הוואי, מכנסונים, תיקים וצעיפים בהדפסים מקוריים.</p><div class="pg">${resort}</div>` : ""}${aop ? `<h2>👗 שמלות, חצאיות, חלוקי כלה ועוד לאירועים</h2><div class="pg">${aop}</div>` : ""}${sport ? `<h2>🧘 ספורט ונוחות – טייצים, קפוצ׳ונים, ג׳וגרים ומכנסונים</h2><div class="pg">${sport}</div>` : ""}${warm ? `<h2>🧥 ג׳קטים ופיג׳מות סאטן</h2><div class="pg">${warm}</div>` : ""}${men ? `<h2>🤵 לגברים – חולצות מכופתרות, ג׳קטים, עניבות ופיג׳מות</h2><div class="pg">${men}</div>` : ""}${cards ? `<h2>👕 חולצות, ספלים ובגדי תינוקות</h2><div class="pg">${cards}</div>` : "<p>המוצרים עולים ממש עכשיו. חזרו בעוד כמה שעות.</p>"}`;
  return html(shell("Findly Fashion – שמלות ערב, חלוקי כלה ובגדים מעוצבים", "שמלות ערב ואירועים, חצאיות, קימונו, חלוקי סאטן לכלה וחולצות בעיצובים מקוריים של Findly. מודפס לפי הזמנה.", url.origin + "/shop", body));
}


// ===== דפי קטגוריה לקידום בגוגל (Findly Fashion) =====
const SHOPCATS = {
  "evening-dresses": { t: ["dance", "dress", "tdress"], h: "Evening & Wedding Guest Dresses", he: "שמלות ערב ושמלות לאירועים", d: "Original printed evening dresses for weddings, bar mitzvahs, holidays and nights out – long-sleeve gowns, skater dresses and T-shirt dresses in watercolor peonies, royal gold baroque and noir florals. Every dress is printed to order in your size (XS–3XL) and shipped to your door." },
  "skirts": { t: ["skirt", "pencil"], h: "Printed Skater & Pencil Skirts", he: "חצאיות סקייטר ועיפרון מודפסות", d: "Flowing skater skirts and elegant pencil skirts in original Findly prints – perfect for events, office and Shabbat. Printed to order in all sizes." },
  "kimono-robes": { t: ["kimono", "robe"], h: "Kimono Robes & Satin Bridal Robes", he: "קימונו וחלוקי סאטן לכלה", d: "Long kimono robes with wide sleeves and satin robes for the bride, bridesmaids and mother of the bride – in watercolor florals and gold baroque prints. Printed to order." },
  "satin-pajamas": { t: ["satinpj", "mpj"], h: "Satin Pajamas & Pajama Sets", he: "פיג׳מות סאטן וסטים", d: "Soft satin pajamas for women and matching pajama sets for men in original Findly prints – a gift that feels like luxury. Printed to order in all sizes." },
  "activewear": { t: ["leggings", "sbra", "joggers", "wshorts"], h: "Printed Leggings, Sports Bras & Joggers", he: "טייצים, חזיות ספורט וג׳וגרים", d: "High-waisted yoga leggings, sports bras, joggers and relaxed shorts in bold original prints. Comfortable, stretchy and printed to order." },
  "hoodies-sweatshirts": { t: ["hoodie2", "wsweat", "hoodie"], h: "All-Over Print Hoodies & Sweatshirts", he: "קפוצ׳ונים וסווטשירטים", d: "Cozy pullover hoodies and crewneck sweatshirts covered edge to edge in Findly's floral and baroque prints. Printed to order." },
  "jackets": { t: ["puffer", "varsity", "bomber", "mbomber"], h: "Puffer, Varsity & Bomber Jackets", he: "ג׳קטים: פאפר, קולג׳ ובומבר", d: "Statement jackets – women's puffer, varsity and bomber jackets plus men's bombers – in original all-over prints. Printed to order." },
  "resort": { t: ["kimono", "tdress", "hawaii", "wshorts", "mshorts", "skirt", "tote", "scarf"], tag: "resort print", h: "Resort & Vacation Wear", he: "קולקציית נופש", d: "Beach kimonos, summer T-shirt dresses, Hawaiian shirts, shorts, totes and scarves in original tropical, citrus, Mediterranean tile and ocean prints. Printed to order in all sizes and shipped worldwide." },
  "studio": { t: ["leggings", "sbra", "biker", "capri", "yogapants", "plusleg", "joggers", "workout", "wshorts", "wlounge", "mlounge", "mjshorts", "hoodie2", "wsweat", "bomber", "puffer"], tag: "studio print", h: "Findly Studio – Ombre, Marble & Essentials", he: "Findly Studio – אומברה, שיש ובייסיק", d: "Matching sets in sage ombre, flowing marble and solid essentials: leggings, sports bras, yoga pants, joggers, hoodies, sweatshirts and bombers. Printed to order." },
  "bags": { t: ["btote", "adjtote", "weekender", "duffel", "backpack", "backpack2", "pouch", "tpouch", "fanny", "sling", "drawstring", "laptop", "shoulder", "pushoulder", "ptravel", "tote"], h: "Bags – Totes, Backpacks, Weekenders & Pouches", he: "תיקים: טוטים, תרמילים, תיקי נסיעה ופאוצ׳ים", d: "The Findly bag collection: tote bags, weekenders and duffels, backpacks, sling bags, fanny packs, laptop sleeves, faux-leather shoulder bags and zip pouches in solid cognac, camel, olive, sage and noir, flowing marble and line-art botanicals. Printed to order and shipped worldwide." },
  "pants": { t: ["leggings", "capri", "plusleg", "yogapants", "joggers", "wlounge", "mlounge", "biker", "workout", "wshorts", "mjshorts", "mshorts"], h: "Pants, Leggings & Shorts", he: "מכנסיים, טייצים ומכנסונים", d: "Every kind of pants in original Findly prints: high-waisted leggings, capri and plus-size leggings, yoga pants, joggers, lounge pants, biker shorts and more. Printed to order." },
  "mens": { t: ["hawaii", "tie", "mpj", "mbomber"], h: "Men's Button Shirts, Ties & Matching Sets", he: "לגברים: חולצות, עניבות ופיג׳מות", d: "Men's button-up shirts, neckties and pajama sets in the same prints as our dresses – so couples can match at weddings and events. Printed to order." }
};
async function shopCat(url, env, c) {
  const C = SHOPCATS[c]; const E = await podExt(env);
  const items = Object.entries(E).filter(([k, v]) => v.u && C.t.includes(k.split(":").pop()) && (!C.tag || ((AOP.find(d => d.s === k.split(":")[1]) || {}).tags || []).includes(C.tag)));
  const css = `<style>.pg{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;margin:16px 0}.pc{background:#fff;border:1px solid #e3e6e6;border-radius:12px;padding:8px;text-align:center;text-decoration:none;color:inherit}.pc img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;background:#f3f3f3}.pc b{display:block;font-size:14px;margin:6px 0 2px}.cl{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.cl a{background:#f1ece3;padding:6px 12px;border-radius:20px;text-decoration:none;color:#333;font-size:13px}</style>`;
  const nav = `<div class="cl">${Object.entries(SHOPCATS).map(([k, x]) => `<a href="/shop/c/${k}"${k === c ? ' style="background:#22d3ee;font-weight:700"' : ""}>${esc(x.he)}</a>`).join("")}</div>`;
  const grid = items.map(([k, v]) => `<a class="pc" href="/shop/${pslug(k)}"><img src="${esc(v.img)}" alt="${esc(v.t)}" loading="lazy"><b data-tr>${esc(v.t)}</b>${v.p ? (v.p / 100).toFixed(2) + " ₪" : ""}</a>`).join("");
  const ld = { "@context": "https://schema.org", "@type": "ItemList", name: C.h, itemListElement: items.slice(0, 60).map(([k, v], i) => ({ "@type": "ListItem", position: i + 1, url: url.origin + "/shop/" + pslug(k), name: v.t })) };
  const body = `${css}<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script><p><a href="/shop">→ Findly Fashion</a></p><h1 data-tr>${esc(C.h)}</h1><p dir="rtl"><b>${esc(C.he)}</b></p><p data-tr>${esc(C.d)}</p>${nav}${grid ? `<div class="pg">${grid}</div>` : "<p>New items are being added right now – check back in a few hours.</p>"}`;
  return html(shell(C.h + " | Findly Fashion", C.d.slice(0, 155), url.origin + "/shop/c/" + c, body));
}

// ===== בגדים מעוצבים בהדפסה מלאה (שמלות, חצאיות, קימונו, צעיפים, עניבות) וחלוקי כלה =====
const FASHION_T = ["dance", "dress", "tdress", "skirt", "kimono", "pencil", "hawaii", "mbomber", "tie"];
const AOPT = {
  dress: { bp: 1262, label: "Skater Dress", img: "sq", for: "pattern" },
  dance: { bp: 1263, label: "Long Sleeve Dress", img: "sq", for: "pattern" },
  skirt: { bp: 286, label: "Skater Skirt", img: "sq", for: "pattern" },
  kimono: { bp: 923, label: "Kimono Robe", img: "sq", for: "pattern" },
  scarf: { bp: 264, label: "Scarf", img: "sq", for: "pattern" },
  tie: { bp: 453, label: "Necktie", img: "tie", for: "pattern" },
  robe: { bp: 12671, label: "Satin Bridal Robe", img: "robe", for: "robe" },
  pencil: { bp: 285, label: "Pencil Skirt", img: "sq", for: "pattern" },
  tdress: { bp: 431, label: "T-Shirt Dress", img: "sq", for: "pattern" },
  sundress: { bp: 960, label: "Girls' Sundress", img: "sq", for: "pattern" },
  hawaii: { bp: 924, label: "Men's Button Shirt", img: "sq", for: "pattern" },
  pjset: { bp: 828, label: "Pajama Set", img: "sq", for: "pattern" },
  bomber: { bp: 799, label: "Bomber Jacket", img: "sq", for: "pattern" },
  tote: { bp: 836, label: "Tote Bag", img: "sq", for: "pattern" },
  mbomber: { bp: 433, label: "Men's Bomber Jacket", img: "sq", for: "none" },
  leggings: { bp: 516, label: "High Waisted Yoga Leggings", img: "sq", for: "none" },
  sbra: { bp: 1725, label: "Sports Bra", img: "sq", for: "none" },
  hoodie2: { bp: 450, label: "Pullover Hoodie", img: "sq", for: "none" },
  joggers: { bp: 591, label: "Athletic Joggers", img: "sq", for: "none" },
  wsweat: { bp: 1486, label: "Women's Crewneck Sweatshirt", img: "sq", for: "none" },
  puffer: { bp: 1391, label: "Women's Puffer Jacket", img: "sq", for: "none" },
  varsity: { bp: 1499, label: "Women's Varsity Jacket", img: "sq", for: "none" },
  wshorts: { bp: 925, label: "Women's Relaxed Shorts", img: "sq", for: "none" },
  satinpj: { bp: 1037, label: "Satin Pajamas", img: "sq", for: "none" },
  mpj: { bp: 1490, label: "Men's Pajama Set", img: "sq", for: "none" },
  mshorts: { bp: 856, label: "Men's Board Shorts", img: "sq", for: "none" },
  capri: { bp: 1050, label: "Capri Leggings", img: "sq", for: "none" },
  biker: { bp: 1132, label: "Biker Shorts", img: "sq", for: "none" },
  yogapants: { bp: 1696, label: "Yoga Pants", img: "sq", for: "none" },
  plusleg: { bp: 1174, label: "Plus Size Leggings", img: "sq", for: "none" },
  workout: { bp: 1290, label: "Women's Workout Shorts", img: "sq", for: "none" },
  wlounge: { bp: 1251, label: "Women's Lounge Pants", img: "sq", for: "none" },
  mlounge: { bp: 1254, label: "Men's Lounge Pants", img: "sq", for: "none" },
  mjshorts: { bp: 757, label: "Men's Jogger Shorts", img: "sq", for: "none" },
  btote: { bp: 1389, label: "Tote Bag", img: "sq", for: "none" },
  adjtote: { bp: 1300, label: "Adjustable Tote", img: "sq", for: "none" },
  weekender: { bp: 326, label: "Weekender Bag", img: "sq", for: "none" },
  duffel: { bp: 372, label: "Duffel Bag", img: "sq", for: "none" },
  backpack: { bp: 347, label: "Backpack", img: "sq", for: "none" },
  backpack2: { bp: 346, label: "Shoulder Backpack", img: "sq", for: "none" },
  pouch: { bp: 356, label: "Zip Pouch", img: "sq", for: "none" },
  tpouch: { bp: 357, label: "Cosmetic Pouch", img: "sq", for: "none" },
  fanny: { bp: 468, label: "Fanny Pack", img: "sq", for: "none" },
  sling: { bp: 1577, label: "Sling Bag", img: "sq", for: "none" },
  drawstring: { bp: 414, label: "Drawstring Bag", img: "sq", for: "none" },
  laptop: { bp: 429, label: "Laptop Sleeve", img: "sq", for: "none" },
  shoulder: { bp: 877, label: "Small Shoulder Bag", img: "sq", for: "none" },
  pushoulder: { bp: 882, label: "Faux Leather Shoulder Bag", img: "sq", for: "none" },
  ptravel: { bp: 2952, label: "Faux Leather Travel Bag", img: "sq", for: "none" }
};
const BAG_T = ["btote", "adjtote", "weekender", "duffel", "backpack", "backpack2", "pouch", "tpouch", "fanny", "sling", "drawstring", "laptop", "shoulder", "pushoulder", "ptravel"];
const STUDIO_T = ["leggings", "sbra", "biker", "capri", "yogapants", "plusleg", "joggers", "workout", "wshorts", "wlounge", "mlounge", "mjshorts", "hoodie2", "wsweat", "bomber", "puffer"];
async function aopCatalog(env, st, ty) {
  st.acat = st.acat || {};
  if (st.acat[ty]) return st.acat[ty];
  const T = AOPT[ty];
  const pps = (await pf(env, `/catalog/blueprints/${T.bp}/print_providers.json`)) || [];
  const order = pps.filter(x => !/printify choice/i.test(x.title || "")).concat(pps.filter(x => /printify choice/i.test(x.title || "")));
  for (const pp of order.slice(0, 3)) {
    const v = await pf(env, `/catalog/blueprints/${T.bp}/print_providers/${pp.id}/variants.json`);
    let vs = (v.variants || []);
    if (ty === "robe") vs = vs.filter(x => !x.options?.color || /white|ivory|champagne|blush|pink/i.test(x.options.color));
    if (!vs.length) continue;
    const phs = {}; for (const x of vs) for (const p of (x.placeholders || [])) phs[p.position] = [p.width, p.height];
    st.acat[ty] = { bp: T.bp, pp: pp.id, ppn: pp.title, vs: vs.slice(0, 100).map(x => x.id), phs };
    return st.acat[ty];
  }
  st.acat[ty] = { none: true }; return st.acat[ty];
}
async function aopOne(env, st, d, ty, log) {
  const key = "aop:" + d.s + ":" + ty;
  const c = await aopCatalog(env, st, ty);
  if (c.none) { st.done[key] = "skip"; log.push(key + ": אין ספק"); return; }
  const T = AOPT[ty];
  const file = T.img === "tie" ? d.s + "-tie.jpg" : T.img === "robe" ? d.s + ".png" : d.s + ".jpg";
  const ik = "aop/" + file;
  if (!st.img[ik]) { const up = await pf(env, "/uploads/images.json", "POST", { file_name: file, url: `https://fin-dly.com/pod-aop/${file}` }); st.img[ik] = up.id; }
  const IW = T.img === "tie" ? 750 : T.img === "robe" ? 3600 : 6000, IH = T.img === "tie" ? 8250 : T.img === "robe" ? 2400 : 6000;
  // אותו גודל דוגמה בכל חלקי הבגד: מקדם אחד שמכסה את החלק הגדול ביותר
  const k = Math.max(...Object.values(c.phs).map(([w, h]) => Math.max(w / IW, h / IH))) * 1.02;
  const phs = Object.entries(c.phs).map(([pos, [w, h]]) => {
    let scale = T.img === "robe" ? (pos === "back" ? 0.9 : 1) : (IW * k) / w;
    return { position: pos, images: [{ id: st.img[ik], x: 0.5, y: 0.5, scale: +scale.toFixed(3), angle: 0 }] };
  });
  const body = {
    title: `${d.t.replace(/ – Satin Robe$/, "")} – ${T.label}`,
    description: `<p>${d.d}</p><p>Original Findly design, printed on demand and shipped to you.</p>`,
    blueprint_id: c.bp, print_provider_id: c.pp,
    variants: c.vs.map(id => ({ id, price: 59990, is_enabled: true })),
    print_areas: [{ variant_ids: c.vs, placeholders: phs }],
    tags: [...d.tags, "findly", "event"]
  };
  const pr = await pf(env, `/shops/${st.shop}/products.json`, "POST", body);
  try { await podFx(env); const vs = (pr.variants || []).filter(v => v.is_enabled && v.cost).map(v => ({ id: v.id, price: podPrice(v.cost, podMult(key)), is_enabled: true })); if (vs.length) await pf(env, `/shops/${st.shop}/products/${pr.id}.json`, "PUT", { variants: vs }); } catch (e) { log.push(key + ": תמחור " + e.message); }
  try { await pf(env, `/shops/${st.shop}/products/${pr.id}/publish.json`, "POST", { title: true, description: true, images: true, variants: true, tags: true, keyFeatures: true, shipping_template: true }); } catch (e) { st.err.unshift({ key: key + " publish", at: Date.now(), e: String(e.message).slice(0, 300) }); }
  st.done[key] = pr.id; log.push(key + ": ✓");
}

const SOCIAL_SEED = [
  { id: "s1", kind: "page", where: "עמוד פייסבוק Findly", url: "https://www.facebook.com/profile.php?id=61597967276481", text: "👋 ברוכים הבאים ל-Findly! מבצעים אמיתיים מכל העולם…", at: Date.parse("2026-12-21T10:16:00Z"), status: "פורסם", likes: 0, comments: 0 },
  { id: "s2", kind: "page", where: "עמוד פייסבוק Findly (מתוזמן)", url: "", text: "7 פוסטים מתוזמנים 21–27.12: מדינות, התראת מחיר, אלקטרוניקה, מדריכים, מתנות, חורף, 50%+", at: Date.parse("2026-12-21T11:45:00Z"), status: "מתוזמן", likes: 0, comments: 0 },
  { id: "s3", kind: "group", where: "קבוצה: הקניון החברתי (44K)", url: "https://www.facebook.com/groups/buybystore/", text: "🔎 Findly – אתר ישראלי להשוואת מחירים מכל העולם…", at: Date.parse("2026-12-21T12:00:00Z"), status: "ממתין לאישור מנהלים", likes: 0, comments: 0 },
  { id: "s5", kind: "group", where: "קבוצה: Promote Your Business – Free Advertising (100K, אנגלית)", url: "https://www.facebook.com/groups/2280860722389764/", text: "🔎 Findly – compare prices across countries before you buy…", at: Date.parse("2026-12-21T14:20:00Z"), status: "פורסם", likes: 0, comments: 0 },
  { id: "s6", kind: "group", where: "קבוצה: Promociona tus negocios GRATIS (28K, ספרדית)", url: "https://www.facebook.com/groups/360279750678119/", text: "🔎 Findly: compara precios entre países antes de comprar…", at: Date.parse("2026-12-21T14:28:00Z"), status: "פורסם", likes: 0, comments: 0 },
  { id: "s7", kind: "group", where: "קבוצה: Kostenlose Werbung für alle (61K, גרמנית)", url: "https://www.facebook.com/groups/573145359536013/", text: "🔎 Findly: Preise zwischen Ländern vergleichen, bevor du kaufst…", at: Date.parse("2026-12-21T14:42:00Z"), status: "פורסם", likes: 0, comments: 0 },
  { id: "s8", kind: "group", where: "קבוצה: PUBLICITE GRATUITE SUR FACEBOOK (91K, צרפתית)", url: "https://www.facebook.com/groups/421006814734634/", text: "🔎 Findly : comparez les prix entre pays avant d'acheter…", at: Date.parse("2026-12-21T14:49:00Z"), status: "פורסם", likes: 0, comments: 0 },
  { id: "s9", kind: "group", where: "קבוצה: Online business advertising group (115K, אנגלית)", url: "https://www.facebook.com/groups/162734145243519/", text: "👗 New: Findly Fashion, original prints for evenings and events…", at: Date.parse("2026-12-22T10:40:00Z"), status: "פורסם", likes: 0, comments: 0 },
  { id: "s4", kind: "group", where: "קבוצה: מבצעי Findly (שלנו)", url: "https://www.facebook.com/groups/2585853135255325", text: "הקבוצה נפתחה, עם תיאור ותמונת נושא", at: Date.parse("2026-12-21T11:53:00Z"), status: "נוצרה", likes: 0, comments: 0 }
];
// ===== מבצעים לפי חנות: רק מנתונים אמיתיים שנאספו (היום רק eBay) =====
const dslug = x => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
async function storeDeals(url, env, st) {
  let H = []; try { H = await ebayDeals(env); } catch {}
  const L = H.filter(d => dslug(d.store) === st);
  const name = L[0]?.store || (st === "ebay" ? "eBay" : "");
  if (!name) return new Response("Not found", { status: 404 });
  const day = new Date().toLocaleDateString("he-IL");
  const body = `<section class="hero" style="min-height:260px"><div><span class="tag">מתעדכן כל שעה · ${day}</span><h1>מבצעים ב${esc(name)} היום</h1><p>מוצרים חדשים ב${esc(name)} בהנחה של 25% ומעלה, ממוכרים עם דירוג גבוה. המחיר והמלאי נבדקים מחדש כל שעה.</p></div></section>
<main style="max-width:1000px">${L.length ? `<div class="hgr">${L.map(d => `<a href="${esc(d.url)}" target="_blank" rel="nofollow sponsored noopener"><span class="pc">-${d.pct}%</span>${d.img ? `<img src="${esc(d.img)}" alt="" loading="lazy">` : ""}<b data-tra="en">${esc(d.title)}</b><span class="pp" data-notr>${esc(d.price)} <s>${esc(d.was)}</s></span></a>`).join("")}</div>` : `<p class="lead">אין כרגע מבצעים חדשים ב${esc(name)}. הבדיקה הבאה בעוד פחות משעה. בינתיים: <a href="/deals">כל מבצעי היום</a>.</p>`}
<p style="color:var(--mut);font-size:14px;margin-top:24px">תנאי המבצע, המחיר והמלאי נקבעים בחנות. בדקו לפני קנייה. <a href="/deals">לכל המבצעים ←</a></p></main>
<style>.hgr{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}.hgr a{position:relative;display:grid;gap:6px;align-content:start;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px;text-decoration:none}.hgr img{width:100%;aspect-ratio:1;object-fit:contain;background:#fff;border-radius:10px}.hgr b{font-size:14px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.hgr .pp{font-weight:800;color:var(--acc)}.hgr s{color:var(--mut);font-weight:400;font-size:13px}.hgr .pc{position:absolute;top:8px;inset-inline-start:8px;background:var(--acc);color:#fff;font-weight:800;font-size:13px;border-radius:99px;padding:2px 9px}</style>`;
  return html(shell(`מבצעים ב${name} היום ${day}: הנחות של 25% ומעלה`, `מבצעי ${name} של היום: מוצרים חדשים בהנחה של 25% עד 85% ממוכרים עם דירוג גבוה. מתעדכן כל שעה.`, url.origin + "/deals/" + st, body));
}

// ===== מחיר לפי מדינה: אותו מוצר ב-eBay בכמה מדינות, בשקלים ובדולרים לפי שער יומי =====
const PMK = [["EBAY_US", "ארה״ב", "US", "USD"], ["EBAY_GB", "בריטניה", "GB", "GBP"], ["EBAY_DE", "גרמניה", "DE", "EUR"], ["EBAY_AU", "אוסטרליה", "AU", "AUD"], ["EBAY_CA", "קנדה", "CA", "CAD"]];
async function fxRates(env) {
  const key = "fx:" + new Date().toISOString().slice(0, 10);
  try { const g = await doJSON(env, "tget", { keys: [key] }); if (g[key]) return JSON.parse(g[key]); } catch {}
  const r = await fetch("https://api.frankfurter.app/latest?from=USD&to=ILS,GBP,EUR,AUD,CAD", { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error("fx");
  const j = await r.json(); const R = { USD: 1, ...j.rates };
  if (!(R.ILS > 0)) throw new Error("fx");
  await doJSON(env, "tput", { map: { [key]: JSON.stringify(R) } }).catch(() => {});
  return R;
}
async function priceData(env, b) {
  const key = "pc1:" + b.slug + ":" + new Date().toISOString().slice(0, 13).replace(/T(\d\d)/, (_, h) => "T" + String(h - h % 6).padStart(2, "0"));
  try { const g = await doJSON(env, "tget", { keys: [key] }); if (g[key]) { const o = JSON.parse(g[key]); o.rows = (o.rows || []).map(r => ({ ...r, url: ebayItem(env, r.url) })); return o; } } catch {}
  if (!env.EBAY_CLIENT_ID) return null;
  const tok = await ebayToken(env), R = await fxRates(env);
  const camp = String(env.EBAY_CAMPID || "").replace(/[^0-9]/g, "");
  const rows = await Promise.all(PMK.map(async ([mk, he, cc, cur]) => {
    try {
      const r = await fetch("https://api.ebay.com/buy/browse/v1/item_summary/search?limit=30&sort=price&filter=" + encodeURIComponent(`conditions:{NEW},buyingOptions:{FIXED_PRICE},itemLocationCountry:${cc},price:[10..],priceCurrency:${cur}`) + "&q=" + encodeURIComponent(b.q), { headers: { authorization: "Bearer " + tok, "X-EBAY-C-MARKETPLACE-ID": mk, "X-EBAY-C-ENDUSERCTX": camp ? "affiliateCampaignId=" + camp : "" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return null;
      const j = await r.json();
      const xs = (j.itemSummaries || []).filter(x => x.price?.currency === cur && parseFloat(x.price.value) > 0 && (!x.seller?.feedbackPercentage || parseFloat(x.seller.feedbackPercentage) >= 97));
      if (xs.length < 3) return null;
      const v = xs.map(x => parseFloat(x.price.value)).sort((a, c) => a - c), med = v[Math.floor(v.length / 2)];
      const best = xs.find(x => parseFloat(x.price.value) >= med * 0.5) || xs[0];
      const pr = parseFloat(best.price.value), url = ebayItem(env, best.itemAffiliateWebUrl || best.itemWebUrl);
      if (!url) return null;
      return { mk, he, cur, price: pr, usd: pr / R[cur], ils: pr / R[cur] * R.ILS, n: xs.length, title: cut(best.title, 120), url };
    } catch { return null; }
  }));
  const o = { at: Date.now(), rows: rows.filter(Boolean).sort((a, c) => a.usd - c.usd), ils: R.ILS };
  await doJSON(env, "tput", { map: { [key]: JSON.stringify(o) } }).catch(() => {});
  return o;
}
function priceIndex(url) {
  const IC = { baby: "👶", home: "🛋️", sport: "🏋️", tools: "🔧", electronics: "📺", phones: "📱", computers: "💻", gaming: "🎮", appliances: "🔌", kitchen: "🍳", beauty: "💇", health: "❤️", toys: "🧸", pets: "🐾", garden: "🌱", office: "🪑", travel: "🧳", car: "🚗", industrial: "🏭", restaurant: "🍽️", jewelry: "💍", crafts: "🎨", farm: "🚜" };
  const G = {}; for (const b of BEST) (G[b.c] = G[b.c] || []).push(b);
  const secs = Object.entries(G).map(([c, L]) => `<section class="pg" id="pc-${c}"><h2><span>${IC[c] || "🛍️"}</span>${esc(BCATS[c] || c)} <small>${L.length}</small></h2><div class="pgr">${L.map(b => `<a href="/price/${b.slug}" data-n="${esc(b.n)}"><b>${esc(b.n)}</b><em>השוואה ב-5 מדינות ←</em></a>`).join("")}</div></section>`).join("");
  const body = `<section class="hero" style="min-height:240px"><div><span class="tag">🇺🇸 🇬🇧 🇩🇪 🇦🇺 🇨🇦 · מחירים אמיתיים מחנויות אונליין</span><h1>באיזו מדינה הכי זול לקנות?</h1><p>בוחרים מוצר ורואים כמה הוא עולה בחמש מדינות, מומר לשקלים לפי השער של היום.</p></div></section>
<main style="max-width:1100px"><input id="pf" type="search" placeholder="🔎 חיפוש מוצר, למשל: איירפרייר" aria-label="חיפוש מוצר"><nav class="pjump">${Object.keys(G).map(c => `<a href="#pc-${c}">${IC[c] || "🛍️"} ${esc(BCATS[c] || c)}</a>`).join("")}</nav>${secs}<style>
#pf{width:100%;box-sizing:border-box;padding:14px 18px;font-size:17px;border:2px solid var(--acc);border-radius:14px;margin:6px 0 14px;background:var(--card);color:inherit}
.pjump{display:flex;gap:8px;overflow-x:auto;padding-bottom:8px;margin-bottom:10px;scrollbar-width:thin}.pjump a{flex:none;background:var(--card);border:1px solid var(--line);border-radius:99px;padding:7px 14px;text-decoration:none;font-size:14px;white-space:nowrap}.pjump a:hover{border-color:var(--acc);color:var(--acc)}
.pg{margin:26px 0;scroll-margin-top:90px}.pg h2{display:flex;align-items:center;gap:10px;font-size:22px;margin:0 0 12px}.pg h2 span{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:#fff4e5;font-size:22px}.pg h2 small{font-size:14px;color:var(--mut);font-weight:400}
.pgr{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}.pgr a{display:grid;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;text-decoration:none;transition:.15s}.pgr a:hover{border-color:var(--acc);box-shadow:0 4px 14px #0001;transform:translateY(-2px)}.pgr b{font-size:16px;line-height:1.35}.pgr em{font-style:normal;font-size:13px;color:var(--acc);font-weight:700}
</style><script>document.getElementById("pf").addEventListener("input",e=>{const q=e.target.value.trim();document.querySelectorAll(".pgr a").forEach(a=>a.hidden=q&&!a.dataset.n.includes(q));document.querySelectorAll(".pg").forEach(s=>s.hidden=!s.querySelector(".pgr a:not([hidden])"))})</script></main>`;
  return html(shell("באיזו מדינה הכי זול לקנות? השוואת מחירים בין מדינות", "השוואת מחיר של אותו מוצר בחמש מדינות, בשקלים לפי שער יומי.", url.origin + "/price", body));
}
async function priceCountry(url, env, slug) {
  const b = BEST.find(x => x.slug === slug);
  if (!b) return new Response("Not found", { status: 404 });
  let d = null; try { d = await priceData(env, b); } catch {}
  const R = d?.rows || [], f = (n, c) => n.toLocaleString("he-IL", { maximumFractionDigits: 0 }) + " " + c;
  const tbl = R.length ? `<table class="pct"><thead><tr><th>מדינה</th><th>מחיר מקומי</th><th>בשקלים</th><th>בדולרים</th><th></th></tr></thead><tbody>${R.map((r, i) => `<tr${i ? "" : ' class="win"'}><td>${esc(r.he)}${i ? "" : " 🏆"}</td><td data-notr>${f(r.price, r.cur)}</td><td data-notr><b>${f(r.ils, "₪")}</b></td><td data-notr>$${r.usd.toFixed(0)}</td><td><a href="${esc(r.url)}" target="_blank" rel="nofollow sponsored noopener">לצפייה ←</a></td></tr>`).join("")}</tbody></table>
<p style="color:var(--mut);font-size:14px">המחיר הוא של הצעה מייצגת מבין ${R.map(r => r.n).reduce((a, c) => a + c, 0)} מוצרים חדשים שנמצאו, לפני משלוח, מכס ומע״מ. השער: דולר = ${d.ils.toFixed(2)} ₪. עודכן ${new Date(d.at).toLocaleString("he-IL")}. הדגם המדויק יכול להיות שונה בין המדינות, כדאי לבדוק לפני קנייה.</p>` : `<p class="lead">לא הצלחנו להביא מחירים כרגע. נסו שוב מאוחר יותר, או <a href="/?q=${encodeURIComponent(b.n)}">השוו מחירים בחנויות</a>.</p>`;
  const body = `<section class="hero" style="min-height:240px"><div><span class="tag">השוואה בין מדינות</span><h1>${esc(b.n)}: באיזו מדינה הכי זול?</h1><p>${esc(b.d || "")}</p></div></section>
<main style="max-width:1000px">${tbl}<p><a href="/best/${b.slug}">מה לבדוק לפני שקונים ${esc(b.n)} ←</a> · <a href="/price">עוד מוצרים</a></p></main>
<style>.pct{width:100%;border-collapse:collapse;background:var(--card);border-radius:14px;overflow:hidden;margin:10px 0}.pct th,.pct td{padding:12px;border-bottom:1px solid var(--line);text-align:start}.pct .win{background:#fff4e5}.pct a{color:var(--acc);font-weight:700}</style>`;
  return html(shell(`${b.n}: באיזו מדינה הכי זול לקנות?`, `מחיר ${b.n} בארה״ב, בריטניה, גרמניה, אוסטרליה וקנדה, בשקלים לפי השער היומי.`, url.origin + "/price/" + b.slug, body));
}

// ===== זיהוי מוצר מתמונה (וברקוד) =====
async function identify(req, env) {
  const body = await guard(req, env);
  if (body instanceof Response) return body;
  const m = String(body.image || "").match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m || m[2].length > 2_000_000) return json({ error: "bad image" }, 400);
  const code = cut(body.code, 40).replace(/[^0-9A-Za-z-]/g, "");
  const system = langLine(body.lang || "he") + `Identify the product in the photo for a shopping search. Return JSON only: {"name":"short product name a shopper would search for (brand and model only if clearly visible)","query":"short English search query","code":"barcode digits if readable, else empty"}
If there is no product, return {"name":"","query":"","code":""}. Do not describe people. If the language is not specified above, write the name in Hebrew.`;
  try {
    const t = await claude(env, { max_tokens: 300, system, messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }, { type: "text", text: code ? "Barcode detected on device: " + code : "What product is this?" }] }] });
    const j = pickJSON(t);
    return json({ name: cut(j.name, 100), query: cut(j.query, 100), code: cut(j.code || code, 40) });
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}

// ===== פוטר מסודר, משותף לכל העמודים =====
const FOOTER = `<footer class="ft"><form class="nlf" data-news novalidate><b>המבצעים של השבוע, ישר למייל</b><span>פעם בשבוע, בלי ספאם. אפשר להסיר בלחיצה.</span><div class="nlr"><input type="email" name="email" required maxlength="200" placeholder="האימייל שלכם" aria-label="אימייל" dir="ltr" autocomplete="email"><button type="submit">הרשמה</button></div><label><input type="checkbox" name="agree" required> אני מסכים/ה לקבל מיילים מ-Findly לפי <a href="/privacy">מדיניות הפרטיות</a></label><output aria-live="polite"></output></form><div class="fw">
<div class="fc"><b class="fl" data-logo><b>Find</b>ly</b><p>השוואת מחירים חכמה, בכל חנות ובכל מדינה.</p></div>
<div class="fc"><b>קניות</b><a href="/#deps">כל המחלקות</a><a href="/deals">מבצעים</a><a href="/stores">כל החנויות</a><a href="/maamarim">מדריכי קנייה</a><a href="/best">השוואות מוצרים</a><a href="/vs">מה עדיף לקנות</a><a href="https://www.facebook.com/profile.php?id=61597967276481" target="_blank" rel="noopener" data-notr>📘 Findly בפייסבוק</a></div>
<div class="fc"><b>כלים</b><a href="/#kelim">סורק חדרים</a><a href="/#gift">רשימת מתנות</a><a href="/pro">Findly Pro למעצבים</a><a href="/d/b2b">ספקים ומפעלים</a></div>
<div class="fc"><b>לעסקים</b><a href="/suppliers">קטלוג חינם לחנויות</a><a href="/pro">פרויקטים וקבלנים</a><a href="/contact">צור קשר</a></div>
<div class="fc"><b>מידע</b><a href="/about">אודות</a><a href="/privacy">מדיניות פרטיות</a><a href="/terms">תנאי שימוש</a><a href="/accessibility">הצהרת נגישות</a></div>
</div><div class="fd">האתר משתתף בתוכניות שותפים, בהן של אמזון, eBay ועלי אקספרס. קנייה דרך הקישורים עשויה לזכות אותנו בעמלה, בלי תוספת למחיר. <span data-notr dir="ltr">As an Amazon Associate I earn from qualifying purchases.</span></div></footer>
<style>.ft .fw{max-width:1100px;margin:auto;display:grid;grid-template-columns:1.4fr repeat(4,1fr);gap:24px}.ft .fc{display:grid;gap:8px;align-content:start}.ft .fc>b{color:var(--ink);font-size:15px}.ft a{text-decoration:none;color:var(--mut)}.ft a:hover{color:var(--acc)}.ft .fl{font-size:24px;font-weight:700;color:var(--ink)}.ft .fl b{color:var(--acc)}.ft p{margin:0}.ft .fd{max-width:1100px;margin:28px auto 0;padding-top:16px;border-top:1px solid #8883;font-size:12px;line-height:1.6}@media(max-width:760px){.ft .fw{grid-template-columns:1fr 1fr}.ft .fc:first-child{grid-column:1/-1}}</style>`;

// ===== דפי "הכי טובים" לגוגל: דף לכל מוצר מבוקש, עם מדריך בחירה והשוואת חנויות =====
const YR = () => Math.max(2026, new Date().getFullYear());
const BCATS = { baby: "תינוקות", home: "עיצוב הבית", sport: "ספורט", tools: "כלי עבודה ושיפוץ", electronics: "אלקטרוניקה", phones: "טלפונים", computers: "מחשבים", gaming: "גיימינג", appliances: "מוצרי חשמל", kitchen: "מטבח", beauty: "טיפוח ויופי", health: "בריאות", toys: "צעצועים", pets: "חיות מחמד", garden: "גינה", office: "משרד", travel: "טיולים ונסיעות", car: "רכב", industrial: "מכונות ותעשייה", restaurant: "ציוד למסעדות", jewelry: "תכשיטים ושעונים", crafts: "יצירה ותחביבים", farm: "חקלאות ומשק" };
const BEST_TAGS = { electronics: ["אלקטרוניקה"], phones: ["אלקטרוניקה"], computers: ["מחשבים", "אלקטרוניקה"], gaming: ["אלקטרוניקה", "מחשבים"], appliances: ["מוצרי חשמל"], kitchen: ["בית", "מוצרי חשמל"], beauty: ["טיפוח"], health: ["בריאות"], toys: ["מתנות"], pets: ["חיות מחמד"], garden: ["גינה"], office: ["מחשבים"], travel: ["טיולים"], car: ["רכב"], industrial: ["תעשייה", "כלי עבודה"], restaurant: ["מסעדות"], jewelry: ["תכשיטים"], crafts: ["יצירה"], farm: ["חקלאות", "גינה"], baby: ["תינוקות", "בריאות"], home: ["בית", "רהיטים", "עיצוב"], sport: ["ספורט", "טיולים"], tools: ["כלי עבודה", "שיפוץ"] };
// פרמטרי שותף לקישורי eBay. מזהה הסבב (rotation ID) לכל מדינה לפי התיעוד הרשמי
const EBAY_ROT = { com: "711-53200", "co.uk": "710-53481", de: "707-53477", fr: "709-53476", it: "724-53478", es: "1185-53479", ca: "706-53473", "com.au": "705-53470", nl: "1346-53482", pl: "4908-226936", be: "1553-53471", at: "5221-53469", ch: "5222-53480", ie: "5282-53468" };
function ebayAff(env, dom) {
  const camp = String(env.EBAY_CAMPID || "").replace(/[^0-9]/g, "");
  return camp && EBAY_ROT[dom] ? "&mkcid=1&mkrid=" + EBAY_ROT[dom] + "-19255-0&campid=" + camp + "&toolid=10001&mkevt=1" : "";
}
// קישור מוצר קצר עם פרמטרי שותף. הקישורים מה-API ארוכים, ו-okUrl חותך אותם אחרי 500 תווים, כך שהמזהה עלול להיעלם
function ebayItem(env, u) {
  let x; try { x = new URL(String(u)); } catch { return ""; }
  const m = x.hostname.match(/(?:^|\.)ebay\.([a-z.]+)$/), id = x.pathname.match(/^\/itm\/(?:[^/]+\/)?(\d+)/);
  const aff = m ? ebayAff(env, m[1]) : "";
  if (!aff || !id) return okUrl(u);
  const v = (x.searchParams.get("var") || "").replace(/\D/g, "");
  return x.origin + "/itm/" + id[1] + "?" + (v ? "var=" + v + "&" : "") + aff.slice(1);
}
// מסנן מחירים חשודים: אביזר/חלק חילוף שמופיע בחיפוש של מוצר גדול (למשל "שואב רובוטי" ב-$9)
const ACC_RE = /\b(replacement|replace|spare|parts?|accessor(?:y|ies)|filters?|brush(?:es)?|mop pads?|bags?|cover|case|skin|sticker|decal|charger|charging (?:dock|cable)|cable|adapter|mount|holder|stand|strap|band|remote|battery|batteries|screen protector|tempered glass|compatible|fits?|for use with|kit for|refill|cartridge|nozzle|wheel|belt|hose|blade|pad|tips?|manual)\b/i;
const BIG_RE = /vacuum|laptop|notebook|\btv\b|television|monitor|iphone|ipad|tablet|phone|drone|camera|console|ps5|xbox|switch|refrigerator|fridge|washer|dryer|air fryer|espresso|coffee machine|blender|mixer|smartwatch|watch|headphones|earbuds|speaker|projector|printer|router|scooter|bike|e-?bike|treadmill|mattress|sofa|chair|desk|stroller|car seat|robot/i;
function dealSane(title, q, price) {
  const t = String(title || ""), qq = String(q || "");
  if (ACC_RE.test(t) && !ACC_RE.test(qq) && BIG_RE.test(qq)) return false;
  if (BIG_RE.test(qq) && /vacuum|laptop|\btv\b|television|monitor|tablet|drone|console|refrigerator|washer|projector|treadmill|mattress|scooter|e-?bike|robot/i.test(qq) && price < 40) return false;
  return true;
}
const dedupeDeals = list => { const seen = new Set(); return list.filter(d => { const k = String(d.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 32); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; }); };
const ebayDeals = async env => dedupeDeals((await doJSON(env, "dget", {})).filter(d => d.store !== "eBay" || dealSane(d.title, d.q, d.p || parseFloat(String(d.price || "").replace(/[^0-9.]/g, "")))).map(d => d.store === "eBay" ? { ...d, url: ebayItem(env, d.url) } : d));
function bestLinks(env, q, cat) {
  const E = encodeURIComponent;
  const ak = String(env.ALI_SHORTKEY || "").replace(/[^A-Za-z0-9_-]/g, "");
  const aliU = "https://www.aliexpress.com/wholesale?SearchText=" + E(q);
  return [
    ["Amazon", amz(env, q), "חנות בינלאומית"],
    ["eBay", "https://www.ebay.com/sch/i.html?_nkw=" + E(q) + ebayAff(env, "com"), "חדש ויד שנייה"],
    ["AliExpress", ak ? "https://s.click.aliexpress.com/deep_link.htm?aff_short_key=" + E(ak) + "&dl_target_url=" + E(aliU) : aliU, "ישר מהיצרן"],
    ["Walmart", "https://www.walmart.com/search?q=" + E(q), "ארצות הברית"],
    ["Temu", "https://www.temu.com/search_result.html?search_key=" + E(q), "חנות בינלאומית"],
    ...STORES.filter(x => x.s && ((x.c || []).includes("*") || (x.c || []).includes("US")) && !/^(eBay|AliExpress|Temu|Etsy|Walmart)$/.test(x.n) && x.t.some(t => (BEST_TAGS[cat] || []).includes(t))).slice(0, 4).map(x => [x.n, x.s.replace("{q}", E(q)), x.t.join(" · ")]),
    ["Etsy", "https://www.etsy.com/search?q=" + E(q), "עבודת יד ומתנות"]
  ];
}
async function bestAI(env, b, lang) {
  const en = !!lang; const LNAME = lang ? (LN[lang] || "English") : "Hebrew";
  const key = (lang === "en" ? "t:best2en:" : lang ? "t:best3:" + lang + ":" : "t:best2:") + b.slug;
  try { const got = await doJSON(env, "tget", { keys: [key] }); if (got[key]) return JSON.parse(got[key]); } catch {}
  if (!env.ANTHROPIC_API_KEY) return null;
  try {
    const t = await Promise.race([
      claude(env, { max_tokens: 3000, system: `You write short, honest ${LNAME} buying advice for a price-comparison site. Answer ONLY in this exact line format, one item per line, no other text:${en ? "\nNAME: the product type name in " + LNAME + ", short, as shoppers search for it\nTITLE: an SEO page title in " + LNAME + " meaning: Best <product> " + YR() + ": what to check and where it is cheapest" : ""}
WHO: one sentence - who this product is for
F: a thing to look for (write exactly 5 F lines)
M: a common buying mistake (write exactly 3 M lines)
Q: a question shoppers ask
A: its answer, 1-2 sentences
(write exactly 3 Q/A pairs). Never name brands or models, never give prices, ratings, reviews or statistics. Write natural, simple ${lang === "en" ? "American English" : LNAME}.`, messages: [{ role: "user", content: `${en ? "Product: " + b.q + "\n(Hebrew name: " + b.n + ")" : "מוצר: " + b.n}\nתיאור: ${b.d}\nטיפ: ${b.t}` }] }),
      new Promise((_, r) => setTimeout(() => r(new Error("slow")), 15000))
    ]);
    const S = (v, n) => cut(String(v || "").replace(/^[\s*•\-–]+/, "").trim(), n);
    const o = { who: "", features: [], mistakes: [], faq: [] };
    for (const raw of String(t).split(/\r?\n/)) {
      const m = raw.trim().replace(/^[*•\-–\d.)\s]+/, "").match(/^(NAME|TITLE|WHO|F|M|Q|A)\s*[:：]\s*(.+)$/i);
      if (!m) continue;
      const k = m[1].toUpperCase(), v = m[2];
      if (k === "NAME") o.name = S(v, 80);
      else if (k === "TITLE") o.title = S(v, 140);
      else if (k === "WHO") o.who = S(v, 220);
      else if (k === "F" && o.features.length < 6) o.features.push(S(v, 200));
      else if (k === "M" && o.mistakes.length < 4) o.mistakes.push(S(v, 200));
      else if (k === "Q" && o.faq.length < 4) o.faq.push({ q: S(v, 160), a: "" });
      else if (k === "A" && o.faq.length && !o.faq[o.faq.length - 1].a) o.faq[o.faq.length - 1].a = S(v, 400);
    }
    o.faq = o.faq.filter(f => f.q && f.a);
    if (o.features.length < 4 || o.faq.length < 2 || !o.mistakes.length) return null;
    if (/[\u0590-\u05FF]$/.test(o.faq[o.faq.length - 1].a) && o.faq[o.faq.length - 1].a.length < 15) return null;
    await doJSON(env, "tput", { map: { [key]: JSON.stringify(o) } });
    return o;
  } catch { return null; }
}
async function bestPage(env, url, slug) {
  const b = BEST.find(x => x.slug === slug);
  if (!b) return html(shell("לא נמצא", "", url.href, `<main><h1>העמוד לא נמצא</h1><p><a href="/best">לכל ההשוואות</a></p></main>`), 404);
  const [ai, OFF] = await Promise.all([bestAI(env, b), bestOffers(env, b).catch(() => [])]);
  const links = bestLinks(env, b.q, b.c);
  const rel = BEST.filter(x => x.c === b.c && x.slug !== b.slug).slice(0, 8);
  const title = `${b.n} הכי טוב ${YR()}: מה לבדוק ואיפה הכי זול`;
  const faq = [...(ai?.faq || []), { q: `איפה הכי זול לקנות ${b.n}?`, a: `המחירים משתנים כל יום ובין מדינות. בטבלה למעלה אפשר לבדוק בלחיצה את המחיר העדכני בכל חנות, כולל משלוח, ולבחור את הזול ביותר.` }];
  const img = IMAGES[b.c] || IMAGES.home || {};
  const body = `<section class="hero" ${img.src ? `style="background-image:url('${esc(img.src)}')"` : ""}><div><span class="tag">${esc(BCATS[b.c] || "")}</span><h1>${esc(title)}</h1><p>${esc(b.d)}</p></div></section>
<main>
${ai?.who ? `<p class="lead">${esc(ai.who)}</p>` : ""}
${boHtml(OFF, { h: "מחירים עדכניים עכשיו", btn: "לצפייה במבצע", note: "המחירים מ-eBay (ארה״ב) בדולרים, נבדקו היום. משלוח, מסים ומלאי נקבעים אצל המוכר." }, "rtl")}
<h2>השוואת מחירים בכל החנויות</h2>
<div class="bt">${links.map(([n, u, k], i) => `<a href="${esc(u)}" target="_blank" rel="nofollow sponsored noopener"><span class="bn">${i + 1}</span><span class="bx"><b data-notr>${esc(n)}</b><small>${esc(k)}</small></span><span class="bg">לבדיקת מחיר</span></a>`).join("")}</div>
<p class="bnote">המחיר הסופי, המשלוח והזמינות נקבעים בחנות. <a href="/?q=${encodeURIComponent(b.n)}">להשוואה חכמה ←</a></p>
<h2>מה לבדוק לפני שקונים</h2>
<ul class="l">${(ai?.features?.length ? ai.features : [b.t]).map(x => `<li>${esc(x)}</li>`).join("")}</ul>
${ai?.mistakes?.length ? `<h2>טעויות נפוצות</h2><ul class="l">${ai.mistakes.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
<h2>שאלות ותשובות</h2>
<div class="fq">${faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>
${rel.length ? `<h2>עוד השוואות ב${esc(BCATS[b.c] || "")}</h2><div class="sub">${rel.map(x => `<a href="/best/${x.slug}">${esc(x.n)}</a>`).join("")}</div>` : ""}
<div class="cta"><b style="font-size:20px">מחפשים משהו אחר?</b><br>כתבו מה אתם צריכים, ו-Findly ישווה בשבילכם בכל החנויות. <a href="/">לחיפוש</a></div>
</main>
<style>.bt{display:grid;gap:8px}.bt a{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:12px;align-items:center;background:var(--card);border:1px solid #8883;border-radius:14px;padding:10px 14px;text-decoration:none}.bt a:hover{border-color:var(--acc)}.bn{width:30px;height:30px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;font-weight:700;font-size:15px}.bx b{display:block;font-size:18px;line-height:1.3}.bx small{color:var(--mut);font-size:14px}.bg{background:#22d3ee;color:#111;font-weight:700;border-radius:99px;padding:7px 16px;font-size:15px;white-space:nowrap}.bnote{font-size:15px;color:var(--mut)}.bnote a{color:var(--acc);font-weight:700}.fq{display:grid;gap:8px}.fq details{background:var(--card);border-radius:14px;padding:12px 16px}.fq summary{font-weight:700;cursor:pointer}.fq p{margin:8px 0 0;color:var(--mut)}.sub{display:flex;flex-wrap:wrap;gap:10px}.sub a{background:var(--card);border-radius:99px;padding:8px 16px;text-decoration:none;font-size:16px}.sub a:hover{background:var(--acc);color:#fff}</style>`;
  const ld = [
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Findly", item: url.origin + "/" }, { "@type": "ListItem", position: 2, name: "השוואות", item: url.origin + "/best" }, { "@type": "ListItem", position: 3, name: b.n, item: url.origin + "/best/" + b.slug }] }
  ];
  return html(shell(title, `${b.n}: ${b.d} השוואת מחירים באמזון, eBay, עלי אקספרס ועוד, ומה חשוב לבדוק.`, url.origin + "/best/" + b.slug, body, `${bestAlt(url.origin, "/best/" + b.slug)}<meta property="og:image" content="${esc(img.src || "")}"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`));
}
// ===== דפי השוואה באנגלית לשוק האמריקאי: /en/best/... =====
const TQ = q => String(q).replace(/\b\w/g, c => c.toUpperCase());
const EN_KIND = { "חנות בינלאומית": "Ships worldwide", "חדש ויד שנייה": "New & used", "ישר מהיצרן": "Direct from makers", "ארצות הברית": "US retailer", "עבודת יד ומתנות": "Handmade & gifts" };
const CAT_EN = { baby: "Baby", home: "Home", sport: "Sports & Fitness", tools: "Tools & DIY" };
const BEST_LANGS = Object.keys(LN);
const BL_EN = { cmp: "Compare prices at every store", chk: "Check price", note: "Final price, shipping and availability are set by each store.", smart: "Smart compare →", what: "What to check before you buy", mist: "Common mistakes", faq: "FAQ", more: "More comparisons", other: "Looking for something else?", otherT: "Type what you need and Findly compares it across every store.", search: "Search", cheapQ: "Where is the cheapest place to buy it?", cheapA: "Prices change daily and differ by store. Use the table above to check today's price at each store, including shipping, and pick the lowest.", idxT: "The most wanted products: comparisons", idxD: "For each product: what to check before you buy, common mistakes, and prices at every store.", ww: "Ships worldwide", nu: "New & used", dm: "Direct from makers", us: "US retailer", hg: "Handmade & gifts", Baby: "Baby", Home: "Home", Sports: "Sports & Fitness", Tools: "Tools & DIY", Electronics: "Electronics", Phones: "Phones", Computers: "Computers", Gaming: "Gaming", Appliances: "Home Appliances", Kitchen: "Kitchen", Beauty: "Beauty & Care", Health: "Health", Toys: "Toys", Pets: "Pets", Garden: "Garden", Office: "Office", Travel: "Travel", Car: "Car", Industrial: "Industrial & Machines", Restaurant: "Restaurant Equipment", Jewelry: "Jewelry & Watches", Crafts: "Crafts & Hobbies", Farm: "Farm & Ranch", best: "Best", dflt: "Compare prices across Amazon, eBay, Walmart and more, and learn what to check before you buy." };
async function bestLabels(env, lang) {
  if (lang === "en") return BL_EN;
  let m = {}; try { m = await translateStrings(env, lang, Object.values(BL_EN)); } catch {}
  const o = {}; for (const [k, v] of Object.entries(BL_EN)) o[k] = m[v] || v; return o;
}
const bestAlt = (origin, path) => `<link rel="alternate" hreflang="he" href="${origin}${path}">` + BEST_LANGS.map(l => `<link rel="alternate" hreflang="${l === "zh" ? "zh-Hans" : l}" href="${origin}/${l}${path}">`).join("") + `<link rel="alternate" hreflang="x-default" href="${origin}/en${path}">`;
// מחירים חיים מ-eBay לדפי ההשוואה (נשמר 6 שעות) – כדי שגם גוגל יראה מחירים וכפתורי קנייה אמיתיים
async function bestOffers(env, b) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return [];
  const key = "bo1:" + b.slug;
  try { const g = await doJSON(env, "tget", { keys: [key] }); const v = g[key] && JSON.parse(g[key]); if (v && Date.now() - v.at < 6 * 3600e3) return v.list; } catch {}
  let list = [];
  try {
    const tok = await ebayToken(env), camp = String(env.EBAY_CAMPID || "").replace(/[^0-9]/g, "");
    const r = await fetch("https://api.ebay.com/buy/browse/v1/item_summary/search?limit=40&filter=" + encodeURIComponent("conditions:{NEW},buyingOptions:{FIXED_PRICE},deliveryCountry:US,priceCurrency:USD") + "&q=" + encodeURIComponent(b.q), { headers: { authorization: "Bearer " + tok, "X-EBAY-C-MARKETPLACE-ID": "EBAY_US", "X-EBAY-C-ENDUSERCTX": camp ? "affiliateCampaignId=" + camp : "" }, signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const j = await r.json(), seen = new Set();
      const raw = (j.itemSummaries || []).map(x => ({ t: cut(x.title, 120), p: parseFloat(x.price?.value), u: ebayItem(env, x.itemAffiliateWebUrl || x.itemWebUrl), img: okUrl(x.image?.imageUrl || x.thumbnailImages?.[0]?.imageUrl), fb: parseFloat(x.seller?.feedbackPercentage) }))
        .filter(x => x.p > 0 && x.u && (!x.fb || x.fb >= 97) && dealSane(x.t, b.q, x.p) && !(ACC_RE.test(x.t) && !ACC_RE.test(b.q)));
      const ps = raw.map(x => x.p).sort((a, c) => a - c), med = ps[Math.floor(ps.length / 2)] || 0;
      list = raw.filter(x => x.p >= med * 0.3).filter(x => { const k = x.t.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6).map(({ fb, ...x }) => x);
    }
  } catch {}
  try { await doJSON(env, "tput", { map: { [key]: JSON.stringify({ at: Date.now(), list }) } }); } catch {}
  return list;
}
const BO_EN = { h: "Live prices right now", btn: "View deal", note: "Prices from eBay (US), checked today. Shipping, tax and stock are set by the seller.", from: "from" };
async function boLabels(env, lang) {
  if (!lang || lang === "en") return BO_EN;
  const src = lang === "he" ? { h: "מחירים עדכניים עכשיו", btn: "לצפייה במבצע", note: "המחירים מ-eBay (ארה״ב), נבדקו היום. משלוח, מסים ומלאי נקבעים אצל המוכר.", from: "החל מ-" } : null;
  if (src) return src;
  try { const m = await translateStrings(env, lang, Object.values(BO_EN), true); return Object.fromEntries(Object.entries(BO_EN).map(([k, v]) => [k, m[v] || v])); } catch { return BO_EN; }
}
function boHtml(list, L, D = "ltr") {
  if (!list.length) return "";
  return `<h2 id="prices">${esc(L.h)}</h2><div class="bo" dir="${D}">${list.map(x => `<a href="${esc(x.u)}" target="_blank" rel="nofollow sponsored noopener">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy" width="96" height="96">` : "<span></span>"}<span class="bot" data-notr dir="ltr">${esc(x.t)}</span><span class="bop" data-notr>$${x.p.toFixed(2)}</span><span class="bob">${esc(L.btn)}</span></a>`).join("")}</div><p class="bnote">${esc(L.note)}</p>
<style>.bo{display:grid;gap:8px}.bo a{display:grid;grid-template-columns:72px minmax(0,1fr) auto auto;gap:12px;align-items:center;background:var(--card);border:1px solid #8883;border-radius:14px;padding:8px 12px;text-decoration:none}.bo a:hover{border-color:var(--acc)}.bo img{width:72px;height:72px;object-fit:contain;background:#fff;border-radius:10px}.bot{font-size:15px;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.bop{font-weight:800;font-size:18px;white-space:nowrap}.bob{background:#22d3ee;color:#111;font-weight:700;border-radius:99px;padding:7px 14px;font-size:14px;white-space:nowrap}@media(max-width:560px){.bo a{grid-template-columns:56px minmax(0,1fr) auto}.bo img{width:56px;height:56px}.bob{display:none}}</style>`;
}
const boLD = (list, name, url) => list.length ? { "@context": "https://schema.org", "@type": "ItemList", name, itemListElement: list.map((x, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "Product", name: x.t, ...(x.img ? { image: x.img } : {}), offers: { "@type": "Offer", price: x.p.toFixed(2), priceCurrency: "USD", url: x.u, availability: "https://schema.org/InStock", seller: { "@type": "Organization", name: "eBay" } } } })) } : null;
async function bestPageL(env, url, slug, lang) {
  const b = BEST.find(x => x.slug === slug);
  if (!b) return html(shell("Not found", "", url.href, `<main dir="auto"><h1>404</h1><p><a href="/${lang}/best">Findly</a></p></main>`, "", lang), 404);
  const [ai, L, OFF, BL] = await Promise.all([bestAI(env, b, lang), bestLabels(env, lang), bestOffers(env, b).catch(() => []), boLabels(env, lang)]);
  const name = ai?.name || TQ(b.q);
  const KIND = { "חנות בינלאומית": L.ww, "חדש ויד שנייה": L.nu, "ישר מהיצרן": L.dm, "ארצות הברית": L.us, "עבודת יד ומתנות": L.hg };
  const CAT = { baby: L.Baby, home: L.Home, sport: L.Sports, tools: L.Tools, electronics: L.Electronics, phones: L.Phones, computers: L.Computers, gaming: L.Gaming, appliances: L.Appliances, kitchen: L.Kitchen, beauty: L.Beauty, health: L.Health, toys: L.Toys, pets: L.Pets, garden: L.Garden, office: L.Office, travel: L.Travel, car: L.Car, industrial: L.Industrial, restaurant: L.Restaurant, jewelry: L.Jewelry, crafts: L.Crafts, farm: L.Farm };
  const links = bestLinks(env, b.q, b.c);
  const rel = BEST.filter(x => x.c === b.c && x.slug !== b.slug).slice(0, 8);
  const title = ai?.title || `${L.best} ${name} ${YR()}`;
  const faq = [...(ai?.faq || []), { q: L.cheapQ, a: L.cheapA }];
  const img = IMAGES[b.c] || {};
  const D = lang === "ar" ? "rtl" : "ltr";
  const body = `<section class="hero" dir="${D}" ${img.src ? `style="background-image:url('${esc(img.src)}')"` : ""}><div data-notr><span class="tag">${esc(CAT[b.c] || "")}</span><h1>${esc(title)}</h1><p>${esc(ai?.who || L.dflt)}</p></div></section>
<main dir="${D}" data-notr>
${boHtml(OFF, BL, D)}
<h2>${esc(L.cmp)}</h2>
<div class="bt">${links.map(([n, u, k], i) => `<a href="${esc(u)}" target="_blank" rel="nofollow sponsored noopener"><span class="bn">${i + 1}</span><span class="bx"><b>${esc(n)}</b><small>${esc(KIND[k] || k)}</small></span><span class="bg">${esc(L.chk)}</span></a>`).join("")}</div>
<p class="bnote">${esc(L.note)} <a href="/?q=${encodeURIComponent(b.q)}">${esc(L.smart)}</a></p>
${ai?.features?.length ? `<h2>${esc(L.what)}</h2><ul class="l">${ai.features.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
${ai?.mistakes?.length ? `<h2>${esc(L.mist)}</h2><ul class="l">${ai.mistakes.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
<h2>${esc(L.faq)}</h2>
<div class="fq">${faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>
${rel.length ? `<h2>${esc(L.more)}</h2><div class="sub">${rel.map(x => `<a href="/${lang}/best/${x.slug}">${esc(TQ(x.q))}</a>`).join("")}</div>` : ""}
<div class="cta"><b style="font-size:20px">${esc(L.other)}</b><br>${esc(L.otherT)} <a href="/">${esc(L.search)}</a></div>
</main>
<style>.bt{display:grid;gap:8px}.bt a{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:12px;align-items:center;background:var(--card);border:1px solid #8883;border-radius:14px;padding:10px 14px;text-decoration:none;min-height:56px}.bt a:hover,.bt a:focus-visible{border-color:var(--acc)}.bn{width:30px;height:30px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;font-weight:700;font-size:15px}.bx b{display:block;font-size:18px;line-height:1.3}.bx small{color:var(--mut);font-size:14px}.bg{background:#22d3ee;color:#111;font-weight:700;border-radius:99px;padding:7px 16px;font-size:15px;white-space:nowrap}.bnote{font-size:15px;color:var(--mut)}.bnote a{color:var(--acc);font-weight:700}.fq{display:grid;gap:8px}.fq details{background:var(--card);border-radius:14px;padding:12px 16px}.fq summary{font-weight:700;cursor:pointer;min-height:28px}.fq p{margin:8px 0 0;color:var(--mut)}.sub{display:flex;flex-wrap:wrap;gap:10px}.sub a{background:var(--card);border-radius:99px;padding:8px 16px;text-decoration:none;font-size:16px;min-height:40px;display:inline-flex;align-items:center}.sub a:hover{background:var(--acc);color:#fff}</style>`;
  const ld = [
    { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: lang, mainEntity: faq.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Findly", item: url.origin + "/" }, { "@type": "ListItem", position: 2, name: L.more, item: url.origin + "/" + lang + "/best" }, { "@type": "ListItem", position: 3, name, item: url.origin + "/" + lang + "/best/" + b.slug }] },
    boLD(OFF, name, url.origin + "/" + lang + "/best/" + b.slug)
  ].filter(Boolean);
  return html(shell(title, `${name}: ${ai?.who || L.dflt}`, url.origin + "/" + lang + "/best/" + b.slug, body, `${bestAlt(url.origin, "/best/" + b.slug)}<meta property="og:image" content="${esc(img.src || "")}"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`, lang));
}
async function bestIndexL(env, url, lang) {
  const L = await bestLabels(env, lang);
  let names = {}; if (lang !== "en") { try { names = await translateStrings(env, lang, BEST.map(x => TQ(x.q))); } catch {} }
  const CAT = { baby: L.Baby, home: L.Home, sport: L.Sports, tools: L.Tools, electronics: L.Electronics, phones: L.Phones, computers: L.Computers, gaming: L.Gaming, appliances: L.Appliances, kitchen: L.Kitchen, beauty: L.Beauty, health: L.Health, toys: L.Toys, pets: L.Pets, garden: L.Garden, office: L.Office, travel: L.Travel, car: L.Car, industrial: L.Industrial, restaurant: L.Restaurant, jewelry: L.Jewelry, crafts: L.Crafts, farm: L.Farm };
  const D = lang === "ar" ? "rtl" : "ltr";
  const body = `<section class="dh" dir="${D}" style="background:var(--card);padding:56px 20px 40px;text-align:center"><div style="max-width:760px;margin:auto" data-notr><h1 style="font-size:clamp(32px,5vw,52px)">${esc(L.idxT)} ${YR()}</h1><p style="color:var(--mut)">${esc(L.idxD)}</p></div></section>
<main dir="${D}" data-notr style="max-width:1100px">${Object.entries(CAT).filter(([k]) => BEST.some(x => x.c === k)).map(([k, v]) => `<h2>${esc(v)}</h2><div class="sub">${BEST.filter(x => x.c === k).map(x => `<a href="/${lang}/best/${x.slug}">${esc(names[TQ(x.q)] || TQ(x.q))}</a>`).join("")}</div>`).join("")}</main>
<style>.sub{display:flex;flex-wrap:wrap;gap:10px}.sub a{background:var(--card);border-radius:99px;padding:10px 18px;text-decoration:none;font-size:16px}.sub a:hover{background:var(--acc);color:#fff}</style>`;
  return html(shell(`${L.idxT} ${YR()}`, L.idxD, url.origin + "/" + lang + "/best", body, bestAlt(url.origin, "/best"), lang));
}
// ===== דפי "X לעומת Y": השוואה בין שני סוגי מוצרים, בכל השפות =====
async function vsAI(env, v, lang) {
  const key = "t:vs1:" + (lang || "he") + ":" + v.slug;
  try { const got = await doJSON(env, "tget", { keys: [key] }); if (got[key]) return JSON.parse(got[key]); } catch {}
  if (!env.ANTHROPIC_API_KEY) return null;
  const LNAME = lang ? (LN[lang] || "English") : "Hebrew";
  try {
    const t = await Promise.race([claude(env, { max_tokens: 3000, system: `You write a short, honest comparison between two product types for a price-comparison site, in ${LNAME}. Answer ONLY in this exact line format, one item per line, no other text:
A: name of product type A in ${LNAME}
B: name of product type B in ${LNAME}
TITLE: SEO page title in ${LNAME} meaning "<A> vs <B> ${YR()}: which one should you buy?"
INTRO: 2 sentences on the main difference
R: aspect | how A does on it | how B does on it   (write exactly 6 R lines, each cell short)
PICKA: who should choose A, one sentence
PICKB: who should choose B, one sentence
Q: a question shoppers ask
ANS: its answer, 1-2 sentences   (exactly 3 Q/ANS pairs)
${v.brand ? "You may name the two brands or product lines being compared, but never give prices, ratings, statistics, model numbers, release dates or exact specs, and never invent facts." : "Never name brands or models, never give prices, ratings or statistics."}`, messages: [{ role: "user", content: `A: ${v.qa} (${v.a})\nB: ${v.qb} (${v.b})` }] }), new Promise((_, r) => setTimeout(() => r(new Error("slow")), 20000))]);
    const S = (x, n) => cut(String(x || "").trim(), n);
    const o = { rows: [], faq: [] };
    for (const raw of String(t).split(/\r?\n/)) {
      const m = raw.trim().replace(/^[*•\-–\d.)\s]+/, "").match(/^(A|B|TITLE|INTRO|R|PICKA|PICKB|Q|ANS)\s*[:：]\s*(.+)$/i); if (!m) continue;
      const k = m[1].toUpperCase(), val = m[2];
      if (k === "A") o.a = S(val, 80); else if (k === "B") o.b = S(val, 80); else if (k === "TITLE") o.title = S(val, 140); else if (k === "INTRO") o.intro = S(val, 400);
      else if (k === "R") { const c = val.split("|").map(x => S(x, 160)); if (c.length >= 3 && o.rows.length < 8) o.rows.push(c.slice(0, 3)); }
      else if (k === "PICKA") o.pa = S(val, 240); else if (k === "PICKB") o.pb = S(val, 240);
      else if (k === "Q" && o.faq.length < 4) o.faq.push({ q: S(val, 160), a: "" });
      else if (k === "ANS" && o.faq.length && !o.faq[o.faq.length - 1].a) o.faq[o.faq.length - 1].a = S(val, 400);
    }
    o.faq = o.faq.filter(f => f.q && f.a);
    if (!o.a || !o.b || o.rows.length < 4 || !o.pa || !o.pb) return null;
    await doJSON(env, "tput", { map: { [key]: JSON.stringify(o) } });
    return o;
  } catch { return null; }
}
const VS_L = { he: { cmp: "השוואת מחירים", chk: "לבדיקת מחיר", aspect: "מה משווים", who: "למי זה מתאים", faq: "שאלות ותשובות", more: "עוד השוואות", note: "המחיר, המשלוח והזמינות נקבעים בחנות." } };
async function vsLabels(env, lang) {
  if (!lang) return VS_L.he;
  const EN = { cmp: "Compare prices", chk: "Check price", aspect: "Aspect", who: "Who is it for", faq: "FAQ", more: "More comparisons", note: "Final price, shipping and availability are set by each store." };
  if (lang === "en") return EN;
  let m = {}; try { m = await translateStrings(env, lang, Object.values(EN)); } catch {}
  const o = {}; for (const [k, v] of Object.entries(EN)) o[k] = m[v] || v; return o;
}
async function vsPage(env, url, slug, lang) {
  const v = VS.find(x => x.slug === slug);
  const base = lang ? "/" + lang : "";
  if (!v) return html(shell("404", "", url.href, `<main><h1>404</h1><p><a href="${base}/vs">Findly</a></p></main>`, "", lang), 404);
  const [ai, L] = await Promise.all([vsAI(env, v, lang), vsLabels(env, lang)]);
  const A = ai?.a || (lang ? TQ(v.qa) : v.a), B = ai?.b || (lang ? TQ(v.qb) : v.b);
  const title = ai?.title || `${A} vs ${B} ${YR()}`;
  const D = !lang || lang === "ar" ? "rtl" : "ltr";
  const col = (name, q) => `<div class="vc"><h3>${esc(name)}</h3>${bestLinks(env, q, v.c).slice(0, 4).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="nofollow sponsored noopener"><b>${esc(n)}</b><span>${esc(L.chk)}</span></a>`).join("")}</div>`;
  const rel = VS.filter(x => x.slug !== v.slug && x.c === v.c).concat(VS.filter(x => x.c !== v.c)).slice(0, 8);
  const body = `<section class="hero" dir="${D}"><div data-notr><span class="tag">VS</span><h1>${esc(title)}</h1>${ai?.intro ? `<p>${esc(ai.intro)}</p>` : ""}</div></section>
<main dir="${D}" data-notr>
${ai?.rows?.length ? `<div class="vt" role="table"><div class="vr vh" role="row"><span role="columnheader">${esc(L.aspect)}</span><span role="columnheader">${esc(A)}</span><span role="columnheader">${esc(B)}</span></div>${ai.rows.map(r => `<div class="vr" role="row"><span role="rowheader">${esc(r[0])}</span><span role="cell">${esc(r[1])}</span><span role="cell">${esc(r[2])}</span></div>`).join("")}</div>` : ""}
${ai?.pa ? `<h2>${esc(L.who)}</h2><div class="vp"><div><b>${esc(A)}</b><p>${esc(ai.pa)}</p></div><div><b>${esc(B)}</b><p>${esc(ai.pb)}</p></div></div>` : ""}
<h2>${esc(L.cmp)}</h2><div class="vcs">${col(A, v.qa)}${col(B, v.qb)}</div><p class="bnote">${esc(L.note)}</p>
${ai?.faq?.length ? `<h2>${esc(L.faq)}</h2><div class="fq">${ai.faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>` : ""}
<h2>${esc(L.more)}</h2><div class="sub">${rel.map(x => `<a href="${base}/vs/${x.slug}">${esc(lang ? TQ(x.qa) + " vs " + TQ(x.qb) : x.a + " או " + x.b)}</a>`).join("")}</div>
</main>
<style>.vt{display:grid;border:1px solid var(--line);border-radius:16px;overflow:hidden}.vr{display:grid;grid-template-columns:1fr 1.4fr 1.4fr}.vr span{padding:12px 14px;border-bottom:1px solid var(--line);font-size:16px;line-height:1.5}.vr:last-child span{border-bottom:0}.vh span{background:var(--card);font-weight:800}.vr [role=rowheader]{font-weight:700;color:var(--mut)}.vp{display:grid;grid-template-columns:1fr 1fr;gap:12px}.vp div{background:var(--card);border-radius:16px;padding:16px}.vp b{font-size:18px}.vp p{margin:6px 0 0}.vcs{display:grid;grid-template-columns:1fr 1fr;gap:12px}.vc{display:grid;gap:8px;align-content:start}.vc h3{margin:0;font-size:19px}.vc a{display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px;text-decoration:none;min-height:48px}.vc a span{background:#22d3ee;color:#111;font-weight:700;border-radius:99px;padding:5px 12px;font-size:14px;white-space:nowrap}.bnote{font-size:15px;color:var(--mut)}.fq{display:grid;gap:8px}.fq details{background:var(--card);border-radius:14px;padding:12px 16px}.fq summary{font-weight:700;cursor:pointer}.fq p{margin:8px 0 0;color:var(--mut)}.sub{display:flex;flex-wrap:wrap;gap:10px}.sub a{background:var(--card);border-radius:99px;padding:8px 16px;text-decoration:none;font-size:15px;border:1px solid var(--line)}@media(max-width:640px){.vr{grid-template-columns:1fr 1fr 1fr}.vr span{font-size:14px;padding:10px 8px}.vp,.vcs{grid-template-columns:1fr}}</style>`;
  const ld = ai?.faq?.length ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", inLanguage: lang || "he", mainEntity: ai.faq.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }).replace(/</g, "\\u003c")}</script>` : "";
  return html(shell(title, ai?.intro || title, url.origin + base + "/vs/" + v.slug, body, bestAlt(url.origin, "/vs/" + v.slug).replace('hreflang="he" href="' + url.origin + '/vs/', 'hreflang="he" href="' + url.origin + '/vs/') + ld, lang));
}
function vsIndex(url, lang) {
  const base = lang ? "/" + lang : "";
  const body = `<section class="dh" style="background:var(--card);padding:56px 20px 40px;text-align:center"><div style="max-width:760px;margin:auto" data-notr><h1 style="font-size:clamp(30px,5vw,48px)">${lang ? "Which one should you buy?" : "מה עדיף לקנות?"} ${YR()}</h1></div></section><main style="max-width:1000px" data-notr><div class="sub" style="display:flex;flex-wrap:wrap;gap:10px">${VS.map(x => `<a style="background:var(--card);border:1px solid var(--line);border-radius:99px;padding:10px 18px;text-decoration:none" href="${base}/vs/${x.slug}">${esc(lang ? TQ(x.qa) + " vs " + TQ(x.qb) : x.a + " או " + x.b)}</a>`).join("")}</div></main>`;
  return html(shell(lang ? "Which one should you buy?" : "מה עדיף לקנות? השוואות", lang ? "Side-by-side comparisons of popular product types." : "השוואות בין סוגי מוצרים: מה עדיף ולמי.", url.origin + base + "/vs", body, bestAlt(url.origin, "/vs"), lang));
}
// ===== רכבים: עמוד לכל דגם עם כל האביזרים, ובחירת מדינה =====
const CAR_HE = { Toyota: "טויוטה", Honda: "הונדה", Nissan: "ניסאן", Mazda: "מאזדה", Mitsubishi: "מיצובישי", Subaru: "סובארו", Suzuki: "סוזוקי", Lexus: "לקסוס", Hyundai: "יונדאי", Kia: "קיה", Genesis: "ג׳נסיס", Volkswagen: "פולקסווגן", Skoda: "סקודה", Seat: "סיאט", Cupra: "קופרה", Audi: "אאודי", BMW: "ב.מ.וו", "Mercedes-Benz": "מרצדס", Porsche: "פורשה", Opel: "אופל", Peugeot: "פיג׳ו", Citroen: "סיטרואן", Renault: "רנו", Dacia: "דאצ׳יה", Fiat: "פיאט", "Alfa Romeo": "אלפא רומיאו", Volvo: "וולוו", Ford: "פורד", Chevrolet: "שברולט", GMC: "GMC", Jeep: "ג׳יפ", Dodge: "דודג׳", Ram: "ראם", Cadillac: "קאדילק", Tesla: "טסלה", "Land Rover": "לנד רובר", Jaguar: "יגואר", Mini: "מיני", BYD: "BYD", MG: "MG", Geely: "ג׳ילי", Chery: "צ׳רי", Polestar: "פולסטאר" };
const CAR_C = [["US", "ארה״ב", "com"], ["IL", "ישראל", "com"], ["GB", "בריטניה", "co.uk"], ["DE", "גרמניה", "de"], ["FR", "צרפת", "fr"], ["IT", "איטליה", "it"], ["ES", "ספרד", "es"], ["CA", "קנדה", "ca"], ["AU", "אוסטרליה", "com.au"], ["AT", "אוסטריה", "at"], ["CH", "שווייץ", "ch"], ["IE", "אירלנד", "ie"], ["NL", "הולנד", "nl"], ["PL", "פולין", "pl"], ["BE", "בלגיה", "com"], ["SE", "שוודיה", "com"], ["NO", "נורווגיה", "com"], ["DK", "דנמרק", "com"], ["FI", "פינלנד", "com"], ["PT", "פורטוגל", "com"], ["GR", "יוון", "com"], ["CZ", "צ׳כיה", "com"], ["TR", "טורקיה", "com"], ["AE", "איחוד האמירויות", "com"], ["SA", "ערב הסעודית", "com"], ["EG", "מצרים", "com"], ["IN", "הודו", "com"], ["JP", "יפן", "com"], ["KR", "דרום קוריאה", "com"], ["CN", "סין", "com"], ["SG", "סינגפור", "com"], ["ID", "אינדונזיה", "com"], ["ZA", "דרום אפריקה", "com"], ["NZ", "ניו זילנד", "com"], ["BR", "ברזיל", "com"], ["MX", "מקסיקו", "com"], ["CL", "צ׳ילה", "com"]];
const carName = (mk, en) => en ? mk.m : (CAR_HE[mk.m] || mk.m);
function carStores(env, q, cc) {
  const E = encodeURIComponent, c = CAR_C.find(x => x[0] === cc) || CAR_C[0];
  const ak = String(env.ALI_SHORTKEY || "").replace(/[^A-Za-z0-9_-]/g, ""), aliU = "https://www.aliexpress.com/wholesale?SearchText=" + E(q);
  const out = [["Amazon", amz(env, q)], ["eBay" + (c[2] !== "com" ? " " + c[2] : ""), "https://www.ebay." + c[2] + "/sch/i.html?_nkw=" + E(q) + ebayAff(env, c[2])], ["AliExpress", ak ? "https://s.click.aliexpress.com/deep_link.htm?aff_short_key=" + E(ak) + "&dl_target_url=" + E(aliU) : aliU], ["Temu", "https://www.temu.com/search_result.html?search_key=" + E(q)]];
  if (cc === "US") out.push(["Walmart", "https://www.walmart.com/search?q=" + E(q)]);
  return out;
}
const carLocal = cc => STORES.filter(x => x.t.includes("רכב") && (x.c || []).includes(cc)).slice(0, 12);
function carSel(cc, en) { return `<form class="csel" method="get"><label>${en ? "Buy from:" : "לקנות מ:"} <select name="c" onchange="this.form.submit()">${CAR_C.map(([k, n]) => `<option value="${k}"${k === cc ? " selected" : ""}>${en ? k : esc(n)}</option>`).join("")}</select></label><noscript><button>OK</button></noscript></form>`; }
const CAR_CSS = `<style>.csel{display:flex;justify-content:center;margin:14px 0 0}.csel select{font:inherit;font-size:16px;padding:8px 12px;border-radius:10px;border:0;margin-inline-start:6px}.cm{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.cm a{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px;text-decoration:none;font-weight:700;text-align:center}.cm a:hover{border-color:#7c3aed;color:#7c3aed}.cm small{display:block;color:var(--mut);font-weight:400}.ca{display:grid;gap:10px}.ca details{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 16px}.ca summary{cursor:pointer;font-weight:700;font-size:17px;display:flex;justify-content:space-between;gap:8px;align-items:center}.ca summary span{background:#ffd814;color:#0f1111;border-radius:99px;padding:4px 12px;font-size:14px;white-space:nowrap}.ca .bt{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.ca .bt a{background:var(--panel);border:1px solid var(--line);border-radius:99px;padding:8px 14px;text-decoration:none;font-weight:600;min-height:44px;display:inline-flex;align-items:center}.ca .bt a:hover{border-color:#7c3aed}.ls{display:flex;flex-wrap:wrap;gap:8px}.ls a{background:var(--panel);border:1px solid var(--line);border-radius:99px;padding:8px 14px;text-decoration:none}</style>`;
function carAlt(origin, path) { return `<link rel="alternate" hreflang="he" href="${origin}${path}"><link rel="alternate" hreflang="en" href="${origin}/en${path}"><link rel="alternate" hreflang="x-default" href="${origin}/en${path}">`; }
function carIndex(url, en) {
  const B = en ? "/en" : "";
  const body = `<section class="hero"><div><span class="tag">${en ? "Car parts & accessories" : "רכב ואביזרים"}</span><h1>${en ? "Accessories for every car" : "כל האביזרים לכל רכב"}</h1><p>${en ? "Choose your car and see everything for it, from the badge to a rooftop tent, at stores in dozens of countries." : "בחרו את הרכב שלכם, ותראו את כל מה שיש בשבילו: מהלוגו ועד אוהל גג, בחנויות בעשרות מדינות."}</p></div></section>
<main style="max-width:1100px"><h2>${en ? "Choose a make" : "בחרו יצרן"}</h2><div class="cm">${CARS.makes.map(mk => `<a href="${B}/car/${mk.s}">${esc(carName(mk, en))}<small>${mk.models.length} ${en ? "models" : "דגמים"}</small></a>`).join("")}</div></main>${CAR_CSS}`;
  return html(shell(en ? "Car accessories for every make and model" : "אביזרים לכל רכב: כל היצרנים והדגמים", en ? "Find accessories and parts for your exact car and compare prices at stores in dozens of countries." : "אביזרים וחלקים לכל דגם רכב, והשוואת מחירים בחנויות בעשרות מדינות.", url.origin + B + "/car", body, carAlt(url.origin, "/car"), en ? "en" : ""));
}
function carMake(url, ms, en) {
  const mk = CARS.makes.find(x => x.s === ms); const B = en ? "/en" : "";
  if (!mk) return Response.redirect(url.origin + B + "/car", 302);
  const N = carName(mk, en);
  const body = `<section class="hero"><div><span class="tag">${esc(N)}</span><h1>${en ? esc(N) + " accessories by model" : "אביזרים ל" + esc(N) + " לפי דגם"}</h1></div></section>
<main style="max-width:1100px"><h2>${en ? "Choose your model" : "בחרו דגם"}</h2><div class="cm">${mk.models.map(m => `<a href="${B}/car/${mk.s}/${m.s}" dir="ltr">${esc(mk.m + " " + m.n)}</a>`).join("")}</div>
<h2>${en ? "Other makes" : "יצרנים נוספים"}</h2><div class="ls">${CARS.makes.filter(x => x !== mk).map(x => `<a href="${B}/car/${x.s}">${esc(carName(x, en))}</a>`).join("")}</div></main>${CAR_CSS}`;
  return html(shell(en ? `${N} accessories and parts for every model` : `אביזרים ל${N}: כל הדגמים`, en ? `Accessories for every ${N} model, compared across stores.` : `אביזרים וחלקים לכל דגמי ${N}, עם השוואת מחירים בחנויות.`, url.origin + B + "/car/" + mk.s, body, carAlt(url.origin, "/car/" + mk.s), en ? "en" : ""));
}
function carModel(env, url, ms, mds, en) {
  const mk = CARS.makes.find(x => x.s === ms), md = mk && mk.models.find(x => x.s === mds); const B = en ? "/en" : "";
  if (!md) return Response.redirect(url.origin + B + "/car" + (mk ? "/" + mk.s : ""), 302);
  const g = String(url.searchParams.get("c") || "").toUpperCase();
  const cc = CAR_C.some(x => x[0] === g) ? g : (en ? "US" : "IL");
  const car = mk.m + " " + md.n, N = (en ? mk.m : carName(mk, false)) + " " + md.n;
  const loc = carLocal(cc);
  const body = `<section class="hero"><div><span class="tag" dir="ltr">${esc(car)}</span><h1>${en ? "Everything for your " + esc(car) : "כל האביזרים ל" + esc(N)}</h1><p>${en ? CARS.acc.length + " kinds of accessories and parts, from the badge to a rooftop tent. Pick a country and compare." : CARS.acc.length + " סוגי אביזרים וחלקים, מהלוגו ועד אוהל גג. בחרו מאיזו מדינה לקנות, והשוו."}</p>${carSel(cc, en)}</div></section>
<main style="max-width:900px"><div class="ca">${CARS.acc.map(([he, eq, fit]) => { const q = (fit ? car + " " : "") + eq; return `<details><summary>${esc(en ? eq.replace(/^./, c => c.toUpperCase()) : he)}<span>${en ? "Compare" : "השוואה"}</span></summary><div class="bt" data-notr>${carStores(env, q, cc).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="nofollow sponsored noopener">${esc(n)}</a>`).join("")}<a href="/?q=${encodeURIComponent(q)}">${en ? "All stores →" : "כל החנויות ←"}</a></div></details>`; }).join("")}</div>
${loc.length ? `<h2>${en ? "Car stores in this country" : "חנויות רכב במדינה שבחרתם"}</h2><div class="ls" data-notr>${loc.map(x => `<a href="https://${esc(x.d)}" target="_blank" rel="nofollow noopener">${esc(x.n)}</a>`).join("")}</div>` : ""}
<p class="bnote" style="color:var(--mut);font-size:15px">${en ? "Always check the part fits your car's year and trim before you buy. Price, shipping and availability are set by each store." : "לפני שקונים, בדקו שהחלק מתאים לשנת הייצור ולגרסה של הרכב שלכם. המחיר, המשלוח והזמינות נקבעים בחנות."}</p>
${(() => { const vs = CARVS.filter(x => (x.a.mk === mk && x.a.md === md) || (x.b.mk === mk && x.b.md === md)); return vs.length ? `<h2>${en ? "Compare with" : "השוואה מול"}</h2><div class="ls">${vs.map(x => { const o = x.a.md === md ? x.b : x.a; return `<a href="${B}/car-vs/${x.slug}">${esc(car)} ${en ? "vs" : "או"} ${esc(o.mk.m + " " + o.md.n)}</a>`; }).join("")}</div>` : ""; })()}
<h2>${en ? "More " + esc(mk.m) + " models" : "עוד דגמים של " + esc(carName(mk, false))}</h2><div class="ls">${mk.models.filter(x => x !== md).map(x => `<a href="${B}/car/${mk.s}/${x.s}" dir="ltr">${esc(mk.m + " " + x.n)}</a>`).join("")}</div></main>${CAR_CSS}`;
  const canon = url.origin + B + "/car/" + mk.s + "/" + md.s;
  return html(shell(en ? `${car} accessories & parts: compare prices ${YR()}` : `אביזרים ל${N} ${YR()}: השוואת מחירים בכל החנויות`, en ? `Floor mats, seat covers, LED bulbs, roof racks and ${CARS.acc.length - 4} more accessories for the ${car}. Compare prices across stores.` : `שטיחונים, כיסויי מושבים, נורות LED, גגונים ועוד ${CARS.acc.length - 4} סוגי אביזרים ל${N}. השוואת מחירים בכל החנויות.`, canon, body, carAlt(url.origin, "/car/" + mk.s + "/" + md.s), en ? "en" : ""));
}
// ===== מדריכי מתנות: 18 מדריכים, בכל השפות =====
async function giftText(env, g, lang) {
  if (!lang || lang === "en") return { title: lang ? g.en : g.he, items: g.items.map(i => lang ? i.en : i.he) };
  const src = [g.en, ...g.items.map(i => i.en)];
  let m = {}; try { m = await translateStrings(env, lang, src); } catch {}
  return { title: m[g.en] || g.en, items: g.items.map(i => m[i.en] || i.en) };
}
function giftAlt(origin, path) { return `<link rel="alternate" hreflang="he" href="${origin}${path}">` + Object.keys(LN).map(l => `<link rel="alternate" hreflang="${l}" href="${origin}/${l}${path}">`).join("") + `<link rel="alternate" hreflang="x-default" href="${origin}/en${path}">`; }
async function giftPage(env, url, slug, lang, DATA = GIFTS, BASE = "/gifts", TAG = "🎁") {
  const g = DATA.find(x => x.slug === slug); const B = lang ? "/" + lang : "";
  if (!g) return Response.redirect(url.origin + B + BASE, 302);
  const T = await giftText(env, g, lang), Y = YR(), he = !lang;
  const L = he ? { cmp: "כל החנויות ←", note: "המחיר, המשלוח והזמינות נקבעים בחנות. בדקו מועדי משלוח לפני החג.", more: "עוד מדריכי מתנות", sub: "10 רעיונות למתנה, והשוואת מחירים בכל החנויות." } : { cmp: "All stores →", note: "Price, shipping and availability are set by each store. Check delivery dates before the holiday.", more: "More gift guides", sub: "10 gift ideas, with prices compared across stores." };
  if (lang && lang !== "en") { let m = {}; try { m = await translateStrings(env, lang, Object.values(L)); } catch {} for (const k in L) L[k] = m[L[k]] || L[k]; }
  const D = !lang || lang === "ar" ? "rtl" : "ltr";
  const body = `<section class="hero" dir="${D}"><div data-notr><span class="tag">${TAG} ${Y}</span><h1>${esc(T.title)} ${Y}</h1><p>${esc(L.sub)}</p></div></section>
<main dir="${D}" data-notr style="max-width:900px"><ol class="gl">${g.items.map((i, n) => `<li><div class="gh"><b>${n + 1}. ${esc(T.items[n])}</b></div><div class="bt">${bestLinks(env, i.q, "home").filter(x => /^(Amazon|eBay|AliExpress|Etsy|Walmart)$/.test(x[0])).map(([s, u]) => `<a href="${esc(u)}" target="_blank" rel="nofollow sponsored noopener">${esc(s)}</a>`).join("")}<a class="all" href="${B || ""}/?q=${encodeURIComponent(i.q)}">${esc(L.cmp)}</a></div></li>`).join("")}</ol>
<p style="color:var(--mut);font-size:15px">${esc(L.note)}</p>
<h2>${esc(L.more)}</h2><div class="sub">${DATA.filter(x => x !== g).map(x => `<a href="${B}${BASE}/${x.slug}">${esc(he ? x.he : x.en)}</a>`).join("")}</div></main>
<style>.gl{list-style:none;padding:0;display:grid;gap:12px}.gl li{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px}.gh b{font-size:18px}.gl .bt{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.gl .bt a{background:#ffd814;color:#0f1111;border-radius:99px;padding:8px 14px;text-decoration:none;font-weight:700;min-height:44px;display:inline-flex;align-items:center}.gl .bt a.all{background:var(--panel);border:1px solid var(--line);color:inherit}.gl .bt a:hover{filter:brightness(.95)}</style>`;
  const ld = `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", name: T.title, itemListElement: T.items.map((n, k) => ({ "@type": "ListItem", position: k + 1, name: n })) }).replace(/</g, "\\u003c")}</script>`;
  return html(shell(`${T.title} ${Y}`, `${T.title}: ${T.items.slice(0, 4).join(", ")}…`, url.origin + B + BASE + "/" + g.slug, body, giftAlt(url.origin, BASE + "/" + g.slug) + ld, lang));
}
async function qImg(env, q) {
  const key = new Request("https://img-cache.fin-dly/" + encodeURIComponent(String(q).toLowerCase()));
  try { const hit = await caches.default.match(key); if (hit) return (await hit.text()) || ""; } catch {}
  let src = "";
  try { const l = await Promise.race([ebayOffers(env, q, "US"), new Promise((_, r) => setTimeout(() => r(new Error("t")), 4000))]); src = (l.find(o => o.img) || {}).img || ""; } catch {}
  try { await caches.default.put(key, new Response(src, { headers: { "cache-control": "public, max-age=" + (src ? 604800 : 3600) } })); } catch {}
  return src;
}
async function giftIndex(url, lang, DATA = GIFTS, BASE = "/gifts", TAG = "🎁", TI = null, env = null) {
  const B = lang ? "/" + lang : "", he = !lang;
  const first = x => { try { const a = Array.isArray(x.items) ? x.items : JSON.parse(String(x.items).replace(/'/g, '"')); return a.slice(0, 4); } catch { return []; } };
  const imgs = env ? await Promise.all(DATA.map(x => { const f = first(x); return Promise.all(f.slice(0, 3).map(it => qImg(env, it.q || it.en || ""))); })) : DATA.map(() => []);
  const card = (x, k) => { const im = (imgs[k] || []).filter(Boolean); const f = first(x); return `<a class="gcard" href="${B}${BASE}/${x.slug}"><div class="gimg${im.length > 1 ? " m" : ""}">${im.length ? im.slice(0, 3).map(s => `<img src="${esc(s)}" alt="" loading="lazy">`).join("") : `<span>${TAG}</span>`}</div><div class="gtx"><b>${esc(he ? x.he : x.en)}</b><small>${f.slice(0, 3).map(it => esc(he ? it.he : it.en)).join(" · ")}</small><em>${he ? "לרשימה ולהשוואת מחירים ←" : "See the list and compare prices →"}</em></div></a>`; };
  const css = `<style>.gcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:18px;margin-top:10px}.gcard{display:flex;flex-direction:column;border:1px solid var(--line);background:var(--card);border-radius:22px;overflow:hidden;color:var(--ink);text-decoration:none;transition:transform .25s,box-shadow .25s,border-color .25s}.gcard:hover{transform:translateY(-4px);border-color:rgba(34,211,238,.4);box-shadow:0 18px 50px rgba(37,99,235,.22)}.gimg{aspect-ratio:16/10;background:#fff;display:grid;place-items:center;overflow:hidden}.gimg.m{grid-template-columns:repeat(3,1fr);gap:2px;background:#eef0f6}.gimg img{width:100%;height:100%;object-fit:contain;background:#fff;padding:10px}.gimg span{font-size:54px}.gtx{padding:16px 18px 18px;display:flex;flex-direction:column;gap:6px}.gtx b{font-size:18px}.gtx small{color:var(--mut);font-size:13px}.gtx em{font-style:normal;font-weight:700;font-size:13px;color:var(--hi);margin-top:4px}</style>`;
  const body = `<section class="hero"><div><span class="tag">${TAG} ${YR()}</span><h1>${TI ? (he ? TI[0] : TI[1]) : (he ? "מדריכי מתנות" : "Gift guides")}</h1><p>${TI ? (he ? TI[2] : TI[3]) : (he ? "רעיונות למתנה לכל אחד ולכל חג, עם השוואת מחירים בכל החנויות." : "Gift ideas for everyone and every holiday, with prices compared across stores.")}</p></div></section><main style="max-width:1200px">${css}<div class="gcards">${DATA.map(card).join("")}</div></main>`;
  return html(shell(TI ? (he ? TI[0] : TI[1]) + " " + YR() : he ? "מדריכי מתנות " + YR() : "Gift guides " + YR(), TI ? (he ? TI[2] : TI[3]) : he ? "רעיונות למתנה לכל אחד ולכל חג." : "Gift ideas for everyone, with prices compared across stores.", url.origin + B + BASE, body, giftAlt(url.origin, BASE), lang));
}

// ===== מדריכי "איך לבחור": עצות לפני קנייה, בכל השפות =====
async function guideAI(env, g, lang) {
  const key = "t:gd1:" + (lang || "he") + ":" + g.slug;
  try { const got = await doJSON(env, "tget", { keys: [key] }); if (got[key]) return JSON.parse(got[key]); } catch {}
  if (!env.ANTHROPIC_API_KEY) return null;
  const LNAME = lang ? (LN[lang] || "English") : "Hebrew";
  try {
    const t = await Promise.race([claude(env, { max_tokens: 3000, system: `You write a practical, honest buying guide for a price-comparison site, in ${LNAME}. Answer ONLY in this exact line format, one item per line, no other text:
NAME: the product name in ${LNAME}
TITLE: SEO title in ${LNAME} meaning "How to choose a <product> in ${YR()}: the complete guide"
INTRO: 2 sentences
STEP: what to check | 1-2 sentences explaining why and how   (write exactly 7 STEP lines)
MISTAKE: a common mistake buyers make, one sentence   (exactly 3)
TIP: one money-saving tip, one sentence   (exactly 2)
Q: a question shoppers ask
ANS: its answer, 1-2 sentences   (exactly 4 Q/ANS pairs)
Never name brands or models, never give prices, ratings or statistics, never invent facts. Safety-related advice must be general and correct.`, messages: [{ role: "user", content: g.q + " (" + g.he + ")" }] }), new Promise((_, r) => setTimeout(() => r(new Error("slow")), 25000))]);
    const S = (x, n) => cut(String(x || "").trim(), n);
    const o = { steps: [], mis: [], tips: [], faq: [] };
    for (const raw of String(t).split(/\r?\n/)) {
      const m = raw.trim().replace(/^[*•\-–\d.)\s]+/, "").match(/^(NAME|TITLE|INTRO|STEP|MISTAKE|TIP|Q|ANS)\s*[:：]\s*(.+)$/i); if (!m) continue;
      const k = m[1].toUpperCase(), v = m[2];
      if (k === "NAME") o.name = S(v, 80); else if (k === "TITLE") o.title = S(v, 140); else if (k === "INTRO") o.intro = S(v, 400);
      else if (k === "STEP" && o.steps.length < 9) { const c = v.split("|"); if (c.length >= 2) o.steps.push([S(c[0], 100), S(c.slice(1).join("|"), 400)]); }
      else if (k === "MISTAKE" && o.mis.length < 4) o.mis.push(S(v, 300)); else if (k === "TIP" && o.tips.length < 3) o.tips.push(S(v, 300));
      else if (k === "Q" && o.faq.length < 5) o.faq.push({ q: S(v, 160), a: "" });
      else if (k === "ANS" && o.faq.length && !o.faq[o.faq.length - 1].a) o.faq[o.faq.length - 1].a = S(v, 400);
    }
    o.faq = o.faq.filter(f => f.q && f.a);
    if (!o.name || !o.title || o.steps.length < 5) return null;
    await doJSON(env, "tput", { map: { [key]: JSON.stringify(o) } });
    return o;
  } catch { return null; }
}
async function guidePage(env, url, slug, lang) {
  const g = GUIDES.find(x => x.slug === slug); const B = lang ? "/" + lang : "";
  if (!g) return Response.redirect(url.origin + B + "/guide", 302);
  const ai = await guideAI(env, g, lang);
  if (!ai) return html(shell(lang ? "Coming soon" : "המדריך בהכנה", "", url.origin + B + "/guide/" + g.slug, `<main><h1>${lang ? "This guide is being written. Please try again in a minute." : "המדריך נכתב עכשיו. נסו שוב בעוד דקה."}</h1><p><a href="/?q=${encodeURIComponent(g.q)}">${lang ? "Compare prices now →" : "להשוואת מחירים עכשיו ←"}</a></p></main>`, "", lang), 503);
  const E = { he: ["מה לבדוק לפני שקונים", "טעויות נפוצות", "איך לחסוך", "שאלות ותשובות", "השוואת מחירים", "כל החנויות ←", "עוד מדריכים", "מדריך קנייה"], en: ["What to check before you buy", "Common mistakes", "How to save", "FAQ", "Compare prices", "All stores →", "More guides", "Buying guide"] };
  let L = lang ? E.en : E.he;
  if (lang && lang !== "en") { let m = {}; try { m = await translateStrings(env, lang, E.en); } catch {} L = E.en.map(x => m[x] || x); }
  const D = !lang || lang === "ar" ? "rtl" : "ltr";
  const body = `<section class="hero" dir="${D}"><div data-notr><span class="tag">${esc(L[7])}</span><h1>${esc(ai.title)}</h1><p>${esc(ai.intro || "")}</p></div></section>
<main dir="${D}" data-notr style="max-width:860px">
<h2>${esc(L[0])}</h2><ol class="gs">${ai.steps.map(([a, b]) => `<li><b>${esc(a)}</b><p>${esc(b)}</p></li>`).join("")}</ol>
${ai.mis.length ? `<h2>${esc(L[1])}</h2><ul class="gm">${ai.mis.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
${ai.tips.length ? `<h2>${esc(L[2])}</h2><ul class="gt">${ai.tips.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
<h2>${esc(L[4])}: ${esc(ai.name)}</h2><div class="gb">${bestLinks(env, g.q, g.c).slice(0, 6).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="nofollow sponsored noopener">${esc(n)}</a>`).join("")}<a class="all" href="${B}/?q=${encodeURIComponent(g.q)}">${esc(L[5])}</a></div>
${ai.faq.length ? `<h2>${esc(L[3])}</h2><div class="fq">${ai.faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>` : ""}
<h2>${esc(L[6])}</h2><div class="sub">${GUIDES.filter(x => x !== g && x.c === g.c).concat(GUIDES.filter(x => x.c !== g.c)).slice(0, 10).map(x => `<a href="${B}/guide/${x.slug}">${esc(lang ? x.q : x.he)}</a>`).join("")}</div></main>
<style>.gs{padding-inline-start:22px;display:grid;gap:10px}.gs li{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 16px}.gs li::marker{color:#7c3aed;font-weight:800}.gs b{font-size:18px}.gs p{margin:4px 0 0}.gm li,.gt li{margin:6px 0;line-height:1.6}.gm li::marker{content:"⚠️ "}.gt li::marker{content:"💡 "}.gb{display:flex;flex-wrap:wrap;gap:8px}.gb a{background:#ffd814;color:#0f1111;border-radius:99px;padding:9px 16px;text-decoration:none;font-weight:700;min-height:44px;display:inline-flex;align-items:center}.gb a.all{background:var(--panel);border:1px solid var(--line);color:inherit}.fq{display:grid;gap:8px}.fq details{border-radius:12px;padding:12px 16px}.fq summary{font-weight:700;cursor:pointer}.sub{display:flex;flex-wrap:wrap;gap:10px}</style>`;
  const ld = `<script type="application/ld+json">${JSON.stringify([{ "@context": "https://schema.org", "@type": "HowTo", name: ai.title, step: ai.steps.map(([a, b], i) => ({ "@type": "HowToStep", position: i + 1, name: a, text: b })) }, ...(ai.faq.length ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: ai.faq.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }] : [])]).replace(/</g, "\\u003c")}</script>`;
  return html(shell(ai.title, ai.intro || ai.title, url.origin + B + "/guide/" + g.slug, body, giftAlt(url.origin, "/guide/" + g.slug) + ld, lang));
}
function guideIndex(url, lang) {
  const B = lang ? "/" + lang : "", he = !lang;
  const body = `<section class="hero"><div><span class="tag">${he ? "מדריכי קנייה" : "Buying guides"}</span><h1>${he ? "איך לבחור נכון: " + GUIDES.length + " מדריכים לפני שקונים" : GUIDES.length + " buying guides: how to choose right"}</h1><p>${he ? "מה לבדוק, אילו טעויות לא לעשות ואיך לחסוך, לכל מוצר." : "What to check, which mistakes to avoid and how to save, for every product."}</p></div></section><main style="max-width:1000px"><div class="sub" style="display:flex;flex-wrap:wrap;gap:10px">${GUIDES.map(x => `<a style="background:var(--panel);border:1px solid var(--line);border-radius:99px;padding:10px 18px;text-decoration:none" href="${B}/guide/${x.slug}">${esc(he ? "איך לבחור " + x.he : "How to choose a " + x.q)}</a>`).join("")}</div></main>`;
  return html(shell(he ? "מדריכי קנייה: איך לבחור נכון" : "Buying guides: how to choose", he ? "מדריכים לפני קנייה: מה לבדוק ואיך לחסוך." : "Buying guides: what to check and how to save.", url.origin + B + "/guide", body, giftAlt(url.origin, "/guide"), lang));
}
// ===== השוואות רכבים: אביזרים לשני דגמים זה מול זה =====
const CARVS_P = [["toyota/corolla","hyundai/i30"],["toyota/corolla","honda/civic"],["toyota/corolla","mazda/mazda3"],["toyota/corolla","skoda/octavia"],["toyota/corolla","kia/ceed"],["toyota/rav4","honda/cr-v"],["toyota/rav4","hyundai/tucson"],["toyota/rav4","kia/sportage"],["toyota/rav4","nissan/qashqai"],["toyota/rav4","mazda/cx-5"],["hyundai/tucson","kia/sportage"],["kia/sportage","nissan/qashqai"],["toyota/yaris","hyundai/i20"],["hyundai/i10","kia/picanto"],["suzuki/swift","toyota/yaris"],["skoda/octavia","volkswagen/golf"],["tesla/model-3","byd/seal"],["tesla/model-y","byd/atto-3"],["tesla/model-y","hyundai/ioniq-5"],["tesla/model-y","kia/ev6"],["mg/zs","byd/atto-3"],["toyota/hilux","ford/ranger"],["toyota/hilux","mitsubishi/l200"],["jeep/wrangler","ford/bronco"],["toyota/land-cruiser","land-rover/defender"],["bmw/3-series","mercedes-benz/c-class"],["bmw/x5","mercedes-benz/gle"],["audi/a4","bmw/3-series"],["ford/f-150","ram/1500"],["chevrolet/silverado","ford/f-150"],["honda/accord","toyota/camry"],["kia/niro","toyota/c-hr"]];
const carFind = path => { const [a, b] = path.split("/"); const mk = CARS.makes.find(x => x.s === a); const md = mk && mk.models.find(x => x.s === b); return md ? { mk, md, s: a + "-" + b } : null; };
const CARVS = CARVS_P.map(([a, b]) => { const x = carFind(a), y = carFind(b); return x && y ? { a: x, b: y, slug: x.s + "-vs-" + y.s } : null; }).filter(Boolean);
function carVsPage(env, url, slug, en) {
  const v = CARVS.find(x => x.slug === slug); const B = en ? "/en" : "";
  if (!v) return Response.redirect(url.origin + B + "/car", 302);
  const nm = c => (en ? c.mk.m : carName(c.mk, false)) + " " + c.md.n, cn = c => c.mk.m + " " + c.md.n;
  const A = nm(v.a), Bn = nm(v.b);
  const col = c => `<div class="cvc"><h2><a href="${B}/car/${c.mk.s}/${c.md.s}">${esc(nm(c))}</a></h2><div class="ca">${CARS.acc.filter(x => x[2]).slice(0, 14).map(([he, eq]) => { const q = cn(c) + " " + eq; return `<a class="cvi" href="/?q=${encodeURIComponent(q)}"><span>${esc(en ? eq.replace(/^./, s => s.toUpperCase()) : he)}</span><b>${en ? "Compare →" : "השוואה ←"}</b></a>`; }).join("")}</div><a class="cvall" href="${B}/car/${c.mk.s}/${c.md.s}">${en ? "All " + CARS.acc.length + " accessories for this car →" : "כל " + CARS.acc.length + " האביזרים לרכב הזה ←"}</a></div>`;
  const rel = CARVS.filter(x => x !== v && (x.a === v.a || x.b === v.b || x.a.mk === v.a.mk || x.b.mk === v.b.mk)).slice(0, 8);
  const body = `<section class="hero"><div><span class="tag" dir="ltr">${esc(cn(v.a))} vs ${esc(cn(v.b))}</span><h1>${en ? `${esc(A)} vs ${esc(Bn)}: accessories side by side` : `${esc(A)} או ${esc(Bn)}: אביזרים לכל אחד`}</h1><p>${en ? "Mats, seat covers, lights, roof racks and more, matched to each model. Compare prices across stores." : "שטיחונים, כיסויי מושבים, תאורה, גגונים ועוד, מותאמים לכל דגם. השוואת מחירים בכל החנויות."}</p></div></section>
<main style="max-width:1100px"><div class="cvg">${col(v.a)}${col(v.b)}</div>
<p style="color:var(--mut);font-size:15px">${en ? "Always check the part fits your car's year and trim before you buy." : "לפני שקונים, בדקו שהחלק מתאים לשנת הייצור ולגרסה של הרכב."}</p>
${rel.length ? `<h2>${en ? "More comparisons" : "עוד השוואות"}</h2><div class="ls">${rel.map(x => `<a href="${B}/car-vs/${x.slug}">${esc(nm(x.a))} ${en ? "vs" : "או"} ${esc(nm(x.b))}</a>`).join("")}</div>` : ""}</main>
${CAR_CSS}<style>.cvg{display:grid;grid-template-columns:1fr 1fr;gap:16px}.cvc h2{margin:0 0 10px}.cvc .ca{display:grid;gap:8px}.cvi{display:flex;justify-content:space-between;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px;text-decoration:none;min-height:46px}.cvi b{color:#7c3aed;font-size:14px;white-space:nowrap}.cvi:hover{border-color:#7c3aed}.cvall{display:block;margin-top:10px;font-weight:700}@media(max-width:700px){.cvg{grid-template-columns:1fr}}</style>`;
  return html(shell(en ? `${cn(v.a)} vs ${cn(v.b)} accessories ${YR()}` : `${A} או ${Bn}: אביזרים והשוואת מחירים ${YR()}`, en ? `Accessories for the ${cn(v.a)} and ${cn(v.b)} side by side, with prices compared across stores.` : `אביזרים ל${A} ול${Bn} זה מול זה, עם השוואת מחירים בכל החנויות.`, url.origin + B + "/car-vs/" + v.slug, body, carAlt(url.origin, "/car-vs/" + v.slug), en ? "en" : ""));
}
function carVsIndex(url, en) {
  const B = en ? "/en" : "";
  const nm = c => (en ? c.mk.m : carName(c.mk, false)) + " " + c.md.n;
  const body = `<section class="hero"><div><span class="tag">${en ? "Car vs car" : "רכב מול רכב"}</span><h1>${en ? "Car accessories: model vs model" : "השוואות רכבים: אביזרים לדגם מול דגם"}</h1></div></section><main style="max-width:1000px"><div class="ls">${CARVS.map(x => `<a href="${B}/car-vs/${x.slug}">${esc(nm(x.a))} ${en ? "vs" : "או"} ${esc(nm(x.b))}</a>`).join("")}</div></main>${CAR_CSS}`;
  return html(shell(en ? "Car accessories: model vs model" : "השוואות רכבים: אביזרים לדגם מול דגם", en ? "Accessories for popular rival cars, side by side." : "אביזרים לרכבים מתחרים, זה מול זה.", url.origin + B + "/car-vs", body, carAlt(url.origin, "/car-vs"), en ? "en" : ""));
}
function isoWeek(d = new Date()) { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return t.getUTCFullYear() + "-W" + String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, "0"); }
async function trendingPage(url, env) {
  let Q = [], T = [];
  try { Q = await doJSON(env, "qtop", { w: isoWeek(), pw: isoWeek(new Date(Date.now() - 7 * 864e5)) }); } catch {}
  try { T = await doJSON(env, "ctop", { m: new Date().toISOString().slice(0, 7) }); } catch {}
  const name = d => (STORES.find(x => x.d === d || d.endsWith("." + x.d)) || {}).n || d;
  const stores = (T || []).filter(([d, n]) => n >= 3 && !/google\./.test(d)).slice(0, 12);
  const body = `<section class="hero"><div><span class="tag">🔥 ${new Date().toLocaleDateString("he-IL")}</span><h1>מה הכי מחפשים השבוע</h1><p>המוצרים שהכי הרבה אנשים מחפשים ומשווים ב-Findly השבוע, והחנויות שהכי הרבה עוברים אליהן. מתעדכן לבד.</p></div></section>
<main style="max-width:1000px">${Q.length ? `<h2>החיפושים החמים</h2><ol class="tq">${Q.slice(0, 30).map(([q], i) => `<li><a href="/?q=${encodeURIComponent(q)}"><b>${i + 1}</b><span dir="auto">${esc(q)}</span><em>השוואה ←</em></a></li>`).join("")}</ol>` : `<p>עוד אין מספיק חיפושים השבוע. בינתיים אפשר לראות את <a href="/deals">מבצעי היום</a> ואת <a href="/gifts">מדריכי המתנות</a>.</p>`}
${stores.length ? `<h2>החנויות הפופולריות החודש</h2><div class="ls">${stores.map(([d]) => `<a href="/stores">${esc(name(d))}</a>`).join("")}</div>` : ""}
<h2>עוד דברים שאנשים אוהבים</h2><div class="ls"><a href="/deals">🔥 מבצעי היום</a><a href="/gifts">🎁 מדריכי מתנות</a><a href="/guide">איך לבחור</a><a href="/vs">מה עדיף</a><a href="/under">הכי טובים עד מחיר</a><a href="/car">אביזרים לרכב</a></div></main>
<style>.tq{list-style:none;padding:0;display:grid;gap:8px}.tq a{display:flex;align-items:center;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 16px;text-decoration:none}.tq b{background:#7c3aed;color:#fff;border-radius:99px;min-width:30px;height:30px;display:grid;place-items:center}.tq span{flex:1;font-weight:700}.tq em{font-style:normal;color:#7c3aed;font-size:14px}.ls{display:flex;flex-wrap:wrap;gap:8px}.ls a{background:var(--panel);border:1px solid var(--line);border-radius:99px;padding:8px 14px;text-decoration:none}</style>`;
  return html(shell("מה הכי מחפשים השבוע: המוצרים החמים " + new Date().toLocaleDateString("he-IL"), "המוצרים שהכי הרבה אנשים מחפשים ומשווים השבוע, מתעדכן לבד.", url.origin + "/trending", body));
}
// ===== "הכי טובים עד מחיר": מה מקבלים בכל תקציב =====
async function underAI(env, u, lang) {
  const key = "t:un1:" + (lang || "he") + ":" + u.slug;
  try { const got = await doJSON(env, "tget", { keys: [key] }); if (got[key]) return JSON.parse(got[key]); } catch {}
  if (!env.ANTHROPIC_API_KEY) return null;
  const LNAME = lang ? (LN[lang] || "English") : "Hebrew", budget = lang ? "$" + u.usd : u.ils + " ₪";
  try {
    const t = await Promise.race([claude(env, { max_tokens: 2600, system: `You write an honest budget buying guide for a price-comparison site, in ${LNAME}. The shopper's budget is up to ${budget}. Answer ONLY in this exact line format, one item per line:
NAME: the product name in ${LNAME}
TITLE: SEO title in ${LNAME} meaning "Best <product> under ${budget} in ${YR()}: what you really get"
INTRO: 2 sentences about what this budget usually buys
EXPECT: a feature you can usually expect at this budget | 1 sentence why it matters   (exactly 5 EXPECT lines)
SKIP: something usually missing or weaker at this budget, one sentence   (exactly 3)
TIP: a money-saving tip, one sentence   (exactly 2)
Q: a question shoppers ask
ANS: its answer, 1-2 sentences   (exactly 3 Q/ANS pairs)
Never name brands or models, never give specific prices other than the budget, no ratings or statistics, never invent facts. Speak in general, typical terms ("usually", "often").`, messages: [{ role: "user", content: u.q + " (" + u.he + "), budget " + budget }] }), new Promise((_, r) => setTimeout(() => r(new Error("slow")), 25000))]);
    const S = (x, n) => cut(String(x || "").trim(), n), o = { ex: [], sk: [], tips: [], faq: [] };
    for (const raw of String(t).split(/\r?\n/)) {
      const m = raw.trim().replace(/^[*•\-–\d.)\s]+/, "").match(/^(NAME|TITLE|INTRO|EXPECT|SKIP|TIP|Q|ANS)\s*[:：]\s*(.+)$/i); if (!m) continue;
      const k = m[1].toUpperCase(), v = m[2];
      if (k === "NAME") o.name = S(v, 80); else if (k === "TITLE") o.title = S(v, 140); else if (k === "INTRO") o.intro = S(v, 400);
      else if (k === "EXPECT" && o.ex.length < 6) { const c = v.split("|"); o.ex.push([S(c[0], 120), S(c.slice(1).join("|"), 300)]); }
      else if (k === "SKIP" && o.sk.length < 4) o.sk.push(S(v, 300)); else if (k === "TIP" && o.tips.length < 3) o.tips.push(S(v, 300));
      else if (k === "Q" && o.faq.length < 4) o.faq.push({ q: S(v, 160), a: "" }); else if (k === "ANS" && o.faq.length && !o.faq[o.faq.length - 1].a) o.faq[o.faq.length - 1].a = S(v, 400);
    }
    o.faq = o.faq.filter(f => f.q && f.a);
    if (!o.name || !o.title || o.ex.length < 4) return null;
    await doJSON(env, "tput", { map: { [key]: JSON.stringify(o) } }); return o;
  } catch { return null; }
}
async function underPage(env, url, slug, lang) {
  const u = UNDER.find(x => x.slug === slug); const B = lang ? "/" + lang : "";
  if (!u) return Response.redirect(url.origin + B + "/under", 302);
  const ai = await underAI(env, u, lang);
  if (!ai) return html(shell(lang ? "Coming soon" : "המדריך בהכנה", "", url.origin + B + "/under/" + u.slug, `<main><h1>${lang ? "This guide is being written. Please try again in a minute." : "המדריך נכתב עכשיו. נסו שוב בעוד דקה."}</h1><p><a href="/?q=${encodeURIComponent(u.q)}">${lang ? "Compare prices now →" : "להשוואת מחירים עכשיו ←"}</a></p></main>`, "", lang), 503);
  const E = { he: ["מה מקבלים בתקציב הזה", "מה בדרך כלל חסר", "איך לחסוך", "שאלות ותשובות", "השוואת מחירים", "כל החנויות ←", "עוד תקציבים ומוצרים", "לפי תקציב"], en: ["What you usually get at this budget", "What's usually missing", "How to save", "FAQ", "Compare prices", "All stores →", "More budget guides", "By budget"] };
  let L = lang ? E.en : E.he;
  if (lang && lang !== "en") { let m = {}; try { m = await translateStrings(env, lang, E.en); } catch {} L = E.en.map(x => m[x] || x); }
  const D = !lang || lang === "ar" ? "rtl" : "ltr", budget = lang ? "$" + u.usd : u.ils + " ₪";
  const body = `<section class="hero" dir="${D}"><div data-notr><span class="tag">${esc(L[7])}: ${esc(budget)}</span><h1>${esc(ai.title)}</h1><p>${esc(ai.intro || "")}</p></div></section>
<main dir="${D}" data-notr style="max-width:860px"><h2>${esc(L[0])}</h2><ol class="gs">${ai.ex.map(([a, b]) => `<li><b>${esc(a)}</b><p>${esc(b)}</p></li>`).join("")}</ol>
${ai.sk.length ? `<h2>${esc(L[1])}</h2><ul class="gm">${ai.sk.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
${ai.tips.length ? `<h2>${esc(L[2])}</h2><ul class="gt">${ai.tips.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
<h2>${esc(L[4])}: ${esc(ai.name)}</h2><div class="gb">${bestLinks(env, u.q, u.c).slice(0, 6).map(([n, l]) => `<a href="${esc(l)}" target="_blank" rel="nofollow sponsored noopener">${esc(n)}</a>`).join("")}<a class="all" href="${B}/?q=${encodeURIComponent(u.q)}">${esc(L[5])}</a></div>
${ai.faq.length ? `<h2>${esc(L[3])}</h2><div class="fq">${ai.faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>` : ""}
<h2>${esc(L[6])}</h2><div class="sub">${UNDER.filter(x => x !== u && (x.c === u.c || x.q === u.q)).concat(UNDER.filter(x => x.c !== u.c)).slice(0, 10).map(x => `<a href="${B}/under/${x.slug}">${esc(lang ? x.q + " under $" + x.usd : x.he + " עד " + x.ils + " ₪")}</a>`).join("")}</div></main>
<style>.gs{padding-inline-start:22px;display:grid;gap:10px}.gs li{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 16px}.gs li::marker{color:#7c3aed;font-weight:800}.gs b{font-size:18px}.gs p{margin:4px 0 0}.gm li::marker{content:"⚠️ "}.gt li::marker{content:"💡 "}.gb{display:flex;flex-wrap:wrap;gap:8px}.gb a{background:#ffd814;color:#0f1111;border-radius:99px;padding:9px 16px;text-decoration:none;font-weight:700;min-height:44px;display:inline-flex;align-items:center}.gb a.all{background:var(--panel);border:1px solid var(--line);color:inherit}.fq{display:grid;gap:8px}.fq details{border-radius:12px;padding:12px 16px}.fq summary{font-weight:700;cursor:pointer}.sub{display:flex;flex-wrap:wrap;gap:10px}</style>`;
  const ld = ai.faq.length ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: ai.faq.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }).replace(/</g, "\\u003c")}</script>` : "";
  return html(shell(ai.title, ai.intro || ai.title, url.origin + B + "/under/" + u.slug, body, giftAlt(url.origin, "/under/" + u.slug) + ld, lang));
}
function underIndex(url, lang) {
  const B = lang ? "/" + lang : "", he = !lang;
  const body = `<section class="hero"><div><span class="tag">${he ? "לפי תקציב" : "By budget"}</span><h1>${he ? "הכי טובים עד מחיר: מה מקבלים בכל תקציב" : "Best under a budget: what you really get"}</h1></div></section><main style="max-width:1000px"><div class="sub" style="display:flex;flex-wrap:wrap;gap:10px">${UNDER.map(x => `<a style="background:var(--panel);border:1px solid var(--line);border-radius:99px;padding:10px 18px;text-decoration:none" href="${B}/under/${x.slug}">${esc(he ? x.he + " עד " + x.ils + " ₪" : x.q + " under $" + x.usd)}</a>`).join("")}</div></main>`;
  return html(shell(he ? "הכי טובים עד מחיר: מדריכי תקציב" : "Best under a budget: buying guides", he ? "מה מקבלים בכל תקציב: אוזניות, מחשבים, מוצרי חשמל ועוד." : "What each budget really buys.", url.origin + B + "/under", body, giftAlt(url.origin, "/under"), lang));
}
function bestIndex(url) {
  const body = `<section class="dh" style="background:var(--card);padding:56px 20px 40px;text-align:center"><div style="max-width:760px;margin:auto"><h1 style="font-size:clamp(32px,5vw,52px)">המוצרים הכי מבוקשים: השוואות ${YR()}</h1><p style="color:var(--mut)">לכל מוצר: מה לבדוק לפני שקונים, טעויות נפוצות, והשוואת מחירים בכל החנויות.</p></div></section>
<main style="max-width:1100px">${Object.entries(BCATS).filter(([k]) => BEST.some(x => x.c === k)).map(([k, v]) => `<h2>${esc(v)}</h2><div class="sub">${BEST.filter(x => x.c === k).map(x => `<a href="/best/${x.slug}">${esc(x.n)}</a>`).join("")}</div>`).join("")}</main>
<style>.sub{display:flex;flex-wrap:wrap;gap:10px}.sub a{background:var(--card);border-radius:99px;padding:10px 18px;text-decoration:none;font-size:16px}.sub a:hover{background:var(--acc);color:#fff}</style>`;
  return html(shell(`השוואות מוצרים ${YR()}`, "השוואות מחירים ומדריכי בחירה למוצרים הכי מבוקשים: תינוקות, בית, ספורט וכלי עבודה.", url.origin + "/best", body));
}

// ===== עמודי מחלקה עם תתי-קטגוריות =====
const DQ = {"electronics": [["טלוויזיות", "4k smart tv 55 inch"], ["רמקולים", "bluetooth speaker"], ["אוזניות", "noise cancelling headphones"], ["מצלמות", "mirrorless camera"], ["שעונים חכמים", "smart watch"], ["רחפנים", "camera drone 4k"]], "phones": [["אייפון", "apple iphone unlocked"], ["סמסונג", "samsung galaxy unlocked"], ["כיסויים", "iphone case magsafe"], ["מטענים אלחוטיים", "wireless charger stand"], ["סוללות ניידות", "power bank 20000mah"]], "computers": [["מחשבים ניידים", "laptop 16gb ram ssd"], ["מסכים", "27 inch monitor"], ["מקלדות ועכברים", "wireless keyboard mouse combo"], ["טאבלטים", "android tablet 10 inch"], ["כוננים", "portable ssd 1tb"], ["נתבים", "wifi 6 router"]], "gaming": [["פלייסטיישן", "playstation 5 console"], ["נינטנדו", "nintendo switch console"], ["אקסבוקס", "xbox series controller"], ["כיסאות גיימינג", "gaming chair"], ["אוזניות גיימינג", "gaming headset"], ["מקלדות גיימינג", "mechanical gaming keyboard"]], "appliances": [["שואבים רובוטיים", "robot vacuum mop"], ["שואבי אבק", "cordless stick vacuum"], ["מכונות קפה", "espresso machine"], ["מטגנות אוויר", "air fryer"], ["מיקסרים", "stand mixer"], ["מזגנים ניידים", "portable air conditioner"]], "fashion": [["נעלי ספורט", "running shoes men"], ["בגדי נשים", "women dress"], ["בגדי גברים", "men jacket"], ["תיקים", "women leather handbag"], ["משקפי שמש", "polarized sunglasses"], ["שעונים", "men watch"]], "beauty": [["טיפוח עור", "face serum vitamin c"], ["מכשירי שיער", "hair dryer brush"], ["מחליקי שיער", "hair straightener"], ["בשמים", "eau de parfum women"], ["גילוח", "electric shaver men"]], "health": [["מדי לחץ דם", "blood pressure monitor"], ["מדחומים", "digital thermometer"], ["עזרה ראשונה", "first aid kit"], ["אקדחי עיסוי", "massage gun"]], "baby": [["עגלות", "baby stroller"], ["כיסאות בטיחות", "convertible car seat"], ["מוניטורים", "baby monitor camera"], ["הנקה והאכלה", "breast pump"], ["שינה", "baby bassinet"]], "toys": [["לגו", "lego set"], ["משחקי קופסה", "board game family"], ["בובות", "doll set"], ["רכבים על שלט", "rc car"], ["יצירה ומדע", "stem kit kids"]], "home": [["תאורה", "floor lamp"], ["שטיחים", "area rug 5x7"], ["מצעים", "bed sheet set queen"], ["אחסון וארגון", "storage organizer"], ["כלי מטבח", "nonstick cookware set"]], "tools": [["מברגות", "cordless drill set"], ["סטים של כלים", "mechanic tool set"], ["לייזר ומדידה", "laser level"], ["כלים חשמליים", "angle grinder cordless"], ["סולמות", "step ladder"]], "sport": [["משקולות", "adjustable dumbbells"], ["יוגה", "yoga mat"], ["אופני כושר", "exercise bike"], ["ריצה", "running watch gps"], ["קמפינג", "camping tent"]], "car": [["מצלמות רכב", "dash cam front rear"], ["מטענים לרכב", "car phone mount charger"], ["אביזרי ניקוי", "car vacuum cordless"], ["כיסויי מושבים", "car seat covers"], ["קסדות", "motorcycle helmet"]], "pets": [["כלבים", "dog bed"], ["חתולים", "cat tree"], ["צעצועים", "dog toys"], ["טיפוח", "pet grooming kit"], ["אקווריום", "aquarium kit"]], "garden": [["ריהוט גן", "patio furniture set"], ["מנגלים", "gas grill"], ["השקיה", "garden hose"], ["תאורת גן", "solar garden lights"], ["כלי גינון", "garden tool set"]], "office": [["כיסאות משרדיים", "ergonomic office chair"], ["שולחנות עמידה", "standing desk"], ["ציוד כתיבה", "fountain pen"], ["מדפסות", "wireless printer"]], "travel": [["מזוודות", "carry on luggage spinner"], ["תרמילים", "travel backpack"], ["כריות צוואר", "travel neck pillow"], ["מתאמי חשמל", "universal travel adapter"]], "grocery": [["קפה", "coffee beans 2lb"], ["תה", "green tea bags"], ["חטיפים", "protein bars"], ["פולי קפה וקפסולות", "nespresso compatible pods"]], "books": [["ספרי ילדים", "children books set"], ["תיקי בית ספר", "school backpack"], ["ספרי בישול", "cookbook"], ["קורסים", "kindle paperwhite"]], "music": [["גיטרות", "acoustic guitar"], ["קלידים", "digital piano 88 keys"], ["מיקרופונים", "usb microphone"], ["אוזניות אולפן", "studio headphones"], ["תופים", "electronic drum set"]], "industrial": [["מדחסי אוויר", "air compressor"], ["גנרטורים", "portable generator"], ["ריתוך", "welding machine"], ["CNC", "cnc router machine"]], "restaurant": [["מכונות קפה מקצועיות", "commercial espresso machine"], ["מקררים", "commercial refrigerator"], ["כלי הגשה", "chafing dish set"], ["משקלים", "digital kitchen scale commercial"]], "jewelry": [["שעוני גברים", "men automatic watch"], ["שעוני נשים", "women watch"], ["טבעות", "diamond engagement ring"], ["שרשראות", "14k gold chain"], ["עגילים", "diamond stud earrings"]], "crafts": [["מכונות תפירה", "sewing machine"], ["מדפסות תלת-ממד", "3d printer"], ["צבעים", "acrylic paint set"], ["מכונות חיתוך", "cricut cutting machine"]], "farm": [["חממות", "greenhouse kit"], ["ריסוס", "backpack sprayer"], ["גידור", "electric fence"], ["לולים", "chicken coop"]], "party": [["בלונים", "balloon garland kit"], ["קישוטים", "party decorations"], ["תאורה לאירועים", "string lights"], ["תחפושות", "costume adult"]], "makers": [["אודיו", "bluetooth earbuds"], ["מטבח", "electric kettle"], ["כלי עבודה", "cordless impact driver"], ["מחשבים", "mini pc"]], "stationery": [["עטים", "gel pens set"], ["מחברות", "notebook journal"], ["קלמרים", "pencil case"], ["מחשבונים", "scientific calculator"]], "furniture": [["ספות", "sofa couch"], ["מיטות", "bed frame queen"], ["מזרנים", "memory foam mattress queen"], ["שולחנות אוכל", "dining table set"], ["כיסאות", "dining chairs set"]], "lighting": [["מנורות תקרה", "ceiling light fixture"], ["מנורות שולחן", "desk lamp led"], ["נורות חכמות", "smart bulb"], ["פסי LED", "led strip lights"], ["תאורה סולארית", "solar flood light"]], "cleaning": [["שואבים רובוטיים", "robot vacuum"], ["מטאטאים ומגבים", "spin mop bucket"], ["מתקני ייבוש", "clothes drying rack"], ["אחסון וארגון", "laundry basket"]], "camping": [["אוהלים", "camping tent 4 person"], ["שקי שינה", "sleeping bag"], ["תיקי גב", "hiking backpack"], ["פנסים", "led headlamp"], ["צידניות", "cooler box"]], "medical": [["מדי לחץ דם", "blood pressure monitor"], ["עזרי הליכה", "walking cane"], ["כיסאות גלגלים", "folding wheelchair"], ["מכשירי אדים", "nebulizer"]], "eyewear": [["משקפי שמש", "ray-ban sunglasses"], ["משקפי קריאה", "reading glasses"], ["משקפי מחשב", "blue light glasses"]], "gifts": [["מתנות לגברים", "gift for men"], ["מתנות לנשים", "gift for women"], ["מתנות לילדים", "kids gift"], ["מתנות מותאמות אישית", "personalized gift"]]};
async function deptPage(url, slug, env) {
  const c = CATEG.find(x => x.slug === slug);
  if (!c) return html(shell("לא נמצא", "", url.href, `<main><h1>המחלקה לא נמצאה</h1><p><a href="/#deps">לכל המחלקות</a></p></main>`), 404);
  const sv = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const q = x => "/?q=" + encodeURIComponent(x) + (c.b2b ? "&b2b=1" : "");
  const st = STORES.filter(x => c.b2b ? x.b2b : x.t.includes(c.n) || x.t.some(t => c.n.includes(t))).slice(0, 24);
  const secs = (DQ[slug] && !c.b2b) ? await Promise.all(DQ[slug].map(async ([he, qq]) => [he, qq, await bestOffers(env, { slug: "dq-" + qq.replace(/[^a-z0-9]+/g, "-").slice(0, 40), q: qq }).catch(() => [])])) : [];
  const amz = qq => "https://www.amazon.com/s?k=" + encodeURIComponent(qq) + (env && env.AMAZON_TAG ? "&tag=" + encodeURIComponent(env.AMAZON_TAG) : "");
  const pcard = x => `<a class="dpc" href="${esc(x.u)}" target="_blank" rel="nofollow sponsored noopener">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : ""}<span class="dt" dir="ltr" data-notr>${esc(x.t)}</span><b dir="ltr" data-notr>$${x.p.toFixed(2)}</b><span class="ds2">eBay</span></a>`;
  const prodHtml = secs.some(([, , l]) => l.length) ? `<h2>מוצרים עכשיו, עם מחירים</h2>${secs.filter(([, , l]) => l.length).map(([he, qq, l]) => `<h3 style="margin:18px 0 6px">${esc(he)}</h3><div class="dpg">${l.map(pcard).join("")}</div><p style="margin:4px 0 0;font-size:13px">להשוואה גם ב: <a href="${esc(amz(qq))}" target="_blank" rel="nofollow sponsored noopener">Amazon</a> · <a href="${q(he)}">כל החנויות ב-Findly</a></p>`).join("")}<p style="font-size:12px;color:var(--mut)">קישורי שותפים: Findly עשויה לקבל עמלה. המחירים בדולרים מ-eBay ארה״ב, לפני משלוח ומסים, ומתעדכנים כמה פעמים ביום.</p><style>.dpg{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}.dpc{background:var(--card);border-radius:14px;padding:10px;text-decoration:none;display:flex;flex-direction:column;gap:4px;color:inherit}.dpc img{width:100%;aspect-ratio:1;object-fit:contain;background:#fff;border-radius:10px}.dpc .dt{font-size:13px;line-height:1.35;height:52px;overflow:hidden}.dpc b{color:var(--acc);font-size:17px}.dpc .ds2{font-size:11px;color:var(--mut)}</style>` : "";
  const carBox = slug === "car" ? `<a href="/car" style="display:block;margin:18px auto 0;max-width:640px;background:#7c3aed;color:#fff;border-radius:14px;padding:16px 20px;font-weight:800;font-size:19px;text-decoration:none">🚗 בחרו את הרכב שלכם (43 יצרנים, 249 דגמים) וקבלו את כל האביזרים שמתאימים לו ←</a>` : "";
  const body = `<section class="dh"><div><span class="dic">${sv(c.icon)}</span><h1>${esc(c.n)}</h1>${carBox}<p>${esc(c.d)}. ${c.b2b ? "מצאו ספקים, מפעלים וסיטונאים בכל העולם, והשוו ביניהם בקלות." : "בחרו תת-קטגוריה, ונמצא לכם את המוצרים המתאימים וישווה מחירים בכל החנויות."}</p>
<form class="ds" action="/" method="get"><input name="q" placeholder="${c.b2b ? "מה אתם צריכים לייצר או לקנות בכמויות?" : "חיפוש ב" + esc(c.n)}" aria-label="חיפוש">${c.b2b ? '<input type="hidden" name="b2b" value="1">' : ""}<button>חיפוש</button></form></div></section>
<main style="max-width:1100px">
<h2>תתי-קטגוריות</h2><div class="sub">${c.subs.map(x => `<a href="${q(x)}">${esc(x)}</a>`).join("")}</div>${prodHtml}
${st.length ? `<h2>${c.b2b ? "פלטפורמות ספקים וסיטונאות" : "חנויות במחלקה"}</h2><div class="sg">${st.map(x => `<a href="https://${esc(x.d)}" target="_blank" rel="nofollow noopener"><b data-notr>${esc(x.n)}</b><span>${esc(x.t.join(" · "))}</span></a>`).join("")}</div>` : ""}
${c.b2b ? `<div class="cta"><b style="font-size:20px">יש לכם מפעל או חברת סיטונאות?</b><br>הצטרפו בחינם וקבלו קטלוג בכל השפות. <a href="/suppliers">להצטרפות</a></div>` : ""}
<h2>עוד מחלקות</h2><div class="sub">${CATEG.filter(x => x.slug !== slug).map(x => `<a href="/d/${x.slug}">${esc(x.n)}</a>`).join("")}</div>
</main>
<style>.dh{background:var(--card);padding:56px 20px 44px;text-align:center}.dh>div{max-width:760px;margin:auto}.dic{width:84px;height:84px;border-radius:24px;background:var(--bg);color:var(--acc);display:inline-grid;place-items:center;box-shadow:0 10px 30px rgba(0,0,0,.08)}.dic svg{width:44px;height:44px}.dh h1{font-size:clamp(34px,5vw,54px);margin:16px 0 8px}.dh p{color:var(--mut);margin:0 0 22px}
.ds{display:flex;background:var(--bg);border:1px solid #8884;border-radius:999px;overflow:hidden;max-width:620px;margin:auto}.ds input{flex:1;border:0;background:none;font:inherit;font-size:17px;padding:14px 20px;color:var(--ink);outline:0}.ds button{border:0;background:var(--acc);color:#fff;font-weight:700;padding:0 24px;margin:5px;border-radius:999px;cursor:pointer}
.sub{display:flex;flex-wrap:wrap;gap:10px}.sub a{background:var(--card);border-radius:99px;padding:10px 18px;text-decoration:none;font-weight:500}.sub a:hover{background:var(--acc);color:#fff}
.sg{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}.sg a{background:var(--card);border-radius:16px;padding:14px;text-decoration:none;display:grid;gap:4px}.sg span{font-size:13px;color:var(--mut)}</style>`;
  return html(shell(c.n + (c.b2b ? " – ספקים וסיטונאות" : " – השוואת מחירים"), c.n + ": " + c.subs.slice(0, 6).join(", ") + ". השוואת מחירים חכמה בכל החנויות.", url.origin + "/d/" + slug, body));
}
