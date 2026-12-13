// בית מלא – Cloudflare Worker
// מגיש את האתר, מאמרי SEO, מפת אתר לגוגל ועוזר קנייה שמחובר ל-Claude.
import ARTICLES from "../content/articles.json";
import IMAGES from "../content/images.json";

const MODEL = "claude-haiku-5-5";
const LIMIT = 20, WINDOW = 10 * 60e3;
const hits = new Map();
const CATS = { baby: "תינוקות", home: "עיצוב הבית", sport: "ספורט", tools: "כלי עבודה ושיפוץ" };

const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const cut = (v, n) => String(v ?? "").slice(0, n);
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8" } });
const html = (h, s = 200) => new Response(h, { status: s, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
const amz = (env, q) => "https://www.amazon.com/s?k=" + encodeURIComponent(q) + (env.AMAZON_TAG ? "&tag=" + encodeURIComponent(env.AMAZON_TAG) : "");
const sorted = () => [...ARTICLES].sort((a, b) => b.date.localeCompare(a.date));

export default {
  async fetch(req, env) {
    TAGS_JSON = JSON.stringify(tags(env));
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, "") || "/";
    if (p === "/api/chat" && req.method === "POST") return chat(req, env);
    if (p === "/api/room" && req.method === "POST") return room(req, env);
    if (p === "/api/list" && req.method === "POST") return smartList(req, env);
    if (p === "/api/compare" && req.method === "POST") return compare(req, env);
    if (p === "/api/q2en" && req.method === "POST") return q2en(req, env);
    if (p === "/api/reg/create" && req.method === "POST") return regCreate(req, env);
    let m;
    if ((m = p.match(/^\/api\/reg\/([a-z0-9]{6,12})$/)) && req.method === "GET") return regDO(env, "get", { id: m[1] });
    if ((m = p.match(/^\/api\/reg\/([a-z0-9]{6,12})\/take$/)) && req.method === "POST") return regTake(req, env, m[1]);
    if ((m = p.match(/^\/r\/([a-z0-9]{6,12})$/))) return home(req, env, url, m[1]);
    if (p === "/" || p === "/index.html") return home(req, env, url);
    if (p === "/maamarim") return list(url);
    if (p.startsWith("/maamar/")) return article(decodeURIComponent(p.slice(8)), env, url);
    if (p === "/sitemap.xml") return sitemap(url);
    if (p === "/robots.txt") return new Response(`User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`, { headers: { "content-type": "text/plain" } });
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
       .replace("/*GEO*/''", JSON.stringify(String(req.cf?.country || "").slice(0, 2)))
       .replace("</head>", `<link rel="canonical" href="${url.origin}/">\n<meta name="description" content="המלצות קנייה בעברית למוצרי תינוקות, עיצוב הבית, ספורט וכלי עבודה לשיפוץ, עם מדריכי קנייה ועוזר אישי.">\n<meta property="og:title" content="בית מלא – כל מה שהבית צריך">\n<meta property="og:image" content="${esc(IMAGES.home.src)}">\n</head>`);
  if (reg) h = h.replace("</head>", '<meta name="robots" content="noindex">\n</head>');
  return html(h);
}

let TAGS_JSON = "{}";
function shell(title, desc, url, body, extraHead = "") {
  return `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | בית מלא</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(url)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">${extraHead}
<link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#121212);--ink:light-dark(#141414,#f2efe9);--mut:light-dark(#5b5b5b,#a9a49b);--acc:#ff3d6e;--hi:#ffd166;--plum:#24082c;--card:light-dark(#f7f3f8,#1f1424);--bg:light-dark(#fff,#140818);--ink:light-dark(#1d0f22,#f6eef7);--mut:light-dark(#6b5a70,#bba9c0)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.75 Heebo,Arial,sans-serif}
a{color:inherit}h1,h2{font-weight:900;letter-spacing:-.01em;line-height:1.12;margin:0}
header{background:var(--plum);color:#fff;position:sticky;top:0;z-index:5}header div{max-width:1000px;margin:auto;padding:14px 20px;display:flex;gap:18px;align-items:center;flex-wrap:wrap}
.logo{font-size:26px;font-weight:900;text-decoration:none}.logo b{background:var(--acc);color:#fff;border-radius:8px;padding:0 8px}
header nav{display:flex;gap:14px;flex-wrap:wrap}header nav a{text-decoration:none;opacity:.85;padding:6px 10px;border-radius:8px}header nav a:hover{background:var(--acc);opacity:1}
.hero{position:relative;color:#fff;background:#24082c center/cover no-repeat;min-height:420px;display:flex;align-items:end}
.hero::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(36,8,44,.15),rgba(36,8,44,.92))}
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
.cta{background:var(--plum);color:#fff;border-radius:28px;padding:28px;margin-top:40px}.cta a{background:var(--acc);color:#fff;display:inline-block;margin-top:10px;padding:10px 20px;border-radius:99px;font-weight:700;text-decoration:none}
.grid{max-width:1000px;margin:auto;padding:32px 20px 60px;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:18px}
.grid a{background:var(--card);border-radius:28px;transition:transform .2s}.grid a:hover{transform:translateY(-4px)}.grid a{overflow:hidden;text-decoration:none;display:flex;flex-direction:column}
.grid .im{height:190px;background:#24082c center/cover}.grid div.t{padding:16px 18px 20px}.grid b{font-size:21px;line-height:1.3;display:block;margin:6px 0}.grid p{margin:0;color:var(--mut);font-size:16px}
footer{border-top:1px solid #8883;padding:24px 20px;text-align:center;font-size:14px;color:var(--mut)}
</style></head><body>
<header><div><a class="logo" href="/"><b>בית</b> מלא</a><nav><a href="/#baby">תינוקות</a><a href="/#home">עיצוב הבית</a><a href="/#sport">ספורט</a><a href="/#tools">כלי עבודה</a><a href="/#kelim">כלים חכמים</a><a href="/#gift">רשימת מתנות</a><a href="/maamarim">מדריכים</a></nav></div></header>
${body}
<script>{try{const m=JSON.parse(localStorage.getItem("bm-mkt")||"null");const D={IL:"com",US:"com",GB:"co.uk",CA:"ca",AU:"com.au",DE:"de",FR:"fr",IT:"it",ES:"es",NL:"nl",BE:"com.be",SE:"se",PL:"pl",TR:"com.tr",AE:"ae",SA:"sa",EG:"eg",IN:"in",JP:"co.jp",SG:"sg",BR:"com.br",MX:"com.mx"};const d=D[m];const T=${TAGS_JSON.replace(/</g, "\\u003c")};if(d&&d!=="com")for(const a of document.querySelectorAll('a[href^="https://www.amazon.com/s"]')){const u=new URL(a.href);const k=u.searchParams.get("k");a.href="https://www.amazon."+d+"/s?k="+encodeURIComponent(k)+(T[d]?"&tag="+encodeURIComponent(T[d]):"");}}catch(e){}}</script>
<footer>גילוי נאות: האתר משתתף בתוכניות שותפים של אמזון ועלי אקספרס. קנייה דרך הקישורים עשויה לזכות אותנו בעמלה, בלי תוספת למחיר שלכם.</footer>
</body></html>`;
}

function article(slug, env, url) {
  const a = ARTICLES.find(x => x.slug === slug);
  if (!a) return html(shell("לא נמצא", "", url.href, `<main><h1>העמוד לא נמצא</h1><p><a href="/maamarim">לכל המדריכים</a></p></main>`), 404);
  const img = IMAGES[a.cat] || {};
  const sec = a.sections.map(s => `<h2>${esc(s.h)}</h2>` +
    (s.p ? `<p>${esc(s.p)}</p>` : "") +
    (s.list ? `<ul class="l">${s.list.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "") +
    (s.items ? `<div class="pr">${s.items.map(i => `<div><span><b>${esc(i.n)}</b>${esc(i.why)}</span><a href="${esc(amz(env, i.q))}" target="_blank" rel="nofollow sponsored noopener">לראות מחירים באמזון</a></div>`).join("")}</div>` : "")).join("");
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.desc, datePublished: a.date, inLanguage: "he", image: img.src, publisher: { "@type": "Organization", name: "בית מלא" } };
  const body = `<section class="hero" style="background-image:url('${esc(img.src)}')"><div><span class="tag">${esc(CATS[a.cat])}</span><h1>${esc(a.title)}</h1><p>${esc(a.desc)}</p></div></section>
<main><p class="lead">${esc(a.intro)}</p>${sec}
<div class="cta"><b style="font-size:22px">צריכים עזרה לבחור?</b><br>העוזר האישי של בית מלא ימליץ לכם בדיוק מה לקנות.<br><a href="/#${esc(a.cat)}">לכל המוצרים ב${esc(CATS[a.cat])}</a></div>
<p style="font-size:13px;color:var(--mut);margin-top:24px">צילום: ${esc(img.credit || "")}</p></main>`;
  return html(shell(a.title, a.desc, url.origin + "/maamar/" + a.slug, body, `<meta property="og:image" content="${esc(img.src)}"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`));
}

function list(url) {
  const body = `<section class="hero" style="background-image:url('${esc(IMAGES.home.src)}')"><div><h1>מדריכי קנייה</h1><p>כל מה שצריך לדעת לפני שקונים לתינוק, לבית, לאימון ולשיפוץ.</p></div></section>
<div class="grid">${sorted().map(a => `<a href="/maamar/${esc(a.slug)}"><div class="im" style="background-image:url('${esc((IMAGES[a.cat] || {}).src)}')"></div><div class="t"><span class="tag">${esc(CATS[a.cat])}</span><b>${esc(a.title)}</b><p>${esc(a.desc)}</p></div></a>`).join("")}</div>`;
  return html(shell("מדריכי קנייה", "מדריכי קנייה בעברית לתינוק, לעיצוב הבית, לספורט ולשיפוץ.", url.origin + "/maamarim", body));
}

function sitemap(url) {
  const u = [["/", "2026-12-13"], ["/maamarim", sorted()[0]?.date || "2026-12-13"], ...ARTICLES.map(a => ["/maamar/" + a.slug, a.date])];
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

  const system = `אתה העוזר לקנייה של "בית מלא", אתר המלצות בעברית למוצרי תינוקות, עיצוב הבית, ספורט וכלי עבודה לשיפוץ.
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
  if (!r.ok) throw new Error("upstream " + r.status);
  const d = await r.json();
  return (d.content || []).filter(b => b.type === "text").map(b => b.text).join("\n").trim();
}

function pickJSON(t) {
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  return JSON.parse(t.slice(a, b + 1));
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
  const system = `אתה מעצב פנים ומומחה קניות של "בית מלא". הלקוח שלח תמונה של חדר בבית.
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
  const system = `אתה מומחה קניות של "בית מלא". הלקוח מתאר מטרה (למשל לידה ראשונה, דירה חדשה, חדר כושר בבית).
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
  const system = `אתה מומחה קניות של "בית מלא". השווה בין שני סוגי מוצרים לקונה ישראלי, בעברית פשוטה.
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
