import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../src/worker.js';
const host='https://boroscode.com', root='/otthontar', auth=root+'/oauth2/authorization/boroscode', callback=root+'/login/oauth2/code/boroscode', back=root+'/logout/connect/back-channel/boroscode';
const env={OTTHONTAR_ACCESS_CLIENT_ID:'fixture',OTTHONTAR_ACCESS_CLIENT_SECRET:'fixture',OTTHONTAR_OIDC_ENABLED:'true'};
const idp='https://auth.boroscode.com/realms/boroscode/protocol/openid-connect/';
const params=new URLSearchParams({client_id:'otthontar',redirect_uri:host+callback,response_type:'code',state:'fixture',nonce:'fixture',code_challenge:'fixture',code_challenge_method:'S256',scope:'openid'});
test('new endpoints are opt-in and exact-method only',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>new Response('ok'));
 for(const p of [auth,callback,back])assert.equal((await worker.fetch(new Request(host+p),{...env,OTTHONTAR_OIDC_ENABLED:'false'})).status,404);
 for(const p of [auth+'/fake',callback+'/fake',back+'/fake'])assert.equal((await worker.fetch(new Request(host+p),env)).status,404);
 assert.equal((await worker.fetch(new Request(host+auth,{method:'POST'}),env)).status,404);
 assert.equal((await worker.fetch(new Request(host+callback,{method:'POST'}),env)).status,404);
 assert.equal((await worker.fetch(new Request(host+back),env)).status,404);
 assert.equal(fetch.mock.callCount(),0);
 assert.equal((await worker.fetch(new Request(host+callback+'?code=fixture&state=fixture'),env)).status,200);
 assert.equal((await worker.fetch(new Request(host+back,{method:'POST',body:'logout_token=fixture'}),env)).status,200);
});
test('authorization redirect and cookie scope are narrowly checked',async t=>{
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.equal(options.redirect,'manual');assert.equal(options.cache,'no-store');
  assert.equal(options.headers.get('Cookie'),'JSESSIONID=legacy; OTHSESSION=central');
  const headers=new Headers({Location:idp+'auth?'+params});
  headers.append('Set-Cookie','OTHSESSION=new; Path=/otthontar; Secure; HttpOnly; SameSite=Lax');
  headers.append('Set-Cookie','OTHSESSION=bad; Path=/; Secure; HttpOnly; SameSite=Lax');
  headers.append('Set-Cookie','CF_Authorization=secret; Secure');
  return new Response(null,{status:302,headers});
 });
 const res=await worker.fetch(new Request(host+auth,{headers:{Cookie:'MAVSESSION=mav; JSESSIONID=legacy; OTHSESSION=central'}}),env);
 assert.equal(res.status,302);assert.equal(res.headers.get('Location'),idp+'auth?'+params);
 assert.deepEqual(res.headers.getSetCookie(),['OTHSESSION=new; Path=/otthontar; Secure; HttpOnly; SameSite=Lax']);
});
test('wrong client, callback or external redirect never forwarded',async t=>{
 let target;
 t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:302,headers:{Location:target}}));
 for(const value of [idp+'auth?'+new URLSearchParams({...Object.fromEntries(params),client_id:'mav-tracker'}),idp+'auth?'+new URLSearchParams({...Object.fromEntries(params),redirect_uri:'https://evil.example/'}),'https://evil.example/',idp+'auth?'+params+'&redirect_uri=https://evil.example/']){
  target=value;const res=await worker.fetch(new Request(host+auth),env);assert.equal(res.status,503);assert.equal(res.headers.get('Location'),null);
 }
 target=idp+'auth?'+params;
 assert.equal((await worker.fetch(new Request(host+root+'/api/items'),env)).status,503);
});
test('logout only accepts exact realm endpoint and return path',async t=>{
 let target=idp+'logout?'+new URLSearchParams({post_logout_redirect_uri:host+root+'/auth/login',id_token_hint:'fixture'});
 t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:302,headers:{Location:target}}));
 const request=()=>new Request(host+root+'/logout',{method:'POST'});
 assert.equal((await worker.fetch(request(),env)).headers.get('Location'),target);
 target=idp+'logout?'+new URLSearchParams({post_logout_redirect_uri:'https://evil.example/',id_token_hint:'fixture'});
 assert.equal((await worker.fetch(request(),env)).status,503);
});
