// Profile API: only explicitly public sections are returned to other visitors.
const KEYS=['avatar','recent','top','recentPlaylists','favorites','own'];
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const schema=["CREATE TABLE IF NOT EXISTS profiles (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, avatar TEXT NOT NULL DEFAULT '', privacy_json TEXT NOT NULL DEFAULT '{}', history_enabled INTEGER NOT NULL DEFAULT 0)","CREATE TABLE IF NOT EXISTS listening_events (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, event_id TEXT NOT NULL, video_id TEXT NOT NULL, track_json TEXT NOT NULL, playlist_id TEXT, local_name TEXT, played_at INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(user_id,event_id))","CREATE INDEX IF NOT EXISTS listening_time_idx ON listening_events(user_id,played_at DESC)","CREATE TABLE IF NOT EXISTS favorites (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE, created_at INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(user_id,playlist_id))"];
export async function initProfiles(db){await db.batch(schema.map(s=>db.prepare(s)))}
function privacy(raw){let x={};try{x=JSON.parse(raw||'{}')}catch{}return Object.fromEntries(KEYS.map(k=>[k,x?.[k]!==false]))}
function profileAvatar(s){return typeof s==='string'&&s.length<=90000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(s)?s:''}
const summaries="SELECT p.id,p.name,p.visibility,u.display_name AS creator,p.owner_id AS creatorId,json_array_length(p.tracks_json) AS count FROM playlists p JOIN users u ON u.id=p.owner_id ";
export async function profileRoute(req,db,u,body,user,tracks,fail,json){
 const path=u.pathname,method=req.method;
 if(!/^\/api\/(?:profile(?:\/|$)|history(?:\/|$)|favorites(?:\/|$))/.test(path))return null;
 if(method==='GET'&&path==='/api/profile/me'){
   const a=await user(db,req,true);await initProfiles(db);return read(a.id,a);
 }
 if(method==='PUT'&&path==='/api/profile/me'){
   const a=await user(db,req,true),b=await body(req);
   const name=typeof b.name==='string'?b.name.trim():'';
   if(!name||name.length>80||!b.privacy||KEYS.some(k=>typeof b.privacy[k]!=='boolean')||typeof b.historyEnabled!=='boolean')fail(400,'プロフィールの入力を確認してください');
   if(b.avatar!==''&&!profileAvatar(b.avatar))fail(400,'画像の形式またはサイズが不正です');
   await initProfiles(db);
   await db.batch([db.prepare('UPDATE users SET display_name=? WHERE id=?').bind(name,a.id),db.prepare('INSERT INTO profiles(user_id,avatar,privacy_json,history_enabled) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET avatar=excluded.avatar,privacy_json=excluded.privacy_json,history_enabled=excluded.history_enabled').bind(a.id,b.avatar,JSON.stringify(privacy(JSON.stringify(b.privacy))),b.historyEnabled?1:0)]);
   return read(a.id,a);
 }
 if(method==='GET'&&path.startsWith('/api/profile/')){
   const id=path.slice('/api/profile/'.length);if(!ID.test(id))fail(404,'プロフィールが見つかりません');
   const a=await user(db,req,false);await initProfiles(db);return read(id,a);
 }
 if(method==='POST'&&path==='/api/history'){
   const a=await user(db,req,true),b=await body(req);
   if(!ID.test(b.eventId||''))fail(400,'Invalid event');
   const t=tracks([b.track])[0];
   await initProfiles(db);
   const p=await db.prepare('SELECT history_enabled FROM profiles WHERE user_id=?').bind(a.id).first();
   if(!p?.history_enabled)return json({recorded:false},200);
   let pid=null,local=null;
   if(typeof b.playlistId==='string'&&ID.test(b.playlistId)){
    const pl=await db.prepare("SELECT id FROM playlists WHERE id=? AND (owner_id=? OR visibility IN ('public','unlisted'))").bind(b.playlistId,a.id).first();if(pl)pid=pl.id;
   }
   if(!pid&&typeof b.localName==='string')local=b.localName.trim().slice(0,200)||null;
   const r=await db.prepare("INSERT OR IGNORE INTO listening_events(user_id,event_id,video_id,track_json,playlist_id,local_name) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM profiles WHERE user_id=? AND history_enabled=1) AND (SELECT count(*) FROM listening_events WHERE user_id=? AND played_at>=unixepoch()-60)<30").bind(a.id,b.eventId,t.id,JSON.stringify(t),pid,local,a.id,a.id).run();
   return json({recorded:!!r.meta.changes},200);
 }
 if(method==='DELETE'&&path==='/api/history'){
   const a=await user(db,req,true);await initProfiles(db);
   await db.prepare('DELETE FROM listening_events WHERE user_id=?').bind(a.id).run();return json({ok:true},200);
 }
 const fid=path.startsWith('/api/favorites/')?path.slice('/api/favorites/'.length):'';
 if(ID.test(fid)&&['GET','PUT','DELETE'].includes(method)){
   const a=await user(db,req,true);await initProfiles(db);
   if(method==='PUT'){
     const p=await db.prepare("SELECT id FROM playlists WHERE id=? AND (visibility='public' OR owner_id=?)").bind(fid,a.id).first();if(!p)fail(404,'公開プレイリストが見つかりません');
     await db.prepare('INSERT OR IGNORE INTO favorites(user_id,playlist_id) SELECT ?,? WHERE (SELECT count(*) FROM favorites WHERE user_id=?)<500').bind(a.id,fid,a.id).run();
   }
   if(method==='DELETE')await db.prepare('DELETE FROM favorites WHERE user_id=? AND playlist_id=?').bind(a.id,fid).run();
   const f=await db.prepare('SELECT 1 AS found FROM favorites WHERE user_id=? AND playlist_id=?').bind(a.id,fid).first();return json({favorite:!!f},200);
 }
 fail(404,'Not found');
 async function read(id,a){
   const p=await db.prepare('SELECT u.id,u.display_name,p.avatar,p.privacy_json,p.history_enabled FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id=?').bind(id).first();if(!p)fail(404,'プロフィールが見つかりません');
   const own=a?.id===id,v=privacy(p.privacy_json),enabled=!!p.history_enabled;
   const out={id:p.id,display_name:p.display_name,isOwner:own,avatar:own||v.avatar?profileAvatar(p.avatar):'',sections:{}};
   if(own){out.privacy=v;out.historyEnabled=enabled}
   const allowed=k=>own||v[k], all=async(s,...args)=>(await db.prepare(s).bind(...args).all()).results;
   if(allowed('recent')&&(own||enabled)){
    const r=await all('SELECT track_json,played_at FROM (SELECT track_json,played_at,event_id,ROW_NUMBER() OVER (PARTITION BY video_id ORDER BY played_at DESC,event_id DESC) AS rn FROM listening_events WHERE user_id=?) WHERE rn=1 ORDER BY played_at DESC,event_id DESC LIMIT 10',id);
    out.sections.recent=r.map(x=>({...JSON.parse(x.track_json),played_at:x.played_at}));
   }
   if(allowed('top')&&(own||enabled)){
    const r=await all('SELECT video_id,MAX(track_json) AS track_json,count(*) AS plays FROM listening_events WHERE user_id=? AND played_at>=unixepoch()-604800 GROUP BY video_id ORDER BY plays DESC,MAX(played_at) DESC,video_id LIMIT 5',id);
    out.sections.top=r.map(x=>({...JSON.parse(x.track_json),plays:x.plays}));
   }
   if(allowed('recentPlaylists')&&(own||enabled)){
    out.sections.recentPlaylists=await all(summaries+"JOIN (SELECT playlist_id,MAX(played_at) AS played_at FROM listening_events WHERE user_id=? AND playlist_id IS NOT NULL GROUP BY playlist_id) h ON h.playlist_id=p.id WHERE (p.visibility='public' OR (?=1 AND p.owner_id=?)) ORDER BY h.played_at DESC LIMIT 20",id,own?1:0,id);
    if(own){const local=await all('SELECT local_name AS name,MAX(played_at) AS played_at FROM listening_events WHERE user_id=? AND local_name IS NOT NULL GROUP BY local_name ORDER BY played_at DESC LIMIT 20',id);out.sections.recentPlaylists.push(...local.map(x=>({...x,local:true})))}
   }
   if(allowed('favorites'))out.sections.favorites=await all(summaries+"JOIN favorites f ON f.playlist_id=p.id WHERE f.user_id=? AND (p.visibility='public' OR (?=1 AND p.owner_id=?)) ORDER BY f.created_at DESC LIMIT 100",id,own?1:0,id);
   if(allowed('own'))out.sections.own=await all(summaries+"WHERE p.owner_id=? AND (p.visibility='public' OR ?=1) ORDER BY p.updated_at DESC LIMIT 100",id,own?1:0);
   return json(out,200);
 }
}
