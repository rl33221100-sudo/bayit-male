# בית מלא

אתר המלצות קנייה בעברית (שיווק שותפים) על Cloudflare Workers, עם:
- עמוד ראשי עם 42 מוצרים, חיפוש ומועדפים
- עוזר קנייה שמחובר ל-Claude (`/api/chat`)
- מדריכי קנייה לגוגל (`/maamarim`, `/maamar/<slug>`), מפת אתר (`/sitemap.xml`)

## הגדרות ב-Cloudflare (Settings → Variables and Secrets)
- `ANTHROPIC_API_KEY` (Secret)
- `AMAZON_TAG` (Text), למשל shisha-20
- `ALI_PARAMS` (Text, לא חובה)

הסוכן השבועי עובד לפי `AGENT.md`.
