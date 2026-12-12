# iris.gngr.fail
<img src="iris.gngr.fail.png">

this is my personal site with a lot of stuff hosted on iris.gngr.fail and it uses cloudflare pages. i know i know it sucks but it works and im broke i dont have a server anymore can you leave me alone man

## what's in here

- `index.html` / `style.css` / `script.js` — the site
- `ask.js` — anonymous ask box + doodle canvas
- `inbox.html` / `inbox.js` — private inbox for reading/screenshotting asks for posting on X the everything app
- `functions/api/nowplaying.js` — listenbrainz now-playing widget endpoint, used to be lastfm but then the bourgeois company paramount ruined my dreams and made the api paid
- `functions/api/ask.js` — receives anonymous asks, stores in D1, optional Discord ping
- `functions/api/inbox.js` — private inbox API
- `schema.sql` — D1 table for asks

## local dev

```powershell
npx wrangler pages dev .
```

for the ask box locally, you need a D1 binding (`ASK_DB`) and a local schema:

```powershell
npx wrangler d1 execute ask-db --local --file=.\schema.sql
npx wrangler pages dev . --d1 ASK_DB=ask-db
```

## env vars / secrets

set these in Cloudflare Pages (and `.dev.vars` for local):

```text
ASK_INBOX_KEY=your-secret-key
ASK_WEBHOOK_URL=https://discord.com/api/webhooks/...   # optional
LISTENBRAINZ_USER=authenyolor                           # optional, has default
```

- `ASK_INBOX_KEY` protects `/inbox.html` + `/api/inbox`
- `ASK_WEBHOOK_URL` is optional; if set, new asks get sent to Discord (server-side only)
- browser never sees secrets, it only POSTs to `/api/ask`

## notes

- asks are anonymous-ish by design (no account system, no public feed)   i could've taken your ip but im a good heckin person
- inbox lives at `/inbox.html` (not linked publicly)
- drawings are stored as png data urls in D1
