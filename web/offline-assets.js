(function (root, factory) {
  const assets = factory();
  if (typeof module === 'object' && module.exports) module.exports = assets;
  root.PING_OFFLINE_ASSETS = assets;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  return Object.freeze([
    './',
    './index.html',
    './audio-settings.css',
    './app.css',
    './exhibition.css',
    './exhibition.js',
    './app.js',
    './input-protocol.js',
    './gamepad-adapter.js',
    './steady-timer.js',
    './serial-lights.js',
    './performance-modes.js',
    './timeline-project.js',
    './compositions.js',
    './timeline-editor.js',
    './timeline-editor.css',
    './manifest.webmanifest',
    './assets/pingpong-pairs/manifest.json',
    './assets/pingpong-pairs/rally-samples.js',
    './assets/pingpong-pairs/rally-clean.wav'
  ]);
});
