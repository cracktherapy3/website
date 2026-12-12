(function () {
  "use strict";

  var keyEl = document.getElementById("inbox-key");
  var loadBtn = document.getElementById("inbox-load");
  var logoutBtn = document.getElementById("inbox-logout");
  var refreshBtn = document.getElementById("inbox-refresh");
  var statusEl = document.getElementById("inbox-status");
  var listEl = document.getElementById("inbox-list");
  var countEl = document.getElementById("inbox-count");

  var STORAGE_KEY = "iris.ask.inbox.key";

  function setStatus(text, state) {
    statusEl.textContent = text;
    statusEl.setAttribute("data-state", state || "");
  }

  function getKey() {
    return (keyEl.value || "").trim();
  }

  function saveKey(key) {
    try { localStorage.setItem(STORAGE_KEY, key); } catch (e) {}
  }

  function loadSavedKey() {
    try { return localStorage.getItem(STORAGE_KEY) || ""; } catch (e) { return ""; }
  }

  function forgetKey() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    keyEl.value = "";
    listEl.innerHTML = "";
    countEl.textContent = "";
    setStatus("key forgotten. bye bye~", "");
  }

  function fmtDate(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleString("en-GB", {
        year: "numeric", month: "short", day: "2-digit",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (e) {
      return iso;
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderEmpty() {
    listEl.innerHTML = '<p class="section-note">no questions yet. your inbox is lonely... kinda like you~ (￢‿￢ )</p>';
    countEl.textContent = "0 messages";
  }

  function renderQuestions(items) {
    if (!items || !items.length) {
      renderEmpty();
      return;
    }

    countEl.textContent = items.length + " message" + (items.length === 1 ? "" : "s");
    listEl.innerHTML = items.map(function (q) {
      var name = escapeHtml(q.name || "anonymous");
      var msg = escapeHtml(q.message || "");
      var date = escapeHtml(fmtDate(q.created_at));
      var id = Number(q.id);
      var drawing = typeof q.drawing === "string" && q.drawing.indexOf("data:image/png;base64,") === 0
        ? q.drawing
        : "";

      var msgHtml = msg
        ? '<p class="inbox-card-message">' + msg.replace(/\n/g, "<br>") + '</p>'
        : '<p class="inbox-card-message inbox-card-message-empty">(no message, just a doodle)</p>';

      var drawingHtml = drawing
        ? '<div class="inbox-card-drawing"><img src="' + drawing + '" alt="Anonymous drawing" loading="lazy"></div>'
        : "";

      return '' +
        '<article class="inbox-card" data-id="' + id + '">' +
          '<div class="inbox-card-top">' +
            '<span class="inbox-card-brand">iris.gngr.fail // ask me anything</span>' +
            '<span class="inbox-card-date">' + date + '</span>' +
          '</div>' +
          '<div class="inbox-card-body">' +
            '<p class="inbox-card-from">from: <span>' + name + '</span></p>' +
            msgHtml +
            drawingHtml +
          '</div>' +
          '<div class="inbox-card-bottom">' +
            '<span class="inbox-card-id">#' + id + '</span>' +
            '<button class="btn btn-small inbox-delete" type="button" data-delete-id="' + id + '">delete</button>' +
          '</div>' +
        '</article>';
    }).join("");
  }

  async function loadQuestions() {
    var key = getKey();
    if (!key) {
      setStatus("put the key in first, genius~", "error");
      return;
    }

    saveKey(key);
    setStatus("loading...", "loading");
    loadBtn.disabled = true;
    refreshBtn.disabled = true;

    try {
      var res = await fetch("/api/inbox?key=" + encodeURIComponent(key), {
        method: "GET",
        headers: { "Accept": "application/json" }
      });
      var data = null;
      try { data = await res.json(); } catch (e) {}

      if (res.status === 401) {
        setStatus("wrong key. nice try, intruder~ (￢‿￢ )", "error");
        listEl.innerHTML = "";
        countEl.textContent = "";
        return;
      }

      if (!res.ok || !data || data.ok !== true) {
        setStatus((data && data.error) || "could not load inbox", "error");
        return;
      }

      renderQuestions(data.questions || []);
      setStatus("loaded~ ♡", "ok");
    } catch (e) {
      setStatus("network broke. try again.", "error");
    } finally {
      loadBtn.disabled = false;
      refreshBtn.disabled = false;
    }
  }

  async function deleteQuestion(id, btn) {
    var key = getKey();
    if (!key) return;
    if (!confirm("delete this question? (like after you screenshot it, hopefully)")) return;

    btn.disabled = true;
    setStatus("deleting...", "loading");

    try {
      var res = await fetch("/api/inbox?id=" + encodeURIComponent(id) + "&key=" + encodeURIComponent(key), {
        method: "DELETE"
      });
      var data = null;
      try { data = await res.json(); } catch (e) {}
      if (!res.ok || !data || data.ok !== true) {
        setStatus((data && data.error) || "delete failed", "error");
        btn.disabled = false;
        return;
      }
      var card = btn.closest(".inbox-card");
      if (card) card.remove();
      var remaining = listEl.querySelectorAll(".inbox-card").length;
      if (!remaining) renderEmpty();
      else countEl.textContent = remaining + " message" + (remaining === 1 ? "" : "s");
      setStatus("deleted~", "ok");
    } catch (e) {
      setStatus("delete failed. rude network.", "error");
      btn.disabled = false;
    }
  }

  listEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-delete-id]");
    if (!btn) return;
    var id = Number(btn.getAttribute("data-delete-id"));
    if (!id) return;
    deleteQuestion(id, btn);
  });

  loadBtn.addEventListener("click", loadQuestions);
  refreshBtn.addEventListener("click", loadQuestions);
  logoutBtn.addEventListener("click", forgetKey);

  keyEl.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      loadQuestions();
    }
  });

  var saved = loadSavedKey();
  if (saved) {
    keyEl.value = saved;
    loadQuestions();
  }
})();
