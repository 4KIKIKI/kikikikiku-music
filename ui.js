// Icon controls, reusable image cropper, and local library helpers.
const ICONS={search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',cassette:'<rect x="2" y="5" width="20" height="14" rx="3"/><circle cx="8" cy="11" r="2"/><circle cx="16" cy="11" r="2"/><path d="M10 11h4M6 19l2-4h8l2 4"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2M17 5a3 3 0 0 1 0 6m5 9v-2a6 6 0 0 0-4-6"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',gear:'<path d="m10 2 4 0 1 3 3 1 3 0 2 4-2 2 0 3 1 3-3 3-3-1-3 1-2 2-4-2 0-3-2-3-3-1v-4l3-1 2-3V3z" transform="translate(1 1) scale(.88)"/><circle cx="12" cy="12" r="3"/>',play:'<path fill="currentColor" d="m8 4 13 8-13 8z"/>',pause:'<path stroke-width="5" d="M8 5v14M16 5v14"/>',prev:'<path fill="currentColor" d="m19 5-11 7 11 7z"/><path d="M5 5v14"/>',next:'<path fill="currentColor" d="m5 5 11 7-11 7z"/><path d="M19 5v14"/>',shuffle:'<path d="M3 5h3c5 0 7 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 4-3 5-6m3-5c1-2 3-3 4-3h3m-4-4 4 4-4 4"/>',repeat:'<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>',repeatOne:'<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3M11 10l2-1v6"/>',heart:'<path d="M12 21 3 12C-3 5 6-1 12 6c6-7 15-1 9 6z"/>',liked:'<path fill="currentColor" d="M12 21 3 12C-3 5 6-1 12 6c6-7 15-1 9 6z"/>',add:'<path d="M3 5h12M3 10h12M3 15h7m8-2v8m-4-4h8"/>',lyrics:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',queue:'<path d="M3 5h18M3 11h18M3 17h11m4-2 4 3-4 3z"/>',video:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',disc:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>',external:'<path d="M13 3h8v8m0-8L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/>',dice:'<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>'};
function musicIcon(el,name){if(!el)return;el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+'</svg>'}
window.musicIcon=musicIcon;
function iconButton(name,label,fn){const b=button('',fn,label);b.className='icon-btn';b.setAttribute('aria-label',label);musicIcon(b,name);return b}
const WORD_A=['たのしい','かなしい','うれしい','てきとーな','まがまがしい','健康的な','眠たい','ふわふわの','気まぐれな','無口な','おしゃれな','へんてこな','やさしい','あやしい','せつない','まぶしい','のんきな','すばらしい','すっぱい','あたたかい','冷たい','ちいさな','大きな','忙しい','平和な','ひそかな'];
const WORD_B=['パーティー','ごはん','就寝','るんるん','体育すわり','月面着陸','散歩','お昼寝','逃避行','深夜放送','朝ごはん','反省会','ひとりごと','宇宙旅行','大冒険','お茶会','休日','寄り道','水曜日','帰り道','発表会','遠足'];
const NAME_B=['ねこ','うさぎ','ペンギン','ハイエナ','カワウソ','たぬき','カピバラ','ひつじ','くらげ','きつね','パンダ','おにぎり','プリン','たまご','桃','餃子','食パン','たこやき','きなこ','コーヒー','ミルク','紅茶','ソーダ','麦茶','マグカップ','まくら','スリッパ','歯ブラシ','しゃもじ','ふとん','くつした','消しゴム'];
function randomName(profile=false){const pick=a=>a[Math.floor(Math.random()*a.length)];return pick(WORD_A)+pick(profile?NAME_B:WORD_B)}
function diceInput(input,profile=false){const b=iconButton('dice','名前をランダム生成',()=>{input.value=randomName(profile);input.dispatchEvent(new Event('input'))});const wrap=elem('div','name-row');input.before(wrap);wrap.append(input,b);return input}
const COVER_COLORS=['#89BDD3','#C8D8E1','#C6D3D0','#F1F2F2','#789CB5','#B7AFC8','#D7BFA8','#A2B6A3'];
function colorFor(items){let s=items.map(t=>t.id).join(',')||'empty-playlist';let h=0;for(let c of s)h=(h*31+c.charCodeAt(0))>>>0;return COVER_COLORS[h%COVER_COLORS.length]}
function coverTile(value,items=[]){const tile=elem('div','cover-tile');if(/^data:image\/jpeg;base64,/.test(value||'')){const i=elem('img');i.src=value;i.alt='';tile.append(i)}else{tile.style.background=/^#[0-9a-f]{6}$/i.test(value||'')?value:colorFor(items);musicIcon(tile,'cassette');if(!value)applyAutoCover(tile,items)}return tile}
async function cropFile(file,circle=true){
 if(!file||!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>12000000)throw Error('画像は12MB以下のJPEG・PNG・WebP・GIFを選択してください');
 const url=URL.createObjectURL(file),im=new Image();im.src=url;
 try{await im.decode();if(!im.naturalWidth||!im.naturalHeight)throw Error('画像を読み込めません');
 return await new Promise(resolve=>{
 const d=elem('dialog','crop-dialog sheet'),head=elem('div','sheet-head'),c=elem('canvas','crop-canvas');c.width=c.height=360;head.append(elem('h3','','画像の切り抜き'),iconButton('external','キャンセル',()=>finish(null)));head.lastChild.textContent='×';
 const zoom=elem('input');zoom.type='range';zoom.min='1';zoom.max='4';zoom.step='.01';zoom.value='1';zoom.setAttribute('aria-label','拡大縮小');
 const row=elem('div','row');row.append(button('キャンセル',()=>finish(null)),button('この範囲を使用',()=>{const out=elem('canvas');out.width=out.height=256;const ctx=out.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,256,256);const q=256/280;ctx.drawImage(im,(180+dx-w/2-40)*q,(180+dy-h/2-40)*q,w*q,h*q);for(const k of [.85,.7,.55,.4,.25]){const v=out.toDataURL('image/jpeg',k);if(v.length<=90000)return finish(v)}finish(null)}));
 d.append(head,elem('p','note','ドラッグで位置を調整・スライダーで拡大縮小'),c,zoom,row);document.body.append(d);
 let dx=0,dy=0,w=0,h=0,drag=null;
 function draw(){const scale=280/Math.min(im.naturalWidth,im.naturalHeight)*Number(zoom.value);w=im.naturalWidth*scale;h=im.naturalHeight*scale;dx=Math.max(-(w-280)/2,Math.min((w-280)/2,dx));dy=Math.max(-(h-280)/2,Math.min((h-280)/2,dy));const x=c.getContext('2d');x.clearRect(0,0,360,360);x.fillStyle='#294B59';x.fillRect(0,0,360,360);x.drawImage(im,180+dx-w/2,180+dy-h/2,w,h);x.fillStyle='rgba(15,30,40,.58)';x.beginPath();x.rect(0,0,360,360);if(circle){x.moveTo(320,180);x.arc(180,180,140,0,Math.PI*2)}else x.rect(40,40,280,280);x.fill('evenodd');x.strokeStyle='#fff';x.lineWidth=1.5;x.beginPath();if(circle)x.arc(180,180,140,0,Math.PI*2);else x.rect(40,40,280,280);x.stroke()}
 function finish(v){d.close();d.remove();resolve(v)}
 c.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,dx,dy};c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(!drag)return;const scale=360/c.getBoundingClientRect().width;dx=drag.dx+(e.clientX-drag.x)*scale;dy=drag.dy+(e.clientY-drag.y)*scale;draw()};c.onpointerup=c.onpointercancel=()=>{drag=null};zoom.oninput=draw;d.addEventListener('cancel',e=>{e.preventDefault();finish(null)});d.showModal();draw();
 });
 }finally{URL.revokeObjectURL(url)}
}
let searchDestination=null;let autoColorSeed=0;
function openMusicSearch(dest=null){searchDestination=dest;const d=$('#searchDialog');if(!d.open)d.showModal();$('#searchTarget').textContent=dest?'追加先：'+dest.name:'';state.view=null;show();refreshSearchActions();$('#searchInput').focus()}
window.refreshSearchActions=function(){if(!$('#searchDialog').open)return;const list=$('#trackList');renderTracks(list,state.results,{play:i=>{playTracks(state.results,i);$('#searchDialog').close()},actions:[['＋','プレイリストに追加',i=>searchDestination?Promise.resolve(searchDestination.add(state.results[i])).catch(e=>toast(e.message)):pick(state.results[i])],['≡','キューに追加',i=>addQ(state.results[i])]],empty:'曲名・アーティスト名・動画URLで検索できます。'});};
$('#searchToggle').onclick=()=>openMusicSearch();$('#searchDialog').addEventListener('close',()=>{if(!$('#searchDialog').open){searchDestination=null;searchSeq++}});
$('#lyricsOpen').onclick=()=>{$('[data-tab=lyrics]').click();$('#infoDialog').showModal()};$('#queueOpen').onclick=()=>{$('[data-tab=queue]').click();$('#infoDialog').showModal()};
$('#addCurrent').onclick=()=>{const t=state.queue[state.index];if(t)pick(t);else toast('曲を選択してください')};
for(const [id,icon] of Object.entries({searchToggle:'search',libraryBtn:'cassette',cloudBtn:'people',profileBtn:'user',settingsBtn:'gear',heartBtn:'heart',addCurrent:'add',lyricsOpen:'lyrics',queueOpen:'queue',modeBtn:'video',nowLink:'external',shuffleBtn:'shuffle',prevBtn:'prev',nextBtn:'next'}))musicIcon($('#'+id),icon);
updatePlay();updateRepeat();updateShuffle();
for(const d of $$('dialog'))d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()});

function applyAutoCover(tile,items,seed=''){
 const t=items.find(x=>x.thumb);if(!t)return;
 const img=new Image();img.crossOrigin='anonymous';img.onload=()=>{
  try{const c=document.createElement('canvas');c.width=c.height=16;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,16,16);const a=ctx.getImageData(0,0,16,16).data;let r=0,g=0,b=0,n=0;for(let i=0;i<a.length;i+=4){const max=Math.max(a[i],a[i+1],a[i+2]),min=Math.min(a[i],a[i+1],a[i+2]);if(a[i+3]<128||max<35||min>230)continue;const w=1+(max-min)/100;r+=a[i]*w;g+=a[i+1]*w;b+=a[i+2]*w;n+=w}if(n){const blend=x=>Math.round(x/n*.63+215*.37);tile.style.background='rgb('+[blend(r),blend(g),blend(b)].join(',')+')'}}catch{}
 };img.src=t.thumb;
}
