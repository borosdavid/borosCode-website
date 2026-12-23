import {readFileSync, mkdirSync, writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve, join} from "node:path";
import {validate,renderHome,renderDetail,renderLogin,sitemap} from "./portal-render.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const list=JSON.parse(readFileSync(join(root,"src/projects.json"),"utf8"));
const visible=validate(list);
const verify=process.argv.includes("--verify");
function emit(relative,text){
 const path=join(root,"public",relative);
 if(verify){
  const found=readFileSync(path,"utf8");
  if(found!==text)throw Error("Generated file is outdated: "+relative);
 } else {
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,text,"utf8");
 }
}
emit("index.html",renderHome(list));
emit("belepes/index.html",renderLogin(list));
for(const p of visible)emit("projektek/"+p.slug+"/index.html",renderDetail(p));
emit("sitemap.xml",sitemap(list));
console.log((verify?"Verified ":"Generated ")+(visible.length+3)+" portal files");
