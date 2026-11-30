/* station clock + self-hosted last.fm widget */
(function () {
  "use strict";

  var clock = document.getElementById("clock");
  if (!clock) return;

  var formatter;
  try {
    formatter = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Sao_Paulo"
    });
  } catch (error) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
  }

  function tick() {
    var now = new Date();
    clock.textContent = formatter.format(now) + " BRT";
    clock.dateTime = now.toISOString();
  }

  tick();
  window.setInterval(tick, 30000);
})();

(function () {
  "use strict";

  var widget = document.getElementById("np-widget");
  if (!widget) return;

  var POLL_MS = 30000;
  var NO_ART_MARKERS = [
    "2a96cbd8b46e442fc41c2b86b5628219",
    "placeholder",
    "no-art",
    "noimage",
    "missing-image"
  ];

  var statusEl = document.getElementById("np-status");
  var trackEl = document.getElementById("np-track");
  var artistEl = document.getElementById("np-artist");
  var albumEl = document.getElementById("np-album");
  var linkEl = document.getElementById("np-link");
  var artEl = document.getElementById("np-art");
  var artImg = document.getElementById("np-art-img");

  var timer = null;
  var inFlight = false;
  var needsRefresh = false;
  var activeController = null;
  var artVersion = 0;

  function setText(element, value) {
    if (element && element.textContent !== value) element.textContent = value;
  }

  function isNoArt(url) {
    var lower = url.toLowerCase();
    for (var i = 0; i < NO_ART_MARKERS.length; i++) {
      if (lower.indexOf(NO_ART_MARKERS[i]) !== -1) return true;
    }
    return false;
  }

  function httpsUrl(value, lastFmOnly) {
    if (typeof value !== "string" || value.indexOf("https://") !== 0) return null;
    try {
      var parsed = new URL(value);
      if (parsed.protocol !== "https:") return null;
      if (lastFmOnly && parsed.hostname !== "www.last.fm" && parsed.hostname !== "last.fm") {
        return null;
      }
      return parsed.href;
    } catch (error) {
      return null;
    }
  }

  function setArt(url) {
    artVersion++;
    var version = artVersion;
    var safe = httpsUrl(url, false);

    artImg.onload = null;
    artImg.onerror = null;
    artEl.classList.remove("has-art");
    artImg.hidden = true;
    artImg.removeAttribute("src");

    if (!safe || isNoArt(safe)) return;

    artImg.onload = function () {
      if (version !== artVersion) return;
      artEl.classList.add("has-art");
      artImg.hidden = false;
    };
    artImg.onerror = function () {
      if (version !== artVersion) return;
      artEl.classList.remove("has-art");
      artImg.hidden = true;
      artImg.removeAttribute("src");
    };
    artImg.src = safe;
  }

  function renderOffline() {
    widget.setAttribute("aria-busy", "false");
    widget.setAttribute("data-state", "offline");
    setText(statusEl, "signal lost");
    setText(trackEl, "last.fm unavailable");
    setText(artistEl, "trying again soon");
    setText(albumEl, "");
    albumEl.hidden = true;
    linkEl.hidden = true;
    setArt(null);
  }

  function render(data) {
    if (!data || data.available === false) {
      renderOffline();
      return;
    }

    var live = data.nowPlaying === true;
    var album = typeof data.album === "string" ? data.album.trim() : "";
    var trackUrl = httpsUrl(data.url, true);

    widget.setAttribute("aria-busy", "false");
    widget.setAttribute("data-state", live ? "live" : "last");
    setText(statusEl, live ? "now playing" : "last played");
    setText(trackEl, typeof data.track === "string" && data.track ? data.track : "unknown track");
    setText(artistEl, typeof data.artist === "string" && data.artist ? data.artist : "unknown artist");
    setText(albumEl, album);
    albumEl.hidden = !album;

    if (trackUrl) {
      linkEl.href = trackUrl;
      linkEl.hidden = false;
    } else {
      linkEl.hidden = true;
    }

    setArt(data.art);
  }

  function load() {
    if (document.hidden || inFlight) {
      needsRefresh = true;
      return;
    }
    inFlight = true;
    needsRefresh = false;

    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var options = controller ? { signal: controller.signal } : {};
    activeController = controller;
    var timeoutId = window.setTimeout(function () {
      if (controller) controller.abort();
    }, 10000);

    fetch("/api/nowplaying", options)
      .then(function (response) {
        if (!response.ok) throw new Error("request failed");
        return response.json();
      })
      .then(function (data) {
        if (!controller || !controller.signal.aborted) render(data);
      }, function () {
        if (!controller || !controller.signal.aborted) renderOffline();
      })
      .then(function () {
        window.clearTimeout(timeoutId);
        if (activeController === controller) activeController = null;
        inFlight = false;
        if (needsRefresh && !document.hidden) load();
      });
  }

  function startTimer() {
    if (timer === null) timer = window.setInterval(load, POLL_MS);
  }

  function stopTimer() {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stopTimer();
      needsRefresh = true;
      if (activeController) activeController.abort();
    } else {
      load();
      startTimer();
    }
  });

  load();
  startTimer();
})();
