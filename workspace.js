// Navigation is independent from the embedded player lifecycle.
Object.assign(ICONS,{home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',down:'<path d="m5 9 7 7 7-7"/>',up:'<path d="m5 15 7-7 7 7"/>',save:'<path d="M4 3h13l4 4v14H3V3zM7 3v7h10V3M7 21v-7h10v7"/>',edit:'<path d="m4 16 12-12 4 4L8 20H4zM13 7l4 4"/>',share:'<circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 11 8-4m-8 6 8 4"/>',copy:'<rect x="7" y="7" width="14" height="14" rx="2"/><path d="M17 7V3H3v14h4"/>'});
const panels=[$('#searchDialog'),$('#cloudDialog'),$('#infoDialog')];let activePanel=null,expanded=false,panelTrail=[];
function selectPanel(d){if(d&&activePanel&&activePanel!==d)panelTrail=panelTrail.filter(x=>x!==activePanel).concat(activePanel);activePanel=d;for(const p of panels)p.classList.toggle('workspace-active',p===d);document.body.classList.toggle('workspace-open',!!d)}
function showWorkspace(d){expanded=false;document.body.classList.remove('expanded-player');if(!d.open)d.show();selectPanel(d);syncMini()}
function expandMusic(){expanded=true;document.body.classList.add('expanded-player');syncMini()}
window.expandMusic=expandMusic;
function minimizeMusic(){expanded=false;document.body.classList.remove('expanded-player');syncMini()}
function goHome(){minimizeMusic();panelTrail=[];selectPanel(null);Promise.resolve().then(()=>window.refreshMusicHome?.()).catch(reportHomeError)}
for(const d of panels){d.classList.add('workspace-panel');d.addEventListener('close',()=>{if(!d.open&&activePanel===d){const prior=panelTrail.pop();activePanel=null;selectPanel(prior?.open?prior:null)}})}
$('#pipBtn').onclick=()=>{if(!state.pid){toast('先に曲を選択してください');return}$('#pipHelp').showModal()};$('#pipShow').onclick=()=>{$('#pipHelp').close();if(showPiPPlayer())toast('動画内の全画面ボタンから小窓再生を開始してください')};
$('#brandHome').onclick=goHome;$('#homeBtn').onclick=goHome;$('#minimizeBtn').onclick=minimizeMusic;$('#miniExpand').onclick=$('#miniUp').onclick=expandMusic;$('#miniPrev').onclick=prev;$('#miniNext').onclick=()=>next();$('#miniPlay').onclick=toggle;$('#miniQueue').onclick=()=>{$('[data-tab=queue]').click();showWorkspace($('#infoDialog'))};
for(const [id,name] of Object.entries({homeBtn:'home',minimizeBtn:'down',miniPrev:'prev',miniPlay:'play',miniNext:'next',miniQueue:'queue',miniUp:'up',cloudSave:'save'}))musicIcon($('#'+id),name);
function syncMini(){const t=state.queue[state.index];$('#miniTitle').textContent=t?.title||'曲を選択してください';const a=$('#miniArt');a.hidden=!t?.thumb;if(t?.thumb&&a.getAttribute('src')!==t.thumb)a.src=t.thumb;$('#miniProgress').style.width=(state.dur?Math.min(100,state.cur/state.dur*100):0)+'%';musicIcon($('#miniPlay'),state.status===2?'pause':'play')}
window.addEventListener('music-track',()=>{syncMini();});syncMini();
const LABELS={homeBtn:'ホーム',searchToggle:'検索',libraryBtn:'ライブラリ',cloudBtn:'みんなのリスト',profileBtn:'プロフィール',settingsBtn:'設定',minimizeBtn:'最小化',heartBtn:'お気に入り',addCurrent:'リストに追加',lyricsOpen:'歌詞・説明',queueOpen:'再生キュー',modeBtn:'動画切替',pipBtn:'小窓再生',nowLink:'ニコニコで視聴',shuffleBtn:'シャッフル',prevBtn:'前へ',playBtn:'再生・停止',nextBtn:'次へ',repeatBtn:'リピート',miniPrev:'前へ',miniPlay:'再生・停止',miniNext:'次へ',miniQueue:'キュー',miniUp:'拡大',cloudSave:'保存'};
for(const [id,label] of Object.entries(LABELS)){const b=$('#'+id);b.dataset.label=label;if(!b.title)b.title=label;}
function labelIcon(b,name,label){b.classList.add('icon-btn','labeled-action');b.dataset.label=label;b.title=label;b.setAttribute('aria-label',label);musicIcon(b,name);return b}
const metaCache=new Map(),metaPending=new Map();let metaTimer=null;const unavailableMeta=new Map();
function normalizeMeta(d){return {id:d.contentId,title:d.title,thumb:safeThumb(d.thumbnailUrl),len:Number(d.lengthSeconds)||0,tags:d.tags||'',creatorId:d.userId||null,channelId:d.channelId||null,startTime:d.startTime||''}}
function getMusicMetadata(ids){return Promise.all([...new Set(ids)].filter(validId).map(id=>{if(metaCache.has(id))return Promise.resolve([id,metaCache.get(id)]);if((unavailableMeta.get(id)||0)>Date.now())return Promise.resolve([id,null]);return new Promise(resolve=>{if(!metaPending.has(id))metaPending.set(id,[]);metaPending.get(id).push(resolve);if(!metaTimer)metaTimer=setTimeout(flushMeta,45)})})).then(a=>Object.fromEntries(a.filter(x=>x[1])))}
async function flushMeta(){metaTimer=null;const batch=[...metaPending.keys()].slice(0,12);if(!batch.length)return;const callbacks=batch.map(id=>[id,metaPending.get(id)]);batch.forEach(id=>metaPending.delete(id));if(metaPending.size)metaTimer=setTimeout(flushMeta,180);let map={};try{const r=await fetch(DEFAULT_PROXY+'/metadata?ids='+encodeURIComponent(batch.join(',')),typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(18000)}:{});if(r.ok){const j=await r.json();for(const d of j.items||[]){if(validId(d.contentId)&&d.title){const m=normalizeMeta(d);metaCache.set(m.id,m);map[m.id]=m}}}}catch{}for(const [id,list] of callbacks){if(!map[id])unavailableMeta.set(id,Date.now()+60000);for(const resolve of list)resolve([id,map[id]||null])}}
window.getMusicMetadata=getMusicMetadata;
function updateTrackMetadata(t){if(!t)return;for(const x of $$('[data-track-id]')){if(x.dataset.trackId!==t.id)continue;const title=x.querySelector('.t');if(title)title.textContent=t.title;const sub=x.querySelector('.s');if(sub&&!sub.dataset.keep)sub.textContent=[t.id,t.len?fmt(t.len):''].filter(Boolean).join(' ・ ');if(t.thumb){let im=x.querySelector('img');if(!im){im=elem('img');im.alt='';const old=x.querySelector('.thumb');if(old)old.replaceWith(im);else x.prepend(im)}if(im.getAttribute('src')!==t.thumb)im.src=t.thumb}}}
window.updateTrackMetadata=updateTrackMetadata;
function hydrateTrackRow(li,t){if(t.title!==t.id&&t.thumb)return;getMusicMetadata([t.id]).then(map=>{const m=map[t.id];if(!m)return;Object.assign(t,m);for(const p of Object.values(playlists))for(const x of p.items)if(x.id===t.id)Object.assign(x,m);for(const x of state.results)if(x.id===t.id)Object.assign(x,m);savePL();updateTrackMetadata(m);if(state.queue[state.index]?.id===m.id){Object.assign(state.queue[state.index],m);$('#nowTitle').textContent=m.title;if(m.thumb){$('#artwork').src=m.thumb;$('#artwork').hidden=false}syncMini()}})}
window.hydrateTrackRow=hydrateTrackRow;
function homeShelf(title,items,play,empty='まだありません'){const root=$('#homeSections'),section=elem('section','home-shelf');section.append(elem('h2','',title));if(!items.length){section.append(elem('p','note',empty));root.append(section);return}const strip=elem('div','home-strip');for(const [i,t] of items.entries()){const b=button('',()=>play(t,i));b.className='home-card';const tile=elem('div','home-cover');if(t.thumb){const img=elem('img');img.src=t.thumb;img.alt='';tile.append(img)}else if(t.coverNode)tile.append(t.coverNode);else tile.textContent='♫';b.append(tile,elem('div','home-title',t.title||t.name),elem('div','note',t.subtitle||''));strip.append(b);if(t.id&&validId(t.id)&&(!t.thumb||t.title===t.id))getMusicMetadata([t.id]).then(m=>{if(!m[t.id]||!b.isConnected)return;Object.assign(t,m[t.id]);b.querySelector('.home-title').textContent=t.title;if(t.thumb){const im=elem('img');im.src=t.thumb;im.alt='';tile.replaceChildren(im)}})}section.append(strip);root.append(section)}
let homeSeq=0;const sessionRecent=[],sessionLists=[];
window.addEventListener('kikikiku-play',e=>{const t=e.detail?.track;if(t){sessionRecent.unshift({...t});if(sessionRecent.length>40)sessionRecent.pop();const s=e.detail;if(s.playlistId||s.localName){const key=s.playlistId||s.localName;const i=sessionLists.findIndex(x=>x.key===key);if(i>=0)sessionLists.splice(i,1);sessionLists.unshift({key,id:s.playlistId,localName:s.localName});if(sessionLists.length>15)sessionLists.pop()}}});
async function renderMusicHome(profile=null,openList=()=>{}){
 const seq=++homeSeq,root=$('#homeSections');root.replaceChildren();
 const recent=profile?.historyEnabled?[...sessionRecent,...(profile.sections?.recent||[])]:sessionRecent;
 const seen=new Set(),recentUnique=recent.filter(t=>!seen.has(t.id)&&seen.add(t.id)).slice(0,15);
 const play=(items,i)=>{playTracks(items,i);expandMusic()};
 homeShelf('最近聴いた曲',recentUnique,(_,i)=>play(recentUnique,i),'まだ再生履歴がありません。曲を再生するとここに表示されます。');
 const lists=(profile?.sections?.recentPlaylists||[]).filter(x=>x.id).map(x=>({...x,title:x.name,subtitle:x.count+'曲'}));for(const x of sessionLists){if(x.localName){const pair=Object.entries(playlists).find(([,p])=>p.name===x.localName);if(pair&&!lists.some(y=>y.id===pair[0]))lists.push({id:pair[0],title:x.localName,subtitle:pair[1].items.length+'曲',coverNode:coverTile(pair[1].cover,pair[1].items),local:true})}}homeShelf('最近聴いたプレイリスト',lists,x=>openList(x.id,x.local),'プレイリストを再生するとここに表示されます。');
 const own=(profile?.sections?.own||[]).filter(x=>x.id).map(x=>({...x,title:x.name,subtitle:(x.count??0)+'曲',coverNode:coverTile('',[{id:x.id}])}));
 for(const [id,p] of Object.entries(playlists))own.push({id,title:p.name,subtitle:p.items.length+'曲',coverNode:coverTile(p.cover,p.items),local:true});
 if(own.length)homeShelf('自分のプレイリスト',own,x=>openList(x.id,x.local));
 const loading=elem('p','note home-loading','おすすめ・新着曲を読み込み中…');root.append(loading);
 const get=async params=>{
  async function request(url){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(timer)}}
  try{const j=await request(DEFAULT_PROXY+'/recommendations?'+new URLSearchParams(params));if(!Array.isArray(j.items))throw Error('response');if(j.items.length||params.kind==='creator')return {items:j.items.map(normalizeMeta).filter(t=>validId(t.id)&&!seen.has(t.id)),ok:true}}catch{}
  if(params.kind==='creator')return {items:[],ok:false};
  try{const q=new URLSearchParams({q:params.tag||'VOCALOID',targets:'tags',fields:'contentId,title,thumbnailUrl,lengthSeconds',_sort:params.kind==='popular'?'-viewCounter':'-startTime',_limit:'20'});const j=await request(DEFAULT_PROXY+'/search?'+q);if(j.meta?.status!==200||!Array.isArray(j.data))throw Error('search');return {items:j.data.map(normalizeMeta).filter(t=>validId(t.id)&&!seen.has(t.id)),ok:true}}catch{return {items:[],ok:false}}
 };
 const showDiscovery=async(kind,title)=>{const r=await get({kind});if(seq===homeSeq)homeShelf(title,r.items,(_,i)=>play(r.items,i),r.ok?'該当曲がありません':'取得できませんでした。更新ボタンで再試行してください。')};
 const discovery=Promise.all([showDiscovery('latest','最新のボカロ投稿'),showDiscovery('popular','人気のボカロ曲')]);
 const seed=await getMusicMetadata(recentUnique.slice(0,12).map(t=>t.id));if(seq!==homeSeq)return;
 const creators={},tags={};for(const t of recent){const m=seed[t.id];if(!m)continue;if(m.creatorId)creators[m.creatorId]=(creators[m.creatorId]||0)+1;for(const tag of String(m.tags).split(/\s+/).filter(x=>x&&!['音楽','VOCALOID','VOCALOIDオリジナル曲','ボカロ','歌ってみた','初音ミク'].includes(x)))tags[tag]=(tags[tag]||0)+1}
 const creator=Object.keys(creators).sort((a,b)=>creators[b]-creators[a])[0],tag=Object.keys(tags).sort((a,b)=>tags[b]-tags[a])[0];
 const [byCreator,similar]=await Promise.all([creator?get({kind:'creator',user:creator}):{items:[],ok:true},tag?get({kind:'similar',tag}):{items:[],ok:true}]);if(seq!==homeSeq)return;
 homeShelf('よく聴く投稿者の他の曲',byCreator.items,(_,i)=>play(byCreator.items,i),creator?'取得できる曲がありません':'曲を聴くとおすすめが表示されます');
 homeShelf(tag?'似た傾向の曲 · '+tag:'似た傾向の曲',similar.items,(_,i)=>play(similar.items,i),tag?'取得できる曲がありません':'曲を聴くとおすすめが表示されます');
 await discovery;loading.remove();
}
function reportHomeError(e){console.warn('Home:',e);const root=$('#homeSections');if(root&&!root.querySelector('.home-error'))root.append(elem('p','note home-error','ホームの読み込みに失敗しました。更新ボタンで再試行してください。'))}
window.refreshMusicHome=()=>renderMusicHome();
$('#homeRefresh').onclick=()=>Promise.resolve().then(()=>window.refreshMusicHome()).catch(reportHomeError);
