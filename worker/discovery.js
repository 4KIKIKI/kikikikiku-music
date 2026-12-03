const SNAP='https://snapshot.search.nicovideo.jp/api/v2/snapshot/video/contents/search';
const UA={'User-Agent':'KikikiKu-Music-personal/1.0'};
const valid=s=>/^(sm|so|nm)\d{1,20}$/.test(s);
const fields='contentId,title,thumbnailUrl,lengthSeconds,tags,userId,channelId,startTime';
async function snapshot(p){p.set('_context','kikikikiku-music-personal');const r=await fetch(SNAP+'?'+p,{headers:UA,redirect:'manual'});if(!r.ok)throw Error('snapshot');const j=await r.json();if(!Array.isArray(j.data))throw Error('snapshot data');return j.data}
function decode(s){return String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,x)=>{if(x[0]==='#'){try{return String.fromCodePoint(x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):Number(x.slice(1)))}catch{return ''}}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[x.toLowerCase()]||''})}
async function thumb(id){try{const r=await fetch('https://ext.nicovideo.jp/api/getthumbinfo/'+id,{headers:UA,redirect:'manual'});if(!r.ok)return null;const s=await r.text();if(!/<nicovideo_thumb_response\s+status="ok"/.test(s))return null;const get=k=>decode((s.match(new RegExp('<'+k+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+k+'>'))||[])[1]);const len=get('length').split(':').reduce((a,b)=>a*60+Number(b),0);return {contentId:id,title:get('title'),thumbnailUrl:get('thumbnail_url').replace(/^http:/,'https:'),lengthSeconds:len||0,tags:[...s.matchAll(/<tag(?:\s[^>]*)?>([\s\S]*?)<\/tag>/g)].map(m=>decode(m[1])).join(' '),userId:Number(get('user_id'))||null,channelId:Number(get('ch_id'))||null,startTime:get('first_retrieve')}}catch{return null}}
export async function metadata(u,json){
 const ids=[...new Set((u.searchParams.get('ids')||'').split(',').filter(valid))].slice(0,12);if(!ids.length)return json({items:[]},200);
 let found=[];try{const p=new URLSearchParams({q:'',targets:'title',fields,_sort:'-startTime',_limit:String(ids.length)});ids.forEach((id,i)=>p.append('filters[contentId]['+i+']',id));found=(await snapshot(p)).filter(x=>ids.includes(x.contentId)&&x.title)}catch{}
 const missing=ids.filter(id=>!found.some(x=>x.contentId===id));for(let i=0;i<missing.length;i+=4){const r=await Promise.all(missing.slice(i,i+4).map(thumb));found.push(...r.filter(x=>x?.title))}
 return json({items:found},200)
}
export async function recommendations(u,json){
 const tag=(u.searchParams.get('tag')||'').slice(0,100),uid=u.searchParams.get('user'),kind=u.searchParams.get('kind');
 const p=new URLSearchParams({q:tag||'VOCALOID',targets:'tagsExact',fields,_sort:kind==='popular'?'-viewCounter':'-startTime',_limit:'20'});
 // Explicit music tag query avoids empty-query and obsolete genre filters.
 if(kind==='creator'){
  if(!/^\d{1,15}$/.test(uid||''))return json({items:[]},200);
  try{
   const r=await fetch('https://nvapi.nicovideo.jp/v2/users/'+uid+'/videos?sortKey=registeredAt&sortOrder=desc&pageSize=20&page=1',{headers:{...UA,'X-Frontend-ID':'6','X-Frontend-Version':'0'},redirect:'manual'});
   if(r.ok){const j=await r.json();const items=(j.data?.items||[]).map(x=>x.essential||x.video||x).filter(x=>valid(x.id)&&x.title).map(x=>({contentId:x.id,title:x.title,thumbnailUrl:x.thumbnail?.url||x.thumbnail?.middleUrl||x.thumbnail?.largeUrl||'',lengthSeconds:x.duration||0,userId:Number(uid),startTime:x.registeredAt||''}));if(items.length)return json({items},200);
    const ids=(j.data?.items||[]).map(x=>x.essential?.id||x.video?.id||x.id).filter(valid).slice(0,12);if(ids.length){const u=new URL('https://local.invalid/metadata');u.searchParams.set('ids',ids.join(','));return metadata(u,json)}
   }
  }catch{}
  return json({items:[]},200);
 }
 try{let items=await snapshot(p);return json({items},200)}catch{try{p.set('fields','contentId,title,thumbnailUrl,lengthSeconds');p.set('targets','tags');return json({items:await snapshot(p)},200)}catch{return json({items:[],error:'音楽情報の取得に失敗しました'},502)}}
}
