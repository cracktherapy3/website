/* ask-me-anything widget: drawing + anonymous submit */
(function () {
  "use strict";

  var form = document.getElementById("ask-form");
  var canvas = document.getElementById("ask-canvas");
  if (!form || !canvas) return;

  var nameEl = document.getElementById("ask-name");
  var messageEl = document.getElementById("ask-message");
  var colorEl = document.getElementById("ask-color");
  var sizeEl = document.getElementById("ask-size");
  var penBtn = document.getElementById("ask-pen");
  var eraserBtn = document.getElementById("ask-eraser");
  var undoBtn = document.getElementById("ask-undo");
  var clearBtn = document.getElementById("ask-clear");
  var submitBtn = document.getElementById("ask-submit");
  var statusEl = document.getElementById("ask-status");

  var ctx = canvas.getContext("2d");
  var drawing = false;
  var hasInk = false;
  var tool = "pen";
  var undoStack = [];
  var maxUndo = 20;
  var lastX = 0;
  var lastY = 0;

  var BG = "#000001";
  var INK = "#C28BA5";

  function setStatus(text, state) {
    statusEl.textContent = text;
    statusEl.setAttribute("data-state", state || "");
  }

  function paintBackground() {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function snapshot() {
    try {
      if (undoStack.length >= maxUndo) undoStack.shift();
      undoStack.push(canvas.toDataURL("image/png"));
    } catch (e) {
      /* ignore snapshot failures */
    }
  }

  function restore(dataUrl) {
    var img = new Image();
    img.onload = function () {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      hasInk = canvasHasInkPixels();
    };
    img.src = dataUrl;
  }

  function canvasHasInkPixels() {
    try {
      var blank = document.createElement("canvas");
      blank.width = canvas.width;
      blank.height = canvas.height;
      var bctx = blank.getContext("2d");
      bctx.fillStyle = BG;
      bctx.fillRect(0, 0, blank.width, blank.height);
      return canvas.toDataURL() !== blank.toDataURL();
    } catch (e) {
      return false;
    }
  }

  function setTool(next) {
    tool = next;
    penBtn.setAttribute("aria-pressed", next === "pen" ? "true" : "false");
    eraserBtn.setAttribute("aria-pressed", next === "eraser" ? "true" : "false");
  }

  function pointFromEvent(e) {
    var rect = canvas.getBoundingClientRect();
    var scaleX = canvas.width / rect.width;
    var scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  function strokeLine(x1, y1, x2, y2) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = Number(sizeEl.value) || 3;
    ctx.strokeStyle = tool === "eraser" ? BG : (colorEl.value || INK);
    ctx.globalCompositeOperation = "source-over";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
    hasInk = true;
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.pointerType !== "touch") return;
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    var p = pointFromEvent(e);
    lastX = p.x;
    lastY = p.y;
    snapshot();
    strokeLine(p.x, p.y, p.x + 0.01, p.y + 0.01);
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!drawing) return;
    var p = pointFromEvent(e);
    strokeLine(lastX, lastY, p.x, p.y);
    lastX = p.x;
    lastY = p.y;
    e.preventDefault();
  }

  function onPointerUp(e) {
    if (!drawing) return;
    drawing = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  }

  function clearCanvas() {
    snapshot();
    paintBackground();
    hasInk = false;
    setStatus("canvas cleared. draw something better this time~", "");
  }

  function undo() {
    if (!undoStack.length) {
      setStatus("nothing to undo, silly~", "");
      return;
    }
    var last = undoStack.pop();
    restore(last);
    setStatus("undid that oopsie~", "");
  }

  function canvasHasInk() {
    // quick check: compare to blank? we track hasInk flag; also verify pixels if needed
    if (!hasInk) return false;
    try {
      var blank = document.createElement("canvas");
      blank.width = canvas.width;
      blank.height = canvas.height;
      var bctx = blank.getContext("2d");
      bctx.fillStyle = BG;
      bctx.fillRect(0, 0, blank.width, blank.height);
      return canvas.toDataURL() !== blank.toDataURL();
    } catch (e) {
      return hasInk;
    }
  }

  function getDrawingData() {
    if (!canvasHasInk()) return "";
    return canvas.toDataURL("image/png");
  }

  function setBusy(busy) {
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "sending..." : "send it~";
  }

  async function submit(e) {
    e.preventDefault();
    var message = (messageEl.value || "").trim();
    var name = (nameEl.value || "").trim();
    var drawingData = getDrawingData();

    if (!message && !drawingData) {
      setStatus("type something or draw something, you empty-headed gremlin~ (￢‿￢ )", "error");
      return;
    }
    if (message.length > 500) {
      setStatus("too long!! 500 chars max, learn restraint~", "error");
      return;
    }

    setBusy(true);
    setStatus("sending your lil message...", "loading");

    try {
      var res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name,
          message: message,
          drawing: drawingData
        })
      });

      var data = null;
      try { data = await res.json(); } catch (err) {}

      if (!res.ok || !data || data.ok !== true) {
        var errMsg = (data && data.error) || "something broke. rude.";
        setStatus(errMsg, "error");
        setBusy(false);
        return;
      }

      form.reset();
      paintBackground();
      undoStack = [];
      hasInk = false;
      setTool("pen");
      colorEl.value = "#C28BA5";
      sizeEl.value = "3";
      setStatus("sent~ ♡ now go be normal about it (or don't, whatever) ✧", "ok");
    } catch (err) {
      setStatus("network exploded or something. try again, senpai~", "error");
    }

    setBusy(false);
  }

  // init
  paintBackground();
  setTool("pen");
  setStatus("");

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerUp);

  penBtn.addEventListener("click", function () { setTool("pen"); });
  eraserBtn.addEventListener("click", function () { setTool("eraser"); });
  clearBtn.addEventListener("click", clearCanvas);
  undoBtn.addEventListener("click", undo);
  form.addEventListener("submit", submit);
})();
