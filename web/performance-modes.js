(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PingPerformanceModes = api;
})(typeof window === 'undefined' ? null : window, function () {
  const timeline=typeof module==='object'&&module.exports?require('./timeline-project'):globalThis.PingTimeline;
  const DEFAULT_AUTO = Object.freeze({cycleSeconds:120,minInterval:300,maxInterval:600,maxOffset:120});
  const MODES = Object.freeze(['author','visitor','auto']);
  const AUTO_FRAMES = Object.freeze([
    [0,'SYNC',0,1,'同期から光を遅らせる'], [20,'SYNC',1,.5,'光を同期へ戻す'],
    [40,'SYNC',0,.35,'同期'], [50,'SPLIT',0,.5,'左右反転・光を早める'],
    [70,'SPLIT',-1,.25,'左右反転・時間差ゼロへ'], [80,'CHAOS',0,.5,'光をランダムに'],
    [100,'SYNC',0,1,'同期へ戻る'], [120,'SYNC',0,1,'同期']
  ].map(frame=>Object.freeze(frame)));
  function allowed(mode, type) {
    if (['stop','mute'].includes(type)) return true;
    if (mode === 'author') return true;
    if (mode === 'auto') return ['start','mode','level'].includes(type);
    return mode === 'visitor' && ['start','trigger','phase','interval','offset','sync'].includes(type);
  }
  function normalizeAuto(value = {}) {
    const bounded = (key, low, high) => {
      const v = value?.[key];
      return typeof v === 'number' && Number.isFinite(v)
        ? Math.round(Math.max(low,Math.min(high,v))) : DEFAULT_AUTO[key];
    };
    const a = bounded('minInterval',200,1000), b = bounded('maxInterval',200,1000);
    const result={cycleSeconds:bounded('cycleSeconds',60,600),minInterval:Math.min(a,b),
      maxInterval:Math.max(a,b),maxOffset:bounded('maxOffset',0,150)};
    if(value?.project){result.project=timeline.normalize(value.project);result.cycleSeconds=result.project.duration;}
    return result;
  }
  // Slow, repeatable development. No random tempo jumps or automatic gain changes.
  function autoProfile(seconds, value) {
    if(value?.project) return timeline.evaluate(value.project,seconds);
    const config = normalizeAuto(value);
    const t = ((Math.max(0,Number.isFinite(seconds) ? seconds : 0) % config.cycleSeconds) / config.cycleSeconds) * 120;
    const frames = AUTO_FRAMES;
    let i = 0;
    while (i < frames.length-2 && t >= frames[i+1][0]) i++;
    const from = frames[i], to = frames[i+1];
    let blend = (t-from[0])/(to[0]-from[0]);
    blend = blend*blend*(3-2*blend);
    return {phase:from[1],offset:Math.round((from[2]+(to[2]-from[2])*blend)*config.maxOffset),
      interval:Math.round(config.minInterval+(from[3]+(to[3]-from[3])*blend)*(config.maxInterval-config.minInterval)),
      stage:from[4],cycle:Math.floor(Math.max(0,seconds)/config.cycleSeconds)+1};
  }
  return Object.freeze({MODES,DEFAULT_AUTO,AUTO_FRAMES,allowed,normalizeAuto,autoProfile});
});
