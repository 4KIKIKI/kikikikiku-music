// Google ID token verification using the Cloudflare-compatible JOSE library.
import {createLocalJWKSet,jwtVerify} from 'jose';
export const GOOGLE_CLIENT_ID="49773681491-gt631hitina0d5fbqt8cmnmqtqbv9l4f.apps.googleusercontent.com";
const JWKS_URL='https://www.googleapis.com/oauth2/v3/certs';
let cached=null,expires=0,lastFetch=0;
async function fetchGoogleKeys(){
 const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),10000);
 try{
  // Workers supports manual redirect handling even on older compatibility dates.
  // Reject all non-200 responses; never follow a redirect or trust another host.
  let r;
  try{r=await fetch(JWKS_URL,{method:'GET',headers:{Accept:'application/json'},redirect:'manual',signal:controller.signal});}
  catch(e){const error=Error('Google keys unavailable');error.stage=controller.signal.aborted?'timeout':'network';throw error}
  if(r.status!==200){const error=Error('Google keys unavailable');error.stage='http';error.http=r.status;throw error}
  let data;try{data=await r.json()}catch{const error=Error('Google keys unavailable');error.stage='json';throw error}
  if(!Array.isArray(data?.keys)||!data.keys.some(k=>k.kty==='RSA'&&k.n&&k.e&&k.kid)){const error=Error('Google keys unavailable');error.stage='no_rsa_key';throw error}
  const m=/max-age=(\d+)/i.exec(r.headers.get('Cache-Control')||'');
  const ttl=Math.max(0,Math.min(86400,m?Number(m[1]):300));
  return {data,ttl};
 }finally{clearTimeout(timer)}
}
async function getKeys(force=false){
 if(!force&&cached&&Date.now()<expires)return cached;
 const {data,ttl}=await fetchGoogleKeys();
 cached=createLocalJWKSet(data);lastFetch=Date.now();expires=lastFetch+ttl*1000;
 return cached;
}
export async function verifyGoogle(token,nonce){
 if(typeof token!=='string'||token.length>16000||!/^[0-9a-f]{64}$/.test(nonce))throw Error('Invalid token');
 let claims;
 try{
  const options={
   algorithms:['RS256'],
   issuer:['https://accounts.google.com','accounts.google.com'],
   audience:GOOGLE_CLIENT_ID,
   requiredClaims:['sub','exp','iat','nonce'],
   maxTokenAge:'1h',
   clockTolerance:30
  };
  let result;
  try{result=await jwtVerify(token,await getKeys(),options)}
  catch(e){
   if(e.code!=='ERR_JWKS_NO_MATCHING_KEY'||Date.now()-lastFetch<10000)throw e;
   result=await jwtVerify(token,await getKeys(true),options);
  }
  claims=result.payload;
 }catch(e){
  if(e.message==='Google keys unavailable')throw e;
  const map={ERR_JWT_EXPIRED:'Invalid time',ERR_JWS_SIGNATURE_VERIFICATION_FAILED:'Invalid signature',ERR_JWKS_NO_MATCHING_KEY:'Unknown signing key',ERR_JWKS_TIMEOUT:'Google keys unavailable',ERR_JWKS_INVALID:'Google keys unavailable',ERR_JWS_INVALID:'Invalid token',ERR_JWT_INVALID:'Invalid token',ERR_JOSE_ALG_NOT_ALLOWED:'Invalid header',ERR_JWKS_MULTIPLE_MATCHING_KEYS:'Unknown signing key'};
  if(e.code==='ERR_JWT_CLAIM_VALIDATION_FAILED'){
   const reasons={aud:'Invalid audience',iss:'Invalid issuer',iat:'Invalid time',exp:'Invalid time',nbf:'Invalid time',nonce:'Invalid nonce',sub:'Invalid subject'};
   throw Error(reasons[e.claim]||'Invalid claims');
  }
  if(e instanceof TypeError)throw Error('Google keys unavailable');
  throw Error(map[e.code]||'Verification runtime error');
 }
 if(claims.azp&&claims.azp!==GOOGLE_CLIENT_ID)throw Error('Invalid audience');
 if(claims.nonce!==nonce)throw Error('Invalid nonce');
 if(typeof claims.sub!=='string'||!claims.sub.length||claims.sub.length>255)throw Error('Invalid subject');
 if(!Number.isFinite(claims.exp)||!Number.isFinite(claims.iat))throw Error('Invalid time');
 return {sub:claims.sub,exp:claims.exp};
}

export async function googleKeyHealth(){
 try{
  const {data}=await fetchGoogleKeys();
  const key=data.keys.find(k=>k.kty==='RSA'&&k.n&&k.e&&k.kid);
  try{await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);}
  catch{return {status:'key_import_failed'};}
  return {status:'ok'};
 }catch(e){return {status:'fetch_failed',stage:e.stage||'runtime',...(Number.isInteger(e.http)?{http:e.http}:{})};}
}
