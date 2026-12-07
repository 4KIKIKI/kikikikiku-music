import {metadata,recommendations,uploaders,uploaderVideos} from './discovery.js';
// Browser origins allowed for the published app and local development.
const ALLOWED = new Set(['https://4kikiki.github.io','http://localhost:8766','http://127.0.0.1:8766']);
import {cloud} from './cloud.js';
import {googleKeyHealth} from './google.js';
import {audioRoute} from './audio.js';
const BUILD='v26';
export default {
  async fetch(req, env, ctx) {
    const u=new URL(req.url), origin=req.headers.get('Origin');
    const cors={'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS','Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Headers':'Content-Type, Authorization','Cache-Control':'no-store'};
    if(origin&&ALLOWED.has(origin))cors['Access-Control-Allow-Origin']=origin;
    const json=(o,status)=>new Response(JSON.stringify(o),{status,headers:cors});
    if(origin&&!ALLOWED.has(origin))return json({meta:{status:403}},403);
    if(u.pathname.startsWith('/hls/'))return audioRoute(req,u,cors,ctx);
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    if(req.method==='GET'&&u.pathname==='/version')return json({version:BUILD,auth:'jose',audio:'hls',service:'KikikiKu Music'},200);
    if(req.method==='GET'&&u.pathname==='/health') {
      try {
        if(!env.DB) return json({status:'error',database:'not_bound'},503);
        await env.DB.prepare('SELECT 1 AS ok').first();
        const tables=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','playlists')").all();
        return json({status:'ok',database:'connected',schema:tables.results.length===2?'ready':'not_initialized',version:BUILD,...(u.searchParams.get('google')==='1'?{google:await googleKeyHealth()}: {})},200);
      } catch {return json({status:'error',database:'unavailable'},503)}
    }
    if(req.method==='GET'&&u.pathname==='/uploaders')return uploaders(u,json);
    if(req.method==='GET'&&u.pathname==='/uploader-videos')return uploaderVideos(u,json);
    if(req.method==='GET'&&u.pathname==='/metadata')return metadata(u,json);
    if(req.method==='GET'&&u.pathname==='/recommendations')return recommendations(u,json);
    if(u.pathname.startsWith('/api/'))return cloud(req,env,json);
    if(req.method!=='GET'||u.pathname!=='/search')return json({meta:{status:404}},404);
    if(!u.searchParams.get('q')||u.searchParams.get('q').length>500)return json({meta:{status:400,errorMessage:'Invalid query'}},400);
    try {
      const p=new URLSearchParams(u.search);
      p.set('_limit',String(Math.min(50,Math.max(1,Number(p.get('_limit'))||50))));
      p.set('_context','kikikikiku-music-personal');
      const r=await fetch('https://snapshot.search.nicovideo.jp/api/v2/snapshot/video/contents/search?'+p,{headers:{'User-Agent':'KIKIKIKIKU-MUSIC-personal/1.0'}});
      return new Response(r.body,{status:r.status,headers:cors});
    } catch {return json({meta:{status:502,errorMessage:'Upstream unavailable'}},502)}
  }
};
