/* Spaghettimas story reader: play/pause, word-by-word highlighting, click-a-word to jump.
   Self-hosted, no third-party scripts. Timings: /assets/audio/keypaw-timings.json */
(function () {
  "use strict";

  var audio = document.getElementById("kp-audio");
  var playBtn = document.getElementById("kp-play");
  var backBtn = document.getElementById("kp-back");
  var seek = document.getElementById("kp-seek");
  var timeOut = document.getElementById("kp-time");
  var player = document.getElementById("kp-player");
  if (!audio || !playBtn) return;

  var spans = Array.prototype.slice.call(document.querySelectorAll(".kp-w"));
  var words = [];      // [{s: start, e: end}]
  var groups = [];     // spans per word index
  var active = -1;
  var raf = 0;
  var follow = true;   // auto-scroll follows the active line only while playing and until the user scrolls
  var seeking = false;

  spans.forEach(function (el) {
    var i = parseInt(el.getAttribute("data-w"), 10);
    (groups[i] = groups[i] || []).push(el);
    el.classList.add("kp-w-click");
    el.setAttribute("title", "Jump to this word");
  });

  function fmt(t) {
    if (!isFinite(t) || t < 0) t = 0;
    var m = Math.floor(t / 60);
    var s = Math.floor(t % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function setPlayingUI(playing) {
    player.classList.toggle("is-playing", playing);
    playBtn.setAttribute("aria-label", playing ? "Pause the story" : "Listen to this story");
    var label = playBtn.querySelector(".kp-play-label");
    if (label) label.textContent = playing ? "Pause" : "Listen to this story";
  }

  function findWord(t) {
    // last word whose start is <= t
    var lo = 0, hi = words.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (words[mid].s <= t) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    if (ans < 0) return -1;
    // if we are well past this word's end and before the next word (a pause), keep it lit
    return ans;
  }

  function setActive(i) {
    if (i === active) return;
    if (active >= 0 && groups[active]) groups[active].forEach(function (el) { el.classList.remove("kp-active"); });
    active = i;
    if (active >= 0 && groups[active]) {
      groups[active].forEach(function (el) { el.classList.add("kp-active"); });
      if (follow && !audio.paused) keepInView(groups[active][0]);
    }
  }

  function keepInView(el) {
    var r = el.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var topBand = vh * 0.25, bottomBand = vh * 0.7;
    if (r.top < topBand || r.bottom > bottomBand) {
      var target = window.scrollY + r.top - vh * 0.4;
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: Math.max(0, target), behavior: reduce ? "auto" : "smooth" });
    }
  }

  function update() {
    var t = audio.currentTime;
    if (words.length) setActive(t === 0 && audio.paused ? -1 : findWord(t));
    if (!seeking && audio.duration) seek.value = String(Math.round((t / audio.duration) * 1000));
    timeOut.textContent = fmt(t) + " / " + fmt(audio.duration);
  }

  function tick() {
    update();
    if (!audio.paused && !audio.ended) raf = requestAnimationFrame(tick);
  }

  playBtn.addEventListener("click", function () {
    if (audio.paused || audio.ended) {
      follow = true;
      var p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } else {
      audio.pause();
    }
  });

  backBtn.addEventListener("click", function () {
    audio.currentTime = Math.max(0, audio.currentTime - 10);
    update();
  });

  seek.addEventListener("input", function () {
    seeking = true;
    if (audio.duration) {
      var t = (parseInt(seek.value, 10) / 1000) * audio.duration;
      timeOut.textContent = fmt(t) + " / " + fmt(audio.duration);
    }
  });
  seek.addEventListener("change", function () {
    if (audio.duration) audio.currentTime = (parseInt(seek.value, 10) / 1000) * audio.duration;
    seeking = false;
    follow = true;
    update();
  });

  audio.addEventListener("play", function () {
    setPlayingUI(true);
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  });
  audio.addEventListener("pause", function () { setPlayingUI(false); update(); });
  audio.addEventListener("ended", function () { setPlayingUI(false); update(); });
  audio.addEventListener("seeked", update);
  audio.addEventListener("loadedmetadata", update);
  audio.addEventListener("timeupdate", function () { if (audio.paused) update(); });

  // Click any word to jump there (and start playing if paused).
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest ? ev.target.closest(".kp-w") : null;
    if (!el || !words.length) return;
    var i = parseInt(el.getAttribute("data-w"), 10);
    if (!words[i]) return;
    audio.currentTime = Math.max(0, words[i].s - 0.05);
    follow = true;
    setActive(i);
    if (audio.paused || audio.ended) {
      var p = audio.play();
      if (p && p.catch) p.catch(function () {});
    }
    update();
  });

  // Manual scrolling while playing stops auto-follow until the next play or jump.
  ["wheel", "touchmove"].forEach(function (name) {
    window.addEventListener(name, function () { if (!audio.paused) follow = false; }, { passive: true });
  });
  window.addEventListener("keydown", function (ev) {
    var k = ev.key;
    if ((k === "ArrowDown" || k === "ArrowUp" || k === "PageDown" || k === "PageUp" || k === "Home" || k === "End" || k === " ") && !audio.paused) {
      var tag = (ev.target && ev.target.tagName) || "";
      if (k === " " && (tag === "BUTTON" || tag === "INPUT")) return;
      follow = false;
    }
  });

  fetch("/assets/audio/keypaw-timings.json")
    .then(function (r) { if (!r.ok) throw new Error("timings " + r.status); return r.json(); })
    .then(function (data) {
      words = data.words.map(function (w) { return { s: w[1], e: w[2] }; });
      document.documentElement.classList.add("kp-reader-ready");
      update();
    })
    .catch(function () { /* player still works without highlighting */ });

  setPlayingUI(false);
})();
