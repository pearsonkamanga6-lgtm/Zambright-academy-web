const CACHE_NAME = 'zambright-pwa-v48';
const HOME_URL = new URL('./', self.registration.scope);
const APP_URL = new URL('./app.html', self.registration.scope);
const APP_SHELL = [
  HOME_URL.href,
  APP_URL.href,
  './manifest.webmanifest',
  './practice.css',
  './pwa.css',
  './site-config.js',
  './traffic.js',
  './public.js',
  './practice.js',
  './pwa.js',
  './teacher-inline-gen.js',
  './teacher-local-resources.js',
  './teacher-curriculum.js',
  './assets/zambright-logo.png',
  './assets/zambright-app-icon-192.svg',
  './assets/zambright-app-icon-512.svg'
];

self.addEventListener('install', function(event){
  event.waitUntil(
    caches.open(CACHE_NAME)
      // An unavailable asset must not prevent a broken worker from being replaced.
      .then(function(cache){
        return Promise.allSettled(APP_SHELL.map(function(path){ return cache.add(new Request(path, {cache:'reload'})); }));
      })
      .catch(function(){ /* Browsing still works without offline storage. */ })
      .then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event){
  event.waitUntil(
    caches.keys()
      .then(function(keys){
        return Promise.all(keys
          .filter(function(key){ return key.startsWith('zambright-pwa-') && key !== CACHE_NAME; })
          .map(function(key){ return caches.delete(key); }));
      })
      .catch(function(){ /* Cache cleanup should not block activation. */ })
      .then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(event){
  var request = event.request;
  if(request.method !== 'GET') return;

  var url = new URL(request.url);
  if(url.origin !== self.location.origin) return;

  if(request.mode === 'navigate'){
    // Let the browser navigate to other pages, downloads and redirects normally.
    if(url.pathname === HOME_URL.pathname || /^\/(?:app|cbc|teacher-studio)(?:\.html)?$/i.test(url.pathname)){
      event.respondWith(networkFirstDocument(event));
    }
    return;
  }

  var isCode = ['script','style'].indexOf(request.destination) !== -1 || /\.(?:css|js)$/i.test(url.pathname);
  if(isCode){
    event.respondWith(networkFirstAsset(request));
    return;
  }

  var isAsset = ['image','font'].indexOf(request.destination) !== -1 ||
    /\.(?:png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(url.pathname);
  if(!isAsset) return;

  event.respondWith(cacheFirstAsset(request));
});

async function networkFirstAsset(request){
  try {
    var response = await fetch(request, {cache:'no-cache'});
    if(response && response.ok){
      var copy = response.clone();
      caches.open(CACHE_NAME).then(function(cache){ return cache.put(request, copy); })
        .catch(function(){ /* Asset caching is optional. */ });
    }
    return response;
  } catch (err) {
    var cached = await caches.match(request, {cacheName:CACHE_NAME, ignoreSearch:true});
    if(cached) return cached;
    throw err;
  }
}

async function networkFirstDocument(event){
  // Keep the requested URL and redirect mode. Fetching /index.html here follows
  // Cloudflare's redirect to / and makes the result invalid for navigation.
  let response;
  try {
    response = await fetch(event.request, {cache:'reload'});
  } catch (error) {
    const isAppNav = /^\/app(?:\.html)?$/i.test(new URL(event.request.url).pathname);
    if(isAppNav){
      const cachedApp = await caches.match(APP_URL.href, {cacheName: CACHE_NAME});
      if(cachedApp && !cachedApp.redirected) return cachedApp;
    }
    const cached = await caches.match(HOME_URL.href, {cacheName: CACHE_NAME});
    if(cached && !cached.redirected) return cached;
    throw error;
  }

  // Only the public homepage or app shell can refresh the offline fallback.
  var isAppPage = /^\/app(?:\.html)?$/i.test(new URL(event.request.url).pathname);
  if((event.request.url === HOME_URL.href || isAppPage) && response.ok && !response.redirected &&
     (response.headers.get('Content-Type') || '').includes('text/html')){
    const cacheKey = isAppPage ? APP_URL.href : HOME_URL.href;
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE_NAME)
      .then(function(cache){ return cache.put(cacheKey, copy); })
      .catch(function(){ /* Storage failures must not interrupt the response. */ }));
  }
  return response;
}

function cacheFirstAsset(request){
  return caches.match(request, {cacheName:CACHE_NAME, ignoreSearch:true})
    .catch(function(){ return undefined; })
    .then(function(cached){
      if(cached) return cached;
      return fetch(request).then(function(response){
        if(response && response.ok){
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function(cache){ return cache.put(request, copy); })
            .catch(function(){ /* Asset caching is optional. */ });
        }
        return response;
      });
    });
}
