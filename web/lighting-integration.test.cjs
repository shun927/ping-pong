const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function app() {
  const callbacks = [];
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener() {}, setAttribute() {}, value: 0, textContent: ''
    });
    return elements.get(id);
  };
  const context = vm.createContext({
    console: { ...console, warn() {} }, navigator: {}, performance: { now: () => 1000 },
    atob: value => Buffer.from(value, 'base64').toString('binary'),
    document: { getElementById: element, querySelectorAll: () => [] },
    localStorage: { getItem: () => null },
    setTimeout: callback => { callbacks.push(callback); return callbacks.length; },
    clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}, addEventListener() {}
  });
  context.window = context;
  for (const filename of ['input-protocol.js', 'gamepad-adapter.js', 'serial-lights.js', 'timeline-project.js', 'performance-modes.js', 'assets/pingpong-pairs/rally-samples.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, filename), 'utf8'), context);
  }
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8'), context);
  vm.runInContext(`
    audioCtx = { currentTime: 10, state: 'running', resume: async () => {} };
    globalThis.sounds = []; globalThis.lightEvents = []; globalThis.stops = 0;
    SOUND_ENGINES.METAL = command => sounds.push(command);
    lights.ready = true;
    lights.schedule = (mask, context, when, hold) => { lightEvents.push({mask, when, hold}); return true; };
    lights.stop = () => stops++;
  `, context);
  return { context, callbacks, run: code => vm.runInContext(code, context) };
}

test('a note-only score schedules exact hits during rests, combines simultaneous light channels, applies independent levels',()=>{
  const a=app();
  a.run(`PingApp.setLightOutputEnabled(false);PingApp.setOperatingMode('auto');
    PingApp.configureAuto({project:PingTimeline.normalize({version:1,duration:2,loop:false,
      tracks:{rally:[{time:0,value:0}],left:[{time:0,value:25}],right:[{time:0,value:80}],volume:[{time:0,value:50}]},
      notes:[{time:0,side:'left',strength:80},{time:0,side:'right',strength:60},{time:.5,side:'left'}]})});
    PingApp.setLightLevel('left',40);setMuted(false);startPerformance();`);
  assert.equal(a.context.sounds.length,2);
  assert.equal(a.context.sounds[0].when,10.2);
  assert.equal(a.context.sounds[0].strength,.4);assert.equal(a.context.sounds[1].strength,.3);
  assert.equal(a.context.lightEvents.length,0);
  assert.equal(a.run('lightChanges.filter(e=>e.origin==="note")[0].mask'),3);
  assert.equal(a.run('JSON.stringify(lightDuties(3,10.2,"note"))'),'[26,204]');
  a.run('audioCtx.currentTime=10.5;schedulePerformance()');assert.equal(a.context.sounds.length,3);
  assert.ok(Math.abs(a.context.sounds[2].when-10.7)<1e-9);
  a.run('audioCtx.currentTime=10.51;schedulePerformance()');assert.equal(a.context.sounds.length,3);
  assert.equal(a.run('PingApp.snapshot().auto.project.notes.length'),3);
});

test('brightness curves reserve changing PWM levels on the audio clock, cancellation clears the plan',()=>{
  const a=app();
  a.run(`lights.supportsPwm=true;globalThis.duties=[];lights.scheduleLevels=(left,right,context,when,hold)=>{duties.push({left,right,when,hold});return true;};
    PingApp.setOperatingMode('auto');PingApp.configureAuto({project:PingTimeline.normalize({version:1,duration:2,loop:false,
      tracks:{left:[{time:0,value:100},{time:1,value:0}]},notes:[]})});setMuted(false);startPerformance();`);
  assert.ok(a.context.duties.some(d=>d.left===255&&d.when===10.2));
  a.run('audioCtx.currentTime=10.1;schedulePerformance()');
  assert.ok(a.context.duties.some(d=>d.left>0&&d.left<255));
  assert.ok(a.context.duties.every(d=>Number.isInteger(d.hold)&&d.hold>=1&&d.hold<=2000));
  a.run('stopPerformance()');assert.equal(a.run('lightChanges.length'),0);
  const count=a.context.duties.length;a.run('audioCtx.currentTime=11;schedulePerformance()');assert.equal(a.context.duties.length,count);
});

test('non-loop score finishes without automatic restart and legacy firmware cannot accidentally play dimmed output',()=>{
  const a=app();a.run(`PingApp.setLightOutputEnabled(false);PingApp.setOperatingMode('auto');
    PingApp.configureAuto({project:PingTimeline.normalize({version:1,duration:1,loop:false,tracks:{},notes:[]})});
    setMuted(false);startPerformance();audioCtx.currentTime=11.2;schedulePerformance();`);
  assert.equal(a.run('isRunning'),false);assert.equal(a.run('autoStartAt'),1);
  a.run('startPerformance()');assert.equal(a.run('autoStartAt'),0);
  a.run(`PingApp.setLightOutputEnabled(true);lights.supportsPwm=false;
    PingApp.configureAuto({project:PingTimeline.normalize({version:1,duration:2,tracks:{left:[{time:0,value:30}]},notes:[]})});`);
  assert.equal(a.run('isRunning'),false);assert.equal(a.run('isMuted'),true);
});

test('manual sound and light share a target time and SPLIT reverses only light', () => {
  const a = app();
  a.run(`phase = 'SPLIT'; handleInput({ type: 'trigger', channelId: 'left' });`);
  assert.equal(a.context.sounds[0].channelId, 'left');
  assert.equal(a.context.lightEvents[0].mask, 2);
  assert.equal(a.context.lightEvents[0].when, a.context.sounds[0].when);
  assert.equal(a.context.sounds[0].when, 10.035);
});

