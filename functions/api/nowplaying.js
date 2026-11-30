/* Pages Function: GET /api/nowplaying
   Returns a small, sanitized last.fm payload for the CH·918 widget.
   LASTFM_API_KEY lives in context.env (Cloudflare Secret / .dev.vars).
   Never echo the key or the upstream URL in responses or logs. */

const USERNAME = "pixeIbath"; // capital I, not lowercase l
const API_ROOT = "https://ws.audioscrobbler.com/2.0/";
const NO_ART_HASH = "2a96cbd8b46e442fc41c2b86b5628219"; // last.fm "no cover" image

function fallback() {
  return {
    track: "",
    artist: "",
    album: "",
    art: null,
    url: null,
    nowPlaying: false,
    available: false
  };
}

function respond(body, status, cacheControl) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function success(body) {
  return respond(Object.assign({ available: true }, body), 200, "public, max-age=0, s-maxage=20");
}

function unavailable(cacheControl) {
  return respond(fallback(), 200, cacheControl || "public, max-age=0, s-maxage=10");
}

function nodeText(value) {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && typeof value["#text"] === "string") {
    return value["#text"].trim();
  }
  return "";
}

function isPlaceholderArt(url) {
  const lower = url.toLowerCase();
  if (lower.includes(NO_ART_HASH)) return true;
  return /placeholder|no[-_ ]?art|no[-_ ]?image|missing[-_ ]?image|default[-_ ]?cover/.test(lower);
}

function imageUrl(images) {
  const list = Array.isArray(images) ? images : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const raw = nodeText(list[i]);
    if (!raw || isPlaceholderArt(raw)) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      parsed.protocol = "https:";
      return parsed.toString();
    } catch (error) {
      // skip malformed image URLs
    }
  }
  return null;
}

function httpsUrl(value) {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch (error) {
    return null;
  }
}

export async function onRequest(context) {
  if (context.request && context.request.method !== "GET") {
    return new Response(JSON.stringify(fallback()), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", Allow: "GET" }
    });
  }

  const apiKey = context.env && context.env.LASTFM_API_KEY;
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    console.warn("nowplaying: LASTFM_API_KEY is not configured");
    return unavailable("no-store");
  }

  const upstream = new URL(API_ROOT);
  upstream.searchParams.set("method", "user.getRecentTracks");
  upstream.searchParams.set("user", USERNAME);
  upstream.searchParams.set("limit", "1");
  upstream.searchParams.set("format", "json");
  upstream.searchParams.set("api_key", apiKey.trim());

  try {
    const response = await fetch(upstream.toString(), {
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      console.warn("nowplaying: upstream returned status", response.status);
      return unavailable();
    }

    const data = await response.json();
    const recent = data && data.recenttracks && data.recenttracks.track;
    const track = Array.isArray(recent) ? recent[0] : recent;
    if (!track || typeof track !== "object") return unavailable();

    const name = nodeText(track.name);
    const artist = nodeText(track.artist);
    if (!name && !artist) return unavailable();

    const attributes = track["@attr"] || {};
    return success({
      track: name,
      artist: artist,
      album: nodeText(track.album),
      art: imageUrl(track.image),
      url: httpsUrl(nodeText(track.url)),
      nowPlaying: String(attributes.nowplaying) === "true"
    });
  } catch (error) {
    // Do not log `error`: fetch errors can include the request URL (and key).
    console.warn("nowplaying: request failed");
    return unavailable();
  }
}
