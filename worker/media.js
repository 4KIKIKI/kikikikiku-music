// Artwork and favorite tracks, with the same owner checks as playlists.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const schema=[
 "CREATE TABLE IF NOT EXISTS playlist_covers (playlist_id TEXT PRIMARY KEY REFERENCES playlists(id) ON DELETE CASCADE, cover TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS favorite_tracks (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, video_id TEXT NOT NULL, track_json TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(user_id,video_id))"
];
export async function mediaRoute(req,db,u,body,user,tracks,fail,json){
 const path=u.pathname,method=req.method;
 if(!path.startsWith('/api/covers/')&&!path.startsWith('/api/likes'))return null;
 await db.batch(schema.map(s=>db.prepare(s)));
 if(path.startsWith('/api/covers/')){
  const id=path.slice('/api/covers/'.length);
  if(!ID.test(id))fail(404,'プレイリストが見つかりません');
  const a=await user(db,req,method!=='GET');
  const p=await db.prepare("SELECT owner_id,visibility FROM playlists WHERE id=? AND (owner_id=? OR visibility IN ('public','unlisted'))").bind(id,a?.id||'').first();
  if(!p)fail(404,'プレイリストが見つかりません');
  if(method==='GET'){const r=await db.prepare('SELECT cover FROM playlist_covers WHERE playlist_id=?').bind(id).first();return json({cover:r?.cover||''},200)}
  if(method==='PUT'){
   if(p.owner_id!==a.id)fail(404,'プレイリストが見つかりません');
   const b=await body(req),c=b.cover;
   if(typeof c!=='string'||!(c===''||/^#[0-9a-f]{6}$/i.test(c)||(c.length<=90000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(c))))fail(400,'カバー画像が不正です');
   await db.prepare('INSERT INTO playlist_covers(playlist_id,cover) VALUES(?,?) ON CONFLICT(playlist_id) DO UPDATE SET cover=excluded.cover').bind(id,c).run();
   return json({cover:c},200);
  }
 }
 if(path==='/api/likes'&&method==='GET'){
  const a=await user(db,req,true),r=await db.prepare('SELECT track_json FROM favorite_tracks WHERE user_id=? ORDER BY created_at DESC LIMIT 500').bind(a.id).all();
  return json({items:r.results.map(x=>JSON.parse(x.track_json))},200);
 }
 const vid=path.slice('/api/likes/'.length);
 if(path.startsWith('/api/likes/')&&/^(sm|so|nm)\d{1,20}$/.test(vid)){
  const a=await user(db,req,true);
  if(method==='PUT'){
   const b=await body(req),t=tracks([b.track])[0];if(t.id!==vid)fail(400,'動画IDが不正です');
   await db.prepare('INSERT OR IGNORE INTO favorite_tracks(user_id,video_id,track_json) SELECT ?,?,? WHERE (SELECT count(*) FROM favorite_tracks WHERE user_id=?)<500').bind(a.id,vid,JSON.stringify(t),a.id).run();
  }else if(method==='DELETE')await db.prepare('DELETE FROM favorite_tracks WHERE user_id=? AND video_id=?').bind(a.id,vid).run();
  else if(method!=='GET')fail(404,'Not found');
  return json({liked:!!await db.prepare('SELECT 1 AS ok FROM favorite_tracks WHERE user_id=? AND video_id=?').bind(a.id,vid).first()},200);
 }
 fail(404,'Not found');
}
