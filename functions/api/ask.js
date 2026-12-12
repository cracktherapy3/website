const MAX_MESSAGE = 500;
const MAX_NAME = 40;
const MAX_DRAWING_CHARS = 350000; // ~260KB base64 payload cap

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isValidDrawing(value) {
  if (!value) return true;
  if (typeof value !== "string") return false;
  if (value.length > MAX_DRAWING_CHARS) return false;
  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value);
}

function dataUrlToBytes(dataUrl) {
  var base64 = dataUrl.slice("data:image/png;base64,".length);
  var binary = atob(base64);
  var bytes = new Uint8Array(binary.length);
  for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function isDiscordWebhook(url) {
  try {
    var u = new URL(url);
    if (u.protocol !== "https:") return false;
    return (u.hostname === "discord.com" || u.hostname === "discordapp.com") &&
      u.pathname.indexOf("/api/webhooks/") === 0;
  } catch (e) {
    return false;
  }
}

async function notifyDiscord(env, payload) {
  var webhook = asString(env.ASK_WEBHOOK_URL);
  if (!webhook) return { skipped: true };
  if (!isDiscordWebhook(webhook)) {
    console.warn("ask: ASK_WEBHOOK_URL is not a discord webhook, skipping");
    return { skipped: true };
  }

  var name = payload.name || "anonymous";
  var message = payload.message || "(no message, just a doodle)";
  var content = "**new ask~**\n**from:** " + name + "\n**message:**\n" + message;

  // Discord content limit is 2000 chars; trim safely.
  if (content.length > 1900) content = content.slice(0, 1897) + "...";

  var body;
  var headers = {};
  if (payload.drawing) {
    var bytes = dataUrlToBytes(payload.drawing);
    var form = new FormData();
    form.append("payload_json", JSON.stringify({
      content: content,
      allowed_mentions: { parse: [] }
    }));
    form.append("files[0]", new Blob([bytes], { type: "image/png" }), "doodle.png");
    body = form;
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({
      content: content,
      allowed_mentions: { parse: [] }
    });
  }

  var res = await fetch(webhook, { method: "POST", headers: headers, body: body });
  if (!res.ok) {
    console.warn("ask: discord webhook failed", res.status);
    return { ok: false, status: res.status };
  }
  return { ok: true };
}

export async function onRequest(context) {
  var request = context.request;
  var env = context.env;

  if (request.method !== "POST") {
    return json({ ok: false, error: "method not allowed" }, 405);
  }

  var data;
  try {
    data = await request.json();
  } catch (e) {
    return json({ ok: false, error: "bad json" }, 400);
  }

  var name = asString(data && data.name).slice(0, MAX_NAME);
  var message = asString(data && data.message).slice(0, MAX_MESSAGE);
  var drawing = asString(data && data.drawing);

  if (!message && !drawing) {
    return json({ ok: false, error: "send a message or a drawing, you goof~" }, 400);
  }

  if (!isValidDrawing(drawing)) {
    return json({ ok: false, error: "drawing is invalid or too big" }, 400);
  }

  if (!env.ASK_DB || typeof env.ASK_DB.prepare !== "function") {
    console.warn("ask: ASK_DB binding missing");
    return json({ ok: false, error: "database not configured yet (ASK_DB missing)" }, 500);
  }

  var createdAt = new Date().toISOString();

  try {
    await env.ASK_DB
      .prepare("INSERT INTO questions (name, message, drawing, created_at) VALUES (?, ?, ?, ?)")
      .bind(name, message, drawing, createdAt)
      .run();
  } catch (e) {
    console.warn("ask: db insert failed", e && e.message);
    return json({ ok: false, error: "could not save your message" }, 500);
  }

  // Best-effort notification. Don't fail the request if Discord is misconfigured.
  try {
    await notifyDiscord(env, { name: name, message: message, drawing: drawing });
  } catch (e) {
    console.warn("ask: discord notify error", e && e.message);
  }

  return json({ ok: true }, 200);
}
