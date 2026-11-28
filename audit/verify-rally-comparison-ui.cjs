const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../web/index.html')).href);
    await page.locator('#startBtn').click();
    await page.waitForFunction(() => rallyLoadState === 'ready');
    await page.locator('#openSoundSettingsBtn').click();
    await page.locator('[data-sound="PINGPONG"]').click();
    assert.equal(await page.locator('#rallyComparison').isVisible(), true);
    assert.equal(await page.locator('#rallyBounceBtn').getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => { PingApp.handleInput({type:'phase', value:'SPLIT'}); PingApp.handleInput({type:'offset', value:-60}); });
    const initial = await page.evaluate(() => window.PingApp.getState());
    assert.equal(initial.rallyComparison, 'BOUNCE');
    await page.locator('#rallyArchive summary').click();
    for (const [id, value] of [['rallyBaselineBtn', 'BASELINE'], ['rallyConnectedBtn', 'CONNECTED'], ['rallyDepthBtn', 'DEPTH'], ['rallyFlowBtn', 'FLOW'], ['rallyRoomBtn', 'ROOM'], ['rallyAttackBtn', 'ATTACK'], ['rallyBounceBtn', 'BOUNCE'], ['rallyPlacementBtn', 'PLACEMENT'], ['rallySeparationBtn', 'SEPARATION']]) {
      await page.locator('#' + id).click();
      if (value !== 'BASELINE') await page.waitForFunction(() => rallyStrokeIndex >= 2);
      const state = await page.evaluate(() => window.PingApp.getState());
      assert.equal(state.rallyComparison, value);
      assert.equal(state.running, true);
      assert.deepEqual(state.levels, initial.levels);
      assert.equal(state.soundInterval, initial.soundInterval);
      assert.equal(state.phase, initial.phase);
      assert.equal(state.performanceOffsetMs, initial.performanceOffsetMs);
      for (const [other, otherValue] of [['rallyBaselineBtn', 'BASELINE'], ['rallyConnectedBtn', 'CONNECTED'], ['rallyDepthBtn', 'DEPTH'], ['rallyFlowBtn', 'FLOW'], ['rallyRoomBtn', 'ROOM'], ['rallyAttackBtn', 'ATTACK'], ['rallyBounceBtn', 'BOUNCE'], ['rallyPlacementBtn', 'PLACEMENT'], ['rallySeparationBtn', 'SEPARATION']]) {
        assert.equal(await page.locator('#' + other).getAttribute('aria-pressed'), String(value === otherValue));
      }
    }
    await page.locator('#runBtn').click();
    await page.locator('#rallyBounceBtn').click();
    await page.locator('#rallySeparationBtn').click();
    assert.equal((await page.evaluate(() => window.PingApp.getState())).running, false);
    assert.equal(await page.evaluate(() => activeRallySources.size), 0);
    await page.locator('#resetSettingsBtn').click();
    assert.equal((await page.evaluate(() => window.PingApp.getState())).rallyComparison, 'BOUNCE');
    await page.locator('[data-sound="METAL"]').click();
    assert.equal(await page.locator('#rallyComparison').isVisible(), false);
    assert.equal(await page.locator('#phaseDisplay').textContent(), 'ping-pong');
    assert.deepEqual(errors, []);
    console.log('PASS: G default/reset, A-F/H archive, G/I live and stopped switching, exclusive selection, unchanged levels/tempo, no browser errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
