(function initializePingGamepadAdapter(root, factory) {
  const adapter = factory();
  if (typeof module === 'object' && module.exports) module.exports = adapter;
  if (root) root.PingGamepadAdapter = adapter;
})(typeof window === 'undefined' ? null : window, function createPingGamepadAdapter() {
  // Standard Gamepad mapping: DualSense L1/R1, Cross, Options, Create.
  // USB and Bluetooth use this same mapping when the browser reports "standard".
  const DEFAULT_MAPPING = Object.freeze({
    triggerLeft: 4,
    triggerRight: 5,
    toggleMode: 0,
    toggleRun: 9,
    toggleMute: 8,
    resetSync: 3,
    phasePrevious: 14, phaseNext: 15,
    faster: 12, slower: 13,
    offsetAxis: 2
  });
  const PING_CONTROLLER_MAPPING = Object.freeze({
    triggerLeft: 0,
    triggerRight: 1,
    toggleMode: 2,
    toggleRun: 3,
    toggleMute: 4
  });

  function mappingForGamepad(gamepad) {
    return /ping controller/i.test(gamepad?.id || '')
      ? PING_CONTROLLER_MAPPING
      : DEFAULT_MAPPING;
  }

  function pressedButtons(gamepad) {
    return Array.from(gamepad?.buttons || [], button => Boolean(button?.pressed));
  }

  function risingEdge(previous, current, index) {
    return Boolean(current[index]) && !Boolean(previous[index]);
  }

  function commandsFromButtons(previous, current, state, mapping = DEFAULT_MAPPING) {
    const commands = [];

    // Transport must survive a simultaneous triangle press, including in auto mode.
    if (risingEdge(previous, current, mapping.toggleMute)) {
      commands.push({ type: 'mute', value: !Boolean(state.muted) });
    }
    if (risingEdge(previous, current, mapping.toggleRun)) {
      commands.push({ type: state.running ? 'stop' : 'start' });
    }
    if (risingEdge(previous, current, mapping.resetSync)) return [...commands,{ type: 'sync' }];
    const phases = ['SYNC', 'SPLIT', 'CHAOS'];
    const phaseStep = Number(risingEdge(previous, current, mapping.phaseNext)) - Number(risingEdge(previous, current, mapping.phasePrevious));
    if (phaseStep) commands.push({ type: 'phase', value: phases[(Math.max(0, phases.indexOf(state.phase)) + phaseStep + 3) % 3] });
    const speedStep = Number(risingEdge(previous, current, mapping.slower)) - Number(risingEdge(previous, current, mapping.faster));
    if (speedStep) commands.push({ type: 'interval', value: Math.max(100, Math.min(1000, (state.soundInterval || 250) + speedStep * 25)) });

    if (risingEdge(previous, current, mapping.toggleMode)) {
      commands.push({
        type: 'mode',
        value: state.soundMode === 'METAL' ? 'PINGPONG' : 'METAL'
      });
    }
    if (risingEdge(previous, current, mapping.triggerLeft)) {
      commands.push({ type: 'trigger', channelId: 'left', strength: 1, source: 'gamepad' });
    }
    if (risingEdge(previous, current, mapping.triggerRight)) {
      commands.push({ type: 'trigger', channelId: 'right', strength: 1, source: 'gamepad' });
    }

    return commands;
  }

  class GamepadInputAdapter {
    constructor({ dispatch, getState, onStatus = () => {}, mapping = DEFAULT_MAPPING,
      navigatorRef = typeof navigator === 'undefined' ? null : navigator,
      windowRef = typeof window === 'undefined' ? null : window,
      pollIntervalMs = 8, now = () => performance.now() }) {
      this.dispatch = dispatch;
      this.getState = getState;
      this.onStatus = onStatus;
      this.mapping = { ...DEFAULT_MAPPING, ...mapping };
      this.navigatorRef = navigatorRef;
      this.windowRef = windowRef;
      this.timerId = null;
      this.pollIntervalMs = Math.max(4, Number(pollIntervalMs) || 8);
      this.activeIndex = null;
      this.activeId = null;
      this.activeMapping = this.mapping;
      this.previousButtons = [];
      this.now = now;
      this.lastPollAt = null;
      this.axesReady = false;
      this.offsetValue = 0;
      this.poll = this.poll.bind(this);
      this.onDisconnect = event => {
        if (event.gamepad?.index === this.activeIndex) this.loseController();
      };
    }

    start() {
      if (this.timerId !== null) return;
      if (!this.navigatorRef?.getGamepads || !this.windowRef?.setInterval) {
        this.onStatus({ connected: false, reason: 'GAMEPAD API UNAVAILABLE' });
        return;
      }
      this.onStatus({ connected: false, reason: 'WAITING FOR INPUT' });
      this.windowRef.addEventListener?.('gamepaddisconnected', this.onDisconnect);
      this.timerId = this.windowRef.setInterval(this.poll, this.pollIntervalMs);
      this.poll();
    }

    stop() {
      if (this.timerId !== null) this.windowRef?.clearInterval(this.timerId);
      this.windowRef?.removeEventListener?.('gamepaddisconnected', this.onDisconnect);
      this.timerId = null;
      this.activeIndex = null;
      this.activeId = null;
      this.activeMapping = this.mapping;
      this.previousButtons = [];
      this.axesReady = false;
      this.lastPollAt = null;
    }

    loseController(reason = 'DISCONNECTED') {
      const hadController = this.activeIndex !== null;
      this.activeIndex = null;
      this.activeId = null;
      this.previousButtons = [];
      this.axesReady = false;
      this.lastPollAt = null;
      if (hadController) {
        this.dispatch({ type: 'stop' });
        this.dispatch({ type: 'mute', value: true });
        this.onStatus({ connected: false, reason });
      }
    }

    poll() {
      if (this.timerId === null) return;
      const now = this.now();
      const elapsed = this.lastPollAt === null ? 0 : Math.min(0.05, Math.max(0, (now - this.lastPollAt) / 1000));
      this.lastPollAt = now;
      let gamepads;
      try { gamepads = Array.from(this.navigatorRef.getGamepads() || []); }
      catch (error) { this.loseController('INPUT ERROR'); return; }
      // Keep the selected device when an unrelated controller connects.
      let gamepad = gamepads.find(candidate => candidate?.connected &&
        candidate.index === this.activeIndex && candidate.id === this.activeId);
      if (this.activeIndex !== null && !gamepad) this.loseController();
      gamepad ||= gamepads.find(candidate => candidate?.connected);

      if (!gamepad) {
        this.loseController();
      } else {
        const currentButtons = pressedButtons(gamepad);
        if (this.activeIndex !== gamepad.index) {
          this.activeIndex = gamepad.index;
          this.activeId = gamepad.id;
          this.activeMapping = /ping controller/i.test(gamepad.id || '')
            ? mappingForGamepad(gamepad)
            : this.mapping;
          this.previousButtons = currentButtons;
          this.offsetValue = this.getState().performanceOffsetMs || 0;
          this.axesReady = false;
          this.onStatus({
            connected: true,
            id: gamepad.id || 'UNKNOWN',
            index: gamepad.index,
            mapping: gamepad.mapping || 'unknown',
            profile: this.activeMapping === PING_CONTROLLER_MAPPING ? 'ping-controller' : 'standard',
            buttons: gamepad.buttons.length,
            axes: gamepad.axes.length
          });
        } else {
          const state = this.getState();
          commandsFromButtons(this.previousButtons, currentButtons, state, this.activeMapping)
            .forEach(command => this.dispatch(command));
          const axis = gamepad.axes?.[this.activeMapping.offsetAxis];
          if (Number.isFinite(axis)) {
            const magnitude = Math.min(1, Math.abs(axis));
            if (magnitude <= 0.15) this.axesReady = true;
            const currentOffset = this.getState().performanceOffsetMs || 0;
            if (Math.abs(Math.round(this.offsetValue) - currentOffset) > 1) this.offsetValue = currentOffset;
            if (this.axesReady && magnitude > 0.15 && !currentButtons[this.activeMapping.resetSync]) {
              this.offsetValue = Math.max(-150, Math.min(150,
                this.offsetValue + Math.sign(axis) * (magnitude - 0.15) / 0.85 * 180 * elapsed));
              if (Math.round(this.offsetValue) !== currentOffset) {
                this.dispatch({ type: 'offset', value: Math.round(this.offsetValue) });
              }
            }
          }
          this.previousButtons = currentButtons;
        }
      }

    }
  }

  return Object.freeze({
    DEFAULT_MAPPING,
    PING_CONTROLLER_MAPPING,
    mappingForGamepad,
    pressedButtons,
    commandsFromButtons,
    GamepadInputAdapter
  });
});
