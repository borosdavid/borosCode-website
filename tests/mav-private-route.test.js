import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
const origin='https://boroscode.com';
const env={MAV_ROUTE_ENABLED:'true',ASSETS:{fetch:()=>new Response('assets')}};
const req=(p,headers={},method='GET')=>new Request(origin+p,{headers,method});
test('MAV disabled by default; no auth challenge or network',async()=>{
 assert.equal((await worker.fetch(req('/mav-tracker/'),{})).status,503);
});
test('MAV rejects anonymous, write, unknown paths',async()=>{
 assert.equal((await worker.fetch(req('/mav-tracker/'),env)).status,401);
 assert.equal((await worker.fetch(req('/mav-tracker/'),env)).headers.get('www-authenticate').startsWith('Basic'),true);
 assert.equal((await worker.fetch(req('/mav-tracker/api/v1/manifest',{},'POST'),env)).status,405);
 assert.equal((await worker.fetch(req('/mav-tracker/admin'),env)).status,404);
 assert.equal((await worker.fetch(req('/mav-tracker/assets/%2fetc.js'),env)).status,404);
});
test('MAV forwards only Basic auth to fixed gateway and strips cookies',async(t)=>{
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(url.origin,'https://mav-origin.boroscode.com');
  assert.equal(url.pathname,'/mav-tracker/api/v1/manifest');
  assert.equal(options.headers.get('authorization'),'Basic dGVzdDp0ZXN0');
  assert.equal(options.headers.has('cookie'),false);
  assert.equal(options.redirect,'manual');
  return new Response('ok',{headers:{'Set-Cookie':'x=y','Cache-Control':'public, max-age=100'}});
 });
 const r=await worker.fetch(req('/mav-tracker/api/v1/manifest',{Authorization:'Basic dGVzdDp0ZXN0',Cookie:'JSESSIONID=private'}),env);
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.has('set-cookie'),false);
});
test('origin rejection and redirects do not disclose data',async(t)=>{
 t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:302,headers:{Location:'https://example.com'}}));
 assert.equal((await worker.fetch(req('/mav-tracker/',{Authorization:'Basic dGVzdDp0ZXN0'}),env)).status,502);
});
test('unrelated route still uses existing assets',async()=>assert.equal(await (await worker.fetch(req('/snake/'),env)).text(),'assets'));
