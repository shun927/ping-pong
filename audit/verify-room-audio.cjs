// Render D/E through the actual browser engine, and compare room vs dry output.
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
      async function render(mode, room, intervalMs, seconds, capture = false, single = false, muted = false) {
        audioCtx = new OfflineAudioContext(2, 44100 * seconds, 44100);
        rallyComparison = mode; soundMode = 'PINGPONG'; soundInterval = intervalMs;
        tone = 50; resonance = 60; space = room; rallyStrokeIndex = 0;
        masterGain = audioCtx.createGain(); masterGain.gain.value = muted ? 0 : .65 ** 2;
        const limiter = audioCtx.createDynamicsCompressor();
        limiter.threshold.value = -10; limiter.knee.value = 4; limiter.ratio.value = 10;
        limiter.attack.value = .002; limiter.release.value = .12;
        modeBuses.METAL = audioCtx.createGain(); modeBuses.PINGPONG = audioCtx.createGain();
        modeBuses.PINGPONG.connect(masterGain); masterGain.connect(limiter); limiter.connect(audioCtx.destination);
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
      const e = await render('ROOM', 38, 400, 22, true);
      const e250 = await render('ROOM', 38, 250, 11, true);
      const e400 = await render('ROOM', 38, 400, 11, true);
      const dryD = await render('FLOW', 0, 250, 4.5, true);
      const dryE = await render('ROOM', 0, 250, 4.5, true);
      let dryDifference = 0;
      for (let c = 0; c < 2; c++) for (let i = 0; i < dryD.channels[c].length; i++)
        dryDifference = Math.max(dryDifference, Math.abs(dryD.channels[c][i] - dryE.channels[c][i]));
      delete dryD.channels; delete dryE.channels;
      const muted = await render('ROOM', 100, 250, 2, false, true, true);
      const wet = await render('ROOM', 100, 250, 2, false, true);
      const fast = await render('ROOM', 100, 100, 11);
      const slow = await render('ROOM', 100, 1000, 2, false, true);
      return {d, e, e250, e400, dryD, dryE, dryDifference, muted, wet, fast, slow};
    });
    assert.ok(result.dryDifference < 1e-7, 'D/E dry attacks, spacing and dynamics must match');
    assert.ok(result.e.energy / result.d.energy > .9 && result.e.energy / result.d.energy < 1.1, 'D/E output energy within 10%');
    for (const item of [result.e, result.e250, result.e400, result.fast, result.slow, result.wet]) {
      assert.equal(item.count, 1, 'only the existing cleaned source');
      assert.ok(Number.isFinite(item.peak) && item.peak > .01 && item.peak < .98, 'headroom at every tested tempo');
    }
    assert.equal(result.muted.peak, 0, 'mute silences every room return');
    assert.ok(result.wet.lateEnergy.every(energy => energy > 1e-8), 'room continues after impact in both channels');
    const out = path.join(root, 'output/audio');
    for (const [key, filename] of [['d', 'pingpong-D-room-comparison.wav'], ['e', 'pingpong-E-room-long.wav'],
      ['e250', 'pingpong-E-room-250ms.wav'], ['e400', 'pingpong-E-room.wav']]) {
      fs.writeFileSync(require('./audio-output.cjs').audioOutputPath(filename), wav(result[key].channels)); delete result[key].channels;
    }
    // The adopted audition remains the preserved D recording.
    fs.copyFileSync(path.join(out, 'archive/pingpong-flow-v1-250ms.wav'), path.join(out, 'pingpong-spatial-preview.wav'));
    fs.writeFileSync(path.join(out, 'room-audio-verification.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
