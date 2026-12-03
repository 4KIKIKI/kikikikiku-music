'use strict';
const $=id=>document.getElementById(id);
const songs=['Blue Morning','Quiet Afternoon','Moonlit Room'].map((title,i)=>({title,src:'track-'+(i+1)+'.wav',art:'cover-'+(i+1)+'.svg',duration:24}));
const audio=$('audio'),log=$('log');let index=0,generation=0,lines=[];
const media=navigator.mediaSession;
function stamp(){return new Date().toLocaleTimeString('ja-JP',{hour12:false})}
function record(s){lines.push(stamp()+' | '+(index+1)+' | '+(Number(audio.currentTime)||0).toFixed(1)+'s | '+document.visibilityState+' | '+s);if(lines.length>160)lines.shift();log.value=lines.join('\n');log.scrollTop=log.scrollHeight}
function status(s){$('status').textContent=s}
function hint(){try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){record('audioSession: '+e.name)}}
function mediaState(s){try{if(media)media.playbackState=s}catch{}}
function position(){try{if(media&&Number.isFinite(audio.duration)&&audio.duration>0)media.setPositionState({duration:audio.duration,position:Math.min(audio.duration,Math.max(0,audio.currentTime)),playbackRate:audio.playbackRate})}catch{}}
function render(){const s=songs[index];$('title').textContent=s.title;$('number').textContent=String(index+1).padStart(2,'0')+' / 03';$('cover').src=s.art;document.title=s.title+' | KikikiKu Audio Lab';for(const [i,b] of [...$('queue').querySelectorAll('button')].entries())b.setAttribute('aria-current',String(i===index));try{if(media&&window.MediaMetadata)media.metadata=new MediaMetadata({title:s.title,artist:'KikikiKu · Original Test Tone',album:'Audio Lab',artwork:[{src:new URL(s.art,location.href).href,sizes:'512x512',type:'image/svg+xml'},{src:new URL('../icon-v18-512.png',location.href).href,sizes:'512x512',type:'image/png'}]})}catch(e){record('metadata: '+e.name)}}
function updateButton(){const playing=!audio.paused&&!audio.ended;$('play').setAttribute('aria-label',playing?'一時停止':'再生');$('play').innerHTML=playing?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4 13 8-13 8z"/></svg>';mediaState(playing?'playing':'paused')}
async function start(){const g=generation;hint();try{await audio.play()}catch(e){if(g!==generation)return;record('play rejected: '+e.name);status('自動再生できませんでした。再生ボタンを押してください。');updateButton()}}
function select(i,reason='manual'){if(i<0||i>=songs.length)return;generation++;index=i;audio.src=songs[i].src;render();record('select: '+reason);status('読み込み中…');start()}
function forward(auto=false){if(index+1<songs.length)select(index+1,auto?'ended → next':'next');else if($('loop').checked)select(0,auto?'ended → repeat':'repeat');else if(auto){status('3曲の再生が終了しました');mediaState('paused');updateButton();record('queue complete')}else select(0,'next')}
function previous(){if(index>0)select(index-1,'previous');else{audio.currentTime=0;start()}}
function toggle(){if(audio.paused||audio.ended){if(audio.ended)audio.currentTime=0;start()}else audio.pause()}
for(const [i,s] of songs.entries()){const li=document.createElement('li'),b=document.createElement('button'),im=document.createElement('img'),t=document.createElement('span'),d=document.createElement('small');b.type='button';im.src=s.art;im.alt='';t.textContent=(i+1)+'. '+s.title;d.textContent='0:24';b.append(im,t,d);b.onclick=()=>select(i,'queue');li.append(b);$('queue').append(li)}
$('prev').onclick=previous;$('next').onclick=()=>forward(false);$('play').onclick=toggle;
audio.addEventListener('play',()=>{record('play');updateButton()});
audio.addEventListener('playing',()=>{record('playing');status('再生中');updateButton();position()});
audio.addEventListener('pause',()=>{record('pause');if(!audio.ended)status('一時停止中');updateButton()});
audio.addEventListener('ended',()=>{record('ended');forward(true)});
for(const e of ['loadedmetadata','waiting','stalled','seeking','seeked','suspend'])audio.addEventListener(e,()=>{record(e);if(e==='loadedmetadata'||e==='seeked')position()});
audio.addEventListener('error',()=>{record('media error '+(audio.error?.code||'?'));status('音源を読み込めません。ネットワークを確認してください。');updateButton()});
audio.addEventListener('timeupdate',position);
document.addEventListener('visibilitychange',()=>record('visibilitychange; paused='+audio.paused));
window.addEventListener('pagehide',()=>record('pagehide; paused='+audio.paused));
window.addEventListener('pageshow',()=>record('pageshow; paused='+audio.paused));
if(media){for(const [action,fn] of Object.entries({play:()=>{record('media action play');start()},pause:()=>{record('media action pause');audio.pause()},nexttrack:()=>{record('media action next');forward(false)},previoustrack:()=>{record('media action previous');previous()},seekto:d=>{if(Number.isFinite(d.seekTime)&&Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,Math.max(0,d.seekTime))}}))try{media.setActionHandler(action,fn)}catch{}}
$('capabilities').textContent='Media Session: '+(media?'対応':'非対応')+' ／ Audio Session: '+(navigator.audioSession?'対応':'非対応');
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(log.value);$('copyStatus').textContent='コピーしました'}catch{log.focus();log.select();$('copyStatus').textContent='選択したログをコピーしてください'}};
hint();render();updateButton();record('ready');