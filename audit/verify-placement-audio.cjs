// Render G/H in the browser; verify equal-power narrowing with identical room output.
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
      const h = await render('PLACEMENT', 38, 400, 22, true);
      const h250 = await render('PLACEMENT', 38, 250, 11, true);
      const h400 = await render('PLACEMENT', 38, 400, 11, true);
      async function compareSide(side) {
        const before = await render('BOUNCE', 0, 250, 2, true, true, false, true, false, 50, 6, side);
        const after = await render('PLACEMENT', 0, 250, 2, true, true, false, true, false, 50, 6, side);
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
          paddleG:windowEnergy(before, .1, .17), paddleH:windowEnergy(after, .1, .17),
          tableG:windowEnergy(before, before.tableAt-.005, before.tableAt+.09),
          tableH:windowEnergy(after, after.tableAt-.005, after.tableAt+.09)};
      }
      const left = await compareSide('left');
      const right = await compareSide('right');
      const roomG = await render('BOUNCE', 100, 250, 2, true, true, false, false, true, 50, 6);
      const roomH = await render('PLACEMENT', 100, 250, 2, true, true, false, false, true, 50, 6);
      let roomDifference = 0;
      for (let c = 0; c < 2; c++) for (let i = 0; i < roomG.channels[c].length; i++)
        roomDifference = Math.max(roomDifference, Math.abs(roomG.channels[c][i]-roomH.channels[c][i]));
      delete roomG.channels; delete roomH.channels;
      const muted = await render('PLACEMENT', 100, 250, 2, false, true, true);
      const fast = await render('PLACEMENT', 100, 100, 11, false, false, false, false, false, 100);
      const slow = await render('PLACEMENT', 100, 1000, 2, false, true, false, false, false, 0);
      return {g, h, h250, h400, left, right, roomG, roomH, roomDifference, muted, fast, slow};
    });
    for (const item of [result.left, result.right]) {
      assert.ok(item.powerDifference < 1e-7, 'sum of direct channel powers must be retained');
      assert.equal(item.timeDifference, 0);
      const near = item.side === 'left' ? 0 : 1, far = 1-near;
      const paddleG = item.paddleG[near]/item.paddleG[far];
      const paddleH = item.paddleH[near]/item.paddleH[far];
      assert.ok(paddleH > 5 && paddleH < paddleG * .6, 'paddle remains on its side but is less extreme');
      const tableG = item.tableG[far]/item.tableG[near];
      const tableH = item.tableH[far]/item.tableH[near];
      assert.ok(tableH > 1.5 && tableH < tableG, 'table remains opposite with narrower placement');
    }
    assert.ok(result.roomDifference < 1e-7, 'isolated room output must match G');
    const energyRatio = result.h.energy/result.g.energy;
    assert.ok(energyRatio > .95 && energyRatio < 1.05, 'real output energy within 5%');
    for (const item of [result.h, result.h250, result.h400, result.fast, result.slow]) {
      assert.equal(item.count, 1);
      assert.ok(Number.isFinite(item.peak) && item.peak > .01 && item.peak < .98, 'headroom at tempo/pitch extremes');
    }
    assert.equal(result.muted.peak, 0);
    assert.ok(result.roomH.lateEnergy.every(energy => energy > 1e-8));
    const out = path.join(root, 'output/audio');
    for (const [key, filename] of [['g', 'pingpong-G-placement-comparison.wav'], ['h', 'pingpong-H-placement-long.wav'],
      ['h250', 'pingpong-H-placement-250ms.wav'], ['h400', 'pingpong-H-placement.wav']]) {
      fs.writeFileSync(require('./audio-output.cjs').audioOutputPath(filename), wav(result[key].channels)); delete result[key].channels;
    }
    fs.writeFileSync(path.join(out, 'placement-audio-verification.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
