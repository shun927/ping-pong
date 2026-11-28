const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_MAPPING, PING_CONTROLLER_MAPPING, mappingForGamepad, pressedButtons, commandsFromButtons,
  GamepadInputAdapter
} = require('./gamepad-adapter.js');

function buttons(...pressedIndices) {
  return Array.from({ length: Math.max(10, ...pressedIndices.map(index => index + 1)) }, (_, index) => ({ pressed: pressedIndices.includes(index) }));
}

test('turns button objects into a boolean snapshot', () => {
  assert.deepEqual(pressedButtons({ buttons: buttons(0, 5) }),
    [true, false, false, false, false, true, false, false, false, false]);
});

test('dispatches one trigger only on each rising edge', () => {
  const previous = pressedButtons({ buttons: buttons() });
  const current = pressedButtons({ buttons: buttons(DEFAULT_MAPPING.triggerLeft) });
  const held = pressedButtons({ buttons: buttons(DEFAULT_MAPPING.triggerLeft) });
  const state = { running: false, muted: false, soundMode: 'METAL' };

  assert.deepEqual(commandsFromButtons(previous, current, state), [
    { type: 'trigger', channelId: 'left', strength: 1, source: 'gamepad' }
  ]);
  assert.deepEqual(commandsFromButtons(current, held, state), []);
});

test('maps run, mute and mode toggles from current application state', () => {
  const previous = pressedButtons({ buttons: buttons() });
  const current = pressedButtons({ buttons: buttons(
    DEFAULT_MAPPING.toggleMute, DEFAULT_MAPPING.toggleRun, DEFAULT_MAPPING.toggleMode
  ) });

  assert.deepEqual(commandsFromButtons(previous, current, {
    running: true, muted: false, soundMode: 'METAL'
  }), [
    { type: 'mute', value: true },
    { type: 'stop' },
    { type: 'mode', value: 'PINGPONG' }
  ]);
});

test('maps both shoulder buttons independently', () => {
  const previous = pressedButtons({ buttons: buttons() });
  const current = pressedButtons({ buttons: buttons(
    DEFAULT_MAPPING.triggerLeft, DEFAULT_MAPPING.triggerRight
  ) });
  assert.deepEqual(commandsFromButtons(previous, current, {
    running: false, muted: false, soundMode: 'PINGPONG'
  }), [
    { type: 'trigger', channelId: 'left', strength: 1, source: 'gamepad' },
    { type: 'trigger', channelId: 'right', strength: 1, source: 'gamepad' }
  ]);
});

test('triangle never swallows simultaneous stop or mute, even when automatic mode rejects sync',()=>{
  const result=commandsFromButtons([],pressedButtons({buttons:buttons(3,8,9)}),{running:true,muted:false});
  assert.deepEqual(result,[{type:'mute',value:true},{type:'stop'},{type:'sync'}]);
});

test('selects the five-button mapping for the custom controller', () => {
  assert.equal(mappingForGamepad({ id: 'Ping Controller (Vendor: 1234)' }), PING_CONTROLLER_MAPPING);
  assert.equal(mappingForGamepad({ id: '8BitDo Ultimate 2C' }), DEFAULT_MAPPING);
});

