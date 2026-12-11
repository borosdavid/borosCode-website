import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
const source=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const manifest=JSON.parse(source("src/snake-release.json"));
const projects=JSON.parse(source("src/projects.json"));
test("Snake version is pinned to a full commit and the game is shipped as assets",()=>{
 assert.match(manifest.sourceCommit,/^[0-9a-f]{40}$/);
 assert.equal(manifest.repository,"borosdavid/boroscode-snake");
 assert.deepEqual(manifest.files,["index.html","styles.css","game.js","session.js","ui.js"]);
 for(const file of manifest.files)assert.ok(existsSync(new URL("../public/snake/"+file,import.meta.url)),file);
});
test("Snake card launches the static game, Otthontar remains unchanged",()=>{
 const snake=projects.find(x=>x.slug==="snake");
 const inventory=projects.find(x=>x.slug==="otthontar");
 assert.equal(snake.live,true);assert.equal(snake.href,"/snake/");
 assert.equal(snake.actionLabel,"Snake játék indítása");
 assert.equal(inventory.href,"/otthontar/");
 assert.equal(inventory.live,true);
 const html=source("public/index.html");
 assert.match(html,/href="\/snake\/"/);
 assert.match(html,/href="\/otthontar\/"/);
});
test("Snake loads all relative modules and styles under its own path",()=>{
 const page=source("public/snake/index.html");
 assert.match(page,/href="\.\/styles\.css"/);
 assert.match(page,/src="\.\/ui\.js"/);
 assert.match(page,/href="\/#projektek"/);
 assert.match(page,/href="https:\/\/boroscode.com\/snake\/"/);
 assert.doesNotMatch(page,/serviceWorker|manifest\.webmanifest/);
 const ui=source("public/snake/ui.js");
 const session=source("public/snake/session.js");
 assert.match(ui,/from "\.\/game\.js"/);
 assert.match(ui,/from "\.\/session\.js"/);
 assert.match(session,/from "\.\/game\.js"/);
});
test("Snake needs neither a backend nor authentication, and does not register root scope",()=>{
 const js=["game.js","session.js","ui.js"].map(p=>source("public/snake/"+p)).join("\n");
 assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|navigator\.serviceWorker|JSESSIONID|otthontar|localStorage|indexedDB/i);
});
test("CSP permits scripts only on the two static app paths",()=>{
 const headers=source("public/_headers");
 assert.match(headers,/\/snake\/\*\s*\n\s*! Content-Security-Policy\s*\n\s*Content-Security-Policy:.*script-src 'self'/);
 // Cloudflare joins matching header names unless the specific rule explicitly detaches it.
 const modules = headers.trim().split(/\n\s*\n/).filter(block => block.includes("script-src"));
 assert.deepEqual(modules.map(block => block.split("\n")[0]).sort(), ["/raytracing/*", "/snake/*"]);
 for (const block of modules) assert.match(block, /! Content-Security-Policy/);
 assert.match(headers,/^\/\*\s*\n\s*Content-Security-Policy: default-src 'none'; style-src 'self'/);
 const worker=source("src/worker.js"), wrangler=source("wrangler.jsonc");
 assert.match(wrangler,/"\/otthontar\/\*"/);
 assert.doesNotMatch(wrangler,/"\/snake\/\*"/);
 assert.match(worker,/otthontar/);
});
