/* OPENW 2.5D — three-screen landscape boot flow.
   Screen 1 studio card (.4s in / 1.4s hold / .4s out) while Web Audio and localStorage config init in the background.
   Screen 2 title logo (.3s in / 1.4s zoom 1→1.03 / .3s out).
   Screen 3 key art cover + real AssetLoader progress bar, then a gesture unlocks audio and calls onBootComplete(). */
(function () {
  'use strict';

  // Set the pause flag synchronously, before game.js starts its loop and atlas preload.
  if (document.getElementById('bootSequence')) window.OPENW_BOOT_ACTIVE = true;

  var GROUP_LABELS = {
    boot: 'Đang chuẩn bị màn hình khởi động...',
    map: 'Đang khởi tạo bản đồ 2.5D...',
    characters: 'Đang nạp nhân vật & quái vật...',
    structures: 'Đang dựng công trình & đạo cụ...',
    items: 'Đang nạp vật phẩm & tài nguyên...',
    vfx: 'Đang nạp hiệu ứng chiến đấu...',
    audio: 'Đang đồng bộ âm thanh...',
    other: 'Đang nạp tài nguyên...'
  };
  var SETTINGS_KEY = 'pixelworld.settings';
  var BOOT_BASE = 'assets/boot/';

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function classifyGameAsset(url) {
    if (/\/vfx\//i.test(url)) return 'vfx';
    if (/\/player\/|\/npc\/|\/animals\//i.test(url)) return 'characters';
    if (/\/structures\/|\/buildings\/|\/furniture\/|\/interactive\//i.test(url)) return 'structures';
    if (/\/items\/|\/resources\//i.test(url)) return 'items';
    return 'map';
  }

  function BootSequence(options) {
    options = options || {};
    this.root = options.root || document.getElementById('bootSequence');
    this.onBootComplete = options.onBootComplete || null;
    this.cacheName = options.cacheName || 'pixelworld-assets-v1';
    this.studio = document.getElementById('bootStudio');
    this.title = document.getElementById('bootTitle');
    this.keyart = document.getElementById('bootKeyart');
    this.loader = document.getElementById('bootLoader');
    this.statusEl = document.getElementById('bootStatus');
    this.percentEl = document.getElementById('bootPercent');
    this.bar = document.getElementById('bootBar');
    this.fill = document.getElementById('bootBarFill');
    this.readyEl = document.getElementById('bootReady');
    this.phase = 'idle';
    this.progress = 0;
    this.loaded = false;
    this.completing = false;
    this.done = false;
    this.skipHandler = null;
    this.loaderInstance = null;
    this.loadResult = null;
    this.chime = null;
    this.config = null;
    this.audioReady = false;
    this._boundPointer = this._onPointer.bind(this);
    this._boundKey = this._onKey.bind(this);
  }

  BootSequence.prototype.init = function () {
    if (!this.root) return;
    document.documentElement.classList.add('boot-lock');
    window.OPENW_BOOT_ACTIVE = true;
    this.root.hidden = false;
    this.root.dataset.phase = 'studio';
    this.root.addEventListener('pointerdown', this._boundPointer, { passive: false });
    document.addEventListener('keydown', this._boundKey);
    this._run();
  };

  BootSequence.prototype._setPhase = function (phase) {
    this.phase = phase;
    this.root.dataset.phase = phase;
  };

  BootSequence.prototype._onPointer = function (event) {
    if (this.phase === 'studio' || this.phase === 'title') {
      if (event.cancelable) event.preventDefault();
      if (this.skipHandler) this.skipHandler();
    } else if (this.phase === 'ready') {
      if (event.cancelable) event.preventDefault();
      this.finish();
    }
  };

  BootSequence.prototype._onKey = function (event) {
    var k = event.key;
    if (k !== 'Enter' && k !== ' ' && k !== 'Escape') return;
    if (this.phase === 'studio' || this.phase === 'title') {
      event.preventDefault();
      if (this.skipHandler) this.skipHandler();
    } else if (this.phase === 'ready') {
      event.preventDefault();
      this.finish();
    }
  };

  // Wait for the DOM <img> that belongs to an intro screen, but never block the sequence for more than 1.6s.
  BootSequence.prototype._waitImage = function (img) {
    if (!img) return Promise.resolve();
    if (img.complete && img.naturalWidth) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      img.addEventListener('load', finish, { once: true });
      img.addEventListener('error', finish, { once: true });
      setTimeout(finish, 1600);
    });
  };

  // Screen 1 background work: read localStorage config and create/warm the Web Audio API.
  BootSequence.prototype._readConfig = function () {
    try { this.config = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'); } catch (e) { this.config = null; }
    var AU = window.PW && window.PW.audio;
    if (this.config && AU && typeof AU.configure === 'function') {
      try { AU.configure(this.config); } catch (e) {}
    }
  };

  BootSequence.prototype._initAudio = function () {
    var AU = window.PW && window.PW.audio;
    if (AU && typeof AU.unlock === 'function') {
      // Creating the context here is allowed; it stays suspended until the final tap unlocks playback.
      try { AU.unlock(); } catch (e) {}
      this.audioReady = !!(AU.enabled !== false);
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try { if (!this.audioCtx) this.audioCtx = new AC(); this.audioReady = true; } catch (e) { this.audioReady = false; }
    }
  };

  // Play one intro screen: fade-in (CSS) → hold → fade-out (CSS), with tap/key skip during either phase.
  BootSequence.prototype._playScreen = function (el, timing) {
    var self = this;
    return new Promise(function (resolve) {
      var timer = 0;
      var leaving = false;
      if (!el) { resolve({ skipped: false }); return; }
      el.classList.remove('is-leaving');
      el.classList.add('is-active');
      el.setAttribute('aria-hidden', 'false');

      function cleanup() {
        clearTimeout(timer);
        self.skipHandler = null;
        el.classList.remove('is-active', 'is-leaving');
        el.style.transitionDuration = '';
        el.setAttribute('aria-hidden', 'true');
      }

      function leave(fast) {
        if (leaving) return;
        leaving = true;
        clearTimeout(timer);
        self.skipHandler = null;
        if (fast) el.style.transitionDuration = '120ms';
        el.classList.add('is-leaving');
        timer = setTimeout(function () {
          cleanup();
          resolve({ skipped: fast });
        }, fast ? 120 : timing.out);
      }

      self.skipHandler = function () { leave(true); };
      timer = setTimeout(function () { leave(false); }, timing.in + timing.hold);
    });
  };

  BootSequence.prototype._run = function () {
    var self = this;
    var studioImgs = this.studio ? Array.prototype.slice.call(this.studio.querySelectorAll('img')) : [];
    var titleImg = this.title && this.title.querySelector('img');
    var keyImg = this.keyart && this.keyart.querySelector('img');
    var firstWaits = studioImgs.map(function (img) { return self._waitImage(img); });
    firstWaits.push(self._waitImage(titleImg));

    // Warm the first two cards while their files decode.
    Promise.all(firstWaits).then(function () {
      self._setPhase('studio');
      self.root.dataset.phase = 'studio';
      // Background init runs during screen 1 as requested.
      self._readConfig();
      self._initAudio();
      return self._playScreen(self.studio, { in: 400, hold: 1400, out: 400 });
    }).then(function () {
      self._setPhase('title');
      return self._playScreen(self.title, { in: 300, hold: 1400, out: 300 });
    }).then(function () {
      return self._waitImage(keyImg);
    }).then(function () {
      self._setPhase('keyart');
      self.root.dataset.phase = 'keyart';
      if (self.keyart) {
        self.keyart.classList.add('is-active');
        self.keyart.setAttribute('aria-hidden', 'false');
      }
      self._setStatus('Đang chuẩn bị tài nguyên...');
      self._setPercent(0);
      // Start the real preload on the loading screen so the bar follows actual files.
      return wait(60);
    }).then(function () {
      return self._startPreload();
    }).catch(function (err) {
      // Never trap the player in the boot overlay if a browser API is missing.
      console.error('[boot] sequence error', err);
      self._finishLoading();
    });
  };

  BootSequence.prototype._buildManifest = function () {
    var list = [
      { url: BOOT_BASE + 'boot_logo_nqav.png', type: 'image', group: 'boot' },
      { url: BOOT_BASE + 'boot_logo_vwulabs.png', type: 'image', group: 'boot' },
      { url: BOOT_BASE + 'boot_title.png', type: 'image', group: 'boot' },
      { url: BOOT_BASE + 'boot_keyart.png', type: 'image', group: 'boot' }
    ];
    var A = window.PW && window.PW.assets;
    var atlas = (A && A.atlas) || window.PW_ATLAS || { stills: {}, anims: {} };
    var base = (A && A.base) || 'assets/';
    var seen = {};
    var gameUrls = [];
    function add(entry) {
      if (!entry || !entry.src) return;
      var url = base + entry.src;
      if (seen[url]) return;
      seen[url] = true;
      gameUrls.push(url);
    }
    try {
      Object.keys(atlas.stills || {}).forEach(function (id) { add(atlas.stills[id]); });
      Object.keys(atlas.anims || {}).forEach(function (id) { add(atlas.anims[id]); });
    } catch (e) {}
    gameUrls.sort().forEach(function (url) {
      list.push({ url: url, type: 'image', group: classifyGameAsset(url) });
    });
    // Synthesised game audio has no external files; this real WAV gives the loader an audio group
    // and is used as the boot-complete chime once the browser unlocks playback.
    list.push({ url: BOOT_BASE + 'boot_chime.wav', type: 'audio', group: 'audio' });
    return list;
  };

  BootSequence.prototype._startPreload = function () {
    var self = this;
    var list = this._buildManifest();
    var OW = window.AssetLoader;
    if (!OW) { this._finishLoading(); return Promise.resolve(); }
    this.loaderInstance = new OW({
      cacheName: this.cacheName,
      onGroup: function (group) {
        self._setStatus(GROUP_LABELS[group] || GROUP_LABELS.other);
      },
      onProgress: function (done, total) {
        var pct = total ? Math.floor(done / total * 100) : 100;
        self._setPercent(Math.min(99, pct));
      }
    });
    return this.loaderInstance.load(list).then(function (result) {
      self.loadResult = result;
      self.chime = (result.audio && result.audio[BOOT_BASE + 'boot_chime.wav']) || null;
      // The game's atlas splitter also consumes the same cached source files. Wait for it so entering
      // the world never shows half-decoded sprites or black patches.
      self._setStatus('Đang hoàn tất bản đồ 2.5D...');
      var A = window.PW && window.PW.assets;
      var ready = (A && typeof A.start === 'function') ? A.start() : Promise.resolve();
      return Promise.race([Promise.resolve(ready), wait(20000)]);
    }).then(function () {
      self._finishLoading();
    }).catch(function (err) {
      console.error('[boot] preload error', err);
      self._finishLoading();
    });
  };

  BootSequence.prototype._setStatus = function (text) {
    if (this.statusEl) this.statusEl.textContent = text;
  };

  BootSequence.prototype._setPercent = function (pct) {
    pct = Math.max(0, Math.min(100, pct | 0));
    this.progress = pct;
    if (this.fill) this.fill.style.width = pct + '%';
    if (this.percentEl) this.percentEl.textContent = pct + '%';
    if (this.bar) this.bar.setAttribute('aria-valuenow', String(pct));
  };

  BootSequence.prototype._finishLoading = function () {
    if (this.loaded) return;
    this.loaded = true;
    this._setPercent(100);
    if (this.percentEl) this.percentEl.textContent = '100%';
    if (this.readyEl) this.readyEl.hidden = false;
    if (this.loader) this.loader.classList.add('is-ready');
    this._setPhase('ready');
  };

  BootSequence.prototype._playChime = function () {
    var a = this.chime;
    if (!a) return;
    try {
      a.currentTime = 0;
      var p = a.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  };

  BootSequence.prototype.finish = function () {
    if (!this.loaded || this.completing || this.done) return;
    this.completing = true;
    this.done = true;
    this._setPhase('done');

    // The tap/key press is a user gesture: unlock Web Audio and play the preloaded chime now.
    this._readConfig();
    this._initAudio();
    var AU = window.PW && window.PW.audio;
    if (AU && typeof AU.unlock === 'function') {
      try { AU.unlock(); } catch (e) {}
    }
    this._playChime();

    if (this.root) this.root.classList.add('is-out');
    window.OPENW_BOOT_ACTIVE = false;

    var self = this;
    var detail = {
      loaded: !!(this.loadResult && this.loadResult.done),
      total: this.loadResult ? this.loadResult.total : 0,
      failed: this.loadResult ? this.loadResult.failed.length : 0
    };
    if (typeof this.onBootComplete === 'function') {
      try { this.onBootComplete(detail); } catch (e) { console.error('[boot] onBootComplete error', e); }
    }
    try { document.dispatchEvent(new CustomEvent('openw:boot-complete', { detail: detail })); } catch (e) {}

    if (this.root) this.root.removeEventListener('pointerdown', this._boundPointer);
    document.removeEventListener('keydown', this._boundKey);

    setTimeout(function () {
      if (self.root) self.root.hidden = true;
      document.documentElement.classList.remove('boot-lock');
    }, 640);
  };

  window.BootSequence = BootSequence;

  function startBoot() {
    if (window.OpenWBoot) return;
    var root = document.getElementById('bootSequence');
    if (!root) return;
    window.OpenWBoot = new BootSequence({
      root: root,
      onBootComplete: function () {
        // Hook for game-side code. The default game loop resumes through OPENW_BOOT_ACTIVE=false
        // and the title overlay behind the boot screen becomes interactive.
        window.dispatchEvent(new CustomEvent('openw:enter-title'));
      }
    });
    window.OpenWBoot.init();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startBoot, { once: true });
  else startBoot();
})();
