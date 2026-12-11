import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const release = JSON.parse(readFileSync(join(root, 'src/raytracing-release.json'), 'utf8'));
if (!process.argv[2]) throw new Error('Használat: node scripts/sync-raytracing.mjs /helyi/boroscode-raytracing');
const source = resolve(process.argv[2]);
const git = (...args) => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8' }).trim();

if (git('rev-parse', 'HEAD') !== release.sourceCommit) {
  throw new Error('A Sugárkövetés forrásrepót a rögzített commitra kell állítani.');
}
if (git('status', '--porcelain', '--', release.sourcePath)) {
  throw new Error('A forrásmappában nem commitolt változások vannak.');
}

const files = Object.entries(release.files).map(([name, hash]) => {
  const content = readFileSync(join(source, release.sourcePath, name));
  if (createHash('sha256').update(content).digest('hex') !== hash) {
    throw new Error(`A fájl eltér a release-manifesztben rögzített verziótól: ${name}`);
  }
  return [name, content];
});
const target = join(root, release.targetPath);
mkdirSync(target, { recursive: true });
for (const [name, content] of files) writeFileSync(join(target, name), content);
