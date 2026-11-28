const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('./timeline-project');
const P=require('./performance-modes');
function project(patch={}){return T.normalize({version:1,duration:10,loop:false,tracks:{},notes:[],...patch});}

test('automation interpolates linear/smooth/hold, discrete relation never interpolates',()=>{
  const p=project({tracks:{left:[{time:0,value:0,curve:'linear'},{time:10,value:100}],
    right:[{time:0,value:100,curve:'smooth'},{time:10,value:0}],
    offset:[{time:0,value:-20,curve:'hold'},{time:4,value:40}],
    phase:[{time:0,value:'SYNC'},{time:4,value:'SPLIT'}]}});
  assert.equal(T.evaluate(p,2.5).left,25);
  assert.equal(T.evaluate(p,2.5).right,84.375);
  assert.equal(T.evaluate(p,3).offset,-20);
  assert.equal(T.evaluate(p,4).offset,40);
  assert.equal(T.evaluate(p,3).phase,'SYNC');assert.equal(T.evaluate(p,4).phase,'SPLIT');
  assert.equal(P.autoProfile(2.5,{project:p}).left,25);
});

test('rests suppress continuous rally but preserve placed hits and independent light gate',()=>{
  const p=project({tracks:{rally:[{time:0,value:0}],lights:[{time:0,value:1},{time:5,value:0}]},
    notes:[{time:2,side:'left',strength:35},{time:6,side:'right'}]});
  assert.equal(T.evaluate(p,2).rally,false);assert.equal(T.evaluate(p,2).lights,true);
  assert.equal(T.evaluate(p,6).lights,false);
  assert.equal(T.notesBetween(p,1,3)[0].strength,35);
  assert.equal(T.notesBetween(p,5,7)[0].side,'right');
});

test('selected loop plays intro once and repeats only loop hits without boundary duplication',()=>{
  const p=project({loop:true,loopStart:2,loopEnd:4,notes:[{time:1,side:'left'},{time:2,side:'right'},{time:3,side:'left'},{time:4,side:'right'}]});
  assert.deepEqual(T.notesBetween(p,0,4).map(n=>n.elapsed),[1,2,3]);
  assert.deepEqual(T.notesBetween(p,4,8).map(n=>n.elapsed),[4,5,6,7]);
  assert.deepEqual(T.notesBetween(p,3.9,4).map(n=>n.elapsed),[]);
  assert.deepEqual(T.notesBetween(p,4,4.1).map(n=>n.elapsed),[4]);
  assert.equal(T.position(p,4),2);assert.equal(T.position(p,7),3);
  assert.equal(T.evaluate(p,7).cycle,3);
});

test('non-looping projects finish dark with no continuous beats',()=>{
  const p=project();assert.equal(T.evaluate(p,9.999).done,false);
  const end=T.evaluate(p,10);assert.equal(end.done,true);assert.equal(end.rally,false);assert.equal(end.lights,false);assert.equal(end.position,10);
});

test('the start point can move or be deleted, a flat lead-in keeps a value at 0 s, collisions are refused',()=>{
  let p=project(),first=p.tracks.left[0];
  assert.throws(()=>T.remove(p,first.id));
  p=T.editPoint(p,'left',{id:first.id,time:5,value:25,curve:'hold'});
  assert.deepEqual(p.tracks.left.map(k=>[k.time,k.value]),[[0,25],[5,25]]);
  assert.equal(p.tracks.left[1].id,first.id);
  const lead=p.tracks.left[0].id;
  assert.throws(()=>T.editPoint(p,'left',{id:first.id,time:0,value:5}));
  assert.throws(()=>T.editPoint(p,'left',{time:5,value:5}));
  p=T.editPoint(p,'left',{time:8,value:75});
  p=T.remove(p,lead);
  assert.deepEqual(p.tracks.left.map(k=>[k.time,k.value]),[[0,25],[5,25],[8,75]]);
  p=T.remove(T.remove(p,first.id),p.tracks.left[0].id);
  assert.deepEqual(p.tracks.left.map(k=>[k.time,k.value]),[[0,75],[8,75]]);
});

test('normalization bounds inputs, freezes project and validates imported note density including loop seam',()=>{
  const p=project({duration:0,tracks:{left:[{time:0,value:300}]}});
  assert.equal(p.duration,1);assert.equal(p.tracks.left[0].value,100);assert.ok(Object.isFrozen(p.tracks.left));
  assert.equal(T.normalize(p),p);
  assert.throws(()=>T.normalize({version:2}));
  assert.throws(()=>project({notes:[{time:NaN,side:'left'}]}));
  assert.throws(()=>project({tracks:{left:Array(257).fill({time:0,value:50})}}));
  assert.throws(()=>project({notes:Array.from({length:9},(_,i)=>({time:i*.02,side:'left'}))}));
  assert.throws(()=>project({loop:true,loopStart:1,loopEnd:2,notes:[0,.01,.02,.03,.04].flatMap((n)=>[{time:1+n,side:'left'},{time:1.95+n,side:'right'}])}));
});

test('JSON round trip preserves score and history supports grouped undo/redo and branching',()=>{
  const p=project(),h=new T.History(p);
  const next=T.editNote(p,{time:1,side:'left',strength:50});h.commit(next);
  assert.deepEqual(T.normalize(JSON.parse(JSON.stringify(next))),next);
  assert.equal(h.commit(next),false);assert.equal(h.undo(),true);assert.equal(h.present,p);
  assert.equal(h.redo(),true);assert.equal(h.present,next);
  h.undo();h.commit(T.editNote(p,{time:2,side:'right'}));assert.equal(h.redo(),false);
});

test('old binary firmware is sufficient only for stepwise full on/off, not curves',()=>{
  assert.equal(T.needsPwm(project()),false);
  assert.equal(T.needsPwm(project({tracks:{left:[{time:0,value:0,curve:'hold'},{time:5,value:100}]}})),false);
  assert.equal(T.needsPwm(project({tracks:{left:[{time:0,value:0,curve:'linear'},{time:5,value:100}]}})),true);
  assert.equal(T.needsPwm(project({tracks:{right:[{time:0,value:30}]}})),true);
});

test('fast/slow shapes and a jump made by setting the incoming segment to hold',()=>{
  let p=project({tracks:{left:[{time:0,value:0,curve:'fast'},{time:10,value:100}],
    right:[{time:0,value:0,curve:'slow'},{time:10,value:100}],
    offset:[{id:'a',time:0,value:0,curve:'linear'},{id:'b',time:5,value:100}]}});
  assert.equal(T.evaluate(p,5).left,87.5);
  assert.equal(T.evaluate(p,5).right,12.5);
  assert.equal(T.evaluate(p,2.5).offset,50);
  p=T.setCurve(p,'offset','a','hold');
  assert.equal(T.evaluate(p,4.999).offset,0);
  assert.equal(T.evaluate(p,5).offset,100);
  assert.throws(()=>T.setCurve(p,'phase',p.tracks.phase[0].id,'linear'));
  assert.throws(()=>T.setCurve(p,'offset','a','bounce'));
  assert.equal(T.normalize({...T.copy(p),tracks:{left:[{time:0,value:0,curve:'bounce'}]}}).tracks.left[0].curve,'linear');
});
