// Optional shared library. Existing local playlists are never uploaded automatically.
(()=>{
'use strict';
const dlg=$('#cloudDialog'),content=$('#cloudContent'),nav=$('#cloudNav'),status=$('#cloudStatus');
let token=null,account=null,pendingKey=null,busy=false,publicQuery='',publicOffset=0;
const visibilityLabel={private:'非公開',public:'公開',unlisted:'限定公開'};
const message=s=>{status.textContent=s||''};
function field(label,type='text',value='',max=200){let box=elem('label');box.style.display='block';box.style.margin='8px 0';box.append(elem('div','note',label));let input=elem(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=value;input.maxLength=max;input.style.width='100%';box.append(input);content.append(box);return input}
function selectField(label,options,current){let box=elem('label');box.style.display='block';box.style.margin='8px 0';box.append(elem('div','note',label));let s=elem('select');s.style.width='100%';for(const [value,name] of options){const o=elem('option','',name);o.value=value;s.append(o)}s.value=current;box.append(s);content.append(box);return s}
function action(label,fn,parent=content){const b=button(label,()=>run(fn));parent.append(b);return b}
function setAccount(){const s=$('#cloudAccount');s.textContent=account?'ログイン中：'+account.display_name:'未ログイン（公開リストの閲覧・再生はできます）';nav.replaceChildren();action('みんなのリスト',()=>{publicQuery='';publicOffset=0;return browse()},nav);action('自分のクラウド',()=>account?mine():loginForm(),nav);action('端末から保存',()=>account?saveForm():loginForm(),nav);if(account)action('ログアウト',logout,nav);else action('ログイン／登録',loginForm,nav)}
function clearAccount(){token=null;account=null;pendingKey=null;if(state.cloudPlayback){state.queue=[];stop();state.cloudPlayback=false}setAccount()}
async function api(path,method='GET',data){
 const headers={};if(token)headers.Authorization='Bearer '+token;if(data!==undefined)headers['Content-Type']='application/json';
 const response=await fetch(DEFAULT_PROXY+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',credentials:'omit'});
 let j;try{j=await response.json()}catch{throw Error('共有サーバーに接続できません')}
 if(!response.ok){if(response.status===401&&token)clearAccount();throw Error(j.error||'共有機能に接続できません（'+response.status+'）')}return j
}
async function run(fn){
 if(busy)return;if(pendingKey){message('ログインキーを保存してから進んでください');return}busy=true;message('');
 try{await fn()}catch(e){message(e.message||'エラーが発生しました')}finally{busy=false}
}
function open(){if(!dlg.open)dlg.showModal();setAccount();return run(()=>{publicOffset=0;publicQuery='';return browse()})}
function close(){if(pendingKey&&!confirm('ログインキーを保存しましたか？閉じると再表示できません。'))return;pendingKey=null;dlg.close()}
$('#cloudBtn').onclick=open;$('#cloudClose').onclick=close;dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
function loginForm(){
 content.replaceChildren();content.append(elem('h4','','アカウント登録'),elem('p','note','メールアドレス不要。登録時に発行されるログインキーを保存してください。紛失した場合は復旧できません。'));
 const name=field('ニックネーム','text','',80);name.autocomplete='nickname';
 action('新規アカウントを作成',async()=>{if(!name.value.trim())throw Error('ニックネームを入力してください');const r=await api('/api/register','POST',{name:name.value.trim()});token=r.token;account=r.user;setAccount();showKey(r.key)});
 content.append(elem('hr'),elem('h4','','ログイン'));
 const key=field('ログインキー（64文字）','password','',64);key.autocomplete='off';
 action('ログイン',async()=>{const r=await api('/api/login','POST',{key:key.value.trim()});token=r.token;account=r.user;key.value='';setAccount();const id=new URL(location.href).searchParams.get('playlist');if(id)await detail(id);else await mine()});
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
 const data=await api('/api/mine');content.replaceChildren();content.append(elem('h4','','自分のクラウドプレイリスト'),elem('p','note','クラウドに保存した内容を、同じログインキーで別端末から利用できます。'));renderSummaries(data.items)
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
if(link&&/^[0-9a-f-]{36}$/.test(link)){dlg.showModal();setAccount();run(()=>detail(link))}
})();