test('manual lead is short, but retains USB headroom for early light and calibration', () => {
  const a = app();
  assert.equal(a.run('manualLeadSeconds()'), .035);
  assert.equal(a.run('performanceOffsetMs = -150; lights.calibrationMs = -20; manualLeadSeconds()'), .205);
  assert.equal(a.run('performanceOffsetMs = 150; lights.calibrationMs = 100; manualLeadSeconds()'), .035);
  assert.equal(a.run('lights.ready = false; manualLeadSeconds()'), .012);
});

test('PC preview suppresses physical light schedules even with a connected board, keeps sound and visual reservations',async()=>{
  const a=app();
  assert.equal(a.run('PingApp.setLightOutputEnabled(false)'),true);
  assert.equal(a.run('isMuted'),true);
  assert.equal(a.run('manualLeadSeconds()'),.012);
  a.run(`setMuted(false);handleInput({type:'trigger',channelId:'left'});startPerformance();`);
  assert.ok(a.context.sounds.length>0);
  assert.equal(a.context.lightEvents.length,0);
  assert.ok(a.callbacks.length>0);
  a.run('PingApp.setCalibrationMode(true)');
  assert.equal(await a.run('PingApp.calibrate("right","light",1000)'),true);
  assert.equal(a.context.lightEvents.length,0);
  a.run('PingApp.setCalibrationMode(false);PingApp.setLightOutputEnabled(true)');
  assert.equal(a.run('isRunning'),false);assert.equal(a.run('isMuted'),true);
  a.run(`setMuted(false);handleInput({type:'trigger',channelId:'right'});`);
  assert.equal(a.context.lightEvents.at(-1).mask,2);
});

test('automatic seeking cancels queued events, starts at the chosen time and never starts stopped playback',()=>{
  const a=app();
  a.run(`PingApp.setOperatingMode('auto');`);
  assert.equal(a.run('PingApp.seekAuto(75)'),true);
  assert.equal(a.run('isRunning'),false);assert.equal(a.run('isMuted'),true);
  assert.equal(a.run('PingApp.getAutoPosition().autoElapsed'),75);
  a.run('setMuted(false);startPerformance()');
  assert.equal(a.run('PingApp.getState().autoElapsed'),75);
  const stopped=a.context.stops;
  assert.equal(a.run('PingApp.seekAuto(90)'),true);
  assert.ok(a.context.stops>stopped);
  assert.equal(a.run('isRunning'),true);
  assert.equal(a.run('phase'),'CHAOS');
  assert.equal(a.run('PingApp.getAutoPosition().autoElapsed'),90);
  a.run('audioCtx.currentTime+=.7');
  assert.ok(Math.abs(a.run('PingApp.getAutoPosition().autoElapsed')-90.5)<1e-9);
  assert.equal(a.run('PingApp.pauseAuto()'),true);
  assert.equal(a.run('isRunning'),false);assert.equal(a.run('isMuted'),false);
  assert.ok(Math.abs(a.run('PingApp.getState().autoElapsed')-90.5)<1e-9);
  a.run('startPerformance()');
  assert.ok(Math.abs(a.run('PingApp.getState().autoElapsed')-90.5)<1e-9);
  a.run('stopPerformance()');
  for(const input of ['-1','121','NaN','Infinity','"50"']) assert.equal(a.run(`PingApp.seekAuto(${input})`),false);
  assert.equal(a.run('PingApp.seekAuto(120)'),true);
  assert.ok(a.run('autoElapsed<120 && autoElapsed>119'));
  a.run(`PingApp.setOperatingMode('visitor');`);
  assert.equal(a.run('PingApp.seekAuto(50)'),false);
});

test('calibration light holds use the selected duration without emitting sound or expressive offset', async () => {
  const a = app();
  a.run(`phase='SPLIT'; performanceOffsetMs=-80; lights.calibrationMs=17;`);
  assert.equal(a.run('PingApp.setCalibrationMode(true)'),true);
  assert.equal(await a.run('PingApp.calibrate("left","light",1000)'),true);
  assert.equal(a.context.lightEvents[0].mask,1);
  assert.equal(a.context.lightEvents[0].hold,1000);
  assert.equal(a.context.lightEvents[0].when,10.25);
  assert.equal(a.context.sounds.length,0);
  assert.equal(a.run('performanceOffsetMs'),-80);
  assert.equal(await a.run('PingApp.calibrate("right","paired",2000)'),true);
  assert.equal(a.context.lightEvents.at(-1).hold,2000);
  assert.equal(a.context.lightEvents.at(-1).when,a.context.sounds.at(-1).when);
  assert.equal(await a.run('PingApp.calibrate("left","light")'),true);
  assert.equal(a.context.lightEvents.at(-1).hold,180);
  for (const duration of [0,49,2001,Infinity,NaN,100.5]) {
    const count=a.context.lightEvents.length;
    assert.equal(await a.run(`PingApp.calibrate("left","light",${duration})`),false);
    assert.equal(a.context.lightEvents.length,count);
  }
  a.run('setMuted(true)');
  assert.equal(await a.run('PingApp.calibrate("left","paired",1000)'),false);
});

test('STOP invalidates a calibration waiting for audio, and closing calibration never starts playback',async()=>{
  const a=app();
  a.run(`PingApp.setCalibrationMode(true); audioCtx.resume=()=>new Promise(resolve=>{globalThis.releaseResume=resolve;});`);
  const pending=a.run('PingApp.calibrate("left","paired",1000)');
  a.run('handleInput({type:"stop"}); releaseResume();');
  assert.equal(await pending,false);
  assert.equal(a.context.lightEvents.length,0);
  assert.equal(a.context.sounds.length,0);
  assert.equal(a.run('PingApp.setCalibrationMode(false)'),true);
  assert.equal(a.run('isRunning'),false);
});

