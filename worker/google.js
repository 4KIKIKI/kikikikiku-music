// Google ID token verification using the Cloudflare-compatible JOSE library.
import {createRemoteJWKSet,jwtVerify} from 'jose';
export const GOOGLE_CLIENT_ID="49773681491-gt631hitina0d5fbqt8cmnmqtqbv9l4f.apps.googleusercontent.com";
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'),{timeoutDuration:10000,cooldownDuration:10000});
export async function verifyGoogle(token,nonce){
 if(typeof token!=='string'||token.length>16000||!/^[0-9a-f]{64}$/.test(nonce))throw Error('Invalid token');
 let claims;
 try{
  const result=await jwtVerify(token,keys,{
   algorithms:['RS256'],
   issuer:['https://accounts.google.com','accounts.google.com'],
   audience:GOOGLE_CLIENT_ID,
   requiredClaims:['sub','exp','iat','nonce'],
   maxTokenAge:'1h',
   clockTolerance:30
  });
  claims=result.payload;
 }catch(e){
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
  const r=await fetch('https://www.googleapis.com/oauth2/v3/certs',{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!r.ok)return {status:'upstream_error',http:r.status};
  const d=await r.json(),key=d.keys?.find(k=>k.kty==='RSA'&&k.n&&k.e);
  if(!key)return {status:'no_rsa_key'};
  try{await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);}
  catch{return {status:'key_import_failed'};}
  return {status:'ok'};
 }catch{return {status:'fetch_failed'};}
}
