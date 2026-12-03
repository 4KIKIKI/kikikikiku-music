// Google ID-token validation for the Google Identity Services popup flow.
export const GOOGLE_CLIENT_ID="49773681491-gt631hitina0d5fbqt8cmnmqtqbv9l4f.apps.googleusercontent.com";
const JWKS='https://www.googleapis.com/oauth2/v3/certs';
let keys=[],expires=0;
function decode(s){
 if(typeof s!=='string'||!s.length||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)throw Error('Invalid base64url');
 return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
}
const parse=s=>JSON.parse(new TextDecoder().decode(decode(s)));
async function getKey(kid){
 const now=Date.now();
 if(now>=expires||!keys.some(k=>k.kid===kid)){
  const r=await fetch(JWKS,{headers:{Accept:'application/json'},redirect:'error'});
  if(!r.ok)throw Error('Google keys unavailable');
  const data=await r.json();
  if(!Array.isArray(data.keys))throw Error('Invalid keys');
  keys=data.keys;
  const m=/max-age=(\d+)/i.exec(r.headers.get('Cache-Control')||'');
  expires=now+Math.min(86400,m?Number(m[1]):300)*1000;
 }
 const jwk=keys.find(k=>k.kid===kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
 if(!jwk)throw Error('Unknown signing key');
 return crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
}
export async function verifyGoogle(token,nonce){
 if(typeof token!=='string'||token.length>16000||!/^[0-9a-f]{64}$/.test(nonce))throw Error('Invalid token');
 const parts=token.split('.');if(parts.length!==3)throw Error('Invalid token');
 const [h,p,s]=parts,header=parse(h),claims=parse(p),now=Math.floor(Date.now()/1000);
 if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>200||header.crit)throw Error('Invalid header');
 if(!['accounts.google.com','https://accounts.google.com'].includes(claims.iss))throw Error('Invalid issuer');
 if(claims.aud!==GOOGLE_CLIENT_ID||(claims.azp&&claims.azp!==GOOGLE_CLIENT_ID))throw Error('Invalid audience');
 if(!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||claims.iat<now-3600)throw Error('Invalid time');
 if(claims.nonce!==nonce)throw Error('Invalid nonce');
 if(typeof claims.sub!=='string'||!claims.sub.length||claims.sub.length>255)throw Error('Invalid subject');
 const key=await getKey(header.kid);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p)))throw Error('Invalid signature');
 return {sub:claims.sub,exp:claims.exp};
}
