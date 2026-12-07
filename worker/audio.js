// Audio-only HLS for <audio> playback (iPhone background playback, auto-advance).
//
// GET /hls/<id>.m3u8          media playlist. Safari plays it natively; segments are
//                             fetched straight from Niconico's CDN (no relay traffic).
// GET /hls/<id>.m3u8?relay=1  same, but segments go through this Worker (for hls.js on
//                             PC browsers, because the CDN only allows nicovideo.jp CORS).
// GET /hls/k/<32 hex>         the 16-byte decryption key of a playlist (stateless).
// GET /hls/s?u=<cdn url>      segment relay, Niconico CDN hosts only.
//
// Uses Niconico's public guest (not logged-in) access only. No account, password or
// cookie of the user is involved. Nothing is stored except a short-lived playlist cache.
const FRONT={'X-Frontend-Id':'6','X-Frontend-Version':'0'};
const UA='Mozilla/5.0 (KikikiKu-Music personal player)';
const VALID=/^(sm|so|nm)\d{1,20}$/;
const CACHE_SECONDS=1800; // signed CDN URLs live ~24h; keep well inside that

function cdnUrl(s,base){
 const u=new URL(s,base);
 if(u.protocol!=='https:'||!/^(delivery|asset)\.domand\.nicovideo\.jp$/.test(u.hostname)||u.username||u.password)throw new Error('host');
 return u;
}
function track(){const c='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';let s='';const r=crypto.getRandomValues(new Uint8Array(10));for(const b of r)s+=c[b%62];return s+'_'+Date.now()}
function hex(buf){return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('')}

// Per-instance memory cache (the edge cache is inactive on workers.dev domains).
const MEM=new Map();
class Unavailable extends Error{constructor(code,status=404){super(code);this.code=code;this.status=status}}

async function resolve(id,self,relay){
 const at=track();
 const w=await fetch(`https://www.nicovideo.jp/api/watch/v3_guest/${id}?_frontendId=6&_frontendVersion=0&actionTrackId=${at}`,{headers:{...FRONT,'User-Agent':UA},redirect:'manual'});
 if(w.status===404)throw new Unavailable('not_found');
 if(!w.ok)throw new Unavailable('watch_'+w.status,502);
 const d=(await w.json()).data||{};
 const dm=d.media?.domand;
 if(!dm?.accessRightKey)throw new Unavailable('no_guest_audio',403); // login, paid, region-locked, or old format
 const audio=(dm.audios||[]).filter(a=>a.isAvailable).sort((a,b)=>(b.qualityLevel||0)-(a.qualityLevel||0))[0];
 if(!audio)throw new Unavailable('no_guest_audio',403);
 const g=await fetch(`https://nvapi.nicovideo.jp/v1/watch/${id}/access-rights/hls?actionTrackId=${at}`,{method:'POST',headers:{...FRONT,'User-Agent':UA,'X-Access-Right-Key':dm.accessRightKey,'X-Request-With':'nicovideo','Content-Type':'application/json'},body:JSON.stringify({outputs:[[audio.id]]})});
 if(!g.ok)throw new Unavailable('grant_'+g.status,502);
 const cookie=(g.headers.get('Set-Cookie')||'').match(/domand_bid=[^;]+/)?.[0]||'';
 const master=cdnUrl((await g.json()).data.contentUrl);
 const get=async u=>{const r=await fetch(u,{headers:{'User-Agent':UA,...(cookie?{Cookie:cookie}:{})},redirect:'manual'});if(!r.ok)throw new Unavailable('cdn_'+r.status,502);return r};
 let text=await (await get(master)).text(), base=master;
 if(!text.includes('#EXTINF')){
  const m=text.match(/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI="([^"]+)"/);
  base=cdnUrl(m?m[1]:text.split('\n').find(l=>l&&!l.startsWith('#')),master);
  text=await (await get(base)).text();
 }
 if(!text.includes('#EXTINF'))throw new Unavailable('bad_playlist',502);
 const keys=new Map();
 for(const m of text.matchAll(/#EXT-X-KEY:[^\n]*URI="([^"]+)"/g)){
  if(keys.has(m[1]))continue;
  const k=await (await get(cdnUrl(m[1],base))).arrayBuffer();
  if(k.byteLength!==16)throw new Unavailable('bad_key',502);
  keys.set(m[1],`${self}/hls/k/${hex(k)}`);
 }
 const seg=u=>{const abs=cdnUrl(u,base).href;return relay?`${self}/hls/s?u=${encodeURIComponent(abs)}`:abs};
 const out=text.split('\n').map(line=>{
  if(line.startsWith('#EXT-X-KEY'))return line.replace(/URI="([^"]+)"/,(_,u)=>`URI="${keys.get(u)}"`);
  if(line.startsWith('#EXT-X-MAP'))return line.replace(/URI="([^"]+)"/,(_,u)=>`URI="${seg(u)}"`);
  if(line&&!line.startsWith('#'))return seg(line);
  return line;
 }).join('\n');
 return {playlist:out,duration:Number(d.video?.duration)||0,title:String(d.video?.title||'')};
}