test('an operator readiness guard blocks controller starts and strikes, never STOP or MUTE', () => {
  const a = app();
  a.run('PingApp.setPerformanceGuard(() => false)');
  assert.equal(a.run("handleInput({type:'start'})"), false);
  assert.equal(a.run("handleInput({type:'trigger',channelId:'left'})"), false);
  assert.equal(a.context.sounds.length, 0);
  assert.equal(a.run("handleInput({type:'stop'})"), true);
  assert.equal(a.run("handleInput({type:'mute',value:true})"), true);
  a.run('PingApp.setPerformanceGuard(null); isMuted = false');
  assert.equal(a.run("handleInput({type:'trigger',channelId:'left'})"), true);
});

test('role changes stop and mute, visitor input cannot change sound or calibration, auto cannot accept manual overrides', () => {
  const a=app();a.run('startPerformance(); PingApp.setOperatingMode("visitor")');
  assert.equal(a.run('isRunning'),false);assert.equal(a.run('isMuted'),true);
  assert.equal(a.run('PingApp.getState().operatingMode'),'visitor');
  assert.equal(a.run('handleInput({type:"mode",value:"PINGPONG"})'),false);
  assert.equal(a.run('handleInput({type:"level",target:"master",value:100})'),false);
  assert.equal(a.run('PingApp.setCalibrationMode(true)'),false);
  assert.equal(a.run('PingApp.setCalibration(40)'),false);
  assert.equal(a.run('PingApp.configureAuto({})'),false);
  assert.equal(a.run('handleInput({type:"offset",value:100})'),true);
  assert.equal(a.run('handleInput({type:"interval",value:500})'),true);
  a.run('PingApp.setOperatingMode("auto")');
  for (const input of ['{type:"offset",value:80}','{type:"phase",value:"CHAOS"}',
    '{type:"interval",value:100}','{type:"trigger",channelId:"left"}']) {
    assert.equal(a.run(`handleInput(${input})`),false);
  }
  assert.equal(a.run('handleInput({type:"stop"})'),true);
  assert.equal(a.run('handleInput({type:"mute",value:true})'),true);
  a.run('audioCtx=null');
  assert.equal(a.run('handleInput({type:"mode",value:"PINGPONG"})'),true);
  assert.equal(a.run('handleInput({type:"level",target:"METAL",value:50})'),true);
  assert.equal(a.run('PingApp.setOperatingMode("unknown")'),false);
});

test('automatic development uses the audio clock and shared light reservations, keeps gains fixed, restores manual settings',()=>{
  const a=app();
  a.run(`setPhase('SPLIT'); soundInterval=470; setPerformanceOffset(-72);
    PingApp.setOperatingMode('auto'); setMuted(false); startPerformance();
    globalThis.autoPhases=new Set();
    for(let tick=1;tick<=10000;tick++) {
      audioCtx.currentTime=10+tick*.025; schedulePerformance(); autoPhases.add(phase);
    }`);
  assert.deepEqual([...a.context.autoPhases].sort(),['CHAOS','SPLIT','SYNC']);
  assert.ok(a.context.sounds.length>400);
  assert.equal(a.run('soundMode'),'METAL');assert.equal(a.run('outputLevels.master'),65);
  assert.equal(a.run('PingApp.snapshot().phase'),'SPLIT');
  assert.equal(a.run('PingApp.snapshot().soundInterval'),470);
  assert.ok(a.context.lightEvents.every(event => Number.isFinite(event.when)));
  a.run('PingApp.setOperatingMode("author")');
  assert.equal(a.run('phase'),'SPLIT');assert.equal(a.run('soundInterval'),470);
  assert.equal(a.run('performanceOffsetMs'),-72);
  assert.equal(a.run('isRunning'),false);assert.equal(a.run('isMuted'),true);
});

test('automatic mute freezes development, STOP does not resume, explicit restart begins from the start',()=>{
  const a=app();
  a.run(`PingApp.setOperatingMode('auto'); setMuted(false); startPerformance();
    audioCtx.currentTime=35; schedulePerformance(); setMuted(true);`);
  const elapsed=a.run('PingApp.getState().autoElapsed');
  a.run('audioCtx.currentTime=95; schedulePerformance()');
  assert.equal(a.run('PingApp.getState().autoElapsed'),elapsed);
  a.run('setMuted(false); audioCtx.currentTime=96; schedulePerformance()');
  assert.ok(Math.abs(a.run('PingApp.getState().autoElapsed')-elapsed-1)<1e-8);
  a.run('handleInput({type:"stop"}); audioCtx.currentTime=200; schedulePerformance()');
  assert.equal(a.run('isRunning'),false);assert.equal(a.run('PingApp.getState().autoElapsed'),0);
  a.run('handleInput({type:"start"})');
  assert.equal(a.run('phase'),'SYNC');assert.equal(a.run('performanceOffsetMs'),0);
});

test('automatic settings are normalized and role or configuration changes never start playback',()=>{
  const a=app();
  assert.equal(a.run('PingApp.configureAuto({cycleSeconds:60,minInterval:700,maxInterval:350,maxOffset:99})'),true);
  assert.equal(a.run('PingApp.snapshot().auto.minInterval'),350);
  assert.equal(a.run('PingApp.snapshot().auto.maxInterval'),700);
  assert.equal(a.run('isMuted'),true);assert.equal(a.run('isRunning'),false);
  assert.equal(a.run('PingApp.setOperatingMode("auto")'),true);
  assert.equal(a.run('isRunning'),false);
  a.run('PingApp.setPerformanceGuard(()=>false)');
  assert.equal(a.run('handleInput({type:"start"})'),false);
  assert.equal(a.run('isRunning'),false);
});

