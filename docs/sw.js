'use strict';
// Cache only this project's static application. No ledger, exports or user files.
const base = self.registration.scope;
const family = 'lpl-shell-' + new URL(base).pathname + ':';
const version = family + '563633bf7fbd13f9db4b';
const files = ["club.js", "club-table.js", "core.js", "hand-text.js", "hands.js", "i18n.js", "index.html", "notes.js", "odds.js", "ui.css", "ui.js", "usage.js", "pwa.js", "vault.js", "venues.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "install.png"].map(path=>new URL(path,base).href);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(version);
    await cache.addAll(files.map(url=>new Request(url,{cache:'reload',credentials:'omit'})));
  })())
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const others=(await caches.keys()).filter(k=>k.startsWith(family)&&k!==version);
    await Promise.all(others.map(k=>caches.delete(k)));
    await self.clients.claim();
  })())
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  url.search=''; url.hash='';
  const key=url.href===base?new URL('index.html',base).href:url.href;
  if(!files.includes(key))return;
  event.respondWith((async()=>{
    const cache=await caches.open(version);
    const hit=await cache.match(key);
    if(hit)return hit;
    const response=await fetch(key,{cache:'reload',credentials:'omit'});
    if(response.ok)await cache.put(key,response.clone());
    return response
  })())
});
