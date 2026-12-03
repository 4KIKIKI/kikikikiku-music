// One public video, provider-issued guest access only.
// Never persist media, credentials, signed URLs or encryption keys.
// This is a connectivity test, not a proxy, downloader, or playback endpoint.
import { NiconicoClient, pickBestAudio, domandRequestHeaders } from '@kongyo2/niconicojs';
const id='sm9', site='https://4kikiki.github.io';
let stage='guest watch';
function print(o){console.log(JSON.stringify(o))}
function providerUrl(value,base){
 const u=new URL(value,base);
 if(u.protocol!=='https:'||!u.hostname.endsWith('.nicovideo.jp')||u.username||u.password)throw new Error('unexpected provider host');
 return u;
}
async function readPlaylist(url,headers){
 const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});
 const result={status:r.status,cors:r.headers.get('access-control-allow-origin')||null,credentials:r.headers.get('access-control-allow-credentials')||null};
 if(!r.ok){await r.body?.cancel();return {...result,body:''}}
 const type=r.headers.get('content-type')||'';
 if(!/mpegurl|text\/plain|application\/octet-stream/i.test(type)){await r.body?.cancel();return {...result,body:''}}
 const body=await r.text();return {...result,body:body.length<1000000&&body.startsWith('#EXTM3U')?body:''};
}
function safeResult(r){return {status:r.status,cors:r.cors,credentials:r.credentials,isHls:!!r.body}}
try{
 const client=new NiconicoClient({timeoutMs:12000,maxRetries:0});
 const watch=await client.watch.getGuestWatchData(id);
 const domand=watch.data?.media?.domand;
 const audio=domand&&pickBestAudio(domand);
 print({stage,publicAudioAvailable:!!audio});
 if(!audio||!domand.accessRightKey){process.exitCode=2;throw new Error('guest audio unavailable')}
 stage='guest access grant';
 const hls=await client.streaming.createHlsAccessRights({videoId:watch.data.video.id,accessRightKey:domand.accessRightKey,actionTrackId:watch.actionTrackId,audioStreamId:audio.id,anonymous:true});
 const url=providerUrl(hls.contentUrl);
 const issued=new Headers(domandRequestHeaders(hls));
 print({stage,issued:true,providerRequiresCookie:issued.has('cookie')});
 stage='authorized HLS playlist';
 const authorized=await readPlaylist(url,issued);
 print({stage,...safeResult(authorized)});
 if(!authorized.body)throw new Error('authorized playlist unavailable');
 stage='direct cross-site playlist';
 const direct=await readPlaylist(url,{Origin:site});
 print({stage,...safeResult(direct)});
 // No decryption and no audio/segment request. Inspect the playlist structure only.
 let media=authorized.body;
 if(!media.includes('#EXT-X-KEY')&&!media.includes('#EXTINF')){
   const lines=media.split(/\r?\n/);
   const variant=lines.find(l=>l.trim()&&!l.startsWith('#'));
   const alt=media.match(/#EXT-X-MEDIA:[^\r\n]*TYPE=AUDIO[^\r\n]*URI="([^"]+)"/);
   const path=alt?.[1]||variant;
   if(path){
     stage='authorized media playlist';
     const r=await readPlaylist(providerUrl(path,url),issued);
     print({stage,...safeResult(r)});
     media=r.body;
   }
 }
 print({stage:'result',audioPlaylistDetected:media.includes('#EXTINF'),encrypted:media.includes('#EXT-X-KEY'),directPlaylistReadable:!!direct.body,directCorsPermitsOrigin:direct.cors==='*'||direct.cors===site,conclusion:'Playlist access is not proof of Safari playback. No media bytes or key requests were made.'});
}catch(e){
 // Error messages from third-party libraries can include signed URLs. Never print them.
 print({stage,errorType:e?.name||'Error',httpStatus:Number.isInteger(e?.status)?e.status:null});
 process.exitCode=1;
}