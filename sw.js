// Standalone São Paulo game. Only the public, release-pinned shell belongs here.
// Never intercept account requests, private save data or other Pages projects.
'use strict';
const files={
  "index.html": "107905e82e48a5b97b481d7658ada0a5641f1ca713979a33794e5778ea78dbb8",
  "voices-pt-24.bin": "4072ce30fdd49c476c5f110adfa09f3d0f70ecb90d5b83bf375e65521a8bfe84",
  "voices-en-24.bin": "2b68b95825d82d4644ac16ccb4c88b1f2d783bcc174d199fd7954caddd93e000",
  "voices-zh-24.bin": "233a517efc2b556487b96cd43727b086cd3716ecaeab1904ce0a4d42c8bcd967",
  "manifest.webmanifest": "c87450b1402d3ecfa7cd1f1a7937630da7e9a08727f12db03d543a3a1ff0bcc7",
  "icon-192.png": "973a4d9787633106f2ef7d3be685caf347b5aef9fbdb8fdc7acccc7134496134",
  "icon-512.png": "7f6e697430f8d18a06b8707ba8ab97a72de6a7719138fdc5f7ade93bff471481",
  "maskable-512.png": "3d58d9b5837675e4a7215d0964ca13ba1c64400bf5d5b74a08faef60041b2a64",
  "apple-touch-icon.png": "f5abefe0b83e57c440808fae4db5aeb529252b68f9adacf7427e62a84bdcc178"
};
const prefix='marcos-offline:'+self.registration.scope+':';
const bucket=prefix+'149a4d4fd0493b792f6d';
const root=new URL(self.registration.scope);
const key=name=>new URL(name,root).href;
const keys=Object.keys(files);
function gamePath(request){
 if(request.method!=='GET'||request.headers.has('range'))return;
 const url=new URL(request.url);
 if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return;
 const name=url.pathname.slice(root.pathname.length)||'index.html';
 return Object.hasOwn(files,name)?name:undefined
}
// Voice packs are cached separately. The main shell shares one HTML response. Keep just one
// copy for /, /index.html and previously shared links with version parameters.
async function download(cache,name){
 const url=key(name),hash=files[name];
 for(let attempt=0;attempt<2;attempt++){
  const source=attempt?url+'?build='+hash.slice(0,14):name==='index.html'?root.href:url;
  const r=await fetch(source,{cache:attempt?'reload':'default',credentials:'omit',redirect:'error'});
  if(r.status!==200)throw Error('Unavailable '+name);
  const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer()));
  if(Array.from(sum,n=>n.toString(16).padStart(2,'0')).join('')===hash){
   await cache.put(url,r);return
  }
 }
 throw Error('Mixed release '+name)
}
let preparing;
async function prepare(){
 const cache=await caches.open(bucket);
 const urls=new Set((await cache.keys()).map(r=>r.url));
 const missing=keys.filter(n=>!urls.has(key(n)));
 if(missing.length)await Promise.all(missing.map(n=>download(cache,n)));
 return cache
}
function fill(){
 return preparing||(preparing=prepare().finally(()=>{preparing=null}))
}
self.addEventListener('install',event=>{
 // Do not activate or retire a working version if the download is interrupted.
 event.waitUntil(fill().then(()=>self.skipWaiting()))
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==bucket)await caches.delete(name)
})()));
self.addEventListener('message',event=>{
 if(event.data!=='check-offline'||!event.ports[0])return;
 const answer=ready=>event.ports[0].postMessage({ready,game:files['index.html']});
 event.waitUntil(fill().then(()=>answer(true),()=>answer(false)))
});
self.addEventListener('fetch',event=>{
 const name=gamePath(event.request);
 if(!name)return;
 event.respondWith((async()=>{
  const url=key(name);
  try{
   const cache=await caches.open(bucket);
   const cached=await cache.match(url,{ignoreVary:true});
   if(cached)return cached;
   const repaired=await fill(),recovered=await repaired.match(url,{ignoreVary:true});
   if(recovered)return recovered
  }catch{}
  return fetch(event.request)
 })())
});
