const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeCommand } = require('./input-protocol.js');

test('validates phase, timing controls and synchronization reset', () => {
  assert.deepEqual(normalizeCommand({type:'sync'}), {type:'sync'});
  assert.deepEqual(normalizeCommand({type:'phase', value:'SPLIT'}), {type:'phase', value:'SPLIT'});
  assert.equal(normalizeCommand({type:'phase', value:'other'}), null);
  assert.deepEqual(normalizeCommand({type:'offset', value:-200}), {type:'offset', value:-150});
  assert.deepEqual(normalizeCommand({type:'offset', value:500}), {type:'offset', value:150});
  assert.deepEqual(normalizeCommand({type:'interval', value:20}), {type:'interval', value:100});
  for (const value of [NaN, Infinity, null, '20']) assert.equal(normalizeCommand({type:'offset', value}), null);
});

test('normalizes a trigger and clamps strength', () => {
  assert.deepEqual(normalizeCommand({ type: 'trigger', channelId: 'left', strength: 2 }), {
    type: 'trigger', channelId: 'left', strength: 1, source: 'external'
  });
});

test('keeps an internal scheduled time when it is finite', () => {
  assert.deepEqual(normalizeCommand({
    type: 'trigger', channelId: 'right', strength: 0.4, source: 'sequence', when: 12.5
  }), {
    type: 'trigger', channelId: 'right', strength: 0.4, source: 'sequence', when: 12.5
  });
});

test('accepts transport and strict mute commands', () => {
  assert.deepEqual(normalizeCommand({ type: 'start' }), { type: 'start' });
  assert.deepEqual(normalizeCommand({ type: 'stop' }), { type: 'stop' });
  assert.deepEqual(normalizeCommand({ type: 'mute', value: true }), { type: 'mute', value: true });
  assert.equal(normalizeCommand({ type: 'mute', value: 1 }), null);
});

test('rejects unknown modes and command types', () => {
  assert.deepEqual(normalizeCommand({ type: 'mode', value: 'PINGPONG' }), {
    type: 'mode', value: 'PINGPONG'
  });
  assert.equal(normalizeCommand({ type: 'mode', value: 'NOISE' }), null);
  assert.equal(normalizeCommand({ type: 'launch' }), null);
});

test('validates level targets and clamps their values', () => {
  assert.deepEqual(normalizeCommand({ type: 'level', target: 'master', value: -10 }), {
    type: 'level', target: 'master', value: 0
  });
  assert.deepEqual(normalizeCommand({ type: 'level', target: 'METAL', value: 125 }), {
    type: 'level', target: 'METAL', value: 100
  });
  assert.equal(normalizeCommand({ type: 'level', target: 'left', value: 20 }), null);
});

test('rejects malformed trigger commands', () => {
  assert.equal(normalizeCommand({ type: 'trigger', channelId: '' }), null);
  assert.equal(normalizeCommand({ type: 'trigger', channelId: 'left', strength: 'loud' }), null);
  assert.equal(normalizeCommand(null), null);
});
