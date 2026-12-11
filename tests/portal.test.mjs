import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validate,renderHome,renderDetail,sitemap} from "../scripts/portal-render.mjs";
const list=JSON.parse(readFileSync(new URL("../src/projects.json",import.meta.url),"utf8"));
test("registry has unique safe ids, slugs, order and correct live links",()=>{
 const visible=validate(list);
 assert.ok(visible.length>=5);
 assert.equal(visible.find(x=>x.slug==="otthontar").href,"/otthontar/");
 assert.equal(visible.find(x=>x.slug==="snake").live,true);
 assert.equal(visible.every(x=>x.visibility==="public"),true);
});
test("rejects duplicated ids/slugs, JS injection and premature links",()=>{
 const duplicate=structuredClone(list);duplicate[1].slug=duplicate[0].slug;
 assert.throws(()=>validate(duplicate),/slug/);
 const unsafe=structuredClone(list);unsafe[1].href="javascript:alert(1)";unsafe[1].live=true;unsafe[1].actionLabel="Start";
 assert.throws(()=>validate(unsafe));
 const future=structuredClone(list);future.find(project=>!project.live).status="available";assert.throws(()=>validate(future));
});
test("live Snake and Otthontar cards link to deployed static and backend paths",()=>{
 const html=renderHome(list);
 assert.match(html,/href="\/otthontar\/"/);
 assert.match(html,/href="\/snake\/"/);
 for(const p of validate(list))assert.ok(html.includes('href="/projektek/'+p.slug+'/"'));
 assert.ok(html.includes('class="project-grid"'));
});
test("details safely escape markup and use canonical absolute CSS paths",()=>{
 const p={...list[1],summary:"<script>alert(1)</script>"};
 const html=renderDetail(p);
 assert.ok(html.includes("&lt;script&gt;"));
 assert.ok(!html.includes("<script>"));
 assert.ok(html.includes('href="/styles.css"'));
 assert.ok(html.includes("https://boroscode.com/projektek/snake/"));
});
test("sitemap includes only public detail pages and no protected inventory path",()=>{
 const xml=sitemap(list);
 assert.ok(xml.includes("https://boroscode.com/projektek/snake/"));
 assert.ok(!xml.includes("https://boroscode.com/otthontar/"));
});
test("Worker and Wrangler remain scoped to Otthontar",()=>{
 const worker=readFileSync(new URL("../src/worker.js",import.meta.url),"utf8");
 const wrangler=readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8");
 assert.ok(worker.includes("/otthontar"));
 assert.ok(wrangler.includes('"/otthontar/*"'));
 assert.ok(!wrangler.includes('"/snake/*"'));
});

test('the Lakberendező card and details link to the protected Otthontár module', () => {
 const planner=validate(list).find(project=>project.id==='lakberendezo');
 const entry='/otthontar/lakberendezo/';
 assert.equal(planner.href,entry);
 assert.equal(planner.kind,'dynamic');
 for (const html of [renderHome(list),renderDetail(planner)]) {
  assert.ok(html.includes(`href="${entry}"`));
 }
 assert.ok(sitemap(list).includes('https://boroscode.com/projektek/lakberendezo/'));
 assert.ok(!sitemap(list).includes(entry));
});
