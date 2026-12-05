im ngl to u gng im so lazy to do a readme itw a  webiste bro918919191.xyz y

## now playing

The sidebar widget fetches `/api/nowplaying`, served by `functions/api/nowplaying.js` on Cloudflare Pages. It reads public [ListenBrainz](https://listenbrainz.org/) data — no API key required.

The default account is `authenyolor`. To use a different account, set `LISTENBRAINZ_USER` in **Pages project → Settings → Variables and Secrets**, or put `LISTENBRAINZ_USER=your_name` in `.dev.vars` (git-ignored) for `npx wrangler pages dev .`.
