// VERSION is stamped on every deploy (see deploy.sh) so each release installs a fresh service worker.
const VERSION='dev';
const C='ski2027-'+VERSION;
const EXT='ski2027-ext'; // ספריות חיצוניות וטיילים של המפה: נשמרים בין גרסאות, כדי שהמפה תעבוד גם בלי קליטה
const EXT_HOSTS=/(^|\.)(unpkg\.com|gstatic\.com|opentopomap\.org)$/;
const SHELL=['./','./index.html','./me.html','./manifest.webmanifest','img/hero.jpg','img/icon-192.png','js/days.js','js/pack.js','js/wx.js','js/assistant.js','js/router.js','js/gps.js','data/graph.json','data/trails.json','data/routes.json','data/poi.json','img/shabbat.jpg','img/d7.jpg','img/d8.jpg','img/d9.jpg','img/d10.jpg','img/d11.jpg','img/d12.jpg','img/d13.jpg','img/d14.jpg'];
self.addEventListener('install',e=>{
 e.waitUntil(caches.open(C).then(c=>Promise.all(SHELL.map(u=>fetch(u,{cache:'reload'}).then(r=>r.ok&&c.put(u,r)).catch(()=>{})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
 // drop every cache from older versions, then take control of open pages
 e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==EXT).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method==='GET'&&u.origin!==location.origin&&EXT_HOSTS.test(u.hostname)){e.respondWith(ext(e.request,/opentopomap/.test(u.hostname)));return}
 if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('.mp4'))return; // videos and weather API go straight to network
 // network-first, always revalidating with the server (never the browser's HTTP cache); cache only as offline fallback
 e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.match(e.request)));
});

// cache-first for versioned libraries and map tiles. Tiles are requested with CORS so they can be stored without the huge opaque-response quota padding.
async function ext(req,tile){
 const c=await caches.open(EXT),hit=await c.match(req);
 if(hit)return hit;
 try{
  const r=await fetch(tile?new Request(req.url,{mode:'cors',credentials:'omit'}):req);
  if(r.ok){c.put(req,r.clone());if(tile)trim(c,600)}
  return r;
 }catch(err){
  if(tile)return fetch(req); // the tile server does not allow CORS: show it, just do not cache it
  throw err;
 }
}
async function trim(c,max){const k=await c.keys();if(k.length>max)await Promise.all(k.slice(0,k.length-max).map(x=>c.delete(x)))}
