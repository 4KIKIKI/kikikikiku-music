// Optional shared library. Existing local playlists are never uploaded automatically.
(()=>{
'use strict';
const dlg=$('#cloudDialog'),content=$('#cloudContent'),nav=$('#cloudNav'),status=$('#cloudStatus');
let token=null,account=null,pendingKey=null,busy=false,publicQuery='',publicOffset=0,avatar='',likedTracks=[],likedAccount=null;
const GOOGLE_CLIENT_ID="49773681491-gt631hitina0d5fbqt8cmnmqtqbv9l4f.apps.googleusercontent.com";
let googleLoad=null,googleRender=0,historyEnabled=false,restorePromise=null;
const SESSION_KEY='kikikikiku.cloud.session';
function remember(){try{localStorage.setItem(SESSION_KEY,token)}catch{}try{sessionStorage.setItem(SESSION_KEY,token)}catch{}}
function forget(){try{localStorage.removeItem(SESSION_KEY)}catch{}try{sessionStorage.removeItem(SESSION_KEY)}catch{}}
function storedSession(){let saved=null;try{saved=localStorage.getItem(SESSION_KEY)}catch{}if(!saved)try{saved=sessionStorage.getItem(SESSION_KEY)}catch{}return saved}
const visibilityLabel={private:'非公開',public:'公開',unlisted:'限定公開'};
const message=s=>{status.textContent=s||''};
function field(label,type='text',value='',max=200){let box=elem('label');box.style.display='block';box.style.margin='8px 0';box.append(elem('div','note',label));let input=elem(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=value;input.maxLength=max;input.style.width='100%';box.append(input);content.append(box);return input}
function selectField(label,options,current){let box=elem('label');box.style.display='block';box.style.margin='8px 0';box.append(elem('div','note',label));let s=elem('select');s.style.width='100%';for(const [value,name] of options){const o=elem('option','',name);o.value=value;s.append(o)}s.value=current;box.append(s);content.append(box);return s}
function action(label,fn,parent=content){const b=button(label,()=>run(fn));parent.append(b);return b}
function fixedSave(fn){const b=$('#cloudSave');b.hidden=false;b.onclick=()=>run(fn);return b}
function toolAction(icon,label,fn,parent=content){const b=labelIcon(button('',()=>run(fn)),icon,label);parent.append(b);return b}
function setAccount(){
 const badge=$('#profileBtn');musicIcon(badge,'user');if(account&&avatar){const im=elem('img');im.src=avatar;im.alt='';badge.replaceChildren(im)}
 badge.title=account?account.display_name+' のプロフィール':'Googleログイン';$('#settingsLogout').hidden=!account;$('#settingsProfile').textContent=account?'プロフィール編集':'Googleログイン';
 $('#cloudAccount').textContent=account?'ログイン中：'+account.display_name:'未ログイン';
 nav.replaceChildren();
 action('プレイリスト検索',()=>{if(isEditing()&&!confirm('保存していない変更を破棄しますか？'))return;publicQuery='';publicOffset=0;return browse()},nav);
 action('ライブラリ',()=>{if(!isEditing()||confirm('保存していない変更を破棄しますか？'))return library()},nav);
 if(!account)action('Googleログイン',loginForm,nav);
}
function heading(s){$('#cloudHeading').textContent=s;$('#cloudSave').hidden=true;$('#cloudSave').onclick=null;dlg.scrollTop=0;}
function clearAccount(){forget();token=null;account=null;avatar='';likedTracks=[];likedAccount=null;refreshHeart();pendingKey=null;historyEnabled=false;content.replaceChildren();if(state.cloudPlayback){state.queue=[];state.queueSources=[];stop();state.cloudPlayback=false}setAccount()}
async function api(path,method='GET',data,quiet=false){
 const headers={};if(token)headers.Authorization='Bearer '+token;if(data!==undefined)headers['Content-Type']='application/json';
 const requestToken=token;const response=await fetch(DEFAULT_PROXY+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',credentials:'omit'});
 let j;try{j=await response.json()}catch{throw Error('共有サーバーに接続できません')}
 if(!response.ok){if(response.status===401&&token&&token===requestToken&&!path.startsWith('/api/google')&&!quiet){throw Object.assign(Error('ログインの有効期限が切れました。編集中の内容は保持しています。'),{status:401})}throw Object.assign(Error(j.error||'共有機能に接続できません（'+response.status+'）'),{status:response.status})}return j
}
async function run(fn){
 if(busy)return;if(pendingKey){message('ログインキーを保存してから進んでください');return}busy=true;message('');
 try{await fn()}catch(e){message(e.message||'エラーが発生しました')}finally{busy=false}
}
function open(){showWorkspace(dlg);if(isEditing())return;setAccount();return run(async()=>{await restore();setAccount();publicOffset=0;publicQuery='';return browse()})}
function isEditing(){return !$('#cloudSave').hidden}
function close(){if(isEditing()&&!confirm('編集中の内容を閉じますか？ 保存していない変更は失われます。'))return;if(pendingKey&&!confirm('ログインキーを保存しましたか？閉じると再表示できません。'))return;pendingKey=null;dlg.close()}
$('#cloudBtn').onclick=open;$('#cloudClose').onclick=close;dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
async function restore(){
 if(account)return;if(restorePromise)return restorePromise;
 restorePromise=(async()=>{const saved=storedSession();
 if(!saved||!/^[0-9a-f]{64}$/.test(saved))return;
 token=saved;try{account=(await api('/api/me','GET',undefined,true)).user;remember();
 // Renew only on restore; server updates expiration only when close to expiry.
 api('/api/session/renew','POST',undefined,true).catch(()=>{});
 try{const p=await api('/api/profile/me','GET',undefined,true);historyEnabled=!!p.historyEnabled;avatar=p.avatar||''}catch{historyEnabled=false}}
 catch(e){token=null;account=null;if(e.status===401)forget()}

 })();try{await restorePromise}finally{restorePromise=null}
}
function loadGoogle(){
 if(window.google?.accounts?.id)return Promise.resolve();
 if(!googleLoad)googleLoad=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=()=>window.google?.accounts?.id?resolve():reject(Error('Googleログインを読み込めません'));s.onerror=()=>reject(Error('Googleログインを読み込めません'));document.head.append(s)
 }).catch(e=>{googleLoad=null;throw e});
 return googleLoad;
}
async function googleButton(parent,name,linking=false){
 if(navigator.userAgent.includes('KikikiKuNative/')){parent.replaceChildren(elem('p','note','iOS試作版ではGoogleログインは準備中です。再生・検索はログインなしでテストできます。'));return}
 const generation=++googleRender;
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 const hex=a=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('');
 const proof=hex(bytes),nonce=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof)));
 await loadGoogle();if(generation!==googleRender||!parent.isConnected)return;
 google.accounts.id.initialize({client_id:GOOGLE_CLIENT_ID,nonce,ux_mode:'popup',auto_select:false,use_fedcm_for_button:true,callback:r=>{
  if(generation!==googleRender||!parent.isConnected||!dlg.open)return;
  if(linking&&!account)return;
  run(async()=>{
   const data=await api(linking?'/api/google/link':'/api/google','POST',{credential:r.credential,proof,name:name?.value.trim()||''});
   if(!linking){token=data.token;remember()}
   account=data.user;setAccount();
   if(linking){await profileForm();message('Googleアカウントを連携しました')}
   else{await profileForm();window.refreshMusicHome?.();message('Googleログイン成功。プロフィールを確認して保存してください。')}
  })
 }});
 parent.replaceChildren();
 google.accounts.id.renderButton(parent,{theme:'outline',size:'large',text:linking?'continue_with':'signin_with',shape:'rectangular',locale:'ja'});
}
// Discard a stale fragment from the retired experimental redirect flow.
try{sessionStorage.removeItem('kikiki.google.redirect');const old=new URLSearchParams(location.hash.slice(1));if(old.has('id_token')||(old.has('error')&&old.has('state')))history.replaceState(null,'',location.pathname+location.search)}catch{}
async function loginForm(){
 heading('Googleログイン');content.replaceChildren();content.append(elem('h4','','Googleでログイン'),elem('p','note','専用の登録やパスワードは不要です。Googleでログインするとプロフィールが開きます。表示名はいつでも保存・変更できます。Googleの本名・メールアドレスは保存しません。'));
 const name=diceInput(field('公開用ニックネーム（任意・初回のみ）','text','',80),true);name.autocomplete='nickname';
 const host=elem('div','row');content.append(host);host.textContent='Googleログインを読み込み中…';
 const old=elem('details');old.append(elem('summary','','以前のログインキーをお持ちの方'));content.append(old);
 const key=elem('input');key.type='password';key.placeholder='以前のログインキー';key.maxLength=64;key.autocomplete='off';old.append(key);
 action('旧アカウントでログイン',async()=>{const r=await api('/api/login','POST',{key:key.value.trim()});token=r.token;account=r.user;remember();key.value='';setAccount();await profileForm();message('旧アカウントにGoogleを連携できます')},old);
 try{await googleButton(host,name)}catch(e){host.textContent=e.message;action('再試行',loginForm)}
}
const profileLabels={avatar:'プロフィール画像',recent:'最近聴いた曲',top:'過去7日間の再生トップ5',recentPlaylists:'最近聴いたプレイリスト',favorites:'お気に入りのプレイリスト',own:'自分のプレイリスト'};
function profileLink(id){const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('profile',id);return u.href}
function imagePreview(src){const img=elem('img');img.alt='プロフィール画像';img.width=88;img.height=88;img.style.cssText='width:88px;height:88px;object-fit:cover;border-radius:50%;background:#89BDD3;';if(src)img.src=src;else img.hidden=true;return img}
async function convertImage(file){
 if(!file||!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>12000000)throw Error('JPEG・PNG・WebP・GIF（12MB以下）を選択してください');
 const url=URL.createObjectURL(file);
 try{const im=new Image();im.src=url;await im.decode();const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,256,256);const side=Math.min(im.naturalWidth,im.naturalHeight);if(!side)throw Error('画像を読み込めません');x.drawImage(im,(im.naturalWidth-side)/2,(im.naturalHeight-side)/2,side,side,0,0,256,256);
 for(const quality of [.85,.7,.55,.4]){const data=c.toDataURL('image/jpeg',quality);if(data.length<=90000)return data}throw Error('画像を圧縮できませんでした');
 }finally{URL.revokeObjectURL(url)}
}
function uniqueRecent(items){const seen=new Set();return cleanList(items).filter(t=>!seen.has(t.id)&&seen.add(t.id)).slice(0,10)}
function profileTracks(items,top=false){
 if(!items.length){content.append(elem('p','note','まだ再生履歴はありません'));return}
 const list=elem('ul','tracks');content.append(list);
 const clean=cleanList(items);renderTracks(list,clean,{play:i=>{state.shuffle=false;updateShuffle();playTracks(clean,i);expandMusic()},actions:[['≡＋','キューに追加',i=>addQ(clean[i])]],empty:'曲がありません'});
 if(top)Array.from(list.children).forEach((li,i)=>{const text=li.querySelector('.s');if(text){text.textContent+=' ・ '+items[i].plays+'回';text.dataset.keep='1'}});
}
async function profileForm(id=null,editing=false,publicPreview=false){
 if(!id&&!account)return loginForm();
 const p=await api(id?'/api/profile/'+encodeURIComponent(id):'/api/profile/me');
 if(p.isOwner){historyEnabled=p.historyEnabled;account.display_name=p.display_name;avatar=p.avatar||'';setAccount()}
 heading(editing?'プロフィール編集':'プロフィール');
 content.replaceChildren();
 const head=elem('div','profile-heading');const im=imagePreview(publicPreview&&p.isOwner&&!p.privacy.avatar?'':p.avatar);if(im.hidden){const placeholder=elem('div','cover-tile');placeholder.style.borderRadius='50%';musicIcon(placeholder,'user');head.append(placeholder)}else head.append(im);head.append(elem('h3','',p.display_name));content.append(head);
 const copy=toolAction('copy','プロフィールURLをコピー',()=>copyText(profileLink(p.id)),head);copy.classList.remove('labeled-action');copy.classList.add('profile-copy');delete copy.dataset.label;
 if(p.isOwner&&!editing){if(publicPreview)action('自分の表示に戻る',()=>profileForm());else{action('プロフィールを編集',()=>profileForm(null,true));action('プロフィールを確認',()=>profileForm(null,false,true))}}
 if(p.isOwner&&editing){
  action('プロフィールに戻る',()=>profileForm());
  content.append(elem('h4','','プロフィール編集'),elem('p','note','表示名は公開されます。各項目の初期設定は公開です。非公開の個別プレイリストは他人に表示されません。'));
  const name=diceInput(field('表示名','text',p.display_name,80),true);
  let avatar=p.avatar,converting=false;const preview=imagePreview(avatar),file=elem('input');file.type='file';file.accept='image/jpeg,image/png,image/webp,image/gif';
  const imageBox=elem('div','row');imageBox.append(preview,file);content.append(elem('div','note','プロフィール画像を変更'),imageBox);
  file.onchange=async()=>{if(!file.files[0])return;converting=true;try{const cropped=await cropFile(file.files[0],true);if(!cropped)return;avatar=cropped;preview.src=avatar;preview.hidden=false;message('画像を選択しました。プロフィールを保存してください。')}catch(e){message(e.message)}finally{converting=false;file.value=''}};
  content.append(button('画像を削除',()=>{avatar='';preview.hidden=true;preview.removeAttribute('src');message('プロフィールを保存してください')}));
  content.append(elem('h4','','項目別の公開設定'));
  const selectors={};for(const [k,label] of Object.entries(profileLabels))selectors[k]=selectField(label,[['true','公開'],['false','非公開']],String(p.privacy[k]));
  const opt=elem('label','row'),check=elem('input');check.type='checkbox';check.checked=p.historyEnabled;opt.append(check,elem('span','','ログイン中の再生履歴を記録する'));content.append(opt,elem('p','note','公開にした再生履歴・ランキングは他のユーザーも閲覧できます。記録を有効にすると今後聴いた曲を保存します。過去の履歴は取得しません。'));
  fixedSave(async()=>{
   if(converting)throw Error('画像の読み込みが完了していません');
   const r=await api('/api/profile/me','PUT',{name:name.value.trim(),avatar,privacy:Object.fromEntries(Object.entries(selectors).map(([k,s])=>[k,s.value==='true'])),historyEnabled:check.checked});
   account.display_name=r.display_name;historyEnabled=r.historyEnabled;setAccount();await profileForm();message('プロフィールを保存しました')
  });
  action('再生履歴を削除',async()=>{if(!confirm('クラウドに保存した再生履歴をすべて削除しますか？'))return;await api('/api/history','DELETE');await profileForm();message('再生履歴を削除しました')});
 }
 if(!editing)for(const [k,label] of Object.entries(profileLabels)){
  if(k==='avatar'||!Object.hasOwn(p.sections,k)||(publicPreview&&p.isOwner&&(!p.privacy[k]||(['recent','top','recentPlaylists'].includes(k)&&!p.historyEnabled))))continue;
  content.append(elem('hr'),elem('h4','',label));
  const arr=k==='recent'?uniqueRecent(p.sections[k]):p.sections[k];
  if(k==='recent'||k==='top')profileTracks(arr,k==='top');
  else{if(!arr.length)content.append(elem('p','note','まだプレイリストがありません'));for(const x of arr){if(publicPreview&&(x.local||x.visibility&&x.visibility!=='public'))continue;if(x.local){content.append(elem('p','note',x.name+'（端末内・本人のみ）'));continue}const row=elem('div','row');content.append(row);action(x.name,()=>detail(x.id),row);row.append(elem('span','note',(x.count??0)+'曲'))}}
 }
 if(p.isOwner&&!publicPreview&&!editing){
  content.append(elem('hr'),elem('h4','','この端末のプレイリスト（本人のみ）'));
  for(const [id,l] of Object.entries(playlists))action(l.name,()=>localDetail(id));
  action('端末のリストをクラウドに保存',saveForm);
  const old=elem('details');old.append(elem('summary','','以前のログインキーアカウントとの連携'));content.append(old);
  const host=elem('div','row');old.append(host);old.addEventListener('toggle',()=>{if(old.open&&!host.children.length)googleButton(host,null,true).catch(e=>{host.textContent=e.message})});
 }
}
window.addEventListener('kikikiku-play',e=>{
 if(!account||!token||!historyEnabled)return;
 const data=e.detail;if(!data?.track)return;
 api('/api/history','POST',data,true).catch(()=>{});
});
async function copyText(text){try{await navigator.clipboard.writeText(text);message('コピーしました')}catch{prompt('コピーしてください',text)}}
function showKey(key){
 pendingKey=key;content.replaceChildren();content.append(elem('h4','','ログインキーを保存してください'),elem('p','note','このキーはパスワードと同じです。他の人に渡さず、安全な場所に保存してください。次回や別端末でのログインに必要です。再表示・再発行はできません。'));
 const i=field('あなたのログインキー','text',key,64);i.readOnly=true;i.spellcheck=false;i.autocomplete='off';
 content.append(button('キーをコピー',()=>copyText(key)),button('保存した',()=>{pendingKey=null;run(mine)}));
}
async function logout(){
 try{await api('/api/logout','POST')}finally{clearAccount();content.replaceChildren()}
 publicQuery='';publicOffset=0;await browse()
}
function renderSummaries(items){
 if(!items.length){content.append(elem('p','note','プレイリストがありません'));return}
 for(const p of items){
  const row=elem('div','row');row.style.alignItems='center';row.style.flexWrap='wrap';
  const b=action(p.name,()=>detail(p.id),row);toolAction('queueAdd','キューに追加',async()=>{const list=await api('/api/playlists/'+encodeURIComponent(p.id));addQueueTracks(list.items,{playlistId:p.id},true)},row);b.style.maxWidth='100%';b.style.whiteSpace='normal';
  row.append(elem('span','note',p.count+'曲 ・ '+visibilityLabel[p.visibility]));if(p.creatorId)action(p.creator,()=>profileForm(p.creatorId),row);else row.append(elem('span','note',p.creator));content.append(row)
 }
}
async function browse(){
 heading('プレイリスト検索');const data=await api('/api/public?q='+encodeURIComponent(publicQuery)+'&offset='+publicOffset);
 content.replaceChildren();content.append(elem('h4','','プレイリスト検索'));
 const q=field('プレイリスト名・作成者名で検索','search',publicQuery,100);
 const doSearch=()=>{publicQuery=q.value.trim();publicOffset=0;return browse()};q.type='text';q.inputMode='search';q.enterKeyHint='search';const wrap=elem('div','search-field');q.before(wrap);const clear=iconButton('clear','入力をクリア',()=>{q.value='';clear.hidden=true;q.focus()});const submit=iconButton('search','検索',()=>run(doSearch));for(const b of [clear,submit]){b.className='search-field-icon';b.removeAttribute('data-label')}clear.hidden=!q.value;q.addEventListener('input',()=>{clear.hidden=!q.value});wrap.append(q,clear,submit);q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();run(doSearch)}};
 renderSummaries(data.items);const pages=elem('div','row');content.append(pages);if(publicOffset)action('前のページ',()=>{publicOffset-=30;return browse()},pages);if(data.more)action('次のページ',()=>{publicOffset+=30;return browse()},pages)
}
async function mine(){
 const data=await api('/api/mine');content.replaceChildren();content.append(elem('h4','','自分のクラウドプレイリスト'),elem('p','note','クラウドに保存した内容を、同じGoogleアカウントで別端末から利用できます。'));renderSummaries(data.items)
}
function localOptions(){return Object.entries(playlists).map(([id,p])=>[id,p.name+'（'+p.items.length+'曲）'])}
function visibilityField(v='private'){return selectField('公開範囲',[['private','非公開（自分だけ）'],['public','公開（誰でも閲覧）'],['unlisted','限定公開（リンクを知っている人）']],v)}
function payload(p,visibility,description,name){return {name,description,visibility,items:p.items}}
function saveForm(){
 content.replaceChildren();content.append(elem('h4','','端末のプレイリストをクラウドに保存'),elem('p','note','新規保存です。端末内のリストはそのまま残ります。自動同期ではありません。'));
 const options=localOptions();if(!options.length){content.append(elem('p','note','まず曲を追加して端末内のプレイリストを作成してください。'));return}
 const select=selectField('保存するプレイリスト',options,options[0][0]),name=field('クラウドでの名前','text',playlists[select.value].name,200);select.onchange=()=>{name.value=playlists[select.value].name};
 diceInput(name);const desc=field('説明文（任意）','textarea','',1000),vis=visibilityField();
 action('クラウドに保存',async()=>{const p=playlists[select.value];if(!p)throw Error('端末のリストが見つかりません');if(vis.value!=='private'&&!confirm('選択した公開範囲でクラウドに保存しますか？'))return;const r=await api('/api/playlists','POST',payload(p,vis.value,desc.value,name.value));if(p.cover)await api('/api/covers/'+r.id,'PUT',{cover:p.cover});await detail(r.id);message('クラウドに保存しました')})
}
async function detail(id,editing=false){
 heading(editing?'プレイリスト管理':'プレイリスト');const p=await api('/api/playlists/'+encodeURIComponent(id)),items=cleanList(p.items);const cover=(await api('/api/covers/'+id)).cover;
 content.replaceChildren();const titleRow=elem('div','library-row');titleRow.append(coverTile(cover,items),elem('h3','',p.name));content.append(titleRow,elem('p','note',p.creator+' ・ '+visibilityLabel[p.visibility]+' ・ '+items.length+'曲'));
 if(p.creatorId)action('作成者のプロフィール',()=>profileForm(p.creatorId));
 if(p.description)content.append(elem('p','',p.description));
 const row=elem('div','row');content.append(row);
 function play(i,shuffle=false){if(!items[i])return;state.shuffle=shuffle;updateShuffle();playTracks(items,i,true,{playlistId:p.id});expandMusic()}
 toolAction('play','すべて再生',()=>play(0),row).disabled=!items.length;
 toolAction('shuffle','シャッフル再生',()=>play(Math.floor(Math.random()*items.length),true),row).disabled=!items.length;
 toolAction('queueAdd','キューに追加',()=>addQueueTracks(items,{playlistId:p.id},true),row).disabled=!items.length;
 if(account&&(p.visibility==='public'||p.isOwner)){const f=await api('/api/favorites/'+p.id);let favorite=f.favorite;const fav=toolAction(favorite?'liked':'heart',favorite?'お気に入り解除':'お気に入り登録',async()=>{const r=await api('/api/favorites/'+p.id,favorite?'DELETE':'PUT');favorite=r.favorite;labelIcon(fav,favorite?'liked':'heart',favorite?'お気に入り解除':'お気に入り登録');message(favorite?'お気に入りに登録しました':'お気に入りから削除しました')},row)}
 if(p.visibility!=='private')toolAction('share','共有リンクをコピー',()=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('playlist',p.id);return copyText(u.href)},row);
 toolAction('copy','端末にコピー',()=>{if(p.visibility==='private'&&!confirm('この端末のブラウザにコピーします。ログアウト後も端末内に残ります。続けますか？'))return;const id='pl'+crypto.randomUUID();playlists[id]={name:p.name,items:items.map(t=>({...t})),cover};savePL();message('端末にコピーしました')},row);
 const list=elem('ul','tracks');if(!editing){content.append(list);renderTracks(list,items,{play:i=>play(i),actions:[['≡＋','キューに追加',i=>addQueueTracks([items[i]],{playlistId:p.id},true)]],empty:'曲がありません'})}
 if(!p.isOwner)return;
 if(!editing){
  toolAction('copy','曲を選択してコピー',()=>selectTracks(items,()=>detail(id),p.visibility==='private'),row);
  toolAction('edit','プレイリスト管理',()=>detail(id,true),row);
  toolAction('add','曲を検索して追加',()=>startAdd({id,name:p.name,cloud:true}),row);
  return;
 }
 row.hidden=true;action('プレイリストに戻る',()=>{if(confirm('保存していない変更を破棄して戻りますか？'))return detail(id)});
 content.append(elem('hr'),elem('h4','','編集・公開設定'));
 const name=diceInput(field('プレイリスト名','text',p.name,200)),desc=field('説明文','textarea',p.description,1000),vis=visibilityField(p.visibility);
 const editCover=coverControl(cover,items);
 content.append(elem('h4','','曲の順番（追加順が初期値）'));
 const order=elem('ul','tracks');content.append(order);const draft=items.slice();orderEditor(order,draft);
 fixedSave(async()=>{
  if(!name.value.trim())throw Error('名前を入力してください');
  if(vis.value!==p.visibility&&vis.value!=='private'&&!confirm('公開範囲を変更しますか？'))return;
  const c=editCover();await api('/api/playlists/'+id,'PUT',{name:name.value.trim(),description:desc.value,visibility:vis.value,items:draft});await api('/api/covers/'+id,'PUT',{cover:c});await detail(id);message('変更を保存しました')
 });
 action('クラウドから削除',async()=>{if(!confirm('このプレイリストを削除しますか？'))return;await api('/api/playlists/'+id,'DELETE');await library();message('削除しました')})
}
function coverControl(initial,items){
 let c=initial;const row=elem('div','library-row'),tile=coverTile(c,items),file=elem('input');file.type='file';file.accept='image/jpeg,image/png,image/webp,image/gif';file.setAttribute('aria-label','サムネイル画像を選択');
 row.append(tile,file);content.append(elem('div','note','プレイリストのサムネイル'),row);
 // Replace within the row so successive changes also update the preview.
 function refresh(){row.firstElementChild.replaceWith(coverTile(c,items))}
 file.onchange=async()=>{try{const v=await cropFile(file.files[0],false);if(v){c=v;refresh()}}catch(e){message(e.message)}finally{file.value=''}};
 action('自動カラーに戻す',()=>{c='';refresh()});
 return ()=>c;
}
function orderEditor(list,draft){
 let drag=null;
 function move(from,to){if(from===to||from<0||to<0||from>=draft.length||to>=draft.length)return;const [item]=draft.splice(from,1);draft.splice(to,0,item);draw()}
 function clearDrag(){if(!drag)return;cancelAnimationFrame(drag.raf);list.classList.remove('sorting');for(const row of list.children)row.classList.remove('drag-source','drag-before','drag-after');drag=null}
 function target(y){if(!drag)return;const rows=[...list.children];let to=rows.length-1;for(let i=0;i<rows.length;i++){const r=rows[i].getBoundingClientRect();if(y<r.top+r.height/2){to=i>drag.from?i-1:i;break}}drag.to=Math.max(0,Math.min(rows.length-1,to));rows.forEach((row,i)=>{row.classList.toggle('drag-before',i===drag.to&&drag.to<drag.from);row.classList.toggle('drag-after',i===drag.to&&drag.to>drag.from)})}
 function tick(){if(!drag)return;const r=dlg.getBoundingClientRect(),y=drag.y;let speed=0;if(y<r.top+65)speed=-Math.min(15,(r.top+65-y)/4);else if(y>r.bottom-65)speed=Math.min(15,(y-r.bottom+65)/4);if(speed){dlg.scrollTop+=speed;target(y)}drag.raf=requestAnimationFrame(tick)}
 function draw(){renderTracks(list,draft,{actions:[['×','削除',i=>{draft.splice(i,1);draw()}]]});[...list.children].forEach((row,i)=>{if(!draft[i])return;const grip=iconButton('grip',draft[i].title+' の順番を変更',()=>{});grip.classList.add('drag-handle');grip.removeAttribute('data-label');grip.title='ドラッグで並べ替え（キーボードは上下矢印）';row.prepend(grip);
 grip.onpointerdown=e=>{if(drag||e.button!==0)return;e.preventDefault();grip.setPointerCapture(e.pointerId);drag={from:i,to:i,y:e.clientY,id:e.pointerId,raf:0};list.classList.add('sorting');row.classList.add('drag-source');drag.raf=requestAnimationFrame(tick)};
 grip.onpointermove=e=>{if(drag?.id!==e.pointerId)return;drag.y=e.clientY;target(e.clientY)};
 grip.onpointerup=e=>{if(drag?.id!==e.pointerId)return;const {from,to}=drag;clearDrag();move(from,to)};
 grip.onpointercancel=grip.onlostpointercapture=()=>clearDrag();
 grip.onkeydown=e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const j=i+(e.key==='ArrowUp'?-1:1);if(j<0||j>=draft.length)return;move(i,j);list.children[j]?.querySelector('.drag-handle')?.focus()}
 })}
 draw();
}
const addLocks=new Set();
async function addTo(dest,t){
 const lock=dest.id;if(addLocks.has(lock))throw Error('追加処理中です');addLocks.add(lock);
 try{if(dest.cloud){
  const r=await api('/api/playlist-add/'+dest.id,'POST',{track:t});if(!r.added)return toast('すでに追加されています');
 }else{const p=playlists[dest.id];if(!p)throw Error('プレイリストがありません');if(p.items.some(x=>x.id===t.id))return toast('すでに追加されています');p.items.push({...t});savePL()}
 toast('プレイリストに追加しました');
 }finally{addLocks.delete(lock)}
}
function startAdd(dest){openMusicSearch({...dest,add:t=>addTo(dest,t)})}
async function createList(initial=null){
 const initialItems=Array.isArray(initial)?initial:initial?[initial]:[];
 heading('新規プレイリスト');content.replaceChildren();
 const name=diceInput(field('プレイリスト名','text','',200));name.placeholder='名前を入力、またはサイコロ';
 const vis=account?visibilityField():null;
 if(initialItems.length)content.append(elem('p','note',initialItems.length+'曲をコピーします'));
 action('作成して曲を探す',()=>finish(true));
 action('作成する（曲は後で追加）',()=>finish(false));
 async function finish(find){
  if(!name.value.trim())throw Error('名前を入力してください');
  const n=name.value.trim();let dest;
  if(account){if(vis.value!=='private'&&!confirm('公開範囲を確認してください'))return;const p=await api('/api/playlists','POST',{name:n,description:'',visibility:vis.value,items:initialItems});dest={id:p.id,name:n,cloud:true}}
  else{const id='pl'+crypto.randomUUID();playlists[id]={name:n,items:initialItems.map(t=>({...t})),cover:''};savePL();dest={id,name:n,cloud:false}}
  if(find)startAdd(dest);else if(dest.cloud)await detail(dest.id);else await localDetail(dest.id);
 }
}
async function selectTracks(items,back,privateSource=false){
 heading('曲を選択してコピー');content.replaceChildren();
 const selected=new Set(),bar=elem('div','row selection-bar'),count=elem('span','note','0曲選択中'),list=elem('ul','tracks');content.append(bar,list);
 const all=action('すべて選択',()=>{items.forEach((_,i)=>selected.add(i));draw()},bar);
 action('選択解除',()=>{selected.clear();draw()},bar);bar.append(count);
 const copy=action('選択した曲をコピー',()=>chooseCopy(items.filter((_,i)=>selected.has(i)),back,privateSource),bar);action('戻る',back,bar);
 function draw(){renderTracks(list,items,{play:i=>{selected.has(i)?selected.delete(i):selected.add(i);draw()}});[...list.children].forEach((li,i)=>{if(!items[i])return;const cb=elem('input');cb.type='checkbox';cb.checked=selected.has(i);cb.setAttribute('aria-label',items[i].title+'を選択');cb.onchange=()=>{cb.checked?selected.add(i):selected.delete(i);count.textContent=selected.size+'曲選択中';copy.disabled=!selected.size};li.prepend(cb)});count.textContent=selected.size+'曲選択中';copy.disabled=!selected.size}
 draw();
}
async function chooseCopy(items,back,privateSource){
 if(!items.length)return;heading('コピー先を選択');content.replaceChildren();content.append(elem('p','note',items.length+'曲をコピー（元のリストは変更しません）'));
 action('＋ 新しいプレイリストを作成',()=>createList(items));action('元のプレイリストに戻る',back);
 for(const [id,p] of Object.entries(playlists))action(p.name+'（端末内）',async()=>{if(privateSource&&!confirm('この端末にコピーしますか？'))return;const seen=new Set(p.items.map(t=>t.id)),added=items.filter(t=>!seen.has(t.id)&&seen.add(t.id));if(p.items.length+added.length>200)throw Error('1リストにつき200曲まで');p.items.push(...added.map(t=>({...t})));savePL();await localDetail(id);message(added.length+'曲追加しました')});
 if(account)for(const p of (await api('/api/mine')).items)action(p.name+'（'+visibilityLabel[p.visibility]+'）',async()=>{if(privateSource&&p.visibility!=='private'&&!confirm('非公開のリストから公開範囲の異なるリストにコピーしますか？'))return;const r=await api('/api/playlist-bulk/'+p.id,'POST',{items});await detail(p.id);message(r.added+'曲追加しました（重複は除外）')});
}
async function localDetail(id,editing=false){
 const p=playlists[id];if(!p)return library();
 heading(editing?'プレイリスト管理':'プレイリスト');content.replaceChildren();
 const title=elem('div','library-row');title.append(coverTile(p.cover,p.items),elem('h3','',p.name));content.append(title,elem('p','note','端末内 ・ '+p.items.length+'曲'));
 if(!editing){
  const row=elem('div','row');content.append(row);
  toolAction('play','すべて再生',()=>{state.shuffle=false;updateShuffle();playTracks(p.items,0,false,{localName:p.name});expandMusic()},row).disabled=!p.items.length;
  toolAction('queueAdd','キューに追加',()=>addQueueTracks(p.items,{localName:p.name}),row).disabled=!p.items.length;
  toolAction('copy','曲を選択してコピー',()=>selectTracks(p.items,()=>localDetail(id),true),row);toolAction('add','曲を追加',()=>startAdd({id,name:p.name,cloud:false}),row);toolAction('edit','プレイリスト管理',()=>localDetail(id,true),row);
  const ul=elem('ul','tracks');content.append(ul);renderTracks(ul,p.items,{play:i=>{playTracks(p.items,i,false,{localName:p.name});expandMusic()},actions:[['≡＋','キューに追加',i=>addQueueTracks([p.items[i]],{localName:p.name})]]});
  return;
 }
 const name=diceInput(field('プレイリスト名','text',p.name,200)),getCover=coverControl(p.cover,p.items),draft=p.items.slice(),ul=elem('ul','tracks');content.append(ul);orderEditor(ul,draft);
 fixedSave(()=>{if(!name.value.trim())throw Error('名前を入力してください');p.name=name.value.trim();p.items=draft;p.cover=getCover();savePL();return localDetail(id)});
 action('削除',()=>{if(confirm('このプレイリストを削除しますか？')){delete playlists[id];savePL();return library()}});
}
async function library(tab='menu'){
 heading('ライブラリ');content.replaceChildren();
 const options=[['likes','お気に入りの曲','heart'],['own','自分のプレイリスト','cassette'],['favorites','お気に入りのプレイリスト','liked']];
 const tabs=elem('div','library-tabs');content.append(tabs);
 for(const [key,label,icon] of options){
  const btn=button('',()=>run(()=>library(key)));btn.className='library-tab';btn.setAttribute('aria-pressed',String(tab===key));const mark=elem('span','library-tab-icon');musicIcon(mark,icon);btn.append(mark,elem('span','',label));tabs.append(btn);
 }
 if(tab==='menu'){content.append(elem('p','note','表示する項目を選択してください。'));return}
 const selected=options.find(x=>x[0]===tab);content.append(elem('h4','',selected[1]));
 if(tab==='likes'){
  if(account)await loadLikes();else likedTracks=cleanList(LS.get('likedTracks',[]));
  const liked=elem('ul','tracks');content.append(liked);
  renderTracks(liked,likedTracks,{play:i=>{playTracks(likedTracks,i,!!account);expandMusic()},actions:[['×','お気に入り解除',i=>run(async()=>{await toggleLike(likedTracks[i],false);await library('likes')})]],empty:'お気に入りの曲はまだありません。'});return;
 }
 if(tab==='own'){
  action('＋ 新規プレイリスト',()=>createList());
  let count=0;if(account){const mine=await api('/api/mine');for(const p of mine.items){await summaryTile(p);count++}}
  for(const [id,p] of Object.entries(playlists)){const row=elem('div','library-row');row.append(coverTile(p.cover,p.items));action(p.name+'（端末内・'+p.items.length+'曲）',()=>localDetail(id),row);toolAction('queueAdd','キューに追加',()=>addQueueTracks(p.items,{localName:p.name}),row);content.append(row);count++}
  if(!count)content.append(elem('p','note','プレイリストはまだありません。'));
  if(account&&Object.keys(playlists).length)action('端末のリストをクラウドに保存',saveForm);
  return;
 }
 if(!account){action('Googleログイン',loginForm);return}
 const p=await api('/api/profile/me'),items=p.sections.favorites||[];
 if(!items.length)content.append(elem('p','note','お気に入りのプレイリストはまだありません。'));
 for(const x of items)await summaryTile(x);
}
async function summaryTile(p){
 const row=elem('div','library-row');let cover='',items=[{id:p.id}];try{cover=(await api('/api/covers/'+p.id)).cover;if(!cover)items=(await api('/api/playlists/'+p.id)).items||items}catch{}
 row.append(coverTile(cover,items));action(p.name,()=>detail(p.id),row);toolAction('queueAdd','キューに追加',async()=>{const list=await api('/api/playlists/'+encodeURIComponent(p.id));addQueueTracks(list.items,{playlistId:p.id},true)},row);row.append(elem('span','note',(p.count??0)+'曲'));content.append(row);
}
async function loadLikes(quiet=false){
 if(!account){likedTracks=cleanList(LS.get('likedTracks',[]));likedAccount=null;refreshHeart();return}
 if(likedAccount!==account.id){const result=await api('/api/likes','GET',undefined,quiet);likedTracks=cleanList(result.items);likedAccount=account.id}refreshHeart();
}
function refreshHeart(){
 const t=state.queue[state.index],b=$('#heartBtn'),on=!!t&&likedTracks.some(x=>x.id===t.id);musicIcon(b,on?'liked':'heart');b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));b.title=on?'お気に入りから解除':'お気に入りに追加';b.disabled=!t;
}
async function toggleLike(t,desired){
 if(!t)return;
 if(account){await loadLikes();const r=await api('/api/likes/'+t.id,desired?'PUT':'DELETE',desired?{track:t}:undefined);likedTracks=likedTracks.filter(x=>x.id!==t.id);if(r.liked)likedTracks.unshift(t)}
 else{likedTracks=cleanList(LS.get('likedTracks',[])).filter(x=>x.id!==t.id);if(desired)likedTracks.unshift(t);LS.set('likedTracks',likedTracks)}
 refreshHeart();toast(desired?'お気に入りに追加しました':'お気に入りから解除しました');
}
$('#heartBtn').onclick=async()=>{try{await loadLikes();const t=state.queue[state.index];if(t)await toggleLike(t,!likedTracks.some(x=>x.id===t.id))}catch(e){toast(e.message)}};
window.addEventListener('music-track',()=>queueMicrotask(()=>{refreshHeart();loadLikes(true).catch(()=>{})}));
$('#libraryBtn').onclick=()=>{showWorkspace(dlg);if(isEditing())return;run(async()=>{await restore();setAccount();await library()})};
// Every add action opens the same local/cloud chooser.
pick=async function(t){
 const d=$('#plDialog'),box=$('#plChoices');box.replaceChildren();d.showModal();
 function add(dest){box.append(button(dest.name,async()=>{try{await addTo(dest,t);d.close()}catch(e){toast(e.message)}}))}
 for(const [id,p] of Object.entries(playlists))add({id,name:p.name+'（端末内）',cloud:false});
 if(account)try{for(const p of (await api('/api/mine')).items)add({id:p.id,name:p.name,cloud:true})}catch(e){box.append(elem('p','note',e.message))}
 box.append(button('＋ 新規プレイリスト',()=>{d.close();if($('#searchDialog').open)$('#searchDialog').close();showWorkspace(dlg);run(()=>createList(t))}));
};

