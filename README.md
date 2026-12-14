# בית מלא

אתר המלצות קנייה בעברית (שיווק שותפים) על Cloudflare Workers, עם:
- עמוד ראשי עם 42 מוצרים, חיפוש ומועדפים
- עוזר קנייה שמחובר ל-Claude (`/api/chat`)
- מדריכי קנייה לגוגל (`/maamarim`, `/maamar/<slug>`), מפת אתר (`/sitemap.xml`)

## הגדרות ב-Cloudflare (Settings → Variables and Secrets)
- `ANTHROPIC_API_KEY` (Secret)
- `AMAZON_TAG` (Text), למשל shisha-20
- `ALI_SHORTKEY` (Text): המפתח מתוך קישור Deep Link של AliExpress Portals (הערך של aff_short_key)
- `ALI_PARAMS` (Text, לא חובה, ישן)
- `EBAY_CLIENT_ID` + `EBAY_CLIENT_SECRET` (Secret): מפתחות מ-eBay Developers – מפעילים מחירים אמיתיים מהזול ליקר
- `EBAY_CAMPID` (Text, לא חובה): מזהה קמפיין מ-eBay Partner Network
- `SKIMLINKS_ID` (Text, לא חובה): מזהה Skimlinks – הופך קישורים לאלפי חנויות לקישורי שותף
- `SOVRN_KEY` (Text, לא חובה): מפתח Sovrn Commerce – חלופה ל-Skimlinks
- `ADMIN_KEY` (Secret): סיסמה לעמוד /admin לאישור קטלוגים של ספקים
- `CANONICAL_HOST` (Text): הדומיין הראשי, `fin-dly.com`. מפעיל העברה אוטומטית מ-workers.dev ומ-www לכתובת הראשית
- `CF_BEACON` (Text, לא חובה): הטוקן של Cloudflare Web Analytics – למדידת כניסות
- `AMAZON_TAGS` (Text, לא חובה): קודי שותף למדינות אחרות, למשל `{"co.uk":"bayitmale-21","de":"bayitmale0b-21"}`

הסוכן השבועי עובד לפי `AGENT.md`.

## מיילים (התראות מחיר וניוזלטר)
- `RESEND_API_KEY` (Secret): מפתח מ-resend.com, אחרי אימות הדומיין fin-dly.com. בלי המפתח ההרשמות נשמרות, אבל לא נשלחים מיילים.
- `MAIL_FROM` (לא חובה): למשל `Findly <hello@fin-dly.com>`.
- התראות מחיר נבדקות כל יום (06:17 UTC) מול eBay, ולכן צריך גם את `EBAY_CLIENT_ID` ו-`EBAY_CLIENT_SECRET`. הניוזלטר יוצא בימי ראשון.