// Synthetic browser snapshots verify our logic, not physical device compatibility.
for (const connection of ['USB', 'Bluetooth']) {
  test(`DualSense ${connection} standard snapshots use the same controls`, () => {
    const pad = {
      id: `DualSense ${connection} (Vendor: 054c Product: 0ce6)`,
      index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: buttons(4)
    };
    const commands = [];
    const statuses = [];
    let nextPoll;
    const adapter = new GamepadInputAdapter({
      dispatch: command => commands.push(command),
      getState: () => ({ running: false, muted: false, soundMode: 'METAL' }),
      onStatus: status => statuses.push(status),
      navigatorRef: { getGamepads: () => [pad] },
      windowRef: {
        setInterval: callback => { nextPoll = callback; return 1; },
        clearInterval: () => {}
      }
    });
    assert.equal(mappingForGamepad(pad), DEFAULT_MAPPING);
    adapter.start();
    nextPoll();
    nextPoll();
    assert.deepEqual(commands, [], 'a button held during connection must not fire');
    pad.buttons = buttons();
    nextPoll();
    pad.buttons = buttons(4, 5);
    nextPoll();
    nextPoll();
    assert.deepEqual(commands, [
      { type: 'trigger', channelId: 'left', strength: 1, source: 'gamepad' },
      { type: 'trigger', channelId: 'right', strength: 1, source: 'gamepad' }
    ]);
    pad.buttons = buttons();
    nextPoll();
    pad.buttons = buttons(0, 8, 9);
    nextPoll();
    assert.deepEqual(commands.slice(2), [
      { type: 'mute', value: true },
      { type: 'start' },
      { type: 'mode', value: 'PINGPONG' }
    ]);
    assert.equal(statuses.at(-1).mapping, 'standard');
    adapter.stop();
  });
}

function controllerHarness() {
  const commands = [], statuses = [], listeners = new Map();
  const pad = (index = 0, id = 'DualSense', pressed = [], axis = 0) => ({
    index, id, connected: true, mapping: 'standard', axes: [0, 0, axis, 0], buttons: buttons(...pressed)
  });
  let pads = [pad()], tick, period, intervalCount = 0, cleared = 0, failRead = false;
  const state = { running: true, muted: false, soundMode: 'METAL' };
  let time = 1000;
  const adapter = new GamepadInputAdapter({
    now: () => time,
    dispatch(command) {
      commands.push(command);
      if (command.type === 'stop') state.running = false;
      if (command.type === 'mute') state.muted = command.value;
      if (command.type === 'offset') state.performanceOffsetMs = command.value;
      if (command.type === 'sync') { state.performanceOffsetMs = 0; state.phase = 'SYNC'; }
    },
    getState: () => state,
    onStatus: status => statuses.push(status),
    navigatorRef: { getGamepads() { if (failRead) throw new Error('denied'); return pads; } },
    windowRef: {
      setInterval(callback, ms) { tick = callback; period = ms; intervalCount++; return 7; },
      clearInterval(id) { assert.equal(id, 7); cleared++; },
      addEventListener(name, callback) { listeners.set(name, callback); },
      removeEventListener(name, callback) { assert.equal(listeners.get(name), callback); listeners.delete(name); }
    }
  });
  adapter.start();
  return { adapter, commands, statuses, state, pad, listeners,
    tick: () => { time += 8; tick(); }, setPads: value => { pads = value; },
    failRead: () => { failRead = true; },
    timer: () => ({ period, intervalCount, cleared }) };
}

test('polls every 8 ms without animation frames and starts only one timer', () => {
  const h = controllerHarness();
  h.adapter.start();
  assert.deepEqual(h.timer(), { period: 8, intervalCount: 1, cleared: 0 });
  h.setPads([h.pad(0, 'DualSense', [4])]); h.tick(); h.tick();
  assert.deepEqual(h.commands, [{type: 'trigger', channelId: 'left', strength: 1, source: 'gamepad'}]);
  h.adapter.stop();
});

test('missing controller stops and mutes once; held reconnect buttons never resume', () => {
  const h = controllerHarness();
  h.setPads([]); h.tick(); h.tick();
  assert.deepEqual(h.commands, [{type: 'stop'}, {type: 'mute', value: true}]);
  h.setPads([h.pad(0, 'DualSense', [4, 8, 9])]); h.tick(); h.tick();
  assert.equal(h.commands.length, 2);
  assert.deepEqual(h.state, {running: false, muted: true, soundMode: 'METAL'});
  h.setPads([h.pad()]); h.tick();
  h.setPads([h.pad(0, 'DualSense', [8])]); h.tick();
  assert.deepEqual(h.commands.at(-1), {type: 'mute', value: false});
  h.adapter.stop();
});