const link=new URL(location.href).searchParams.get('playlist'),profileId=new URL(location.href).searchParams.get('profile');
$('#profileBtn').onclick=()=>{showWorkspace(dlg);if(isEditing())return;setAccount();run(async()=>{await restore();setAccount();await profileForm()})};
$('#settingsProfile').onclick=()=>{if(isEditing()&&!confirm('保存していない変更を破棄しますか？'))return;$('#settings').close();showWorkspace(dlg);run(async()=>{await restore();setAccount();await profileForm(null,!!account)})};
$('#settingsLogout').onclick=()=>{if(!account||!confirm('ログアウトしますか？'))return;if(isEditing()&&!confirm('保存していない変更を破棄しますか？'))return;$('#settings').close();showWorkspace(dlg);run(logout)};
// The controller and renderer have deliberately distinct names in classic browser scripts.
let homeRequest=0;
window.refreshMusicHome=async()=>{
 const request=++homeRequest,current=account?.id;
 let profile=null;
 if(current){
  // Show useful local/public content immediately; private profile data is optional.
  try{profile=await Promise.race([api('/api/profile/me','GET',undefined,true),new Promise(resolve=>setTimeout(()=>resolve(null),4500))])}catch{}
 }
 if(request!==homeRequest||current!==account?.id)return;
 return renderMusicHome(profile,(id,local)=>{showWorkspace(dlg);if(!isEditing())run(()=>local?localDetail(id):detail(id))},async(id,local)=>{try{if(local){const p=playlists[id];if(!p)throw Error('プレイリストがありません');addQueueTracks(p.items,{localName:p.name});return}const ownerAtStart=account?.id;const p=await api('/api/playlists/'+encodeURIComponent(id));if(ownerAtStart!==account?.id)return;addQueueTracks(p.items,{playlistId:p.id||id},true)}catch(e){toast(e.message)}});
};
(async()=>{
 // Do not wait for the sign-in or favorites API to initialize the home screen.
 window.refreshMusicHome().catch(reportHomeError);
 try{await restore();setAccount();loadLikes().catch(()=>{});refreshHeart();if(account)window.refreshMusicHome().catch(reportHomeError);
 if((profileId&&/^[0-9a-f-]{36}$/.test(profileId))||(link&&/^[0-9a-f-]{36}$/.test(link))){showWorkspace(dlg);run(()=>profileId?profileForm(profileId):detail(link))}}
 catch(e){console.warn('Account initialization:',e)}
})();
})();
