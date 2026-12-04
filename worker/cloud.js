import {mediaRoute} from './media.js';
import {verifyGoogle} from './google.js';
import {profileRoute,initProfiles} from './profile.js';
// Cloud playlist API. Only hashed random credentials are stored.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEY=/^[0-9a-f]{64}$/;
const now=()=>Math.floor(Date.now()/1000);
const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async x=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x)));
class ApiError extends Error {constructor(status,message){super(message);this.status=status}}
const fail=(s,m)=>{throw new ApiError(s,m)};
const tables=["CREATE TABLE IF NOT EXISTS account_keys (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, key_hash TEXT NOT NULL UNIQUE)","CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL)","CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at)"];
const googleTables=["CREATE TABLE IF NOT EXISTS google_accounts (google_sub TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE)","CREATE TABLE IF NOT EXISTS google_nonces (nonce TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)","CREATE INDEX IF NOT EXISTS google_nonces_expiry_idx ON google_nonces(expires_at)"];
async function initAuth(db){await db.batch([...tables,...googleTables].map(s=>db.prepare(s)))}
async function body(req){
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'JSON required');
  const reader=req.body?.getReader();if(!reader)fail(400,'Invalid body');
  let chunks=[],size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>300000){await reader.cancel();fail(413,'データが大きすぎます')}chunks.push(value)}
  let bytes=new Uint8Array(size),offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
  try{const data=JSON.parse(new TextDecoder().decode(bytes));if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data}catch{fail(400,'Invalid JSON')}
}
function str(x,max,min=0){if(typeof x!=='string'||x.trim().length<min||x.trim().length>max)fail(400,'入力内容を確認してください');return x.trim()}
function credential(req){const m=/^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization')||'');return m?m[1]:null}
async function user(db,req,required=false){
  const t=credential(req);if(!t){if(required)fail(401,'ログインしてください');return null}
  const u=await db.prepare('SELECT u.id,u.display_name FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?').bind(await hash(t),now()).first();
  if(!u&&required)fail(401,'ログインし直してください');return u||null;
}
async function session(db,id){
  const token=random();await db.batch([db.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(now()),db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(await hash(token),id,now()+30*86400)]);
  return token;
}
function tracks(value){
  if(!Array.isArray(value)||value.length>200)fail(400,'1リストにつき200曲まで');
  return value.map(t=>{
    if(!t||typeof t.id!=='string'||!/^(sm|so|nm)\d{1,20}$/.test(t.id))fail(400,'動画IDが不正です');
    let thumb='';if(typeof t.thumb==='string'&&t.thumb.length<=1500)try{const u=new URL(t.thumb);if(u.protocol==='https:'&&(!u.username&&!u.password)&&(!u.port||u.port==='443')&&(/(^|\.)nimg\.jp$|(^|\.)nicovideo\.jp$/.test(u.hostname)))thumb=u.href}catch{}
    return {id:t.id,title:typeof t.title==='string'?t.title.slice(0,300):t.id,thumb,len:Math.max(0,Math.min(86400,Number(t.len)||0)),creatorId:/^\d{1,15}$/.test(String(t.creatorId??''))?String(t.creatorId):null,channelId:/^\d{1,15}$/.test(String(t.channelId??''))?String(t.channelId):null,uploaderName:typeof t.uploaderName==='string'?t.uploaderName.slice(0,160):''};
  });
}
function playlistInput(b){
  const visibility=b.visibility??'private';if(!['private','public','unlisted'].includes(visibility))fail(400,'公開範囲が不正です');
  return {name:str(b.name,200,1),description:str(b.description??'',1000),visibility,items:tracks(b.items)};
}
const fields='p.id,p.owner_id,p.name,p.description,p.visibility,p.tracks_json,p.created_at,p.updated_at,u.display_name';
function view(p,u,detail=false){const {id,name,description,visibility,created_at,updated_at,display_name}=p;const items=detail?JSON.parse(p.tracks_json):undefined;return {id,name,description,visibility,created_at,updated_at,creator:display_name,creatorId:p.owner_id,isOwner:!!u&&u.id===p.owner_id,...(detail?{items}:{count:p.count})}}
async function owned(db,id,u){const p=await db.prepare('SELECT '+fields+' FROM playlists p JOIN users u ON p.owner_id=u.id WHERE p.id=? AND p.owner_id=?').bind(id,u.id).first();if(!p)fail(404,'プレイリストが見つかりません');return p}
export async function cloud(req,env,json){
  try{
    if(!env.DB)fail(503,'データベース未接続');
    const db=env.DB, u=new URL(req.url), path=u.pathname, method=req.method;
    const profileResponse=await profileRoute(req,db,u,body,user,tracks,fail,json);if(profileResponse)return profileResponse;
    const mediaResponse=await mediaRoute(req,db,u,body,user,tracks,fail,json);if(mediaResponse)return mediaResponse;
    if(method==='POST'&&(path==='/api/google'||path==='/api/google/link')){
      const b=await body(req);
      if(typeof b.proof!=='string'||!KEY.test(b.proof))fail(400,'ログインをやり直してください');
      const nonce=await hash(b.proof);
      let g;try{g=await verifyGoogle(b.credential,nonce)}catch(e){const code=['Invalid token','Invalid header','Invalid issuer','Invalid audience','Invalid time','Invalid nonce','Invalid subject','Invalid signature','Unknown signing key','Google keys unavailable','Invalid claims','Verification runtime error'].includes(e.message)?e.message:'Verification failed';fail(401,'Google認証エラー（'+code+' / API v17）。Googleログインを開き直してください')}
      await initAuth(db);
      const linking=path.endsWith('/link'), old=linking?await user(db,req,true):null;
      await db.prepare('DELETE FROM google_nonces WHERE expires_at<=?').bind(now()).run();
      const used=await db.prepare('INSERT OR IGNORE INTO google_nonces(nonce,expires_at) VALUES(?,?)').bind(nonce,g.exp).run();
      if(!used.meta.changes)fail(409,'この認証は使用済みです。もう一度ログインしてください');
      const lookup=()=>db.prepare('SELECT u.id,u.display_name FROM google_accounts g JOIN users u ON g.user_id=u.id WHERE g.google_sub=?').bind(g.sub).first();
      let a=await lookup();
      if(linking){
        if(a&&a.id!==old.id)fail(409,'このGoogleアカウントは別のアカウントに連携済みです');
        const current=await db.prepare('SELECT google_sub FROM google_accounts WHERE user_id=?').bind(old.id).first();
        if(current&&current.google_sub!==g.sub)fail(409,'別のGoogleアカウントと連携済みです');
        await db.prepare('INSERT OR IGNORE INTO google_accounts(google_sub,user_id) VALUES(?,?)').bind(g.sub,old.id).run();
        a=await lookup();if(!a||a.id!==old.id)fail(409,'連携できませんでした');
        return json({user:a,linked:true},200);
      }
      if(!a){
        const id=crypto.randomUUID(),name=typeof b.name==='string'&&b.name.trim()?str(b.name,80,1):'ユーザー-'+id.slice(0,8);
        await db.batch([
          db.prepare('INSERT INTO users(id,display_name) SELECT ?,? WHERE NOT EXISTS(SELECT 1 FROM google_accounts WHERE google_sub=?)').bind(id,name,g.sub),
          db.prepare('INSERT OR IGNORE INTO google_accounts(google_sub,user_id) SELECT ?,id FROM users WHERE id=?').bind(g.sub,id)
        ]);
        a=await lookup();
      }
      if(!a)fail(503,'アカウントを作成できませんでした');
      return json({user:a,token:await session(db,a.id)},200);
    }
    if(method==='POST'&&path==='/api/session/renew'){
      await user(db,req,true);const t=credential(req),ts=now();
      await db.prepare('UPDATE sessions SET expires_at=? WHERE token_hash=? AND expires_at>? AND expires_at<?').bind(ts+30*86400,await hash(t),ts,ts+7*86400).run();
      return json({ok:true},200);
    }
    if(method==='GET'&&path==='/api/me'){
      const a=await user(db,req,true);return json({user:a},200);
    }
    if(method==='PUT'&&path==='/api/me'){
      const a=await user(db,req,true),b=await body(req),name=str(b.name,80,1);
      await db.prepare('UPDATE users SET display_name=? WHERE id=?').bind(name,a.id).run();
      return json({user:{id:a.id,display_name:name}},200);
    }
    if(method==='POST'&&path==='/api/register')fail(410,'新規登録はGoogleログインをご利用ください');
    if(method==='POST'&&path==='/api/login'){
      const b=await body(req),key=String(b.key||'').trim().toLowerCase();
      if(!KEY.test(key))fail(401,'ログインキーが違います');
      await initAuth(db);
      const a=await db.prepare('SELECT u.id,u.display_name FROM account_keys k JOIN users u ON u.id=k.user_id WHERE k.key_hash=?').bind(await hash(key)).first();
      if(!a)fail(401,'ログインキーが違います');
      return json({user:a,token:await session(db,a.id)},200);
    }
    if(method==='POST'&&path==='/api/logout'){
      const t=credential(req);if(t)await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await hash(t)).run();return json({ok:true},200);
    }
    if(method==='GET'&&path==='/api/public'){
      const q=str(u.searchParams.get('q')||'',100);
      const offset=Math.min(10000,Math.max(0,Math.floor(Number(u.searchParams.get('offset'))||0)));
      const r=await db.prepare("SELECT p.id,p.owner_id,p.name,p.description,p.visibility,p.created_at,p.updated_at,u.display_name,json_array_length(p.tracks_json) AS count FROM playlists p JOIN users u ON p.owner_id=u.id WHERE p.visibility='public' AND (instr(lower(p.name),lower(?))>0 OR instr(lower(u.display_name),lower(?))>0) ORDER BY p.updated_at DESC,p.id LIMIT 31 OFFSET ?").bind(q,q,offset).all();
      return json({items:r.results.slice(0,30).map(p=>view(p,null)),more:r.results.length>30},200);
    }
    if(method==='GET'&&path==='/api/mine'){
      const a=await user(db,req,true);
      const r=await db.prepare('SELECT p.id,p.owner_id,p.name,p.description,p.visibility,p.created_at,p.updated_at,u.display_name,json_array_length(p.tracks_json) AS count FROM playlists p JOIN users u ON p.owner_id=u.id WHERE p.owner_id=? ORDER BY p.updated_at DESC,p.id LIMIT 100').bind(a.id).all();
      return json({items:r.results.map(p=>view(p,a))},200);
    }
    if(method==='POST'&&path==='/api/playlists'){
      const a=await user(db,req,true),p=playlistInput(await body(req)),id=crypto.randomUUID();
      const r=await db.prepare('INSERT INTO playlists(id,owner_id,name,description,visibility,tracks_json) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM playlists WHERE owner_id=?)<100').bind(id,a.id,p.name,p.description,p.visibility,JSON.stringify(p.items),a.id).run();
      if(!r.meta.changes)fail(409,'クラウド保存は100リストまで');
      return json(view(await owned(db,id,a),a,true),201);
    }
    const bulkId=path.startsWith('/api/playlist-bulk/')?path.slice('/api/playlist-bulk/'.length):'';
    if(method==='POST'&&ID.test(bulkId)){
      const a=await user(db,req,true),incoming=tracks((await body(req)).items);
      for(let attempt=0;attempt<4;attempt++){
        const p=await owned(db,bulkId,a),old=JSON.parse(p.tracks_json),seen=new Set(old.map(t=>t.id)),add=incoming.filter(t=>!seen.has(t.id)&&seen.add(t.id));
        if(old.length+add.length>200)fail(409,'1リストにつき200曲まで');
        if(!add.length)return json({added:0},200);
        const r=await db.prepare('UPDATE playlists SET tracks_json=?,updated_at=unixepoch() WHERE id=? AND owner_id=? AND tracks_json=?').bind(JSON.stringify([...old,...add]),bulkId,a.id,p.tracks_json).run();
        if(r.meta.changes)return json({added:add.length},200);
      }
      fail(409,'リストが更新されました。もう一度お試しください');
    }
    const addId=path.startsWith('/api/playlist-add/')?path.slice('/api/playlist-add/'.length):'';
    if(method==='POST'&&ID.test(addId)){
      const a=await user(db,req,true),b=await body(req),t=tracks([b.track])[0];
      const result=await db.prepare("UPDATE playlists SET tracks_json=json_insert(tracks_json,'$[#]',json(?)),updated_at=unixepoch() WHERE id=? AND owner_id=? AND json_array_length(tracks_json)<200 AND NOT EXISTS(SELECT 1 FROM json_each(tracks_json) WHERE json_extract(value,'$.id')=?)").bind(JSON.stringify(t),addId,a.id,t.id).run();
      const p=await owned(db,addId,a);
      if(!result.meta.changes&&!JSON.parse(p.tracks_json).some(x=>x.id===t.id))fail(409,'1リストにつき200曲まで');
      return json({added:!!result.meta.changes},200);
    }
    const id=path.startsWith('/api/playlists/')?path.slice('/api/playlists/'.length):'';
    if(ID.test(id)){
      if(method==='GET'){
        const a=await user(db,req,false);
        const p=await db.prepare("SELECT "+fields+" FROM playlists p JOIN users u ON p.owner_id=u.id WHERE p.id=? AND (p.visibility IN ('public','unlisted') OR p.owner_id=?)").bind(id,a?.id||'').first();
        if(!p)fail(404,'プレイリストが見つかりません');return json(view(p,a,true),200);
      }
      if(method==='PUT'){
        const a=await user(db,req,true),p=playlistInput(await body(req));
        const r=await db.prepare('UPDATE playlists SET name=?,description=?,visibility=?,tracks_json=?,updated_at=unixepoch() WHERE id=? AND owner_id=?').bind(p.name,p.description,p.visibility,JSON.stringify(p.items),id,a.id).run();
        if(!r.meta.changes)fail(404,'プレイリストが見つかりません');return json(view(await owned(db,id,a),a,true),200);
      }
      if(method==='DELETE'){
        const a=await user(db,req,true);
        const r=await db.prepare('DELETE FROM playlists WHERE id=? AND owner_id=?').bind(id,a.id).run();if(!r.meta.changes)fail(404,'プレイリストが見つかりません');return json({ok:true},200);
      }
    }
    fail(404,'Not found');
  }catch(e){return json({error:e instanceof ApiError?e.message:'データベース処理に失敗しました'},e instanceof ApiError?e.status:503)}
}