test('disconnect event stops immediately, without waiting for the polling timer', () => {
  const h = controllerHarness();
  h.listeners.get('gamepaddisconnected')({gamepad: h.pad(1, 'Other')});
  assert.equal(h.commands.length, 0);
  h.listeners.get('gamepaddisconnected')({gamepad: h.pad()});
  assert.deepEqual(h.commands, [{type: 'stop'}, {type: 'mute', value: true}]);
  h.setPads([]); h.tick();
  assert.equal(h.commands.length, 2);
  h.adapter.stop();
});

test('same-index replacement stops, mutes and seeds held buttons', () => {
  const h = controllerHarness();
  h.setPads([h.pad(0, 'Replacement', [4, 9])]); h.tick(); h.tick();
  assert.deepEqual(h.commands, [{type: 'stop'}, {type: 'mute', value: true}]);
  assert.equal(h.statuses.at(-1).id, 'Replacement');
  h.adapter.stop();
});

test('an unrelated device does not steal input from the selected controller', () => {
  const h = controllerHarness();
  h.setPads([h.pad(1, 'Other', [9]), h.pad(0, 'DualSense', [5])]); h.tick();
  assert.deepEqual(h.commands, [{type: 'trigger', channelId: 'right', strength: 1, source: 'gamepad'}]);
  h.adapter.stop();
});

test('read failure fails closed; stopping removes listeners and ignores queued callbacks', () => {
  const h = controllerHarness();
  h.failRead(); h.tick(); h.tick();
  assert.deepEqual(h.commands, [{type: 'stop'}, {type: 'mute', value: true}]);
  assert.equal(h.statuses.at(-1).reason, 'INPUT ERROR');
  h.adapter.stop(); h.tick();
  assert.equal(h.commands.length, 2);
  assert.equal(h.listeners.size, 0);
  assert.equal(h.timer().cleared, 1);
});

test('D-pad selects phase and speed, triangle requests synchronization', () => {
  const state = {phase:'SYNC', soundInterval:250};
  assert.deepEqual(commandsFromButtons([], pressedButtons({buttons:buttons(15,12)}), state), [
    {type:'phase', value:'SPLIT'}, {type:'interval', value:225}
  ]);
  assert.deepEqual(commandsFromButtons([], pressedButtons({buttons:buttons(14,13)}), state), [
    {type:'phase', value:'CHAOS'}, {type:'interval', value:275}
  ]);
  assert.deepEqual(commandsFromButtons([], pressedButtons({buttons:buttons(3,15)}), state), [{type:'sync'}]);
});

test('stick adjusts offset continuously, clamps, holds at rest and resets with triangle', () => {
  const h = controllerHarness(); h.tick(); // Neutral position unlocks the axis.
  h.setPads([h.pad(0, 'DualSense', [], 1)]);
  for (let i = 0; i < 200; i++) h.tick();
  assert.equal(h.state.performanceOffsetMs, 150);
  h.setPads([h.pad()]); h.tick();
  const count = h.commands.length; h.tick();
  assert.equal(h.commands.length, count);
  assert.equal(h.state.performanceOffsetMs, 150);
  h.setPads([h.pad(0, 'DualSense', [3], 1)]); h.tick(); h.tick();
  assert.equal(h.state.performanceOffsetMs, 0);
  h.setPads([h.pad(0, 'DualSense', [], -1)]);
  for (let i = 0; i < 200; i++) h.tick();
  assert.equal(h.state.performanceOffsetMs, -150);
  h.adapter.stop();
});

test('a stick held during reconnect stays inactive until it returns to center', () => {
  const h = controllerHarness();
  h.setPads([]); h.tick();
  h.setPads([h.pad(0, 'DualSense', [], 1)]);
  for (let i = 0; i < 30; i++) h.tick();
  assert.equal(h.commands.some(command => command.type === 'offset'), false);
  h.setPads([h.pad()]); h.tick();
  h.setPads([h.pad(0, 'DualSense', [], 1)]); h.tick();
  assert.equal(h.commands.at(-1).type, 'offset');
  h.adapter.stop();
});
