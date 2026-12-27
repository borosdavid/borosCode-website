import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const config = JSON.parse(read('src/raytracing-release.json'));
const projects = JSON.parse(read('src/projects.json'));

test('a statikus Sugárkövetés-szerkesztő elérhető a portál két belépési pontjáról', () => {
  const project = projects.find(project => project.id === 'raytracing');
  assert.equal(project.href, '/raytracing/');
  assert.equal(project.kind, 'static');
  for (const path of ['public/index.html', 'public/projektek/sugarkovetes/index.html']) {
    assert.match(read(path).toString(), /href="\/raytracing\/"/);
  }
  assert.match(read('public/raytracing/index.html').toString(), /src="\.\/editor\.mjs"/);
});

test('a portálon a forrásrepó rögzített statikus fájljai vannak', () => {
  assert.match(config.sourceCommit, /^[a-f0-9]{40}$/);
  assert.deepEqual(readdirSync(new URL('../' + config.targetPath, import.meta.url)).sort(), Object.keys(config.files).sort());
  for (const [name, hash] of Object.entries(config.files)) {
    assert.equal(createHash('sha256').update(read(config.targetPath + '/' + name)).digest('hex'), hash, name);
  }
});

test('a renderelő moduljait az útvonal saját tartalombiztonsági szabálya engedi', () => {
  const sections = read('public/_headers').toString().trim().split(/\n\s*\n/);
  const ray = sections.find(section => section.startsWith('/raytracing/*\n'));
  assert.ok(ray);
  assert.match(ray, /! Content-Security-Policy/);
  assert.match(ray, /script-src 'self'/);
  assert.match(ray, /worker-src 'self'/);
  assert.match(ray, /manifest-src 'self'/);
  assert.match(ray, /connect-src 'self'/);
  assert.doesNotMatch(sections[0], /worker-src/);
  assert.doesNotMatch(sections[0], /script-src/);
  assert.doesNotMatch(read('wrangler.jsonc').toString(), /\/raytracing/);
});

test('a Sugárkövetés offline csomagja a rögzített portálfájlok lenyomatait tartalmazza', () => {
  const prefix = config.targetPath + '/';
  const manifest = JSON.parse(read(prefix + 'manifest.webmanifest'));
  assert.equal(manifest.scope, '/raytracing/');
  assert.equal(manifest.start_url, '/raytracing/');
  assert.match(read(prefix + 'index.html').toString(), /rel="manifest" href="\.\/manifest\.webmanifest"/);
  const shell = read(prefix + 'sw.js').toString().match(/const files = (\{[\s\S]*?\});/);
  assert.ok(shell, 'offline fájljegyzék');
  const hashes = JSON.parse(shell[1]);
  assert.deepEqual(Object.keys(hashes).sort(),
    Object.keys(config.files).filter(name => name !== 'sw.js').map(name => name === 'index.html' ? './' : name).sort());
  for (const [name, hash] of Object.entries(hashes)) {
    assert.equal(createHash('sha256').update(read(prefix + (name === './' ? 'index.html' : name))).digest('base64'), hash, name);
  }
});
