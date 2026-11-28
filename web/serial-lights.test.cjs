const assert = require('node:assert/strict');
const test = require('node:test');
const { SerialLights, outputTime } = require('./serial-lights');

function device(split = false) {
  let incoming;
  const lines = [];
  const port = {
    readable: new ReadableStream({ start(controller) { incoming = controller; } }),
    writable: new WritableStream({ write(bytes) {
      const line = new TextDecoder().decode(bytes).trim();
      lines.push(line);
      const reply = line === 'HELLO' ? 'PING-LIGHTS 1'
        : line === 'ARM' ? 'ARMED' : line === 'STOP' ? 'STOPPED'
        : line.startsWith('SYNC ') ? `TIME ${line.split(' ')[1]} 6000000`
        : line.startsWith('PING ') ? `PONG ${line.split(' ')[1]}` : null;
      if (reply) {
        if (split) {
          incoming.enqueue(new TextEncoder().encode(reply.slice(0, 3)));
          incoming.enqueue(new TextEncoder().encode(reply.slice(3) + '\n'));
        } else incoming.enqueue(new TextEncoder().encode(reply + '\n'));
      }
    } }),
    async open() {}, async close() { this.closed = true; }
  };
  return { port, lines, serial: { async requestPort() { return port; } } };
}

test('maps audio time through the actual output timestamp, or estimated latency before startup', () => {
  assert.equal(Math.round(outputTime({ getOutputTimestamp: () => ({ contextTime: 10, performanceTime: 1000 }) }, 10.05, 1040)), 1050);
  assert.equal(Math.round(outputTime({ currentTime: 10, baseLatency: .01, outputLatency: .02 }, 10.05, 1000)), 1080);
});

test('handshakes, synchronizes clocks, queues timestamped channels and clears with STOP', async () => {
  const d = device(true);
  const lights = new SerialLights({ serial: d.serial, now: () => 1000 });
  try {
    await lights.connect();
    assert.equal(lights.ready, true);
    assert.equal(lights.offset, 5000);
    assert.equal(d.lines.filter(line => line.startsWith('SYNC')).length, 5);
    assert.equal(lights.schedule(2, { currentTime: 10 }, 10.04, 80), true);
    await lights.writes;
    assert.match(d.lines.at(-1), /^AT \d+ 6040000 2 80$/);
    lights.stop(); await lights.writes;
    assert.equal(d.lines.at(-1), 'STOP');
  } finally { await lights.disconnect(); }
  assert.equal(d.port.closed, true);
  assert.equal(lights.ready, false);
});

test('stale heartbeat or clock stops the session and requires a new connection', async () => {
  for (const cause of ['heartbeat', 'clock']) {
    const d = device(); let now = 1000; let faults = 0;
    const lights = new SerialLights({ serial: d.serial, now: () => now, onFault() { faults++; } });
    await lights.connect();
    now = cause === 'heartbeat' ? 1601 : 11001;
    if (cause === 'clock') lights.lastPong = now;
    lights.heartbeat();
    assert.equal(lights.ready, false);
    assert.equal(faults, 1);
    assert.equal(lights.schedule(1, { currentTime: 0 }, .04), false);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(d.port.closed, true);
  }
});

test('late scheduling and device errors fail closed without sending new events', async () => {
  for (const failure of ['late', 'device']) {
    const d = device(); let faults = 0;
    const lights = new SerialLights({ serial: d.serial, now: () => 1000, onFault() { faults++; } });
    await lights.connect();
    if (failure === 'late') assert.equal(lights.schedule(1, { currentTime: 10 }, 9.99), false);
    else lights.receive('ERR DISARMED');
    assert.equal(faults, 1);
    assert.equal(lights.ready, false);
    assert.equal(d.lines.some(line => line.startsWith('AT ')), false);
    await new Promise(resolve => setImmediate(resolve));
  }
});

test('matches clock replies by ID and ignores unrelated replies', async () => {
  const lights = new SerialLights();
  const promise = new Promise(resolve => lights.pending.set('TIME 17', { resolve, timer: setTimeout(() => {}, 100) }));
  lights.receive('QUEUED 5');
  lights.receive('TIME 17 1234567');
  assert.equal(await promise, 'TIME 17 1234567');
});

test('PWM capability sends both independent levels and legacy binary remains compatible',async()=>{
  const d=device(),lights=new SerialLights({serial:d.serial,now:()=>1000});
  try{
    await lights.connect();assert.equal(lights.supportsPwm,false);
    assert.equal(lights.scheduleLevels(255,0,{currentTime:10},10.04,80),true);await lights.writes;
    assert.match(d.lines.at(-1),/^AT \d+ 6040000 1 80$/);
    lights.receive('CAPS PWM8');assert.equal(lights.diagnostics().supportsPwm,true);
    assert.equal(lights.scheduleLevels(25,200,{currentTime:10},10.05,120),true);await lights.writes;
    assert.match(d.lines.at(-1),/^LEVEL \d+ 6050000 25 200 120$/);
    let release;lights.writes=new Promise(resolve=>release=resolve);
    lights.scheduleLevels(100,50,{currentTime:10},10.06,80);lights.stop();release();await lights.writes;
    assert.equal(d.lines.filter(line=>line.startsWith('LEVEL ')).length,1);
    assert.equal(d.lines.at(-1),'STOP');
  }finally{await lights.disconnect();}
});