test('automatic ranges remain editable while playing, preserve cycle progress and never raise sound gain',()=>{
  const a=app();
  a.run(`PingApp.setOperatingMode('auto');setMuted(false);startPerformance();
    audioCtx.currentTime=30.2; schedulePerformance();`);
  const progress=a.run('PingApp.getState().autoElapsed/autoConfig.cycleSeconds');
  const sounds=a.context.sounds.length, stops=a.context.stops;
  assert.equal(a.run('PingApp.configureAuto({cycleSeconds:240,minInterval:350,maxInterval:700,maxOffset:80})'),true);
  assert.equal(a.run('isRunning'),true);
  assert.equal(a.run('isMuted'),false);
  assert.ok(Math.abs(a.run('PingApp.getState().autoElapsed/autoConfig.cycleSeconds')-progress)<1e-10);
  assert.equal(a.context.sounds.length,sounds);
  assert.equal(a.context.stops,stops);
  assert.equal(a.run('outputLevels.master'),65);
  a.run('setMuted(true)');
  assert.equal(a.run('PingApp.configureAuto({cycleSeconds:120,minInterval:400,maxInterval:800,maxOffset:50})'),true);
  assert.equal(a.run('isMuted'),true);
  a.run('handleInput({type:"stop"})');
  assert.equal(a.run('PingApp.configureAuto({cycleSeconds:120,minInterval:300,maxInterval:600,maxOffset:90})'),true);
  assert.equal(a.run('isRunning'),false);
});

test('automatic ping-pong retains the G recording renderer and never automates sound or gain',()=>{
  const a=app();
  a.run(`soundMode='PINGPONG'; rallyLoadState='ready';
    SOUND_ENGINES.PINGPONG=command=>{ sounds.push(command); rallyStrokeIndex++; };
    PingApp.setOperatingMode('auto'); setMuted(false); startPerformance();
    for(let tick=1;tick<6000;tick++){audioCtx.currentTime=10+tick*.025;schedulePerformance();}`);
  assert.equal(a.run('rallyComparison'),'BOUNCE');assert.equal(a.run('soundMode'),'PINGPONG');
  assert.equal(a.run('outputLevels.master'),65);assert.equal(a.run('isRunning'),true);
  assert.ok(a.context.sounds.length>100);
  for(let i=1;i<a.context.sounds.length;i++) {
    const interval=a.context.sounds[i].when-a.context.sounds[i-1].when;
    assert.ok(interval>.75 && interval<1.3);   // a real rally's pace, not the metal tempo
  }
});

test('table tennis plays at a real rally pace while the metal sound keeps the set interval', () => {
  const a = app();
  assert.deepEqual(a.run('JSON.stringify([50, 100, 250, 600, 2000, 3000].map(realRallyMs))'), '[450,450,750,1200,2000,2000]');
  assert.ok(a.run('realRallyMs(170) < realRallyMs(300) && realRallyMs(1400) < realRallyMs(1800)'));
  const gaps = (mode, comparison) => {
    const b = app();
    b.run(`soundMode = '${mode}'; rallyLoadState = 'ready'; rallyComparison = '${comparison}'; soundInterval = 250;
      SOUND_ENGINES.PINGPONG = command => { sounds.push(command); rallyStrokeIndex++; };
      SOUND_ENGINES.METAL = command => { sounds.push(command); };
      startPerformance();
      for (let tick = 1; tick < 800; tick++) { audioCtx.currentTime = 10 + tick * .025; schedulePerformance(); }`);
    const s = b.context.sounds;
    return s.slice(1).map((c, i) => c.when - s[i].when);
  };
  for (const gap of gaps('METAL', 'BOUNCE')) assert.ok(Math.abs(gap - .25) < 1e-8);
  for (const gap of gaps('PINGPONG', 'BASELINE')) assert.ok(Math.abs(gap - .75) < 1e-8);
  for (const gap of gaps('PINGPONG', 'BOUNCE')) assert.ok(gap > .73 && gap < .77);
  // The table bounce scales with the stroke, landing just before mid-flight even on a slow ball.
  const slow = a.run('rallyFlowMotion(0, 2000)');
  assert.ok(slow.tableOffset > .9 && slow.tableOffset < 1.0);
});

test('STOP and MUTE clear queued physical lights and invalidate visual callbacks', () => {
  const a = app();
  a.run(`scheduleVisual(10.04, () => { globalThis.stale = true; }); stopPerformance(); setMuted(true);`);
  a.callbacks.forEach(callback => callback());
  assert.equal(a.context.stale, undefined);
  assert.ok(a.context.stops >= 2);
  assert.equal(a.run(`isRunning || !isMuted`), false);
});

test('CHAOS reserves independent random lighting against the audio clock', () => {
  const a = app();
  a.run(`phase = 'CHAOS'; startPerformance();`);
  assert.ok(a.context.lightEvents.length >= 2);
  assert.ok(a.context.lightEvents.every(event => event.when >= 10.2 && event.when <= 10.225));
});

test('controller disconnect stops and mutes; reconnection keeps that state', () => {
  const a = app();
  a.run(`isRunning = true; gamepadAdapter.activeIndex = 0; gamepadAdapter.loseController(); gamepadAdapter.onStatus({connected: true, id: 'DualSense'});`);
  assert.equal(a.run(`isRunning`), false);
  assert.equal(a.run(`isMuted`), true);
});

