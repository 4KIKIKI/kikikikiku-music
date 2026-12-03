// Optional shared library. Existing local playlists are never uploaded automatically.
(()=>{
'use strict';
const dlg=$('#cloudDialog'),content=$('#cloudContent'),nav=$('#cloudNav'),status=$('#cloudStatus');
let token=null,account=null,pendingKey=null,busy=false,publicQuery='',publicOffset=0;
const GOOGLE_CLIENT_ID="49773681491-gt631hitina0d5fbqt8cmnmqtqbv9l4f.apps.googleusercontent.com";
let googleLoad=null,googleRender=0;
const SESSION_KEY='kikikikiku.cloud.session';
function remember(){try{sessionStorage.setItem(SESSION_KEY,token)}catch{}}
function forget(){try{sessionStorage.removeItem(SESSION_KEY)}catch{}}
const visibilityLabel={private:'非公開',public:'公開',unlisted:'限定公開'};
const message=s=>{status.textContent=s||''};
function field(label,type='text',value='',max=200){let box=elem('label');box.style.display='block';box.style.margin='8px 0';box.append(elem('div','note',label));let input=elem(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=value;input.maxLength=max;input.style.width='100%';box.append(input);content.append(box);return input}
function selectField(label,options,current){let box=elem('label');box.style.display='block';box.style.margin='8px 0';box.append(elem('div','note',label));let s=elem('select');s.style.width='100%';for(const [value,name] of options){const o=elem('option','',name);o.value=value;s.append(o)}s.value=current;box.append(s);content.append(box);return s}
function action(label,fn,parent=content){const b=button(label,()=>run(fn));parent.append(b);return b}
function setAccount(){const s=$('#cloudAccount');s.textContent=account?'ログイン中：'+account.display_name:'未ログイン（公開リストの閲覧・再生はできます）';nav.replaceChildren();action('みんなのリスト',()=>{publicQuery='';publicOffset=0;return browse()},nav);action('自分のクラウド',()=>account?mine():loginForm(),nav);action('端末から保存',()=>account?saveForm():loginForm(),nav);if(account){action('アカウント設定',profileForm,nav);action('ログアウト',logout,nav)}else action('Googleログイン',loginForm,nav)}
function clearAccount(){forget();token=null;account=null;pendingKey=null;if(state.cloudPlayback){state.queue=[];stop();state.cloudPlayback=false}setAccount()}
async function api(path,method='GET',data){
 const headers={};if(token)headers.Authorization='Bearer '+token;if(data!==undefined)headers['Content-Type']='application/json';
 const response=await fetch(DEFAULT_PROXY+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',credentials:'omit'});
 let j;try{j=await response.json()}catch{throw Error('共有サーバーに接続できません')}
 if(!response.ok){if(response.status===401&&token&&!path.startsWith('/api/google'))clearAccount();throw Error(j.error||'共有機能に接続できません（'+response.status+'）')}return j
}
async function run(fn){
 if(busy)return;if(pendingKey){message('ログインキーを保存してから進んでください');return}busy=true;message('');
 try{await fn()}catch(e){message(e.message||'エラーが発生しました')}finally{busy=false}
}
function open(){if(!dlg.open)dlg.showModal();setAccount();return run(async()=>{await restore();setAccount();publicOffset=0;publicQuery='';return browse()})}
function close(){if(pendingKey&&!confirm('ログインキーを保存しましたか？閉じると再表示できません。'))return;pendingKey=null;dlg.close()}
$('#cloudBtn').onclick=open;$('#cloudClose').onclick=close;dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
async function restore(){
 if(account)return;let saved;try{saved=sessionStorage.getItem(SESSION_KEY)}catch{}
 if(!saved||!/^[0-9a-f]{64}$/.test(saved))return;
 token=saved;try{account=(await api('/api/me')).user}catch{token=null;account=null;forget()}
}
function loadGoogle(){
 if(window.google?.accounts?.id)return Promise.resolve();
 if(!googleLoad)googleLoad=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=()=>window.google?.accounts?.id?resolve():reject(Error('Googleログインを読み込めません'));s.onerror=()=>reject(Error('Googleログインを読み込めません'));document.head.append(s)
 }).catch(e=>{googleLoad=null;throw e});
 return googleLoad;
}
async function googleButton(parent,name,linking=false){
 const generation=++googleRender;
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 const hex=a=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('');
 const proof=hex(bytes),nonce=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof)));
 await loadGoogle();if(generation!==googleRender||!parent.isConnected)return;
 google.accounts.id.initialize({client_id:GOOGLE_CLIENT_ID,nonce,ux_mode:'popup',auto_select:false,callback:r=>{
  if(generation!==googleRender||!parent.isConnected||!dlg.open)return;
  if(linking&&!account)return;
  run(async()=>{
   const data=await api(linking?'/api/google/link':'/api/google','POST',{credential:r.credential,proof,name:name?.value.trim()||''});
   if(!linking){token=data.token;remember()}
   account=data.user;setAccount();
   if(linking){await profileForm();message('Googleアカウントを連携しました')}
   else{const id=new URL(location.href).searchParams.get('playlist');if(id)await detail(id);else await mine()}
  })
 }});
 parent.replaceChildren();
 google.accounts.id.renderButton(parent,{theme:'outline',size:'large',text:linking?'continue_with':'signin_with',shape:'rectangular',locale:'ja'});
}
async function loginForm(){
 content.replaceChildren();content.append(elem('h4','','Googleでログイン'),elem('p','note','専用の登録やパスワードは不要です。初回は表示名だけ設定できます。Googleの本名・メールアドレスは保存しません。'));
 const name=field('公開用ニックネーム（任意・初回のみ）','text','',80);name.autocomplete='nickname';
 const host=elem('div','row');content.append(host);host.textContent='Googleログインを読み込み中…';
 const old=elem('details');old.append(elem('summary','','以前のログインキーをお持ちの方'));content.append(old);
 const key=elem('input');key.type='password';key.placeholder='以前のログインキー';key.maxLength=64;key.autocomplete='off';old.append(key);
 action('旧アカウントでログイン',async()=>{const r=await api('/api/login','POST',{key:key.value.trim()});token=r.token;account=r.user;remember();key.value='';setAccount();await profileForm();message('旧アカウントにGoogleを連携できます')},old);
 try{await googleButton(host,name)}catch(e){host.textContent=e.message;action('再試行',loginForm)}
}
async function profileForm(){
 if(!account)return loginForm();
 content.replaceChildren();content.append(elem('h4','','アカウント設定'));
 const name=field('公開用ニックネーム','text',account.display_name,80);
 action('表示名を保存',async()=>{const r=await api('/api/me','PUT',{name:name.value.trim()});account=r.user;setAccount();message('保存しました')});
 content.append(elem('p','note','以前のログインキーで利用していたアカウントをGoogleに連携すると、クラウドプレイリストをそのまま利用できます。'));
 const host=elem('div','row');content.append(host);host.textContent='Googleログインを読み込み中…';
 try{await googleButton(host,null,true)}catch(e){host.textContent=e.message}
}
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
  const b=action(p.name,()=>detail(p.id),row);b.style.maxWidth='100%';b.style.whiteSpace='normal';
  row.append(elem('span','note',p.creator+' ・ '+p.count+'曲 ・ '+visibilityLabel[p.visibility]));content.append(row)
 }
}
async function browse(){
 const data=await api('/api/public?q='+encodeURIComponent(publicQuery)+'&offset='+publicOffset);
 content.replaceChildren();content.append(elem('h4','','みんなのプレイリスト'));
 const q=field('プレイリスト名・作成者名で検索','search',publicQuery,100);
 const row=elem('div','row');content.append(row);action('検索',()=>{publicQuery=q.value.trim();publicOffset=0;return browse()},row);
 q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();run(()=>{publicQuery=q.value.trim();publicOffset=0;return browse()})}};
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
 const desc=field('説明文（任意）','textarea','',1000),vis=visibilityField();
 action('クラウドに保存',async()=>{const p=playlists[select.value];if(!p)throw Error('端末のリストが見つかりません');if(vis.value!=='private'&&!confirm('選択した公開範囲でクラウドに保存しますか？'))return;const r=await api('/api/playlists','POST',payload(p,vis.value,desc.value,name.value));await detail(r.id);message('クラウドに保存しました')})
}
async function detail(id){
 const p=await api('/api/playlists/'+encodeURIComponent(id)),items=cleanList(p.items);
 content.replaceChildren();content.append(elem('h4','',p.name),elem('p','note',p.creator+' ・ '+visibilityLabel[p.visibility]+' ・ '+items.length+'曲'));
 if(p.description)content.append(elem('p','',p.description));
 const row=elem('div','row');content.append(row);
 function play(i,shuffle=false){if(!items[i])return;state.shuffle=shuffle;updateShuffle();playTracks(items,i,true);dlg.close()}
 action('▶ すべて再生',()=>play(0),row).disabled=!items.length;
 action('シャッフル再生',()=>play(Math.floor(Math.random()*items.length),true),row).disabled=!items.length;
 if(p.visibility!=='private')action('共有リンクをコピー',()=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('playlist',p.id);return copyText(u.href)},row);
 action('端末にコピー',()=>{if(p.visibility==='private'&&!confirm('この端末のブラウザにコピーします。ログアウト後も端末内に残ります。続けますか？'))return;const id='pl'+crypto.randomUUID();playlists[id]={name:p.name,items:items.map(t=>({...t}))};savePL();show(id);message('端末にコピーしました')},row);
 const list=elem('ul','tracks');content.append(list);renderTracks(list,items,{play:i=>play(i),empty:'曲がありません'});
 if(!p.isOwner)return;
 content.append(elem('hr'),elem('h4','','編集・公開設定'));
 const name=field('プレイリスト名','text',p.name,200),desc=field('説明文','textarea',p.description,1000),vis=visibilityField(p.visibility);
 const options=localOptions();const replacement=selectField('曲の更新（端末のリストから置き換え）',[['','現在の曲を維持'],...options],'');
 action('変更を保存',async()=>{const source=replacement.value?playlists[replacement.value]:p;if(!source)throw Error('端末のリストが見つかりません');if(replacement.value&&!confirm('クラウドの曲を端末のリストで置き換えますか？'))return;if(vis.value!==p.visibility&&vis.value!=='private'&&!confirm('公開範囲を変更しますか？'))return;await api('/api/playlists/'+p.id,'PUT',payload(source,vis.value,desc.value,name.value));await detail(p.id);message('変更を保存しました')});
 action('クラウドから削除',async()=>{if(!confirm('このクラウドプレイリストを削除しますか？'))return;await api('/api/playlists/'+p.id,'DELETE');await mine();message('削除しました')})
}
const link=new URL(location.href).searchParams.get('playlist');
if(link&&/^[0-9a-f-]{36}$/.test(link)){dlg.showModal();setAccount();run(async()=>{await restore();setAccount();await detail(link)})}
})();
