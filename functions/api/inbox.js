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

function getKey(request) {
  var url = new URL(request.url);
  var key = asString(url.searchParams.get("key"));
  if (key) return key;
  return asString(request.headers.get("X-Ask-Key"));
}

function authorized(request, env) {
  var expected = asString(env.ASK_INBOX_KEY);
  if (!expected) return false;
  var got = getKey(request);
  if (!got) return false;
  // constant-time-ish compare for short strings
  if (got.length !== expected.length) return false;
  var diff = 0;
  for (var i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function onRequest(context) {
  var request = context.request;
  var env = context.env;

  if (!env.ASK_DB || typeof env.ASK_DB.prepare !== "function") {
    return json({ ok: false, error: "database not configured yet (ASK_DB missing)" }, 500);
  }

  if (!asString(env.ASK_INBOX_KEY)) {
    return json({ ok: false, error: "ASK_INBOX_KEY not configured" }, 500);
  }

  if (!authorized(request, env)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  if (request.method === "GET") {
    try {
      var result = await env.ASK_DB
        .prepare("SELECT id, name, message, drawing, created_at FROM questions ORDER BY id DESC LIMIT 200")
        .all();
      var rows = (result && result.results) || [];
      return json({ ok: true, questions: rows }, 200);
    } catch (e) {
      console.warn("inbox: read failed", e && e.message);
      return json({ ok: false, error: "could not load questions" }, 500);
    }
  }

  if (request.method === "DELETE") {
    var url = new URL(request.url);
    var id = Number(url.searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return json({ ok: false, error: "bad id" }, 400);
    }
    try {
      await env.ASK_DB.prepare("DELETE FROM questions WHERE id = ?").bind(id).run();
      return json({ ok: true }, 200);
    } catch (e) {
      console.warn("inbox: delete failed", e && e.message);
      return json({ ok: false, error: "could not delete" }, 500);
    }
  }

  return json({ ok: false, error: "method not allowed" }, 405);
}