test('decodes all approved recordings without fetching local files', async () => {
  const a = app();
  a.context.decodedBytes = [];
  a.context.fetch = () => { throw new Error('fetch must not be required'); };
  a.run(`audioCtx.decodeAudioData = async bytes => { decodedBytes.push(bytes); return {duration: 1}; };`);
  await a.run('loadPingPongSamples()');
  assert.equal(a.run('rallyLoadState'), 'ready');
  assert.equal(a.run('rallyPairs.length'), a.context.PingRallySamples.length);
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'assets/pingpong-pairs/manifest.json'), 'utf8'));
  manifest.forEach((item, i) => {
    assert.deepEqual(Buffer.from(a.context.decodedBytes[i]), fs.readFileSync(path.join(__dirname, 'assets/pingpong-pairs', item.file)));
  });
});

test('loading or failed recordings never produce substitute sound or a manual light', async () => {
  const a = app();
  a.run(`soundMode = 'PINGPONG'; playSynthPaddle = () => { throw Error('unexpected substitute'); };`);
  assert.equal(a.run(`handleInput({type: 'trigger', channelId: 'left'})`), false);
  a.run(`audioCtx.decodeAudioData = async () => { throw Error('invalid wav'); };`);
  await a.run('loadPingPongSamples()');
  assert.equal(a.run('rallyLoadState'), 'error');
  assert.equal(a.run('rallyPairs.length'), 0);
  assert.equal(a.run(`handleInput({type: 'trigger', channelId: 'right'})`), false);
  assert.equal(a.context.lightEvents.length, 0);
});

test('only the single cleaned rally is used on every trigger', async () => {
  const a = app();
  a.run(`audioCtx.decodeAudioData = async () => ({duration: 1});`);
  await a.run('loadPingPongSamples()');
  assert.equal(a.run('rallyPairs.length'), 1);
  assert.equal(a.context.PingRallySamples[0].file, 'rally-clean.wav');
  a.run(`
    for (let i = 0; i < 100; i++) {
      if (nextRallyPair() !== rallyPairs[0]) throw Error('Unexpected recording');
    }
  `);
});

test('positive and negative expressive offsets move light without moving sound', () => {
  for (const offset of [-150, 150]) {
    const a = app();
    a.run(`handleInput({type:'offset', value:${offset}}); startPerformance();`);
    assert.equal(a.context.sounds[0].when, 10.2);
    assert.ok(Math.abs(a.context.lightEvents[0].when - a.context.sounds[0].when - offset / 1000) < 1e-9);
  }
});

test('SYNC reset cancels shifted light and rebuilds it without restarting audio or changing calibration', () => {
  const a = app();
  a.run(`lights.calibrationMs = 17; handleInput({type:'offset', value:150}); phase = 'SPLIT'; startPerformance();`);
  const audioCount = a.context.sounds.length;
  const nextSound = a.run('nextSoundAt');
  a.run(`handleInput({type:'sync'});`);
  assert.equal(a.run('phase'), 'SYNC');
  assert.equal(a.run('performanceOffsetMs'), 0);
  assert.equal(a.run('lights.calibrationMs'), 17);
  assert.equal(a.run('isRunning'), true);
  assert.equal(a.run('nextSoundAt'), nextSound);
  assert.equal(a.context.sounds.length, audioCount);
  assert.equal(a.context.lightEvents.at(-1).when, a.context.sounds[0].when);
  assert.equal(a.context.lightEvents.at(-1).mask, 1);
  assert.ok(a.context.stops >= 1);
});

test('phase and speed commands preserve the flow and expressive offset', () => {
  const a = app(); a.run(`startPerformance(); setPerformanceOffset(-80);`);
  const nextSound = a.run('nextSoundAt');
  a.run(`handleInput({type:'phase', value:'SPLIT'}); handleInput({type:'interval', value:400});`);
  assert.equal(a.run('nextSoundAt'), nextSound);
  assert.equal(a.run('soundInterval'), 400);
  assert.equal(a.run('performanceOffsetMs'), -80);
});

test('look-ahead scheduling retains the chosen interval across regular polling', () => {
  for (const interval of [100, 250, 1000]) {
    const a = app();
    a.run(`soundInterval = ${interval}; startPerformance();
      for (let tick = 1; tick < 2400; tick++) { audioCtx.currentTime = 10 + tick * 0.025; schedulePerformance(); }`);
    const sounds = a.context.sounds;
    assert.ok(sounds.length > 50);
    for (let i = 1; i < sounds.length; i++) assert.ok(
      Math.abs(sounds[i].when - sounds[i-1].when - interval / 1000) < 1e-8,
      `${interval} ms interval drifted at beat ${i}`);
  }
});

test('connected rally follows tempo with repeatable gradual dynamics and bounded bounces', () => {
  const a = app();
  for (const ms of [100, 250, 400, 1000]) {
    const profiles = a.run(`Array.from({length:16}, (_, i) => rallyMotion(i, ${ms}))`);
    assert.ok(Math.abs(profiles.reduce((sum, p) => sum + p.interval, 0) / 16 - ms / 1000) < 1e-10);
    assert.ok(Math.abs(profiles.reduce((sum, p) => sum + p.level ** 2, 0) / 16 - 1) < 1e-10);
    for (let i = 0; i < profiles.length; i++) {
      const p = profiles[i];
      assert.ok(p.tableOffset > .025 && p.tableOffset < p.interval * .7);
      assert.ok(p.level > .94 && p.level < 1.06);
      assert.ok(Math.abs(p.level - profiles[(i + 1) % 16].level) < .025);
    }
  }
  assert.ok(a.run('rallyMotion(0, 400).tableOffset > rallyMotion(0, 100).tableOffset'));
});

