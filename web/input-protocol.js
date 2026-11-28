(function initializePingInputProtocol(root, factory) {
  const protocol = factory();
  if (typeof module === 'object' && module.exports) module.exports = protocol;
  if (root) root.PingInputProtocol = protocol;
})(typeof window === 'undefined' ? null : window, function createPingInputProtocol() {
  const COMMAND_TYPES = Object.freeze(['trigger', 'start', 'stop', 'mute', 'mode', 'level', 'phase', 'interval', 'offset', 'sync']);
  const SOUND_MODES = Object.freeze(['METAL', 'PINGPONG']);
  const LEVEL_TARGETS = Object.freeze(['master', 'METAL', 'PINGPONG']);

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function normalizeCommand(input) {
    if (!input || typeof input !== 'object' || !COMMAND_TYPES.includes(input.type)) return null;

    switch (input.type) {
      case 'trigger': {
        if (typeof input.channelId !== 'string' || input.channelId.length === 0) return null;
        const requestedStrength = input.strength === undefined ? 1 : Number(input.strength);
        if (!Number.isFinite(requestedStrength)) return null;
        const command = {
          type: 'trigger',
          channelId: input.channelId,
          strength: clamp(requestedStrength, 0, 1),
          source: typeof input.source === 'string' ? input.source : 'external'
        };
        if (Number.isFinite(input.when)) command.when = input.when;
        return Object.freeze(command);
      }

      case 'start':
      case 'stop':
      case 'sync':
        return Object.freeze({ type: input.type });

      case 'phase':
        return ['SYNC', 'SPLIT', 'CHAOS'].includes(input.value)
          ? Object.freeze({ type: 'phase', value: input.value }) : null;

      case 'interval':
      case 'offset': {
        if (typeof input.value !== 'number' || !Number.isFinite(input.value)) return null;
        const value = input.type === 'offset' ? clamp(input.value, -150, 150) : clamp(input.value, 100, 1000);
        return Object.freeze({ type: input.type, value: Math.round(value) });
      }

      case 'mute':
        if (typeof input.value !== 'boolean') return null;
        return Object.freeze({ type: 'mute', value: input.value });

      case 'mode':
        if (!SOUND_MODES.includes(input.value)) return null;
        return Object.freeze({ type: 'mode', value: input.value });

      case 'level': {
        const value = Number(input.value);
        if (!LEVEL_TARGETS.includes(input.target) || !Number.isFinite(value)) return null;
        return Object.freeze({ type: 'level', target: input.target, value: clamp(value, 0, 100) });
      }

      default:
        return null;
    }
  }

  return Object.freeze({ COMMAND_TYPES, SOUND_MODES, LEVEL_TARGETS, normalizeCommand });
});
