// Exercise an ordinary HLS decoder with provider-issued public guest rights.
// No downloaded file, no exported session/cookie, no proxy or key extraction.
// A direct request without extra credentials is tested first; if refused,
// the second attempt uses only the fresh guest session issued to this client.
import { NiconicoClient, pickBestAudio, domandRequestHeaders } from '@kongyo2/niconicojs';
import { spawnSync } from 'node:child_process';
let stage='watch';
const print=x=>console.log(JSON.stringify(x));
function decode(url,cookies){
 const args=['-nostdin','-hide_banner','-loglevel','error','-rw_timeout','10000000','-protocol_whitelist','https,tls,tcp,crypto'];
 if(cookies)args.push('-cookies',cookies);
 args.push('-i',url,'-map','0:a:0','-vn','-sn','-dn','-t','5','-c:a','pcm_s16le','-progress','pipe:1','-nostats','-f','null','-');
 const r=spawnSync('ffmpeg',args,{encoding:'utf8',timeout:35000,maxBuffer:1024*1024,stdio:['ignore','pipe','pipe']});
 const times=[...(r.stdout||'').matchAll(/^out_time_us=(\d+)$/gm)].map(m=>Number(m[1]));
 const seconds=Math.max(0,...times)/1e6;
 return {exitCode:r.status,secondsDecoded:seconds,success:r.status===0&&seconds>=4.5,timedOut:r.error?.code==='ETIMEDOUT'};
}
try{
 const nico=new NiconicoClient({timeoutMs:12000,maxRetries:0});
 const watch=await nico.watch.getGuestWatchData('sm9');
 const domand=watch.data?.media?.domand, audio=domand&&pickBestAudio(domand);
 if(!audio||!domand.accessRightKey)throw Error('guest unavailable');
 stage='grant';
 const grant=await nico.streaming.createHlsAccessRights({videoId:watch.data.video.id,accessRightKey:domand.accessRightKey,actionTrackId:watch.actionTrackId,audioStreamId:audio.id,anonymous:true});
 const url=new URL(grant.contentUrl);
 if(url.protocol!=='https:'||url.hostname!=='delivery.domand.nicovideo.jp'||url.username||url.password)throw Error('unexpected origin');
 const issued=new Headers(domandRequestHeaders(grant));
 stage='native HLS decode without extra credentials';
 const direct=decode(url.href,'');print({stage,...direct});
 if(direct.success){print({stage:'result',directPlayback:true,guestPlayback:true});}
 else{
  stage='native HLS decode with provider guest cookie';
  // Scope provider-issued guest cookies to the issuing delivery domain only.
  const values=(issued.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>/^domand_bid=[^\r\n;]+$/.test(x));
  if(!values.length)throw Error('guest cookie unavailable');
  const result=decode(url.href,values.map(v=>v+'; path=/; domain='+url.hostname+'; secure').join('\n'));
  print({stage,...result});
  print({stage:'result',directPlayback:false,guestPlayback:result.success});
  if(!result.success)process.exitCode=1;
 }
}catch(e){print({stage,errorType:e?.name||'Error'});process.exitCode=1}
