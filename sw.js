// Static shell only: no Supabase requests, private inventory or QR check data cached.
const CACHE='apc66-v6-static-push-1';const ASSETS=['./','./index.html','./inventaires.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const url=new URL(e.request.url);if(url.origin!==self.location.origin||!ASSETS.some(p=>new URL(p,self.registration.scope).pathname===url.pathname))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))});

// APC66 V6 — Affichage des notifications push, y compris si l'application est fermée.
self.addEventListener('push',event=>{
 let data={};
 try{data=event.data?event.data.json():{}}catch{data={}}
 const title=String(data.title||'APC66 · Alerte matériel');
 const body=String(data.body||'Un contrôle VPSP non conforme a été signalé.');
 const options={
  body,
  tag:String(data.tag||'apc-materiel'),
  icon:'./icon-192.png',
  badge:'./icon-192.png',
  data:{url:'./'},
  requireInteraction:false
 };
 event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL('./',self.registration.scope).href;
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const windowClient of windows){
   if(new URL(windowClient.url).origin===self.location.origin){
    await windowClient.navigate(target);
    return windowClient.focus();
   }
  }
  return self.clients.openWindow(target);
 })());
});
