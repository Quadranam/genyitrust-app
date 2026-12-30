/* GenyiTrust | Unified PWA + OneSignal push service worker.
   OneSignal's worker MUST be imported at the very top, synchronously.
   Local shell is network-first; cross-origin traffic (Apps Script,
   googleusercontent, OneSignal) is NEVER intercepted or cached. */
importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');

var VERSION = 'genyitrust-shell-v8';
var SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './maskable-192.png',
  './maskable-512.png',
  './apple-touch-icon.png'
];
var SCOPE = new URL('./', self.location.href).href;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      return Promise.all(SHELL.map(function (path) {
        return cache.add(new Request(path, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== VERSION) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.href.indexOf(SCOPE) !== 0) return;
  if (url.pathname.slice(-6) === '/sw.js') return;

  var isNav = (req.mode === 'navigate');
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(VERSION).then(function (cache) {
          cache.put(isNav ? './index.html' : req, copy).catch(function () {});
        }).catch(function () {});
      }
      return res;
    }).catch(function () {
      return caches.match(isNav ? './index.html' : req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (isNav) {
          return caches.match('./').then(function (root) {
            if (root) return root;
            return new Response('Offline and no cached shell is available.', {
              status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            });
          });
        }
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});

self.addEventListener('message', function (event) {
  var d = event.data || {};
  if (d.cmd === 'skipWaiting') { self.skipWaiting(); return; }
  if (d.cmd === 'getVersion') {
    try {
      if (event.ports && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
      else if (event.source) event.source.postMessage({ sfmisSwVersion: VERSION });
    } catch (e) {}
  }
});
