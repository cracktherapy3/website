im ngl to u gng im so lazy to do a readme itw a  webiste bro918919191.xyz y

## now playing

The sidebar widget fetches `/api/nowplaying`, served by `functions/api/nowplaying.js` on Cloudflare Pages.

- Production: add `LASTFM_API_KEY` as a Secret in **Pages project → Settings → Variables and Secrets**, then redeploy.
- Local: put `LASTFM_API_KEY=your_key_here` in `.dev.vars` (git-ignored) and run `npx wrangler pages dev .`.
