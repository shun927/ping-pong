// Render F/G through the actual browser; verify coupled rebounds without changing paddle attacks.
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
      async function render(mode, room, intervalMs, seconds, capture = false, single = false, muted = false, linear = false, roomOnly = false, pitch = 50, initialStroke = 0) {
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
        return {peak, energy, lateEnergy, tableAt, count: rallyPairs.length,
          channels: capture ? [Array.from(buffer.getChannelData(0)), Array.from(buffer.getChannelData(1))] : null};
      }
      const f = await render('ATTACK', 38, 400, 22, true);
      const g = await render('BOUNCE', 38, 400, 22, true);
      const g250 = await render('BOUNCE', 38, 250, 11, true);
      const g400 = await render('BOUNCE', 38, 400, 11, true);
      const profiles = Array.from({length:128}, (_, i) => ({index:i, level:rallyFlowMotion(i).level})).sort((a,b) => a.level-b.level);
      async function compareStroke(index) {
        const before = await render('ATTACK', 0, 250, 2, true, true, false, true, false, 50, index);
        const after = await render('BOUNCE', 0, 250, 2, true, true, false, true, false, 50, index);
        let paddleDifference = 0, totalDifference = 0, tableBefore = 0, tableAfter = 0;
        for (let c = 0; c < 2; c++) for (let i = 0; i < before.channels[c].length; i++) {
          const difference = Math.abs(before.channels[c][i] - after.channels[c][i]);
          totalDifference = Math.max(totalDifference, difference);
          if (i < (before.tableAt - .005) * 44100) paddleDifference = Math.max(paddleDifference, difference);
          if (i >= (before.tableAt - .005) * 44100 && i < (before.tableAt + .090) * 44100) {
            tableBefore += before.channels[c][i] ** 2;
            tableAfter += after.channels[c][i] ** 2;
          }
        }
        return {index, paddleDifference, totalDifference, tableBefore, tableAfter, timeDifference:after.tableAt-before.tableAt};
      }
      const neutral = await compareStroke(0);
      const strong = await compareStroke(profiles.at(-1).index);
      const soft = await compareStroke(profiles[0].index);
      const muted = await render('BOUNCE', 100, 250, 2, false, true, true);
      const wet = await render('BOUNCE', 100, 250, 2, false, true);
      const fast = await render('BOUNCE', 100, 100, 11, false, false, false, false, false, 100);
      const slow = await render('BOUNCE', 100, 1000, 2, false, true, false, false, false, 0);
      return {f, g, g250, g400, neutral, strong, soft, muted, wet, fast, slow};
    });
    assert.ok(result.neutral.totalDifference < 1e-7, 'neutral G must match F');
    for (const item of [result.neutral, result.strong, result.soft]) {
      assert.ok(item.paddleDifference < 1e-7, 'F paddle attack retained at every tested pressure');
      assert.equal(item.timeDifference, 0, 'table timing must match F');
    }
    assert.ok(result.strong.tableAfter > result.strong.tableBefore * 1.02, 'strong stroke gives a slightly firmer rebound');
    assert.ok(result.soft.tableAfter < result.soft.tableBefore * .98, 'soft stroke gives a slightly softer rebound');
    const energyRatio = result.g.energy / result.f.energy;
    assert.ok(energyRatio > .95 && energyRatio < 1.05, 'comparison overall energy remains within 5%');
    for (const item of [result.g, result.g250, result.g400, result.fast, result.slow]) {
      assert.equal(item.count, 1);
      assert.ok(Number.isFinite(item.peak) && item.peak > .01 && item.peak < .98, 'headroom at tempo/pitch extremes');
    }
    assert.equal(result.muted.peak, 0);
    assert.ok(result.wet.lateEnergy.every(energy => energy > 1e-8));
    const out = path.join(root, 'output/audio');
    for (const [key, filename] of [['f', 'pingpong-F-bounce-comparison.wav'], ['g', 'pingpong-G-bounce-long.wav'],
      ['g250', 'pingpong-G-bounce-250ms.wav'], ['g400', 'pingpong-G-bounce.wav']]) {
      fs.writeFileSync(require('./audio-output.cjs').audioOutputPath(filename), wav(result[key].channels)); delete result[key].channels;
    }
    fs.writeFileSync(path.join(out, 'bounce-audio-verification.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
