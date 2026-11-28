// Render the actual browser sound engine for listening and signal checks.
// Uses Playwright from NODE_PATH (or an installed local package).
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');

function wav(channels, sampleRate) {
  const frames = channels[0].length;
  const bytes = Buffer.alloc(44 + frames * 4);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(sampleRate, 24); bytes.writeUInt32LE(sampleRate * 4, 28);
  bytes.writeUInt16LE(4, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36);
  bytes.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) for (let c = 0; c < 2; c++)
    bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767), 44 + i * 4 + c * 2);
  return bytes;
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(root, 'web/index.html')).href);
    const result = await page.evaluate(async () => {
      async function render(room, preview = false, muted = false, comparison = 'BASELINE', intervalMs = 250, seconds = 11) {
        audioCtx = new OfflineAudioContext(2, 44100 * (preview ? seconds : 2), 44100);
        masterGain = audioCtx.createGain();
        masterGain.gain.value = muted ? 0 : 0.65 ** 2;
        const limiter = audioCtx.createDynamicsCompressor();
        limiter.threshold.value = -10; limiter.knee.value = 4;
        limiter.ratio.value = 10; limiter.attack.value = .002; limiter.release.value = .12;
        modeBuses.METAL = audioCtx.createGain();
        modeBuses.PINGPONG = audioCtx.createGain();
        modeBuses.PINGPONG.connect(masterGain);
        masterGain.connect(limiter); limiter.connect(audioCtx.destination);
        rallyComparison = comparison;
        initPingRoom();
        await loadPingPongSamples();
        if (rallyLoadState !== 'ready') throw Error('Recordings did not decode');
        tone = 50; resonance = 60; space = room;
        soundMode = 'PINGPONG'; rallyComparison = comparison; rallyStrokeIndex = 0;
        soundInterval = intervalMs;
        const count = preview ? (seconds > 11 ? Math.floor((seconds - 1.2) / (intervalMs / 1000)) : intervalMs > 300 ? 24 : 32) : 1;
        let when = .1;
        for (let i = 0; i < count; i++) {
          playRecordedRally(i % 2 ? 'right' : 'left', when);
          when += nextIntervalSeconds();
        }
        const buffer = await audioCtx.startRendering();
        let peak = 0, late = 0, rightLate = 0, energy = 0;
        const tailStart = Math.ceil((.1 + rallyPairs[0].buffer.duration + .08) * 44100);
        for (let i = 0; i < buffer.length; i++) {
          peak = Math.max(peak, Math.abs(buffer.getChannelData(0)[i]), Math.abs(buffer.getChannelData(1)[i]));
          energy += buffer.getChannelData(0)[i] ** 2 + buffer.getChannelData(1)[i] ** 2;
          if (i >= tailStart) {
            late += buffer.getChannelData(0)[i] ** 2;
            rightLate += buffer.getChannelData(1)[i] ** 2;
          }
        }
        return { peak, late, rightLate, energy, count: rallyPairs.length,
          channels: preview ? [Array.from(buffer.getChannelData(0)), Array.from(buffer.getChannelData(1))] : null };
      }
      const dry = await render(0);
      const wet = await render(100);
      const muted = await render(100, false, true);
      const preview = await render(38, true, false, 'FLOW');
      const comparisonA = await render(38, true, false, 'BASELINE', 400);
      const comparisonB = await render(38, true, false, 'CONNECTED', 400);
      const comparisonC = await render(38, true, false, 'DEPTH', 400);
      const depthPreview = await render(38, true, false, 'DEPTH');
      const depthDry = await render(0, false, false, 'DEPTH');
      const depthWet = await render(100, false, false, 'DEPTH');
      const depthMuted = await render(100, false, true, 'DEPTH');
      const comparisonD = await render(38, true, false, 'FLOW', 400);
      const flowPreview = await render(38, true, false, 'FLOW');
      const flowMuted = await render(100, false, true, 'FLOW');
      const flowDry = await render(0, false, false, 'FLOW');
      const flowFast = await render(100, true, false, 'FLOW', 100);
      const flowSlow = await render(100, false, false, 'FLOW', 1000);
      const depthLong = await render(38, true, false, 'DEPTH', 400, 22);
      const flowLong = await render(38, true, false, 'FLOW', 400, 22);
      // Same first stroke timing: quantify how much table body remains relative
      // to the paddle, rather than declaring an aesthetic improvement by test.
      function impactRatio(channels) {
        const energy = (a, b) => channels.reduce((sum, channel) => {
          for (let i = Math.round(a * 44100); i < Math.round(b * 44100); i++) sum += channel[i] ** 2;
          return sum;
        }, 0);
        return energy(.1 + .192, .1 + .192 + .075) / energy(.1, .1 + .070);
      }
      const tableRatios = { B: impactRatio(comparisonB.channels), C: impactRatio(comparisonC.channels) };
      setSoundMode('PINGPONG');
      if (!spaceLabel.textContent.includes('空間の響き')) throw Error('Room control label missing');
      return { dry, wet, muted, preview, comparisonA, comparisonB, comparisonC, depthPreview, depthDry, depthWet, depthMuted, tableRatios,
        comparisonD, flowPreview, flowMuted, flowDry, flowFast, flowSlow, depthLong, flowLong };
    });
    assert.equal(result.preview.count, 1);
    assert.ok(result.preview.peak > .01 && result.preview.peak < .98, 'preview level/headroom');
    assert.ok(result.wet.late > 1e-8 && result.wet.rightLate > 1e-8, 'room tail survives in both channels');
    assert.ok(result.dry.late < 1e-12, 'zero room leaves only original recorded tail');
    assert.equal(result.muted.peak, 0, 'master mute must silence direct and room paths');
    assert.ok(result.comparisonB.peak > .01 && result.comparisonB.peak < .98, 'connected headroom');
    const loudnessRatio = result.comparisonB.energy / result.comparisonA.energy;
    assert.ok(loudnessRatio > .85 && loudnessRatio < 1.15, 'comparison energy must remain within 15%');
    const depthEnergyRatio = result.comparisonC.energy / result.comparisonB.energy;
    assert.ok(depthEnergyRatio > .85 && depthEnergyRatio < 1.15, 'depth comparison energy must remain within 15%');
    assert.ok(result.comparisonC.peak > .01 && result.comparisonC.peak < .98, 'depth headroom');
    assert.equal(result.depthPreview.count, 1, 'depth must use the same single source');
    assert.equal(result.depthMuted.peak, 0, 'depth mute includes early and late room returns');
    assert.ok(result.depthDry.late < 1e-12, 'zero space also silences early reflections');
    assert.ok(result.depthWet.late > 1e-8 && result.depthWet.rightLate > 1e-8, 'depth stereo room tail');
    assert.ok(result.tableRatios.C < result.tableRatios.B, 'C table body must be less prominent relative to paddle');
    const flowEnergyRatio = result.comparisonD.energy / result.comparisonC.energy;
    assert.ok(flowEnergyRatio > .9 && flowEnergyRatio < 1.1, 'flow/depth energy remains within 10%');
    for (const item of [result.comparisonD, result.flowPreview, result.flowFast, result.flowSlow, result.flowLong]) {
      assert.equal(item.count, 1);
      assert.ok(Number.isFinite(item.peak) && item.peak > .01 && item.peak < .98, 'flow headroom at normal/fast/slow tempo');
    }
    assert.equal(result.flowMuted.peak, 0);
    assert.ok(result.flowDry.late < 1e-12);
    const out = path.join(root, 'output/audio'); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(require('./audio-output.cjs').audioOutputPath('pingpong-spatial-preview.wav'), wav(result.preview.channels, 44100));
    delete result.preview.channels;
    for (const [key, filename] of [['comparisonA', 'pingpong-A-current.wav'], ['comparisonB', 'pingpong-B-connected.wav'],
      ['comparisonC', 'pingpong-C-depth.wav'], ['depthPreview', 'pingpong-C-depth-250ms.wav'],
      ['comparisonD', 'pingpong-D-flow.wav'], ['flowPreview', 'pingpong-D-flow-250ms.wav'],
      ['depthLong', 'pingpong-C-depth-long.wav'], ['flowLong', 'pingpong-D-flow-long.wav']]) {
      fs.writeFileSync(require('./audio-output.cjs').audioOutputPath(filename), wav(result[key].channels, 44100));
      delete result[key].channels;
    }
    // Stress output is measured but not delivered as a listening sample.
    delete result.flowFast.channels;
    fs.writeFileSync(path.join(out, 'spatial-audio-verification.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
