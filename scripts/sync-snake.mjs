import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const projectRoot=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const release=JSON.parse(readFileSync(join(projectRoot,"src/snake-release.json"),"utf8"));
const sourceArg=process.argv[2];
if(!sourceArg){console.error("Usage: node scripts/sync-snake.mjs /path/to/boroscode-snake");process.exit(2);}
const sourceRoot=resolve(sourceArg);
const git=(...args)=>execFileSync("git",["-C",sourceRoot,...args],{encoding:"utf8"}).trim();
const commit=git("rev-parse","HEAD");
if(commit!==release.sourceCommit)throw Error("Snake repository must be at pinned commit "+release.sourceCommit+"; found "+commit);
if(git("status","--porcelain","--","public"))throw Error("Snake public source tree has uncommitted changes");
const targetRoot=join(projectRoot,release.targetPath);
mkdirSync(targetRoot,{recursive:true});
for(const f of release.files){
 const content=readFileSync(join(sourceRoot,release.sourcePath,f),"utf8");
 const target=join(targetRoot,f);
 if(f==="index.html"||f==="styles.css"){console.log("Skipping "+f+": BorosCode portal wrapper contains approved UI integration changes");continue;}
 writeFileSync(target,content,"utf8");
 console.log("Synced "+f+" from "+commit.slice(0,12));
}
console.log("Review the resulting diff before committing. Do not copy secrets or the Snake repository's Git metadata.");
