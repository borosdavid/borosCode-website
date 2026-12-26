import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {renderLogin,renderHome,renderDetail,validateAuthNavigation,sitemap} from "../scripts/portal-render.mjs";
import worker from "../src/worker.js";
const list=JSON.parse(readFileSync(new URL("../src/projects.json",import.meta.url),"utf8"));
const config=JSON.parse(readFileSync(new URL("../src/auth-navigation.json",import.meta.url),"utf8"));
test("public navigation offers three equal BorosCode account entry cards",()=>{
 const html=renderLogin(list);
 assert.equal(html,readFileSync(new URL("../public/belepes/index.html",import.meta.url),"utf8"));
 assert.deepEqual(validateAuthNavigation(list).map(e=>[e.id,e.href]),[["mav","/mav-tracker/"],["otthontar","/otthontar/"],["lakberendezo","/otthontar/lakberendezo/"]]);
 assert.equal((html.match(/<article class="auth-card"/g)??[]).length,3);
 assert.match(html,/Mindhárom alkalmazás BorosCode-fiókkal használható\./);
 for(const [label,href] of [
  ["MÁV Tracker megnyitása","/mav-tracker/"],
  ["Otthontár megnyitása","/otthontar/"],
  ["Lakberendező megnyitása","/otthontar/lakberendezo/"]
 ])assert.ok(html.includes(`<a class="button" href="${href}">${label}</a>`));
 assert.ok(!html.includes('href="'+config.accountUrl+'"'));
 assert.doesNotMatch(html,/Fiókkezelés|Belépés a meglévő fiókkal|Otthontár-fiók/);
 assert.doesNotMatch(html,/<script|<form|<input|Bejelentkezve|csrfToken|client.secret/i);
 assert.ok(!sitemap(list).includes("/belepes/"));
});
test("only fixed HTTPS account page can be enabled; all unapproved destinations fail closed",()=>{
 const withAccount={...config,accountAvailable:true};assert.ok(renderLogin(list,withAccount).includes('href="'+config.accountUrl+'"'));
 for(const url of ["https://evil.example/","https://auth.boroscode.com/realms/other/account/","https://auth.boroscode.com/realms/boroscode/account/?redirect=evil","http://auth.boroscode.com/realms/boroscode/account/"])assert.throws(()=>renderLogin(list,{...withAccount,accountUrl:url}));
 for(const url of ["//evil.example/","https://evil.example/","/otthontar/api/","/mav-tracker/?redirect=evil","/snake/"]){
  const copy=structuredClone(config);copy.entries[0].href=url;assert.throws(()=>renderLogin(list,copy));
 }
 const fake=structuredClone(config);fake.entries[1].id="mav";assert.throws(()=>renderLogin(list,fake));
 const altered=structuredClone(list);altered.find(p=>p.id==="mav").href="/admin/";assert.throws(()=>renderLogin(altered));
});
test("home and all detail pages link to the public login navigation without changing public app links",()=>{
 for(const page of [renderHome(list),...list.map(renderDetail)])assert.match(page,/href="\/belepes\/">Belépés/);
 const home=renderHome(list);
 for(const p of list.filter(p=>p.live))assert.ok(home.includes('href="'+p.href+'"'));
 const redirects=readFileSync(new URL("../public/_redirects",import.meta.url),"utf8");
 assert.match(redirects,/^\/mav-tracker\/ https:\/\/mav-origin\.boroscode\.com\/mav-tracker\/ 302$/m);
});
test("login navigation is served as a static asset and never proxies cookies or fetches IdP",async()=>{
 const env={ASSETS:{fetch:async req=>{
  assert.equal(new URL(req.url).pathname,"/belepes/");
  return new Response("static");
 }}};
 assert.equal(await (await worker.fetch(new Request("https://boroscode.com/belepes/?redirect=https://evil.example",{headers:{Cookie:"JSESSIONID=fixture"}}),env)).text(),"static");
 const headers=readFileSync(new URL("../public/_headers",import.meta.url),"utf8").split("/snake/*")[0];
 assert.match(headers,/default-src 'none'/);assert.match(headers,/form-action 'none'/);assert.doesNotMatch(headers,/script-src/);
});