test('comparison switching cancels old voices, restarts left, and retains sound and light settings', () => {
  const a = app();
  a.run(`
    globalThis.cancelled = 0;
    rallyComparison = 'BASELINE';
    activeRallySources.add({stop(){cancelled++}, disconnect(){}});
    phase = 'SPLIT'; performanceOffsetMs = -75; space = 38;
    startPerformance(); leftSide = false;
    globalThis.savedLevels = JSON.stringify(outputLevels);
    setRallyComparison('CONNECTED');
  `);
  assert.equal(a.context.cancelled, 1);
  assert.equal(a.run('activeRallySources.size'), 0);
  assert.equal(a.run('isRunning'), true);
  assert.equal(a.context.sounds.at(-1).channelId, 'left');
  assert.equal(a.run('phase'), 'SPLIT');
  assert.equal(a.run('performanceOffsetMs'), -75);
  assert.equal(a.run('space'), 38);
  assert.equal(a.run('JSON.stringify(outputLevels) === savedLevels'), true);
  assert.equal(a.run(`setRallyComparison('unknown')`), false);
  a.run(`stopPerformance(); setRallyComparison('BASELINE');`);
  assert.equal(a.run('isRunning'), false);
});

test('flow keeps gentle bounds and lacks the old 16-stroke repetition', () => {
  const a = app();
  for (const interval of [100, 250, 400, 1000]) {
    const profiles = a.run(`Array.from({length:1024}, (_, i) => rallyFlowMotion(i, ${interval}))`);
    const mean = profiles.reduce((sum, p) => sum + p.interval, 0) / profiles.length;
    assert.ok(Math.abs(mean / (interval / 1000) - 1) < .003, 'nominal tempo stays within 0.3% over a long phrase');
    const meanPower = profiles.reduce((sum, p) => sum + p.level ** 2, 0) / profiles.length;
    assert.ok(Math.abs(meanPower - 1) < .015, 'flow must not gain a loudness advantage');
    for (let i = 0; i < profiles.length; i++) {
      const p = profiles[i];
      assert.ok(p.level > .939 && p.level < 1.061);
      assert.ok(p.interval > interval / 1000 * .974 && p.interval < interval / 1000 * 1.026);
      assert.ok(p.tableOffset > .025 && p.tableOffset < p.interval * .7);
      if (i) assert.ok(Math.abs(p.level - profiles[i-1].level) < .031, 'no abrupt adjacent-stroke gain jump');
    }
    assert.ok(profiles.slice(0, 64).some((p, i) => Math.abs(p.level - profiles[i+16].level) > .01));
  }
  assert.equal(a.run('JSON.stringify(rallyFlowMotion(42)) === JSON.stringify(rallyFlowMotion(42))'), true);
});

test('flow reserves the same variable timestamps for sound and light', () => {
  const a = app();
  a.run(`
    soundMode = 'PINGPONG'; rallyLoadState = 'ready'; rallyComparison = 'FLOW'; phase = 'SYNC';
    SOUND_ENGINES.PINGPONG = command => { sounds.push(command); rallyStrokeIndex++; };
    startPerformance();
    for (let tick = 1; tick < 1600; tick++) { audioCtx.currentTime = 10 + tick * .025; schedulePerformance(); }
  `);
  assert.ok(a.context.sounds.length > 30);
  a.context.sounds.forEach((command, i) => {
    assert.equal(command.when, a.context.lightEvents[i].when);
    if (i) assert.ok(Math.abs(command.when - a.context.sounds[i-1].when - a.run(`rallyFlowMotion(${i-1}).interval`)) < 1e-8);
  });
});

test('room comparison retains every D stroke profile', () => {
  const a = app();
  for (const interval of [100, 250, 1000]) {
    const profiles = a.run(`rallyComparison = 'FLOW'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${interval})))`);
    assert.equal(a.run(`rallyComparison = 'ROOM'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${interval})))`), profiles);
  }
});

test('attack comparison keeps D timing and changes only a smooth direct attack curve', () => {
  const a = app();
  for (const interval of [100, 250, 1000]) {
    const profile = a.run(`rallyComparison = 'FLOW'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${interval})))`);
    assert.equal(a.run(`rallyComparison = 'ATTACK'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${interval})))`), profile);
  }
  const curve = a.run('paddleAttackCurve()');
  assert.equal(curve[0], 1); assert.equal(curve.at(-1), 1);
  assert.ok(Math.max(...curve) > 1.07 && Math.max(...curve) < 1.081);
  for (let i = 1; i < curve.length; i++) assert.ok(Math.abs(curve[i] - curve[i-1]) < .008);
});

test('damped impulse has equal stereo energy and a darker late decay at either sample rate', () => {
  const a = app();
  for (const sampleRate of [44100, 48000]) {
    a.run(`
      globalThis.impulse = createDampedRoomImpulse({ sampleRate: ${sampleRate},
        createBuffer(channels, length) {
          const data = Array.from({length:channels}, () => new Float32Array(length));
          return {getChannelData: channel => data[channel]};
        }
      });
    `);
    const channels = [a.run('impulse.getChannelData(0)'), a.run('impulse.getChannelData(1)')];
    const brightness = (data, start, end) => {
      let power = 0, change = 0;
      for (let i = Math.ceil(start * sampleRate); i < Math.floor(end * sampleRate); i++) {
        power += data[i] ** 2; change += (data[i] - data[i-1]) ** 2;
      }
      return change / power;
    };
    for (const data of channels) {
      assert.ok(Math.abs(data.reduce((sum, value) => sum + value * value, 0) - .64) < 1e-6);
      assert.ok(data.slice(0, Math.floor(.012 * sampleRate)).every(value => value === 0));
      assert.ok(brightness(data, .25, .4) < brightness(data, .04, .09) * .65);
      assert.ok(Math.abs(data.at(-1)) < 1e-8);
    }
    assert.notDeepEqual(channels[0], channels[1]);
  }
});

