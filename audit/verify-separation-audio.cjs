// Render G/I in the browser; verify equal-power outward rebound with identical room output.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');

function wav(channels) {
  const bytes = Buffer.alloc(44 + channels[0].length * 4);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(44100, 24); bytes.writeUInt32LE(176400, 28);
  bytes.writeUInt16LE(4, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  for (let i = 0; i < channels[0].length; i++) for (let c = 0; c < 2; c++)
    bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767), 44 + i * 4 + c * 2);
  return bytes;
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(root, 'web/index.html')).href);
    const result = await page.evaluate(async () => {
      async function render(mode, room, intervalMs, seconds, capture = false, single = false, muted = false, linear = false, roomOnly = false, pitch = 50, initialStroke = 0, side = 'left') {
        audioCtx = new OfflineAudioContext(2, 44100 * seconds, 44100);
        rallyComparison = mode; soundMode = 'PINGPONG'; soundInterval = intervalMs;
        tone = pitch; resonance = 60; space = room; rallyStrokeIndex = initialStroke;
        masterGain = audioCtx.createGain(); masterGain.gain.value = muted ? 0 : .65 ** 2;
        const limiter = audioCtx.createDynamicsCompressor();
        limiter.threshold.value = -10; limiter.knee.value = 4; limiter.ratio.value = 10;
        limiter.attack.value = .002; limiter.release.value = .12;
        modeBuses.METAL = audioCtx.createGain(); modeBuses.PINGPONG = audioCtx.createGain();
        modeBuses.PINGPONG.connect(masterGain);
        if (linear) masterGain.connect(audioCtx.destination);
        else { masterGain.connect(limiter); limiter.connect(audioCtx.destination); }
        if (roomOnly) {
          const create = audioCtx.createStereoPanner.bind(audioCtx);
          audioCtx.createStereoPanner = () => {
            const node = create();
            // Direct voices go through panners; room sends branch before them.
            node.connect = () => node;
            return node;
          };
        }
        initPingRoom(); await loadPingPongSamples();
        if (rallyLoadState !== 'ready') throw Error('Recording failed');
        const count = single ? 1 : seconds > 11 ? Math.floor((seconds - 1.2) / (intervalMs / 1000)) : intervalMs > 300 ? 24 : 32;
        const tableAt = .1 + playbackRallyMotion(initialStroke).tableOffset;
        let when = .1;
        for (let i = 0; i < count; i++) {
          playRecordedRally(single ? side : i % 2 ? 'right' : 'left', when); when += nextIntervalSeconds();
        }
        const buffer = await audioCtx.startRendering();
        let peak = 0, energy = 0;
        const lateEnergy = [0, 0];
        for (let c = 0; c < 2; c++) {
          const channel = buffer.getChannelData(c);
          for (let i = 0; i < channel.length; i++) {
            peak = Math.max(peak, Math.abs(channel[i])); energy += channel[i] ** 2;
            if (i > .4 * 44100) lateEnergy[c] += channel[i] ** 2;
          }
        }
        return {peak, energy, lateEnergy, tableAt, count: rallyPairs.length,
          channels: capture ? [Array.from(buffer.getChannelData(0)), Array.from(buffer.getChannelData(1))] : null};
      }
      const g = await render('BOUNCE', 38, 400, 22, true);
      const i = await render('SEPARATION', 38, 400, 22, true);
      const i250 = await render('SEPARATION', 38, 250, 11, true);
      const i400 = await render('SEPARATION', 38, 400, 11, true);
      async function compareSide(side) {
        const before = await render('BOUNCE', 0, 250, 2, true, true, false, true, false, 50, 6, side);
        const after = await render('SEPARATION', 0, 250, 2, true, true, false, true, false, 50, 6, side);
        let powerDifference = 0;
        for (let i = 0; i < before.channels[0].length; i++) {
          const a = before.channels[0][i] ** 2 + before.channels[1][i] ** 2;
          const b = after.channels[0][i] ** 2 + after.channels[1][i] ** 2;
          powerDifference = Math.max(powerDifference, Math.abs(a-b));
        }
        function windowEnergy(item, begin, end) {
          return item.channels.map(channel => {
            let sum = 0;
            for (let i = Math.round(begin*44100); i < Math.round(end*44100); i++) sum += channel[i] ** 2;
            return sum;
          });
        }
        return {side, powerDifference, timeDifference:after.tableAt-before.tableAt,
          paddleG:windowEnergy(before, .1, .17), paddleI:windowEnergy(after, .1, .17),
          tableG:windowEnergy(before, before.tableAt-.005, before.tableAt+.09),
          tableI:windowEnergy(after, after.tableAt-.005, after.tableAt+.09)};
      }
      const left = await compareSide('left');
      const right = await compareSide('right');
      const roomG = await render('BOUNCE', 100, 250, 2, true, true, false, false, true, 50, 6);
      const roomI = await render('SEPARATION', 100, 250, 2, true, true, false, false, true, 50, 6);
      let roomDifference = 0;
      for (let c = 0; c < 2; c++) for (let i = 0; i < roomG.channels[c].length; i++)
        roomDifference = Math.max(roomDifference, Math.abs(roomG.channels[c][i]-roomI.channels[c][i]));
      delete roomG.channels; delete roomI.channels;
      const muted = await render('SEPARATION', 100, 250, 2, false, true, true);
      const fast = await render('SEPARATION', 100, 100, 11, false, false, false, false, false, 100);
      const slow = await render('SEPARATION', 100, 1000, 2, false, true, false, false, false, 0);
      return {g, i, i250, i400, left, right, roomG, roomI, roomDifference, muted, fast, slow};
    });
    for (const item of [result.left, result.right]) {
      assert.ok(item.powerDifference < 1e-7, 'sum of direct channel powers must be retained');
      assert.equal(item.timeDifference, 0);
      const near = item.side === 'left' ? 0 : 1, far = 1-near;
      const paddleG = item.paddleG[near]/item.paddleG[far];
      const paddleI = item.paddleI[near]/item.paddleI[far];
      assert.ok(Math.abs(paddleI / paddleG - 1) < 1e-6, 'paddle retains the original G lateral position');
      const tableG = item.tableG[far]/item.tableG[near];
      const tableI = item.tableI[far]/item.tableI[near];
      assert.ok(tableI > 5 && tableI > tableG * 2, 'opposite table is more clearly separated');
    }
    assert.ok(result.roomDifference < 1e-7, 'isolated room output must match G');
    const energyRatio = result.i.energy/result.g.energy;
    assert.ok(energyRatio > .95 && energyRatio < 1.05, 'real output energy within 5%');
    for (const item of [result.i, result.i250, result.i400, result.fast, result.slow]) {
      assert.equal(item.count, 1);
      assert.ok(Number.isFinite(item.peak) && item.peak > .01 && item.peak < .98, 'headroom at tempo/pitch extremes');
    }
    assert.equal(result.muted.peak, 0);
    assert.ok(result.roomI.lateEnergy.every(energy => energy > 1e-8));
    const out = path.join(root, 'output/audio');
    for (const [key, filename] of [['g', 'pingpong-G-separation-comparison.wav'], ['i', 'pingpong-I-separation-long.wav'],
      ['i250', 'pingpong-I-separation-250ms.wav'], ['i400', 'pingpong-I-separation.wav']]) {
      fs.writeFileSync(require('./audio-output.cjs').audioOutputPath(filename), wav(result[key].channels)); delete result[key].channels;
    }
    fs.writeFileSync(path.join(out, 'separation-audio-verification.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
