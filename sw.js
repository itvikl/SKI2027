// VERSION is stamped on every deploy (see deploy.sh) so each release installs a fresh service worker.
const VERSION='dev';
const C='ski2027-'+VERSION;
const SHELL=['./','./index.html','./manifest.webmanifest','img/hero.jpg','data/trails.json','data/routes.json','data/poi.json','img/shabbat.jpg','img/d7.jpg','img/d8.jpg','img/d9.jpg','img/d10.jpg','img/d11.jpg','img/d12.jpg','img/d13.jpg','img/d14.jpg'];
self.addEventListener('install',e=>{
 e.waitUntil(caches.open(C).then(c=>Promise.all(SHELL.map(u=>fetch(u,{cache:'reload'}).then(r=>r.ok&&c.put(u,r)).catch(()=>{})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
 // drop every cache from older versions, then take control of open pages
 e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('.mp4'))return; // videos and weather API go straight to network
 // network-first, always revalidating with the server (never the browser's HTTP cache); cache only as offline fallback
 e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.match(e.request)));
});