test('bounce response is bounded, linked to stroke pressure and neutral at the F reference', () => {
  const a = app();
  const responses = a.run(`Array.from({length:1024}, (_, i) => rallyBounceResponse(rallyFlowMotion(i)))`);
  responses.forEach((p, i) => {
    assert.ok(p.level >= .92 && p.level <= 1.08);
    assert.ok(p.decay >= .0144 && p.decay <= .0176);
    if (i) assert.ok(Math.abs(p.level - responses[i-1].level) < .042);
  });
  const neutral = a.run('rallyBounceResponse(rallyFlowMotion(0))');
  assert.ok(Math.abs(neutral.level - 1) < 1e-12);
  assert.ok(Math.abs(neutral.decay - .016) < 1e-12);
  const soft = a.run('rallyBounceResponse(rallyFlowMotion(0), .5)');
  assert.ok(soft.level < neutral.level && soft.decay < neutral.decay);
  const peaks = a.run(`Array.from({length:1024}, (_, i) => ({...rallyBounceResponse(rallyFlowMotion(i)), stroke:rallyFlowMotion(i).level})).sort((a,b) => a.stroke-b.stroke)`);
  assert.ok(peaks.at(-1).level > peaks[0].level && peaks.at(-1).decay > peaks[0].decay);
  for (const ms of [100, 250, 1000]) {
    const f = a.run(`rallyComparison = 'ATTACK'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${ms})))`);
    assert.equal(a.run(`rallyComparison = 'BOUNCE'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${ms})))`), f);
  }
});

test('placement comparison narrows only direct pan and retains the G stroke profile', () => {
  const a = app();
  for (const index of [0, 1]) {
    const g = a.run(`rallyDepth(${index}, true)`);
    const h = a.run(`rallyDepth(${index}, true, true)`);
    assert.ok(h.pan < g.pan && h.pan > (index ? .2 : .5));
    const {pan: gPan, ...gRest} = g;
    const {pan: hPan, ...hRest} = h;
    assert.deepEqual(hRest, gRest);
  }
  for (const ms of [100, 250, 1000]) {
    const g = a.run(`rallyComparison = 'BOUNCE'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${ms})))`);
    assert.equal(a.run(`rallyComparison = 'PLACEMENT'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${ms})))`), g);
  }
});

test('separation preserves G paddle width, depth and timing while widening the opposite rebound', () => {
  const a = app();
  assert.deepEqual(a.run('rallyDepth(0, true, false, true)'), a.run('rallyDepth(0, true)'));
  const g = a.run('rallyDepth(1, true)');
  const separated = a.run('rallyDepth(1, true, false, true)');
  assert.ok(separated.pan > g.pan && separated.pan < 1);
  const {pan: gPan, ...gRest} = g;
  const {pan: iPan, ...iRest} = separated;
  assert.deepEqual(iRest, gRest);
  for (const ms of [100, 250, 1000]) {
    const original = a.run(`rallyComparison = 'BOUNCE'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${ms})))`);
    assert.equal(a.run(`rallyComparison = 'SEPARATION'; JSON.stringify(Array.from({length:100}, (_, i) => playbackRallyMotion(i, ${ms})))`), original);
  }
});

test('a silent section (strike strength 0) still lights but never asks the synth for a zero-gain sound',()=>{
  const a=app();
  a.run(`PingApp.setOperatingMode('auto');
    PingApp.configureAuto({project:PingTimeline.normalize({version:1,duration:2,loop:false,
      tracks:{volume:[{time:0,value:0}],interval:[{time:0,value:400}]},notes:[{time:.1,side:'left',strength:80}]})});
    setMuted(false);startPerformance();audioCtx.currentTime=10.3;schedulePerformance();`);
  assert.equal(a.context.sounds.length,0);
  assert.ok(a.context.lightEvents.length>0);
});

test('a timeline sound track switches the sound while playing and gives the operator their own choice back', () => {
  const a = app();
  a.run(`const bus = {gain: {setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}}}; masterGain = modeBuses.METAL = modeBuses.PINGPONG = bus;
    SOUND_ENGINES.PINGPONG = command => { sounds.push({...command, mode: 'PINGPONG'}); rallyStrokeIndex++; }; rallyLoadState = 'ready';
    PingApp.setLightOutputEnabled(false); PingApp.setOperatingMode('auto');
    PingApp.configureAuto({project: PingTimeline.normalize({version: 1, duration: 4, loop: true,
      tracks: {sound: [{time: 0, value: 'PINGPONG'}, {time: 2, value: 'METAL'}], interval: [{time: 0, value: 250}]}, notes: []})});
    setMuted(false); startPerformance();
    for (let tick = 1; tick < 60; tick++) { audioCtx.currentTime = 10 + tick * .025; schedulePerformance(); }`);
  assert.equal(a.run('soundMode'), 'PINGPONG');
  assert.equal(a.run('PingApp.snapshot().soundMode'), 'METAL', 'the saved setting stays the operator\'s');
  a.run(`for (let tick = 60; tick < 200; tick++) { audioCtx.currentTime = 10 + tick * .025; schedulePerformance(); }`);
  const sounds = a.context.sounds;
  assert.ok(sounds.some(s => s.mode) && sounds.some(s => !s.mode));
  for (const s of sounds) assert.equal(!!s.mode, (s.when - 10.2 + 1e-9) % 4 < 2,   // the 4 s loop starts again with table tennis
     `beat at ${(s.when - 10.2).toFixed(2)} s`);
  a.run(`PingApp.setOperatingMode('author')`);
  assert.equal(a.run('soundMode'), 'METAL');
});

