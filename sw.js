const key='arc-v18';
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./','./app.js','./sightings.js','./cameras.js','./arc.css','./Manrope.ttf','./map.css','./map.js','./192.png','./512.png','./app.webmanifest'])).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.delete('arc-v17').then(()=>self.clients.claim()));
self.onfetch=e=>{if(new URL(e.request.url).origin===location.origin&&e.request.method==='GET')e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))}


