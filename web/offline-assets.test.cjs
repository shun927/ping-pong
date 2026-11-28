const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assets = require('./offline-assets.js');

const webRoot = __dirname;

test('offline cache contains every runtime file exactly once', () => {
  assert.equal(new Set(assets).size, assets.length);
  for (const asset of assets) {
    const relative = asset === './' ? 'index.html' : asset.replace(/^\.\//, '');
    assert.equal(fs.existsSync(path.join(webRoot, relative)), true, `${asset} is missing`);
  }
});

test('approved ping-pong pairs are all cached', () => {
  const manifest = JSON.parse(fs.readFileSync(
    path.join(webRoot, 'assets/pingpong-pairs/manifest.json'),
    'utf8'
  ));
  for (const pair of manifest) {
    assert.ok(assets.includes(`./assets/pingpong-pairs/${pair.file}`));
  }
});

test('embedded recordings exactly match the approved manifest and WAV bytes', () => {
  const samples = require('./assets/pingpong-pairs/rally-samples.js');
  const folder = path.join(webRoot, 'assets/pingpong-pairs');
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
  assert.equal(samples.length, manifest.length);
  samples.forEach(({base64, ...item}, index) => {
    assert.deepEqual(item, manifest[index]);
    assert.deepEqual(Buffer.from(base64, 'base64'), fs.readFileSync(path.join(folder, item.file)));
  });
});
