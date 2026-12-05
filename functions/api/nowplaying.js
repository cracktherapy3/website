const DEFAULT_USER = "authenyolor";
const API_ROOT = "https://api.listenbrainz.org/1/user/";
const USER_AGENT = "iris-gngr-fail-nowplaying/1.0 (+https://iris.gngr.fail)";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function artists(metadata, info) {
  const direct = text(metadata.artist_name);
  if (direct) return direct;
  if (!Array.isArray(info.artist_names)) return "";
  return info.artist_names.map(text).filter(Boolean).join(", ");
}

function coverArt(mapping) {
  const release = text(mapping.caa_release_mbid) || text(mapping.release_mbid);
  if (UUID.test(release)) {
    return "https://coverartarchive.org/release/" + release + "/front-250";
  }

  const group = text(mapping.release_group_mbid);
  if (UUID.test(group)) {
    return "https://coverartarchive.org/release-group/" + group + "/front-250";
  }

  return null;
}

function trackUrl(mapping, username) {
  const recording = text(mapping.recording_mbid);
  if (UUID.test(recording)) return "https://listenbrainz.org/track/" + recording + "/";
  return "https://listenbrainz.org/user/" + encodeURIComponent(username) + "/";
}

function trackPayload(listen, nowPlaying, username) {
  const metadata = listen && listen.track_metadata;
  if (!metadata || typeof metadata !== "object") return null;

  const info = metadata.additional_info && typeof metadata.additional_info === "object"
    ? metadata.additional_info
    : {};
  const mapping = metadata.mbid_mapping && typeof metadata.mbid_mapping === "object"
    ? metadata.mbid_mapping
    : {};

  const track = text(metadata.track_name);
  const artist = artists(metadata, info);
  if (!track && !artist) return null;

  return {
    track: track,
    artist: artist,
    album: text(metadata.release_name),
    art: coverArt(mapping),
    url: trackUrl(mapping, username),
    nowPlaying: nowPlaying === true
  };
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT
    }
  });

  if (!response.ok) {
    console.warn("nowplaying: listenbrainz returned status", response.status);
    return null;
  }

  return response.json();
}

function listensFrom(data) {
  if (!data || !data.payload || !Array.isArray(data.payload.listens)) return [];
  return data.payload.listens;
}

export async function onRequest(context) {
  if (context.request && context.request.method !== "GET") {
    return new Response(JSON.stringify(fallback()), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", Allow: "GET" }
    });
  }

  const configured = context.env && context.env.LISTENBRAINZ_USER;
  const username = (typeof configured === "string" && configured.trim()) || DEFAULT_USER;
  const userPath = API_ROOT + encodeURIComponent(username);

  try {
    const now = await fetchJson(userPath + "/playing-now");
    const playing = listensFrom(now)[0];
    if (playing) {
      const live = trackPayload(playing, true, username);
      if (live) return success(live);
    }

    const recent = await fetchJson(userPath + "/listens?count=1");
    const last = listensFrom(recent)[0];
    if (last) {
      const payload = trackPayload(last, false, username);
      if (payload) return success(payload);
    }

    return unavailable();
  } catch (error) {
    console.warn("nowplaying: request failed");
    return unavailable();
  }
}
