const C='sbarc-mep-v107',FILES=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-180.png','icon-512-mask.png','install.html','zone3.webp','archivo.woff2','lg-kharafi.png','lg-co.png','lg-gcd.png','lg-sterling.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.startsWith('sbarc-mep-')).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.hostname==='api.github.com'||u.pathname.endsWith('data.json')||u.pathname.endsWith('passports.json')||u.pathname.endsWith('brief.json')||u.pathname.endsWith('mgmt.json'))return;
 e.respondWith(fetch(e.request,u.origin===location.origin&&!u.pathname.includes('/photos/')?{cache:'no-cache'}:{}).then(r=>{if(r.ok&&u.origin===location.origin){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))))});
