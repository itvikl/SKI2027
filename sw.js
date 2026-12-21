const C='ski2027-v2';
const SHELL=['./','./index.html','./manifest.webmanifest','img/hero.jpg','data/trails.json','data/routes.json','data/poi.json','img/shabbat.jpg','img/d7.jpg','img/d8.jpg','img/d9.jpg','img/d10.jpg','img/d11.jpg','img/d12.jpg','img/d13.jpg','img/d14.jpg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('.mp4'))return; // weather API and videos go to network
 e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request)));
});
