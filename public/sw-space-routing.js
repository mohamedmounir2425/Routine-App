/* Classic Service Worker extension for per-space Multi-PWA HTML shell routing. */
(function () {
  var SPACE_SHELLS = {
    worship: '/shells/worship.html',
    health: '/shells/health.html',
    work: '/shells/work.html',
    home: '/shells/home.html',
    plans: '/shells/plans.html',
    today: '/shells/today.html',
  };

  self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.mode !== 'navigate' || request.method !== 'GET') return;

    var url;
    try {
      url = new URL(request.url);
    } catch (_) {
      return;
    }

    if (url.origin !== self.location.origin) return;
    if (url.pathname.indexOf('/shells/') === 0) return;

    var segments = url.pathname.split('/');
    var first = (segments[1] || '').toLowerCase();
    var shellPath = SPACE_SHELLS[first];
    if (!shellPath) return;

    event.respondWith(
      fetch(request).catch(function () {
        return caches
          .match(shellPath, { ignoreSearch: true })
          .then(function (cached) {
            return cached || caches.match('/index.html', { ignoreSearch: true });
          });
      })
    );
  });
})();
