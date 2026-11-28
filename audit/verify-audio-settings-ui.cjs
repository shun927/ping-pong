const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
    const inViewport = locator => locator.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../web/index.html')).href);
    await page.locator('#openSoundSettingsBtn').click();
    assert.equal(await page.locator('#soundSettingsDialog').evaluate(el => el.open), true);
    await page.locator('[data-sound="PINGPONG"]').click();
    assert.equal(await page.locator('#rallyBounceBtn').getAttribute('aria-pressed'), 'true');
    await page.locator('#testLeftBtn').click();
    await page.waitForFunction(() => audioCtx && rallyLoadState === 'ready');
    assert.equal(await page.evaluate(() => isRunning), false, 'single preview must not start a sequence');
    await page.locator('#runBtn').click();
    assert.equal(await page.evaluate(() => isRunning), true);
    await page.locator('#soundSettingsDialog').screenshot({path: path.resolve(__dirname, 'screenshots/audio-settings-desktop.png')});

    await page.locator('#audioTabTuning').click();
    await page.locator('[data-adjust="toneSlider"][data-step="1"]').click();
    assert.equal(await page.evaluate(() => tone), 51);
    await page.locator('#toneSlider').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => tone), 52);
    await page.locator('[data-adjust="speedSlider"][data-step="-10"]').click();
    assert.equal(await page.evaluate(() => soundInterval), 240);
    assert.equal(await page.locator('#speedValue').textContent(), '240 ms');
    await page.locator('#soundSettingsDialog').screenshot({path: path.resolve(__dirname, 'screenshots/audio-settings-tuning.png')});

    await page.locator('#audioTabTuning').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#audioTabVolume').getAttribute('aria-selected'), 'true');
    await page.locator('[data-adjust="masterLevelSlider"][data-step="-5"]').click();
    assert.equal(await page.evaluate(() => outputLevels.master), 60);
    await page.locator('#muteBtn').click();
    assert.equal(await page.locator('#muteBtn').getAttribute('aria-pressed'), 'true');
    await page.locator('#muteBtn').click();
    await page.locator('#saveSettingsBtn').click();
    assert.ok((await page.locator('#settingsStatus').textContent()).includes('保存しました'));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#soundSettingsDialog').evaluate(el => el.open), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'openSoundSettingsBtn');
    await page.reload();
    assert.equal(await page.evaluate(() => soundMode), 'PINGPONG');
    assert.equal(await page.evaluate(() => tone), 52);
    assert.equal(await page.evaluate(() => outputLevels.master), 60);
    assert.equal(await page.evaluate(() => rallyComparison), 'BOUNCE');

    await page.setViewportSize({width: 390, height: 844});
    await page.locator('#openSoundSettingsBtn').click();
    await page.locator('#soundSettingsDialog').screenshot({path: path.resolve(__dirname, 'screenshots/audio-settings-mobile.png')});
    for (const tab of ['Sound', 'Tuning', 'Volume']) {
      await page.locator('#audioTab' + tab).click();
      const bounds = await page.locator('#soundSettingsDialog').evaluate(el => ({width: el.clientWidth, scroll: el.scrollWidth}));
      assert.ok(bounds.scroll <= bounds.width, 'no dialog horizontal overflow at 390px');
      const pane = page.locator('#audioPane' + tab);
      assert.ok(await pane.evaluate(el => el.scrollWidth <= el.clientWidth), 'no tab horizontal overflow');
      assert.ok(await inViewport(page.locator('#saveSettingsBtn')));
    }
    await page.setViewportSize({width: 1280, height: 650});
    await page.locator('#audioTabSound').click();
    await page.locator('#testRightBtn').click();
    assert.ok(await inViewport(page.locator('#runBtn')), 'play remains visible while body scrolls');
    assert.ok(await inViewport(page.locator('#saveSettingsBtn')), 'save remains visible on short screen');
    await page.locator('#resetSettingsBtn').click();
    assert.equal(await page.evaluate(() => tone), 50);
    assert.equal(await page.evaluate(() => isRunning), false);
    assert.deepEqual(errors, []);
    console.log('PASS: pre-start audition, play/mute, keyboard tabs/sliders, steppers, save/reload/reset, focus return, mobile and short-height layout.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
