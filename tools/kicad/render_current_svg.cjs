// Render current technical SVGs; do not reuse old routing screenshots.
const path = require('path');
const sharp = require('sharp'); // npm install sharp
const root = path.resolve(__dirname, '../..');
const names = [
  'hardware/shibasai2026/assembly/component-side',
  'hardware/shibasai2026/assembly/solder-side',
  'hardware/shibasai2026/kicad/verification/assembly',
];
Promise.all(names.map(name => sharp(path.join(root, name + '.svg'), { density: 150 })
  .resize({ width: 1800 }).png().toFile(path.join(root, name + '.png'))))
  .then(() => process.stdout.write('Current routing SVG previews rendered\n'))
  .catch(error => { process.stderr.write(String(error)); process.exitCode = 1; });