test('a note never reserves a light so late that a negative offset puts it in the past', () => {
  const a = app();
  a.run(`PingApp.setOperatingMode('auto');
    PingApp.configureAuto({project: PingTimeline.normalize({version: 1, duration: 4, loop: false,
      tracks: {rally: [{time: 0, value: 0}], offset: [{time: 0, value: -150}]}, notes: [{time: 1, side: 'left'}]})});
    setMuted(false); startPerformance();
    audioCtx.currentTime = 10.025; schedulePerformance();
    globalThis.mark = lightEvents.length;
    audioCtx.currentTime = 11.15; schedulePerformance();   // the main thread stalled for over a second`);
  for (const event of a.context.lightEvents.slice(a.context.mark)) assert.ok(event.when >= 11.15 + .02, `light at ${event.when}`);
});

test('a light fault while playing stops, mutes and says why on screen', () => {
  const a = app();
  a.run(`globalThis.reasons = []; globalThis.CustomEvent = class { constructor(type, options) { this.detail = options.detail; } };
    globalThis.dispatchEvent = event => reasons.push(event.detail);
    setMuted(false); startPerformance(); lights.onFault(new Error('照明の応答が途切れました'));`);
  assert.equal(a.run('isRunning'), false);
  assert.equal(a.run('isMuted'), true);
  assert.equal(a.context.reasons.length, 1);
  assert.match(a.context.reasons[0], /照明の応答が途切れました/);
  a.run(`lights.onFault(new Error('again'))`);
  assert.equal(a.context.reasons.length, 1, 'a fault while already stopped says nothing new');
});

test('a random sound track tosses a coin once per pass through the loop', () => {
  const a = app();
  a.run(`const bus = {gain: {setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}}}; masterGain = modeBuses.METAL = modeBuses.PINGPONG = bus;
    SOUND_ENGINES.PINGPONG = command => { sounds.push({...command, mode: 'PINGPONG'}); rallyStrokeIndex++; }; rallyLoadState = 'ready';
    globalThis.draws = ['PINGPONG', 'METAL', 'METAL', 'PINGPONG']; globalThis.drawn = 0; drawSound = () => draws[drawn++ % draws.length];
    PingApp.setLightOutputEnabled(false); PingApp.setOperatingMode('auto');
    PingApp.configureAuto({project: PingTimeline.normalize({version: 1, duration: 2, loop: true,
      tracks: {sound: [{time: 0, value: 'RANDOM'}], interval: [{time: 0, value: 250}]}, notes: []})});
    setMuted(false); startPerformance();
    for (let tick = 1; tick < 320; tick++) { audioCtx.currentTime = 10 + tick * .025; schedulePerformance(); }`);
  const expected = ['PINGPONG', 'METAL', 'METAL', 'PINGPONG'];
  for (const s of a.context.sounds) {
    const pass = Math.floor((s.when - 10.2 + 1e-9) / 2);
    assert.equal(s.mode || 'METAL', expected[pass], `beat at ${(s.when - 10.2).toFixed(2)} s`);
  }
  assert.equal(a.run('drawn'), 4, 'one draw per 2 s pass, not per beat');
});

test('seeking or restarting in a later pass keeps the drawn sound until the loop end', () => {
  const a = app();
  a.run(`const bus = {gain: {setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}}}; masterGain = modeBuses.METAL = modeBuses.PINGPONG = bus;
    SOUND_ENGINES.PINGPONG = command => { sounds.push({...command, mode: 'PINGPONG'}); rallyStrokeIndex++; }; rallyLoadState = 'ready';
    globalThis.draws = ['PINGPONG', 'METAL', 'PINGPONG']; globalThis.drawn = 0; drawSound = () => draws[drawn++ % draws.length];
    PingApp.setLightOutputEnabled(false); PingApp.setOperatingMode('auto');
    PingApp.configureAuto({project: PingTimeline.normalize({version: 1, duration: 2, loop: true,
      tracks: {sound: [{time: 0, value: 'RANDOM'}], interval: [{time: 0, value: 250}]}, notes: []})});
    setMuted(false); startPerformance();
    for (let tick = 1; tick < 110; tick++) { audioCtx.currentTime = 10 + tick * .025; schedulePerformance(); }`);
  assert.equal(a.run('soundMode'), 'METAL', 'second pass drew the metal sound');
  // Click the timeline back to 0.5 s while playing, then stop and play again: still the metal pass.
  a.run(`globalThis.mark = sounds.length; PingApp.seekAuto(.5);
    for (let tick = 1; tick < 20; tick++) { audioCtx.currentTime = 12.75 + tick * .025; schedulePerformance(); }
    stopPerformance(); audioCtx.currentTime = 13.5; startPerformance();
    for (let tick = 1; tick < 40; tick++) { audioCtx.currentTime = 13.5 + tick * .025; schedulePerformance(); }`);
  const after = a.context.sounds.slice(a.context.mark);
  assert.ok(after.length > 4);
  for (const s of after) assert.equal(s.mode || 'METAL', 'METAL', `beat at ${s.when.toFixed(2)} s`);
  assert.equal(a.run('drawn'), 2, 'no new draw before the loop end');
  // Playing on past the loop end draws again.
  a.run(`for (let tick = 40; tick < 120; tick++) { audioCtx.currentTime = 13.5 + tick * .025; schedulePerformance(); }`);
  assert.equal(a.run('drawn'), 3);
  assert.equal(a.run('soundMode'), 'PINGPONG');
});
