const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('./timeline-project');
const C=require('./compositions');

test('ready-made pieces load and run on firmware without dimming',()=>{
  assert.ok(C.length>=1);
  for(const {project} of C){
    const p=T.normalize(JSON.parse(JSON.stringify(project)));
    assert.equal(T.needsPwm(p),false);
  }
});

test('ずれと残像 is a 1:30 loop whose sound is drawn at random on every pass',()=>{
  const p=T.normalize(JSON.parse(JSON.stringify(C.find(c=>c.id==='afterimage').project)));
  assert.equal(p.duration,90);assert.equal(p.loop,true);assert.equal(p.loopEnd,90);
  const at=s=>T.evaluate(p,s);
  assert.equal(at(0).sound,'RANDOM');assert.equal(at(89.9).sound,'RANDOM');
  assert.equal(at(5).rally,false);                       // opening: single hits only
  assert.equal(at(15).rally,true);
  assert.ok(at(31.9).offset>100);                        // light drifts late
  assert.ok(at(32.02).offset<=-110);                     // then jumps ahead
  assert.equal(at(40).phase,'SPLIT');
  assert.equal(at(42).left,0);assert.equal(at(45).right,0);
  assert.equal(at(48).lights,false);assert.equal(at(48).rally,false);   // dark: sound only
  assert.equal(at(54).volume,0);assert.equal(at(54).lights,true);       // light without sound, 4 s
  assert.equal(at(57).volume,100);
  assert.equal(at(65).phase,'CHAOS');
  assert.ok(at(81.9).interval>1000);                     // the ball comes to rest beyond 1 s
  assert.equal(at(83).rally,false);
  assert.equal(T.notesBetween(p,73.9,74.1).length,2);    // both sides together
  assert.equal(at(95).cycle,2);                          // each pass is numbered for the draw
  // No stretch without sound longer than 5 s (across the loop seam too), so the piece never seems to have stopped.
  const hits=p.notes.filter(n=>n.strength>0).map(n=>n.time);
  let quiet=0,longest=0;
  for(let s=0;s<180;s+=.1){
    const v=at(s),near=hits.some(t=>Math.abs(t-s%90)<.05);
    quiet=(v.rally&&v.volume>0)||near?0:quiet+.1;longest=Math.max(longest,quiet);
  }
  assert.ok(longest<=5,`longest silence ${longest.toFixed(1)} s`);
});

test('the retired 3-minute 卓球音→金属音 version is replaced by the current random piece',()=>{
  const old={version:1,name:'ずれと残像（卓球音→金属音 各1分半）',duration:180,loop:true,loopStart:0,loopEnd:180,
    tracks:{sound:[{time:0,value:'PINGPONG'},{time:90,value:'METAL'}]},notes:[]};
  const p=T.normalize(C.upgrade(old));
  assert.equal(p.duration,90);
  assert.equal(T.evaluate(p,45).sound,'RANDOM');
  assert.notEqual(C.upgrade(old),C.find(c=>c.id==='afterimage').project,'a copy, not the shared piece');
  assert.equal(C.upgrade(C.find(c=>c.id==='afterimage').project),null);
  assert.equal(C.upgrade({name:'自分のタイムライン'}),null);
  assert.equal(C.upgrade(undefined),null);
});