test('unsupported dimming and invalid duty/hold fail closed before any LEVEL command',async()=>{
  for(const [pwm,left,right,hold] of [[false,100,0,80],[true,256,0,80],[true,0,NaN,80],[true,10,0,0],[true,10,0,2001]]){
    const d=device();let faults=0;const lights=new SerialLights({serial:d.serial,now:()=>1000,onFault:()=>faults++});
    try{await lights.connect();if(pwm)lights.receive('CAPS PWM8');
      assert.equal(lights.scheduleLevels(left,right,{currentTime:10},10.04,hold),false);
      assert.equal(faults,1);assert.equal(lights.ready,false);
      assert.equal(d.lines.some(line=>line.startsWith('LEVEL ')),false);
    }finally{await lights.disconnect();}
  }
});

test('defers distant light events, orders by time and drops deferred events on STOP', async () => {
  const d = device(); let now = 1000;
  const lights = new SerialLights({serial:d.serial, now:()=>now});
  try {
    await lights.connect();
    lights.schedule(1, {currentTime:10}, 10.4);
    lights.schedule(2, {currentTime:10}, 10.3);
    await lights.writes;
    assert.equal(d.lines.some(line => line.startsWith('AT ')), false);
    now = 1110; lights.flush(); await lights.writes;
    assert.match(d.lines.at(-1), /^AT \d+ 6300000 2 2000$/);
    assert.equal(lights.events.length, 1);
    lights.stop(); await lights.writes;
    now = 1300; lights.flush(); await lights.writes;
    assert.equal(d.lines.filter(line => line.startsWith('AT ')).length, 1);
    assert.equal(lights.events.length, 0);
  } finally { await lights.disconnect(); }
});

test('STOP skips old AT writes still waiting in the browser queue and permits fresh events',async()=>{
  const d=device(), lights=new SerialLights({serial:d.serial,now:()=>1000});
  try {
    await lights.connect();let release;
    lights.writes=new Promise(resolve=>{release=resolve;});
    lights.schedule(1,{currentTime:10},10.04,80);
    lights.stop(); release(); await lights.writes;
    assert.equal(d.lines.some(line=>line.startsWith('AT ')),false);
    assert.equal(d.lines.at(-1),'STOP');
    lights.schedule(2,{currentTime:10},10.04,80);await lights.writes;
    assert.match(d.lines.at(-1),/^AT \d+ 6040000 2 80$/);
  } finally {await lights.disconnect();}
});

test('a deadline that expires during USB write waiting stops without transmitting a stale AT',async()=>{
  const d=device();let now=1000,faults=0;
  const lights=new SerialLights({serial:d.serial,now:()=>now,onFault(){faults++;}});
  await lights.connect();let release;
  lights.writes=new Promise(resolve=>{release=resolve;});
  lights.schedule(1,{currentTime:10},10.04,80);now=1040;release();await lights.writes;
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(d.lines.some(line=>line.startsWith('AT ')),false);
  assert.equal(lights.ready,false);assert.equal(faults,1);
});

test('clock measurement starts at actual write dispatch, not before the browser write queue',async()=>{
  const d=device();let now=1000;
  const lights=new SerialLights({serial:d.serial,now:()=>now});
  try {
    await lights.connect();let release;
    lights.writes=new Promise(resolve=>{release=resolve;});
    const samplePromise=lights.sync();now=1050;release();
    const sample=await samplePromise;
    assert.equal(sample.rtt,0);assert.equal(sample.offset,4950);
  } finally {await lights.disconnect();}
});

test('periodic synchronization selects the lowest round-trip sample rather than a noisy single result',async()=>{
  const lights=new SerialLights();let calls=0;
  const samples=[{rtt:14,offset:5010},{rtt:1,offset:5000},{rtt:8,offset:4995}];
  lights.sync=async()=>samples[calls++];
  assert.deepEqual(await lights.syncBest(3),samples[1]);assert.equal(calls,3);
});

test('queued events use the newest clock map when actually transmitted and expose send margin, not accuracy',async()=>{
  const d=device(),lights=new SerialLights({serial:d.serial,now:()=>1000});
  try {
    await lights.connect();let release;
    lights.writes=new Promise(resolve=>{release=resolve;});
    lights.schedule(1,{currentTime:10},10.04,80);
    lights.offset=5001;release();await lights.writes;
    assert.match(d.lines.at(-1),/^AT \d+ 6041000 1 80$/);
    assert.ok(Math.abs(lights.diagnostics().minUsbSendMarginMs-40)<1e-8);
  } finally {await lights.disconnect();}
});

test('reconnects to an already granted port without the chooser, and reports false when none is usable', async () => {
  const first = device();
  let chooser = 0;
  const lights = new SerialLights({ serial: { async requestPort() { chooser++; return first.port; }, async getPorts() { return []; } }, now: () => 1000 });
  await lights.connect();
  lights.receive('ERR DISARMED');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(lights.ready, false);
  assert.equal(await lights.reconnect(), false);
  const replugged = device();
  lights.serial.getPorts = async () => [replugged.port];
  try {
    assert.equal(await lights.reconnect(), true);
    assert.equal(lights.ready, true);
    assert.equal(chooser, 1);
    assert.equal(replugged.lines[0], 'HELLO');
    assert.equal(await lights.reconnect(), false);
  } finally { await lights.disconnect(); }
});