export async function audioRoute(req,u,cors,ctx){
 const p=u.pathname;
 if(!p.startsWith('/hls/'))return null;
 const h={...cors,'Access-Control-Allow-Origin':cors['Access-Control-Allow-Origin']||'*'};
 delete h['Content-Type'];
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:h});
 if(req.method!=='GET'&&req.method!=='HEAD')return new Response('',{status:405,headers:h});
 let m;
 if((m=p.match(/^\/hls\/k\/([0-9a-f]{32})$/))){
  const b=new Uint8Array(16);for(let i=0;i<16;i++)b[i]=parseInt(m[1].slice(i*2,i*2+2),16);
  return new Response(b,{headers:{...h,'Content-Type':'application/octet-stream','Cache-Control':'public, max-age=86400'}});
 }
 if((m=p.match(/^\/hls\/info\/((?:sm|so|nm)\d{1,20})$/))){
  const at=track();
  try{
   const w=await fetch(`https://www.nicovideo.jp/api/watch/v3_guest/${m[1]}?_frontendId=6&_frontendVersion=0&actionTrackId=${at}`,{headers:{...FRONT,'User-Agent':UA},redirect:'manual'});
   if(!w.ok)return new Response(JSON.stringify({error:'watch_'+w.status}),{status:w.status===404?404:502,headers:{...h,'Content-Type':'application/json; charset=utf-8'}});
   const d=(await w.json()).data||{},v=d.video||{};
   const o={id:m[1],title:String(v.title||''),duration:Number(v.duration)||0,thumb:v.thumbnail?.largeUrl||v.thumbnail?.middleUrl||v.thumbnail?.url||'',description:String(v.description||'').slice(0,20000),uploaderName:String(d.owner?.nickname||d.channel?.name||''),guestAudio:!!d.media?.domand?.accessRightKey};
   return new Response(JSON.stringify(o),{headers:{...h,'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=3600'}});
  }catch{return new Response(JSON.stringify({error:'error'}),{status:502,headers:{...h,'Content-Type':'application/json; charset=utf-8'}})}
 }
 if(p==='/hls/s'){
  let t;try{t=cdnUrl(u.searchParams.get('u')||'')}catch{return new Response('',{status:400,headers:h})}
  const r=await fetch(t,{headers:{'User-Agent':UA,...(req.headers.get('Range')?{Range:req.headers.get('Range')}:{})},redirect:'manual'});
  const o=new Headers(h);for(const k of ['Content-Type','Content-Length','Content-Range','Accept-Ranges'])if(r.headers.get(k))o.set(k,r.headers.get(k));
  o.set('Cache-Control','public, max-age=3600');
  return new Response(r.body,{status:r.status,headers:o});
 }
 if((m=p.match(/^\/hls\/((?:sm|so|nm)\d{1,20})\.m3u8$/))&&VALID.test(m[1])){
  const relay=u.searchParams.get('relay')==='1', self=u.origin;
  const cacheKey=new Request(`${self}/hls/${m[1]}.m3u8${relay?'?relay=1':''}`);
  const cache=globalThis.caches?.default;
  const mk=m[1]+(relay?':r':''),mem=MEM.get(mk);
  if(mem&&mem.until>Date.now())return new Response(mem.body,{headers:{...h,'Content-Type':'application/vnd.apple.mpegurl','Cache-Control':`public, max-age=${Math.floor((mem.until-Date.now())/1000)}`}});
  const hit=cache&&await cache.match(cacheKey);
  if(hit){const r=new Response(hit.body,hit);for(const [k,v] of Object.entries(h))r.headers.set(k,v);return r}
  try{
   const r=await resolve(m[1],self,relay);
   const res=new Response(r.playlist,{headers:{...h,'Content-Type':'application/vnd.apple.mpegurl','Cache-Control':`public, max-age=${CACHE_SECONDS}`,'X-Duration':String(r.duration)}});
   if(MEM.size>200)MEM.clear();
   MEM.set(mk,{body:r.playlist,until:Date.now()+CACHE_SECONDS*1000});
   if(cache)ctx?.waitUntil?.(cache.put(cacheKey,res.clone()).catch(()=>{}));
   return res;
  }catch(e){
   const code=e instanceof Unavailable?e.code:'error';if(!(e instanceof Unavailable))console.log('hls error',e?.name,e?.message?.slice(0,80));
   return new Response(JSON.stringify({error:code}),{status:e instanceof Unavailable?e.status:502,headers:{...h,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
  }
 }
 return new Response('',{status:404,headers:h});
}
