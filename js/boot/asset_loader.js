/* OPENW 2.5D — lightweight AssetLoader for the boot sequence.
   Accepts a mixed list of image (.png/.webp/.jpg/.jpeg/.gif/.svg) and audio (.mp3/.ogg/.wav) URLs.
   Each file counts as one unit. Files are loaded group by group with Promise.all; the shared counter
   reports real completed-file progress (0..total) to the loading bar. Files are kept in Cache Storage
   when available so repeat visits read local bytes instead of the network. */
(function () {
  'use strict';

  var IMAGE_RE = /\.(png|webp|jpe?g|gif|svg)(?:[?#].*)?$/i;
  var AUDIO_RE = /\.(mp3|ogg|wav)(?:[?#].*)?$/i;
  var GROUP_ORDER = ['boot', 'map', 'characters', 'structures', 'items', 'vfx', 'audio'];

  function detectType(url) {
    if (AUDIO_RE.test(url)) return 'audio';
    if (IMAGE_RE.test(url)) return 'image';
    return 'binary';
  }

  function normalize(item, index) {
    var raw = typeof item === 'string' ? { url: item } : (item || {});
    var url = String(raw.url || '');
    if (!url) throw new Error('AssetLoader: entry #' + index + ' has no url');
    var type = raw.type || detectType(url);
    return {
      url: url,
      type: type,
      group: raw.group || (type === 'audio' ? 'audio' : 'other'),
      order: index
    };
  }

  function createImage(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Image failed: ' + url)); };
      img.src = url;
    });
  }

  function createAudio(url) {
    return new Promise(function (resolve, reject) {
      var a = new Audio();
      a.preload = 'auto';
      var done = false;
      function ok() { if (done) return; done = true; resolve(a); }
      function fail() { if (done) return; done = true; reject(new Error('Audio failed: ' + url)); }
      a.addEventListener('canplaythrough', ok, { once: true });
      a.addEventListener('loadeddata', ok, { once: true });
      a.addEventListener('error', fail, { once: true });
      a.src = url;
      try { a.load(); } catch (e) { fail(); }
      // Some mobile browsers never fire canplaythrough for a short clip while locked; do not stall the boot.
      setTimeout(ok, 3000);
    });
  }

  function AssetLoader(options) {
    options = options || {};
    this.cacheName = options.cacheName || 'pixelworld-assets-v1';
    this.useCache = options.useCache !== false;
    this.onProgress = typeof options.onProgress === 'function' ? options.onProgress : function () {};
    this.onGroup = typeof options.onGroup === 'function' ? options.onGroup : function () {};
    this.onFileStart = typeof options.onFileStart === 'function' ? options.onFileStart : function () {};
    this.images = {};
    this.audio = {};
    this.results = [];
    this.failed = [];
    this.done = 0;
    this.total = 0;
    this.sequence = 0;
  }

  // Resolve one URL through Cache Storage when possible, then return a local blob URL.
  AssetLoader.prototype._source = function (url, type) {
    var self = this;
    var cacheOk = self.useCache && typeof caches !== 'undefined' && window.caches;
    if (!cacheOk) return Promise.resolve(url);
    return caches.open(self.cacheName).then(function (cache) {
      return cache.match(url).then(function (hit) {
        if (hit) return hit;
        return fetch(url, { cache: 'force-cache' }).then(function (res) {
          if (res && res.ok) cache.put(url, res.clone()).catch(function () {});
          return res;
        });
      });
    }).then(function (res) {
      if (!res || !res.ok) return url;
      return res.blob().then(function (blob) { return URL.createObjectURL(blob); });
    }).catch(function () { return url; });
  };

  AssetLoader.prototype._loadOne = function (entry) {
    var self = this;
    var label = entry.url;
    self.onFileStart(entry, self.done, self.total);
    var job = self._source(entry.url, entry.type).then(function (src) {
      if (entry.type === 'audio') return createAudio(src);
      if (entry.type === 'image') return createImage(src);
      return fetch(src);
    }).then(function (asset) {
      if (entry.type === 'image') self.images[entry.url] = asset;
      else if (entry.type === 'audio') self.audio[entry.url] = asset;
      self.results.push({ url: entry.url, type: entry.type, group: entry.group, asset: asset });
      return asset;
    }).catch(function (err) {
      self.failed.push({ url: label, type: entry.type, error: String(err && err.message || err) });
      return null;
    });
    self.sequence++;
    return job.then(function (asset) {
      self.done++;
      self.onProgress(self.done, self.total, entry.group, entry.url, self.failed.length);
      return asset;
    });
  };

  /* load(list) → Promise<{done,total,failed,images,audio,results}>
     Groups run one after another; inside a group all files start together (Promise.all).
     A shared counter ticks after each finished file, so the loading bar follows actual files. */
  AssetLoader.prototype.load = function (list) {
    var self = this;
    var entries = (list || []).map(normalize);
    self.total = entries.length;
    self.done = 0;
    self.failed = [];
    self.results = [];
    self.sequence = 0;
    if (!entries.length) {
      self.onProgress(0, 0, '', '', 0);
      return Promise.resolve(self.summary());
    }

    var groups = {};
    var seen = {};
    entries.forEach(function (e) {
      if (!groups[e.group]) groups[e.group] = [];
      groups[e.group].push(e);
    });
    var names = Object.keys(groups).sort(function (a, b) {
      var ra = GROUP_ORDER.indexOf(a), rb = GROUP_ORDER.indexOf(b);
      if (ra < 0) ra = 99;
      if (rb < 0) rb = 99;
      return ra - rb;
    });

    self.onProgress(0, self.total, names[0] || '', '', 0);
    var chain = Promise.resolve();
    names.forEach(function (name) {
      chain = chain.then(function () {
        if (seen[name]) return;
        seen[name] = true;
        self.onGroup(name, groups[name].length, groups[name][0].url);
        return Promise.all(groups[name].map(function (entry) { return self._loadOne(entry); }));
      });
    });
    return chain.then(function () { return self.summary(); });
  };

  AssetLoader.prototype.summary = function () {
    return {
      done: this.done,
      total: this.total,
      failed: this.failed.slice(),
      images: this.images,
      audio: this.audio,
      results: this.results.slice()
    };
  };

  window.AssetLoader = AssetLoader;
})();
