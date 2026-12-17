const CACHE_NAME = 'zambright-pwa-v1';
const APP_SHELL = [
  './index.html',
  './manifest.webmanifest',
  './practice.css',
  './pwa.css',
  './site-config.js',
  './traffic.js',
  './public.js',
  './practice.js',
  './pwa.js',
  './assets/zambright-logo.png',
  './assets/zambright-app-icon-192.svg',
  './assets/zambright-app-icon-512.svg'
];

self.addEventListener('install', function(event){
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache){ return cache.addAll(APP_SHELL); })
      .then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event){
  event.waitUntil(
    caches.keys()
      .then(function(keys){
        return Promise.all(keys
          .filter(function(key){ return key.indexOf('zambright-pwa-') === 0 && key !== CACHE_NAME; })
          .map(function(key){ return caches.delete(key); }));
      })
      .then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(event){
  var request = event.request;
  if(request.method !== 'GET') return;

  var url = new URL(request.url);
  if(url.origin !== self.location.origin) return;

  if(request.mode === 'navigate'){
    event.respondWith(networkFirstDocument());
    return;
  }

  var isAsset = ['script','style','image','font'].indexOf(request.destination) !== -1 ||
    /\.(?:css|js|png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(url.pathname);
  if(!isAsset) return;

  event.respondWith(cacheFirstAsset(request));
});

function networkFirstDocument(){
  return fetch('./index.html')
    .then(function(response){
      if(response && response.ok){
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function(cache){ cache.put('./index.html', copy); });
      }
      return response;
    })
    .catch(function(){
      return caches.match('./index.html');
    });
}

function cacheFirstAsset(request){
  return caches.match(request, {ignoreSearch:true})
    .then(function(cached){
      if(cached) return cached;
      return fetch(request).then(function(response){
        if(response && response.ok){
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function(cache){ cache.put(request, copy); });
        }
        return response;
      });
    });
}
