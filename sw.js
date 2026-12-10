/* Offline cache for the typing trainer.
   Bump CACHE whenever a file in ASSETS changes, or phones keep the old copy. */
var CACHE = 'typing-trainer-v3';
var ASSETS = [
  './',
  'index.html',
  'style.css',
  'logo.svg',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'logic.js',
  'app.js',
  'lessons.js',
  'course.js',
  'coursecontent.js',
  'coursecontent2.js',
  'coursecontent3.js',
  'coursegen.js',
  'coursestate.js',
  'course-ui.js',
  'appsync.js',
  'merge.js',
  'firebase-config.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // cache: 'reload' skips the browser's HTTP cache, which still holds the
    // previous build for a few minutes after a deploy. addAll would also abort
    // the whole install if one file failed, so each file is stored on its own.
    return Promise.all(ASSETS.map(function (u) {
      return fetch(new Request(u, { cache: 'reload' })).then(function (res) {
        if (res && res.ok) return c.put(u, res);
      }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // Only this app's own files are cached. Firebase and fonts go straight to the network,
  // so a stale cache can never sit between the account sync and the server.
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('index.html', copy); });
        return res;
      }).catch(function () { return caches.match('index.html', { ignoreSearch: true }); })
    );
    return;
  }

  // Stale-while-revalidate: answer from the cache at once, then fetch in the
  // background and store the fresh copy. Without the background fetch an
  // installed app would keep serving an old script until the cache name changed.
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var fresh = fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () { return hit; });
      return hit || fresh;
    })
  );
});
