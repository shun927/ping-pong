// Render D/F in the actual browser, isolating the attack window and room path.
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
      async function render(mode, room, intervalMs, seconds, capture = false, single = false, muted = false, linear = false, roomOnly = false, pitch = 50) {
        audioCtx = new OfflineAudioContext(2, 44100 * seconds, 44100);
        rallyComparison = mode; soundMode = 'PINGPONG'; soundInterval = intervalMs;
        tone = pitch; resonance = 60; space = room; rallyStrokeIndex = 0;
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
        let when = .1;
        for (let i = 0; i < count; i++) {
          playRecordedRally(i % 2 ? 'right' : 'left', when); when += nextIntervalSeconds();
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
        return {peak, energy, lateEnergy, count: rallyPairs.length,
          channels: capture ? [Array.from(buffer.getChannelData(0)), Array.from(buffer.getChannelData(1))] : null};
      }
      const d = await render('FLOW', 38, 400, 22, true);
      const f = await render('ATTACK', 38, 400, 22, true);
      const f250 = await render('ATTACK', 38, 250, 11, true);
      const f400 = await render('ATTACK', 38, 400, 11, true);
      const dryD = await render('FLOW', 0, 250, 2, true, true, false, true);
      const dryF = await render('ATTACK', 0, 250, 2, true, true, false, true);
      let outsideDifference = 0, attackDifference = 0;
      for (let c = 0; c < 2; c++) for (let i = 0; i < dryD.channels[c].length; i++) {
        const difference = Math.abs(dryD.channels[c][i] - dryF.channels[c][i]);
        if (i >= .1 * 44100 && i <= .112 * 44100 + 1) attackDifference = Math.max(attackDifference, difference);
        else outsideDifference = Math.max(outsideDifference, difference);
      }
      const roomD = await render('FLOW', 100, 250, 2, true, true, false, false, true);
      const roomF = await render('ATTACK', 100, 250, 2, true, true, false, false, true);
      let roomDifference = 0;
      for (let c = 0; c < 2; c++) for (let i = 0; i < roomD.channels[c].length; i++)
        roomDifference = Math.max(roomDifference, Math.abs(roomD.channels[c][i] - roomF.channels[c][i]));
      for (const item of [dryD, dryF, roomD, roomF]) delete item.channels;
      const muted = await render('ATTACK', 100, 250, 2, false, true, true);
      const fast = await render('ATTACK', 100, 100, 11, false, false, false, false, false, 100);
      const slow = await render('ATTACK', 100, 1000, 2, false, true, false, false, false, 0);
      return {d, f, f250, f400, dryD, dryF, outsideDifference, attackDifference, roomD, roomF, roomDifference, muted, fast, slow};
    });
    assert.ok(result.attackDifference > 1e-4, 'F attack change must be present');
    assert.ok(result.outsideDifference < 1e-7, 'linear direct signal outside first 12 ms must match D');
    assert.ok(result.roomDifference < 1e-7, 'isolated room output must match D');
    assert.ok(result.f.energy / result.d.energy > .98 && result.f.energy / result.d.energy < 1.05, 'overall energy increase stays below 5%');
    for (const item of [result.f, result.f250, result.f400, result.fast, result.slow]) {
      assert.equal(item.count, 1);
      assert.ok(Number.isFinite(item.peak) && item.peak > .01 && item.peak < .98, 'headroom at tested tempo/pitch extremes');
    }
    assert.equal(result.muted.peak, 0);
    assert.ok(result.roomF.lateEnergy.every(energy => energy > 1e-8), 'shared room tail remains in both channels');
    const out = path.join(root, 'output/audio');
    for (const [key, filename] of [['d', 'pingpong-D-attack-comparison.wav'], ['f', 'pingpong-F-attack-long.wav'],
      ['f250', 'pingpong-F-attack-250ms.wav'], ['f400', 'pingpong-F-attack.wav']]) {
      fs.writeFileSync(require('./audio-output.cjs').audioOutputPath(filename), wav(result[key].channels)); delete result[key].channels;
    }
    fs.writeFileSync(path.join(out, 'attack-audio-verification.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
