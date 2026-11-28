const test = require('node:test');
const assert = require('node:assert/strict');
const {allowed,normalizeAuto,autoProfile,DEFAULT_AUTO} = require('./performance-modes');
test('roles keep stop and mute available and restrict sound settings and automatic performance input',()=>{
  for (const mode of ['author','visitor','auto']) {
    assert.equal(allowed(mode,'stop'),true);assert.equal(allowed(mode,'mute'),true);assert.equal(allowed(mode,'start'),true);
  }
  for (const type of ['trigger','phase','interval','offset','sync']) {
    assert.equal(allowed('visitor',type),true);assert.equal(allowed('auto',type),false);
  }
  for (const type of ['mode','level']) {assert.equal(allowed('visitor',type),false);assert.equal(allowed('author',type),true);assert.equal(allowed('auto',type),true);}
});
test('automatic configuration handles invalid values and inverted speed limits',()=>{
  assert.deepEqual(normalizeAuto(null),DEFAULT_AUTO);
  assert.deepEqual(normalizeAuto({cycleSeconds:Infinity,minInterval:1500,maxInterval:50,maxOffset:-5}),
    {cycleSeconds:120,minInterval:200,maxInterval:1000,maxOffset:0});
});
test('automatic development covers all light relations, both offsets, bounded gradual tempo and a continuous loop',()=>{
  const phases = new Set();let low=0,high=0;
  for (let i=0;i<24000;i++) {
    const p=autoProfile(i/100);phases.add(p.phase);low=Math.min(low,p.offset);high=Math.max(high,p.offset);
    assert.ok(p.interval>=300 && p.interval<=600 && Math.abs(p.offset)<=120);
    const next=autoProfile((i+1)/100);
    assert.ok(Math.abs(next.offset-p.offset)<=1);assert.ok(Math.abs(next.interval-p.interval)<=1);
  }
  assert.deepEqual([...phases].sort(),['CHAOS','SPLIT','SYNC']);assert.equal(low,-120);assert.equal(high,120);
  for (const key of ['phase','offset','interval']) assert.equal(autoProfile(0)[key],autoProfile(120)[key]);
  assert.equal(autoProfile(120).cycle,2);
});
