var C="tukum-v49";
self.addEventListener("install",function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(["./","index.html","map.html","manifest.webmanifest","icon-192.png","icon-512.png"].map(function(u){return new Request(u,{cache:"reload"})}))}).then(function(){return self.skipWaiting()}))});
self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x!==C}).map(function(x){return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener("fetch",function(e){
  if(e.request.method!=="GET")return;if(new URL(e.request.url).pathname.indexOf("/education/")===0)return;
  if(e.request.mode==="navigate"){e.respondWith(fetch(e.request,{cache:"no-store"}).then(function(r){if(r&&r.ok){var k=r.clone();caches.open(C).then(function(c){c.put(e.request,k)})}return r}).catch(function(){return caches.match(e.request,{ignoreSearch:true}).then(function(h){return h||caches.match("index.html")})}));return}
  e.respondWith(caches.open(C).then(function(c){return c.match(e.request,{ignoreSearch:true}).then(function(hit){
    var net=fetch(e.request).then(function(r){if(r&&(r.ok||r.type==="opaque"))c.put(e.request,r.clone());return r}).catch(function(){return hit});
    return hit||net})}))});
