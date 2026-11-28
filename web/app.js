    let audioCtx = null;
    let masterGain = null;
    let dryBus = null;
    const modeBuses = { METAL: null, PINGPONG: null };
    let noiseBuffer = null;
    const rallyPairs = [];
    let pingRoom = null;
    let pingRoomOutput = null;
    let pingEarlyRoom = null;
    let pingEarlyOutput = null;
    let rallyComparison = 'BOUNCE';
    let rallyStrokeIndex = 0;
    const activeRallySources = new Set();
    let rallyLoadState = 'loading';
    let rallyLoadPromise = null;

    const STORAGE_KEY = 'perceptual-shift-settings-v1';
    const DEFAULT_SETTINGS = {
      phase: 'SYNC',
      soundMode: 'METAL',
      soundInterval: 250,
      sounds: {
        METAL: { tone: 50, resonance: 30, space: 28 },
        PINGPONG: { tone: 50, resonance: 60, space: 38 }
      },
      levels: { master: 65, METAL: 100, PINGPONG: 100 }
    };

    const OUTPUT_CHANNELS = {
      left: { id: 'left', pan: -1, opposite: 'right' },
      right: { id: 'right', pan: 1, opposite: 'left' }
    };

    function freshDefaultSettings() {
      return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    }

    function loadSettings() {
      const defaults = freshDefaultSettings();
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (!saved) return defaults;
        return {
          ...defaults,
          ...saved,
          sounds: {
            METAL: { ...defaults.sounds.METAL, ...saved.sounds?.METAL },
            PINGPONG: { ...defaults.sounds.PINGPONG, ...saved.sounds?.PINGPONG }
          },
          levels: { ...defaults.levels, ...saved.levels }
        };
      } catch (error) {
        console.warn('Saved settings could not be read; defaults restored.', error);
        return defaults;
      }
    }

    let settings = loadSettings();
    let operatingMode = 'author';
    let autoConfig = window.PingPerformanceModes.normalizeAuto(settings.auto);
    let manualSettings = null;
    let autoElapsed = 0, autoAnchor = null, autoStartAt = 0, autoStage = '停止中';
    let soundBeforeAuto = null, randomSound = null;
    let lightOutputEnabled = true;
    const savedLevel=side=>{const value=Number(settings.lightLevels?.[side]??100);return Number.isFinite(value)?Math.max(0,Math.min(100,value)):100;};
    const lightLevels={left:savedLevel('left'),right:savedLevel('right')};
    let lightChanges=[],lightAutomationNext=0,lastAutomationLevels='';
    let visualLightToken=0,notesUntil=0;
    let phase = settings.phase;
    let soundMode = settings.soundMode;
    let soundInterval = settings.soundInterval;
    let soundSettings = settings.sounds;
    let outputLevels = settings.levels;
    let tone = soundSettings[soundMode].tone;
    let resonance = soundSettings[soundMode].resonance;
    let space = soundSettings[soundMode].space;
    let isRunning = false;
    let calibrationActive = false;
    let volumeCap = 100;
    let isMuted = false;
    let performanceGuard = null;
    let schedulerTimerId = null;
    let nextSoundAt = 0;
    const SCHEDULER_TICK_MS = 25;
    const SCHEDULE_AHEAD_SECONDS = 0.225;
    let leftSide = true;
    let leftLedNext = 0;
    let rightLedNext = 0;
    let performanceOffsetMs = 0;
    let lightGeneration = 0;
    let plannedBeats = [];
    let visualGeneration = 0;
    let chaosMask = 0;
    const lightsStatus = document.getElementById('lightsStatus');
    const lights = new window.PingSerialLights.SerialLights({
      onStatus: message => { lightsStatus.textContent = message; },
      onFault: error => {
        const wasRunning = isRunning;
        stopPerformance(); setMuted(true); scheduleLightReconnect();
        if (wasRunning) reportAutoStop(`照明との通信が途切れたため停止・消音しました（${error?.message || '原因不明'}）。自動で再接続した後、消音を解除して「再生」で再開します。`);
      }
    });
    // Playback that stops by itself says why on the status bar (exhibition.js).
    function reportAutoStop(message) {
      console.warn('Playback stopped:', message);
      window.dispatchEvent(new CustomEvent('ping-autostop', { detail: message }));
    }
    // After a fault, a replug or a relaunch the lights come back by themselves through a port
    // granted earlier. Playback stays stopped and muted until the operator starts it again.
    let lightsManualOff = false, lightReconnectTimer = null;
    function showLightsConnected(note) {
      document.getElementById('connectLightsBtn').textContent = '照明を切断 ／ 画面で操作';
      lightsStatus.textContent += note;
    }
    async function tryLightReconnect() {
      if (lightsManualOff || lights.port) return lights.ready;
      try {
        if (await lights.reconnect()) { showLightsConnected(' ／ 自動で接続しました。「再生」で再開'); return true; }
      } catch (_) {}
      return false;
    }
    function scheduleLightReconnect(delay = 3000) {
      clearTimeout(lightReconnectTimer);
      if (lightsManualOff) return;
      lightReconnectTimer = setTimeout(async () => {
        if (!await tryLightReconnect()) scheduleLightReconnect();
      }, delay);
    }
    navigator.serial?.addEventListener?.('connect', () => scheduleLightReconnect(500));
    navigator.serial?.getPorts?.().then(ports => { if (ports.length) scheduleLightReconnect(800); }).catch(() => {});
    
    const ledLeft = document.getElementById('ledLeft');
    const ledRight = document.getElementById('ledRight');
    const soundLeft = document.getElementById('soundLeft');
    const soundRight = document.getElementById('soundRight');
    const phaseDisplay = document.getElementById('phaseDisplay');
    const speedSlider = document.getElementById('speedSlider');
    const speedValue = document.getElementById('speedValue');
    const startBtn = document.getElementById('startBtn');
    const phaseControls = document.getElementById('phaseControls');
    const speedControl = document.getElementById('speedControl');
    const outputControl = document.getElementById('outputControl');
    const transportControls = document.getElementById('transportControls');
    const runBtn = document.getElementById('runBtn');
    const muteBtn = document.getElementById('muteBtn');
    const controllerStatus = document.getElementById('controllerStatus');
    const soundLab = document.getElementById('soundLab');
    const toneSlider = document.getElementById('toneSlider');
    const resonanceSlider = document.getElementById('resonanceSlider');
    const spaceSlider = document.getElementById('spaceSlider');
    const toneValue = document.getElementById('toneValue');
    const resonanceValue = document.getElementById('resonanceValue');
    const spaceValue = document.getElementById('spaceValue');
    const toneLabel = document.getElementById('toneLabel');
    const resonanceLabel = document.getElementById('resonanceLabel');
    const spaceLabel = document.getElementById('spaceLabel');
    const dataLine = document.getElementById('dataLine');
    const masterLevelSlider = document.getElementById('masterLevelSlider');
    const metalLevelSlider = document.getElementById('metalLevelSlider');
    const pingpongLevelSlider = document.getElementById('pingpongLevelSlider');
    const masterLevelValue = document.getElementById('masterLevelValue');
    const metalLevelValue = document.getElementById('metalLevelValue');
    const pingpongLevelValue = document.getElementById('pingpongLevelValue');
    const settingsStatus = document.getElementById('settingsStatus');
    const channelViews = {
      left: { led: ledLeft, indicator: soundLeft },
      right: { led: ledRight, indicator: soundRight }
    };
    
    function initAudio() {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioCtx.addEventListener('statechange', () => {
        if (lights.ready && audioCtx.state !== 'running' && isRunning) {
          stopPerformance(); setMuted(true);
          reportAutoStop('音声出力が中断されたため停止・消音しました（出力機器の切り替え・スリープなど）。消音を解除して「再生」で再開します。');
        }
      });

      masterGain = audioCtx.createGain();

      const limiter = audioCtx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 4;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;

      dryBus = audioCtx.createGain();
      modeBuses.METAL = audioCtx.createGain();
      modeBuses.PINGPONG = audioCtx.createGain();

      modeBuses.METAL.connect(dryBus);
      modeBuses.PINGPONG.connect(dryBus);
      dryBus.connect(masterGain);
      masterGain.connect(limiter);
      limiter.connect(audioCtx.destination);
      applyOutputLevels();

      initPingRoom();
      noiseBuffer = createNoiseBuffer(1);
      rallyLoadPromise = loadPingPongSamples();
    }

    function levelToGain(level) {
      return Math.pow(Math.max(0, Math.min(100, level)) / 100, 2);
    }

    function applyOutputLevels() {
      outputLevels.master = Math.min(outputLevels.master, volumeCap);
      masterLevelSlider.value = outputLevels.master;
      metalLevelSlider.value = outputLevels.METAL;
      pingpongLevelSlider.value = outputLevels.PINGPONG;
      masterLevelValue.textContent = `${outputLevels.master}%`;
      metalLevelValue.textContent = `${outputLevels.METAL}%`;
      pingpongLevelValue.textContent = `${outputLevels.PINGPONG}%`;

      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      masterGain.gain.setTargetAtTime(isMuted ? 0 : levelToGain(outputLevels.master), now, 0.015);
      modeBuses.METAL.gain.setTargetAtTime(levelToGain(outputLevels.METAL), now, 0.015);
      modeBuses.PINGPONG.gain.setTargetAtTime(levelToGain(outputLevels.PINGPONG), now, 0.015);
    }

    function createNoiseBuffer(seconds) {
      const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * seconds, audioCtx.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < channel.length; i++) {
        channel[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    async function loadPingPongSamples() {
      try {
        const manifest = window.PingRallySamples;
        if (!manifest?.length) throw new Error('Recorded rally bundle unavailable');
        const decoded = await Promise.all(manifest.map(async item => {
          const bytes = Uint8Array.from(atob(item.base64), character => character.charCodeAt(0));
          const buffer = await audioCtx.decodeAudioData(bytes.buffer);
          return {
            buffer,
            source: item.source,
            tableOffset: item.tableOffset,
            tableToPaddleDb: item.tableToPaddleDb ?? 0
          };
        }));
        rallyPairs.splice(0, rallyPairs.length, ...decoded);
        rallyLoadState = 'ready';
      } catch (error) {
        rallyPairs.length = 0;
        rallyLoadState = 'error';
        console.warn('Recorded impacts unavailable; PING-PONG playback disabled.', error);
      }
      updateDataLine();
    }

    function nextRallyPair() {
      return rallyPairs[0] || null;
    }

    function connectVoice(source, side, dryLevel = 1, echoAmount = 0, echoTime = 0.014, panWidth = 1) {
      const panner = audioCtx.createStereoPanner();
      const dry = audioCtx.createGain();
      const channel = OUTPUT_CHANNELS[side];
      const destination = modeBuses[soundMode] || dryBus;
      panner.pan.value = channel ? channel.pan * panWidth : 0;
      dry.gain.value = dryLevel;
      source.connect(panner);
      panner.connect(dry);
      dry.connect(destination);
      const voiceNodes = [panner, dry];

      if (echoAmount > 0) {
        const reflectionTimes = [1, 2.6, 5.2, 9, 14.5, 21.5];
        const reflectionLevels = [1, 0.7, 0.49, 0.34, 0.22, 0.13];
        reflectionTimes.forEach((timeScale, index) => {
          const delay = audioCtx.createDelay(0.35);
          const reflection = audioCtx.createGain();
          voiceNodes.push(delay, reflection);
          delay.delayTime.value = echoTime * timeScale;
          reflection.gain.value = echoAmount * reflectionLevels[index];
          panner.connect(delay);
          delay.connect(reflection);
          reflection.connect(destination);
        });
      }
      return () => voiceNodes.forEach(node => node.disconnect());
    }

    function playMode(frequency, decay, gainAmount, side, when, echo = 0) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, when);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(gainAmount, when + 0.001);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      osc.connect(gain);
      const releaseVoice = connectVoice(gain, side, 1, echo);
      trackSynthSource(osc, () => { gain.disconnect(); releaseVoice(); });
      osc.start(when);
      osc.stop(when + decay + 0.02);
    }

    function playClippedBeep(frequency, side, when, hold, amount, echoAmount = 0) {
      const osc = audioCtx.createOscillator();
      const drive = audioCtx.createGain();
      const clipper = audioCtx.createWaveShaper();
      const gain = audioCtx.createGain();
      const curve = new Float32Array(1024);

      for (let i = 0; i < curve.length; i++) {
        const input = i / (curve.length - 1) * 2 - 1;
        curve[i] = Math.max(-0.9, Math.min(0.9, input * 2));
      }

      osc.type = 'sine';
      osc.frequency.value = frequency;
      drive.gain.value = 2;
      clipper.curve = curve;
      clipper.oversample = '4x';
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(amount, when + 0.005);
      gain.gain.setValueAtTime(amount, when + hold);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + hold + 0.01);

      osc.connect(drive);
      drive.connect(clipper);
      clipper.connect(gain);
      const releaseVoice = connectVoice(gain, side, 1, echoAmount, 0.011);
      trackSynthSource(osc, () => {
        drive.disconnect(); clipper.disconnect(); gain.disconnect(); releaseVoice();
      });
      osc.start(when);
      osc.stop(when + hold + 0.025);
    }

    function playNoiseStrike(side, when, duration, centerFrequency, amount, echo = 0) {
      const source = audioCtx.createBufferSource();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      source.buffer = noiseBuffer;
      filter.type = 'bandpass';
      filter.frequency.value = centerFrequency;
      filter.Q.value = 0.8;
      // The noise used to open at full gain, creating a broadband edge. Keep
      // its metallic bite but ease in over 0.6 ms before the original decay.
      const attack = Math.min(0.0006, duration / 3);
      const envelope = new Float32Array(17);
      for (let i = 0; i < envelope.length; i++) {
        const position = i / (envelope.length - 1);
        const originalDecay = amount * Math.pow(0.0001 / Math.max(amount, 0.0001), position * attack / duration);
        envelope[i] = originalDecay * Math.sin(Math.PI * position / 2) ** 2;
      }
      gain.gain.setValueCurveAtTime(envelope, when, attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      source.connect(filter);
      filter.connect(gain);
      const releaseVoice = connectVoice(gain, side, 1, echo);
      trackSynthSource(source, () => { filter.disconnect(); gain.disconnect(); releaseVoice(); });
      source.start(when);
      source.stop(when + duration + 0.01);
    }

    function trackSynthSource(source, release = () => {}) {
      // Cancel future synthesized strikes with the same STOP path as recordings.
      activeRallySources.add(source);
      source.onended = () => {
        activeRallySources.delete(source); source.disconnect();
        // The longest reflection is below 350 ms. Preserve it before freeing
        // the voice graph, so repeated strikes do not leave silent delay nodes.
        window.setTimeout(release, 400);
      };
    }

    function playMetalStrike(side, when = audioCtx.currentTime, strength = 1) {
      const semitones = (tone - 50) * 0.12;
      const pitchScale = Math.pow(2, semitones / 12);
      const coreFrequency = 3136 * pitchScale;
      const coreHold = 0.035 + resonance * 0.00045;
      const sharpEcho = space * 0.0022;
      const impulseCenter = (5000 + Math.random() * 4000) * pitchScale;

      // Values and timing follow the supplied Ikeda_Sound.pd patch.
      playClippedBeep(coreFrequency, side, when, coreHold, 0.27 * strength, sharpEcho);
      playNoiseStrike(side, when, 0.003, Math.min(15000, impulseCenter), 0.22 * strength, 0.004);
      playMode(Math.min(16000, 10000 * pitchScale), 0.020, 0.075 * strength, side, when, 0.002);

      // The patch treats 12,544 Hz as a sparse, separate high-tone layer.
      if (Math.random() < space / 180) {
        playMode(Math.min(18000, 12544 * pitchScale), 0.16, 0.025 * strength, side, when + 0.012);
      }
    }

    function playSynthPaddle(side, when, strength = 1) {
      const pitchScale = Math.pow(2, ((tone - 50) * 0.06) / 12);
      const variation = 1 + (Math.random() - 0.5) * space * 0.00028;
      const hardness = 0.75 + resonance * 0.005;
      playNoiseStrike(side, when, 0.0028, 9200 * pitchScale, 0.28 * hardness * strength, 0.008);
      playMode(690 * pitchScale * variation, 0.032, 0.19 * hardness * strength, side, when, 0.006);
      playMode(1760 * pitchScale * variation, 0.022, 0.12 * hardness * strength, side, when, 0.005);
      playMode(9400 * pitchScale * variation, 0.009, 0.055 * hardness * strength, side, when, 0.002);
    }

    function playSynthTable(side, when, strength = 1) {
      const pitchScale = Math.pow(2, ((tone - 50) * 0.06) / 12);
      const variation = 1 + (Math.random() - 0.5) * space * 0.00034;
      const hardness = 0.7 + resonance * 0.004;
      playNoiseStrike(side, when, 0.0022, 6100 * pitchScale, 0.18 * hardness * strength, 0.012);
      playMode(920 * pitchScale * variation, 0.026, 0.11 * hardness * strength, side, when, 0.008);
      playMode(3180 * pitchScale * variation, 0.016, 0.075 * hardness * strength, side, when, 0.005);
    }

    function initPingRoom() {
      if (pingRoom) pingRoom.disconnect();
      if (pingRoomOutput) pingRoomOutput.disconnect();
      if (pingEarlyRoom) pingEarlyRoom.disconnect();
      if (pingEarlyOutput) pingEarlyOutput.disconnect();
      // A shared diffuse room continues ringing across consecutive strokes.
      // This is an artificial room response, not a measured IR from the files.
      const dampedRoom = rallyComparison === 'ROOM';
      const impulse = dampedRoom ? createDampedRoomImpulse() : audioCtx.createBuffer(2, Math.ceil(audioCtx.sampleRate * 0.9), audioCtx.sampleRate);
      let seed = 173;
      for (let channel = 0; !dampedRoom && channel < 2; channel++) {
        const data = impulse.getChannelData(channel);
        let smoothed = 0;
        let energy = 0;
        for (let i = 0; i < data.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          smoothed = 0.55 * smoothed + 0.45 * (seed / 2147483648 - 1);
          const t = i / audioCtx.sampleRate;
          const onset = Math.min(1, Math.max(0, (t - 0.012) / 0.025));
          data[i] = smoothed * onset * Math.exp(-6.91 * t / 0.82);
          energy += data[i] * data[i];
        }
        const scale = 0.8 / Math.sqrt(energy);
        for (let i = 0; i < data.length; i++) data[i] *= scale;
      }
      pingRoom = audioCtx.createConvolver();
      pingRoom.normalize = false;
      pingRoom.buffer = impulse;
      const damping = audioCtx.createBiquadFilter();
      pingRoomOutput = damping;
      damping.type = 'lowpass';
      damping.frequency.value = 6200;
      damping.Q.value = 0.5;
      pingRoom.connect(damping);
      damping.connect(modeBuses.PINGPONG);
      // C-only early room returns. One shared stereo response keeps the room
      // fixed while the direct paddle and table positions alternate.
      const early = audioCtx.createBuffer(2, Math.ceil(audioCtx.sampleRate * 0.075), audioCtx.sampleRate);
      const reflectionTimes = [[0.013, 0.026, 0.041, 0.057], [0.018, 0.031, 0.046, 0.063]];
      const reflectionLevels = [0.10, 0.072, 0.045, 0.025];
      for (let channel = 0; channel < 2; channel++) {
        const data = early.getChannelData(channel);
        reflectionTimes[channel].forEach((delay, index) => {
          data[Math.round(delay * audioCtx.sampleRate)] = reflectionLevels[index];
        });
      }
      pingEarlyRoom = audioCtx.createConvolver();
      pingEarlyRoom.normalize = false;
      pingEarlyRoom.buffer = early;
      pingEarlyOutput = audioCtx.createBiquadFilter();
      pingEarlyOutput.type = 'lowpass';
      pingEarlyOutput.frequency.value = 3400;
      pingEarlyOutput.Q.value = 0.5;
      pingEarlyRoom.connect(pingEarlyOutput);
      pingEarlyOutput.connect(modeBuses.PINGPONG);
    }

    function createDampedRoomImpulse(context = audioCtx) {
      // E varies decay by frequency, not by adding a background recording.
      // This generated response is excited only by the cleaned impacts.
      const buffer = context.createBuffer(2, Math.ceil(context.sampleRate * 0.9), context.sampleRate);
      const lowAlpha = 1 - Math.exp(-2 * Math.PI * 700 / context.sampleRate);
      const midAlpha = 1 - Math.exp(-2 * Math.PI * 4800 / context.sampleRate);
      let seed = 173;
      for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel);
        let low = 0, mid = 0, energy = 0;
        for (let i = 0; i < data.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const white = seed / 2147483648 - 1;
          low += lowAlpha * (white - low);
          mid += midAlpha * (white - mid);
          const t = i / context.sampleRate;
          const onset = Math.min(1, Math.max(0, (t - 0.012) / 0.025));
          const fade = Math.cos(Math.min(1, Math.max(0, (t - 0.855) / 0.045)) * Math.PI / 2) ** 2;
          data[i] = onset * fade * (
            0.65 * low * Math.exp(-6.91 * t / 0.88) +
            0.68 * (mid - low) * Math.exp(-6.91 * t / 0.52) +
            0.16 * (white - mid) * Math.exp(-6.91 * t / 0.28)
          );
          energy += data[i] ** 2;
        }
        // Same response energy as D; listening/render checks also compare the
        // actual output with the real impact rather than relying on IR energy.
        const scale = 0.8 / Math.sqrt(energy);
        for (let i = 0; i < data.length; i++) data[i] *= scale;
      }
      return buffer;
    }

    function playRecordedRally(side, when, strength = 1) {
      const pair = nextRallyPair();
      if (!pair) return false;
      if (rallyComparison !== 'BASELINE') {
        return playConnectedRally(pair, side, when, strength, playbackRallyMotion(rallyStrokeIndex++), ['DEPTH', 'FLOW', 'ROOM', 'ATTACK', 'BOUNCE', 'PLACEMENT', 'SEPARATION'].includes(rallyComparison));
      }
      const source = audioCtx.createBufferSource();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      const panner = audioCtx.createStereoPanner();
      const roomSend = audioCtx.createGain();
      const semitones = (tone - 50) * 0.06;
      const playbackRate = Math.pow(2, semitones / 12);
      const startPan = (OUTPUT_CHANNELS[side]?.pan ?? 0) * 0.82;
      const tableTime = when + pair.tableOffset / playbackRate;
      const baseLevel = 0.72 * strength;
      // Shape the existing rebound rather than replaying a second copy of it.
      const tableLift = Math.min(1.7, Math.max(1, Math.pow(10, (-6 - pair.tableToPaddleDb) / 20)));
      source.buffer = pair.buffer;
      source.playbackRate.value = playbackRate;
      filter.type = 'highshelf';
      filter.frequency.value = 4800;
      filter.gain.value = (resonance - 50) * 0.055;
      gain.gain.setValueAtTime(baseLevel, when);
      gain.gain.setValueAtTime(baseLevel, tableTime - 0.006 / playbackRate);
      gain.gain.linearRampToValueAtTime(baseLevel * tableLift, tableTime);
      gain.gain.setTargetAtTime(baseLevel, tableTime + 0.006 / playbackRate, 0.012 / playbackRate);
      panner.pan.setValueAtTime(startPan, when);
      panner.pan.setValueAtTime(startPan, when + 0.025 / playbackRate);
      panner.pan.linearRampToValueAtTime(-startPan * 0.72, tableTime);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(modeBuses.PINGPONG || dryBus);
      // Send before directional panning: room energy surrounds both outputs.
      roomSend.gain.value = Math.max(0, Math.min(100, space)) * 0.0032;
      gain.connect(roomSend);
      if (pingRoom) roomSend.connect(pingRoom);
      source.onended = () => {
        activeRallySources.delete(source);
        source.disconnect(); filter.disconnect(); gain.disconnect();
        panner.disconnect(); roomSend.disconnect();
      };
      // The shared room decay overlaps the next stroke after this clean phrase ends.
      activeRallySources.add(source);
      source.start(when);
      return true;
    }

    // The table-tennis sound plays at a real rally's pace. The shared interval
    // (100–2000 ms, tuned for the metal sound) maps to real stroke-to-stroke
    // times of 0.45–2.0 s; the 250 ms default is an ordinary 0.75 s rally.
    const REAL_RALLY_MS = [[100, 450], [250, 750], [600, 1200], [2000, 2000]];
    function realRallyMs(intervalMs) {
      const [first] = REAL_RALLY_MS, last = REAL_RALLY_MS.at(-1);
      if (!(intervalMs > first[0])) return first[1];
      if (intervalMs >= last[0]) return last[1];
      const i = REAL_RALLY_MS.findIndex(([ms]) => ms >= intervalMs);
      const [a, ra] = REAL_RALLY_MS[i - 1], [b, rb] = REAL_RALLY_MS[i];
      return ra + (rb - ra) * (intervalMs - a) / (b - a);
    }

    function rallyMotion(index, intervalMs = realRallyMs(soundInterval)) {
      // A repeatable 16-stroke phrase: gradual pressure and release, not random hits.
      const angle = index * Math.PI * 2 / 16;
      const pressure = Math.sin(angle);
      const interval = intervalMs / 1000 * (1 - pressure * 0.018);
      return {
        interval,
        level: (1 + pressure * 0.055) / Math.sqrt(1 + 0.055 ** 2 / 2),
        // The bounce sits just before mid-flight at every pace, as on a real table.
        tableOffset: Math.min(interval * 0.68, Math.max(0.045, interval * 0.48)),
        paddlePan: 0.82,
        tablePan: 0.46
      };
    }

    function rallyImpactBuffers(pair) {
      if (pair.impacts) return pair.impacts;
      const slice = (start, end) => {
        const rate = pair.buffer.sampleRate;
        const a = Math.round(start * rate);
        const b = Math.min(pair.buffer.length, Math.round(end * rate));
        const buffer = audioCtx.createBuffer(pair.buffer.numberOfChannels, b - a, rate);
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          buffer.getChannelData(channel).set(pair.buffer.getChannelData(channel).subarray(a, b));
        }
        return buffer;
      };
      pair.impacts = [slice(0, 0.070), slice(pair.tableOffset - 0.005, pair.buffer.duration)];
      return pair.impacts;
    }

    function rallyFlowMotion(index, intervalMs = realRallyMs(soundInterval)) {
      // Smoothly blend repeatable targets across six strokes. No per-hit dice,
      // no sample/pitch change, and no short repeating pressure cycle.
      const target = section => {
        if (section === 0) return 0;
        let bits = Math.imul(section, 0x45d9f3b) ^ 0x19660d;
        bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b);
        bits ^= bits >>> 16;
        return (bits >>> 0) / 2147483648 - 1;
      };
      const section = Math.floor(index / 6);
      const t = index % 6 / 6;
      const blend = t * t * (3 - 2 * t);
      const pressure = target(section) * (1 - blend) + target(section + 1) * blend;
      const interval = intervalMs / 1000 * (1 - pressure * 0.025);
      return {
        interval,
        level: (1 + pressure * 0.060) / Math.sqrt(1 + 0.060 ** 2 * 0.25),
        tableOffset: Math.min(interval * 0.68, Math.max(0.045, interval * (0.48 - pressure * 0.010))),
        paddlePan: 0.82,
        tablePan: 0.46
      };
    }

    function playbackRallyMotion(index, intervalMs = realRallyMs(soundInterval)) {
      return ['FLOW', 'ROOM', 'ATTACK', 'BOUNCE', 'PLACEMENT', 'SEPARATION'].includes(rallyComparison) ? rallyFlowMotion(index, intervalMs) : rallyMotion(index, intervalMs);
    }

    function paddleAttackCurve() {
      // A tiny smooth lift on the direct paddle attack only, returning to unity
      // after 12 ms of source audio. Table and room sends are untouched.
      const curve = new Float32Array(33);
      for (let i = 0; i < curve.length; i++) curve[i] = 1 + 0.08 * Math.sin(Math.PI * i / (curve.length - 1)) ** 2;
      return curve;
    }

    function rallyDepth(index, enabled, narrower = false, separated = false) {
      return enabled ? {
        direct: index ? 0.88 : 1,
        cutoff: index ? 6500 : 18000,
        pan: index ? (separated ? 0.62 : narrower ? 0.30 : 0.38) : (narrower ? 0.70 : 0.82),
        roomScale: index ? 1.32 : 1,
        earlyScale: index ? 1.5 : 1
      } : { direct: 1, cutoff: 20000, pan: index ? 0.46 : 0.82, roomScale: 1, earlyScale: 0 };
    }

    function rallyBounceResponse(motion, strength = 1) {
      // Follow the existing stroke pressure, not an independent random choice.
      // A neutral stroke is exactly F; only the table response changes.
      const pressure = Math.max(-1, Math.min(1,
        (motion.level * Math.sqrt(1 + 0.060 ** 2 * 0.25) - 1) / 0.060 +
        (Math.max(0, Math.min(1, strength)) - 1) * 1.5
      ));
      return { level: 1 + pressure * 0.08, decay: 0.016 * (1 + pressure * 0.10) };
    }

    function playConnectedRally(pair, side, when, strength, motion, depth = false, paddleOnly = false) {
      const buffers = rallyImpactBuffers(pair);
      const rate = Math.pow(2, ((tone - 50) * 0.06) / 12);
      const direction = OUTPUT_CHANNELS[side]?.pan ?? 0;
      const lift = Math.min(1.7, Math.max(1, Math.pow(10, (-6 - pair.tableToPaddleDb) / 20)));
      // Reposition the two original impacts without stretching their timbre.
      buffers.forEach((buffer, index) => {
        if (paddleOnly && index) return;
        const source = audioCtx.createBufferSource();
        const filter = audioCtx.createBiquadFilter();
        const gain = audioCtx.createGain();
        const panner = audioCtx.createStereoPanner();
        const send = audioCtx.createGain();
        const direct = audioCtx.createGain();
        const distanceFilter = depth ? audioCtx.createBiquadFilter() : null;
        const earlySend = depth ? audioCtx.createGain() : null;
        const placement = rallyDepth(index, depth, rallyComparison === 'PLACEMENT', rallyComparison === 'SEPARATION');
        const tableTime = when + motion.tableOffset;
        const start = index ? tableTime - 0.005 / rate : when;
        const bounce = index && ['BOUNCE', 'PLACEMENT', 'SEPARATION'].includes(rallyComparison) ? rallyBounceResponse(motion, strength) : {level: 1, decay: 0.016};
        const level = 0.72 * strength * motion.level * bounce.level;
        source.buffer = buffer;
        source.playbackRate.value = rate;
        filter.type = 'highshelf'; filter.frequency.value = 4800;
        filter.gain.value = (resonance - 50) * 0.055;
        gain.gain.setValueAtTime(level, start);
        if (index) {
          gain.gain.linearRampToValueAtTime(level * lift, tableTime);
          gain.gain.setTargetAtTime(level, tableTime + 0.006 / rate, 0.012 / rate);
          if (depth) {
            // Retain the real attack, then shorten the table body. Continuous
            // automation avoids a new edge at the end of the sample.
            gain.gain.setTargetAtTime(level * 0.28, tableTime + 0.018 / rate, bounce.decay / rate);
          }
        }
        panner.pan.value = direction * (index ? -placement.pan : placement.pan);
        source.connect(filter);
        if (distanceFilter) {
          distanceFilter.type = 'lowpass'; distanceFilter.frequency.value = placement.cutoff;
          distanceFilter.Q.value = 0.5;
          filter.connect(distanceFilter); distanceFilter.connect(gain);
        } else { filter.connect(gain); }
        gain.connect(panner); panner.connect(direct);
        direct.gain.value = placement.direct;
        if (!index && ['ATTACK', 'BOUNCE', 'PLACEMENT', 'SEPARATION'].includes(rallyComparison)) {
          direct.gain.setValueCurveAtTime(paddleAttackCurve(), when, 0.012 / rate);
        }
        direct.connect(modeBuses.PINGPONG || dryBus);
        send.gain.value = Math.max(0, Math.min(100, space)) * 0.0032 * placement.roomScale;
        gain.connect(send); if (pingRoom) send.connect(pingRoom);
        if (earlySend) {
          earlySend.gain.value = Math.max(0, Math.min(100, space)) * 0.0024 * placement.earlyScale;
          gain.connect(earlySend); if (pingEarlyRoom) earlySend.connect(pingEarlyRoom);
        }
        source.onended = () => {
          activeRallySources.delete(source);
          source.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect(); send.disconnect(); direct.disconnect();
          if (distanceFilter) distanceFilter.disconnect();
          if (earlySend) earlySend.disconnect();
        };
        activeRallySources.add(source);
        source.start(start);
      });
      return true;
    }

    function stopRallySources() {
      for (const source of activeRallySources) {
        try { source.stop(); } catch (_) { /* An already ended source is harmless. */ }
        source.disconnect();
      }
      activeRallySources.clear();
    }

    function updateRallyComparison() {
      document.getElementById('rallyComparison').hidden = soundMode !== 'PINGPONG';
      for (const [id, value] of [['rallyBaselineBtn', 'BASELINE'], ['rallyConnectedBtn', 'CONNECTED'], ['rallyDepthBtn', 'DEPTH'], ['rallyFlowBtn', 'FLOW'], ['rallyRoomBtn', 'ROOM'], ['rallyAttackBtn', 'ATTACK'], ['rallyBounceBtn', 'BOUNCE'], ['rallyPlacementBtn', 'PLACEMENT'], ['rallySeparationBtn', 'SEPARATION']]) {
        const button = document.getElementById(id);
        const selected = value === rallyComparison;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-pressed', String(selected));
      }
      document.getElementById('rallyComparisonStatus').textContent = {
        BASELINE: 'A：以前の固定間隔の再生を保存しています。',
        CONNECTED: 'B：以前のラリーの再生を保存しています。',
        DEPTH: 'C：以前の台の距離感を保存しています。',
        FLOW: 'D：保存版。反響と強弱のつながりを残した、Fの比較元となる音です。',
        ROOM: 'E：反響の高い成分を早めに減衰させた保存版です。',
        ATTACK: 'F：保存版。打球の立ち上がりを少し明確にした音です。',
        BOUNCE: 'G：採用版。左右の広がりを保った、Iの比較元となる音です。',
        PLACEMENT: 'H：保存版。左右を内側に寄せた比較です。現在の改善方針には使用していません。',
        SEPARATION: 'I：Gの打球位置・音色・反響・間合いは共通。バウンドだけを反対側へ広げ、音の左右を明確にしています。光の関係は選択中の設定を保ちます。'
      }[rallyComparison];
    }

    function setRallyComparison(value) {
      if (!['BASELINE', 'CONNECTED', 'DEPTH', 'FLOW', 'ROOM', 'ATTACK', 'BOUNCE', 'PLACEMENT', 'SEPARATION'].includes(value)) return false;
      if (value === rallyComparison) return true;
      const resume = isRunning;
      stopPerformance();
      rallyComparison = value;
      rallyStrokeIndex = 0;
      leftSide = true;
      // Clear the old room too, so the two versions cannot overlap on switching.
      if (audioCtx && pingRoom) initPingRoom();
      updateRallyComparison();
      if (resume) startPerformance();
      return true;
    }

    const SOUND_ENGINES = {
      METAL({ channelId, when, strength }) {
        playMetalStrike(channelId, when, strength);
      },
      PINGPONG({ channelId, when, strength }) {
        playRecordedRally(channelId, when, strength);
      }
    };

    function triggerSound({ channelId, strength = 1, source = 'interface', when = null }) {
      if (!audioCtx || isMuted || !OUTPUT_CHANNELS[channelId]) return false;
      if (soundMode === 'PINGPONG' && rallyLoadState !== 'ready') return false;
      const command = {
        channelId,
        strength: Math.max(0, Math.min(1, strength)),
        source,
        // Manual strikes need only enough lead for USB and an early-light offset.
        // Continuous playback keeps its separate look-ahead schedule unchanged.
        when: Math.max(audioCtx.currentTime + (when === null ? manualLeadSeconds() : 0.004), when ?? 0)
      };
      if (source !== 'sequence') {
        const mask = phase === 'CHAOS' ? Math.floor(Math.random() * 4)
          : (phase === 'SPLIT' ? OUTPUT_CHANNELS[channelId].opposite : channelId) === 'left' ? 1 : 2;
        if (!reserveLight(mask, command.when, 80)) return false;
      }
      // Strength 0 is "light only" (e.g. a silent timeline section); exponential ramps cannot target 0.
      if (command.strength <= 0) return true;
      SOUND_ENGINES[soundMode](command);
      return true;
    }

    function manualLeadSeconds() {
      if (!lightOutputEnabled || !lights.ready) return 0.012;
      return Math.max(0.025, (35 - Math.min(0, performanceOffsetMs) -
        Math.min(0, lights.calibrationMs || 0)) / 1000);
    }

    function handleInput(input) {
      const command = window.PingInputProtocol.normalizeCommand(input);
      if (!command) return false;
      if (!window.PingPerformanceModes.allowed(operatingMode, command.type)) return false;
      if (calibrationActive && !['stop', 'mute'].includes(command.type)) return false;
      if (performanceGuard && ['start', 'trigger'].includes(command.type) && !performanceGuard(command)) return false;

      switch (command.type) {
        case 'trigger':
          return triggerSound(command);
        case 'start':
          startPerformance();
          return true;
        case 'stop':
          stopPerformance();
          return true;
        case 'mute':
          setMuted(command.value);
          return true;
        case 'mode':
          return setSoundMode(command.value);
        case 'phase':
          return setPhase(command.value);
        case 'interval':
          soundInterval = command.value;
          showSoundInterval();
          updateControlLabels();
          return true;
        case 'offset':
          setPerformanceOffset(command.value);
          return true;
        case 'sync':
          setPerformanceOffset(0);
          setPhase('SYNC');
          return true;
        case 'level':
          return setOutputLevel(command.target, command.value);
        default:
          return false;
      }
    }

    function playCurrentSound(side) {
      return handleInput({ type: 'trigger', channelId: side, strength: 1 });
    }

    function setPerformanceOffset(value) {
      performanceOffsetMs = value;
      document.getElementById('performanceOffset').value = value;
      document.getElementById('performanceOffsetValue').textContent = value === 0 ? '同期 / 0 ms'
        : `光が ${Math.abs(value)} ms ${value < 0 ? '早い' : '遅い'}`;
    }

    function lightDuties(mask,when,origin='sequence') {
      const profile=operatingMode==='auto'&&autoConfig.project?window.PingPerformanceModes.autoProfile(autoTimeAt(when),autoConfig):null;
      const gate=!profile|| (profile.lights&&(profile.rally||origin==='note'));
      return ['left','right'].map((side,i)=>Math.round(gate&&(mask&(1<<i))?255*lightLevels[side]/100*(profile?.[side]??100)/100:0));
    }
    function sendLightDuties(duties,when,hold) {
      if(!lightOutputEnabled||!lights.ready) return true;
      return lights.scheduleLevels(duties[0],duties[1],audioCtx,when,hold);
    }
    function showLightDuties(duties,when,hold) {
      const generation=lightGeneration;
      scheduleVisual(when,()=>{
        if(generation!==lightGeneration)return;
        const token=++visualLightToken;
        setLed('left',duties[0]);setLed('right',duties[1]);
        if(hold===80) setTimeout(()=>{if(generation===lightGeneration&&visualLightToken===token){setLed('left',0);setLed('right',0);}},hold);
      });
    }
    function reserveLight(mask, when, hold = 2000, offset = performanceOffsetMs, origin='sequence') {
      const lightWhen = when + offset / 1000;
      const duties=lightDuties(mask,lightWhen,origin);
      if(!sendLightDuties(duties,lightWhen,hold))return false;
      lightChanges.push({when:lightWhen,expires:lightWhen+hold/1000,mask,origin});
      lightChanges.sort((a,b)=>a.when-b.when);
      showLightDuties(duties,lightWhen,hold);
      return true;
    }
    function scheduleLightAutomation(now) {
      if(operatingMode!=='auto'||!autoConfig.project||isMuted)return;
      lightAutomationNext=Math.max(lightAutomationNext,now+.04);
      while(lightAutomationNext<now+SCHEDULE_AHEAD_SECONDS){
        const when=lightAutomationNext;
        let active=null;
        for(const change of lightChanges){if(change.when>when)break;active=change;}
        const mask=active&&active.expires>when?active.mask:0;
        const duties=lightDuties(mask,when,active?.origin);
        const stamp=duties.join(',');
        if(stamp!==lastAutomationLevels){
          const hold=active?Math.max(1,Math.min(2000,Math.ceil((active.expires-when)*1000))):80;
          if(!sendLightDuties(duties,when,hold))return;
          showLightDuties(duties,when,hold);lastAutomationLevels=stamp;
        }
        lightAutomationNext+=.02;
      }
      while(lightChanges.length>1&&lightChanges[1].when<now-.1)lightChanges.shift();
    }

    function setPhase(value) {
      phase = value;
      phaseDisplay.textContent = 'ping-pong';
      document.querySelectorAll('[data-phase]').forEach(button => button.classList.toggle('active', button.dataset.phase === phase));
      lightGeneration++;
      lights.stop();
      setLed('left', 0); setLed('right', 0);
      chaosMask = 0;
      if (audioCtx) {
        leftLedNext = rightLedNext = audioCtx.currentTime + 0.2;
        // Rebuild future light reservations while keeping the audio sequence intact.
        if (!isMuted && phase !== 'CHAOS') for (const beat of plannedBeats) {
          if (beat.when + performanceOffsetMs / 1000 < audioCtx.currentTime + 0.04) continue;
          const side = phase === 'SPLIT' ? OUTPUT_CHANNELS[beat.side].opposite : beat.side;
          if (!reserveLight(side === 'left' ? 1 : 2, beat.when)) break;
        }
      }
      return true;
    }

    function setSoundMode(nextMode) {
      if (!SOUND_ENGINES[nextMode]) return false;
      soundSettings[soundMode] = { tone, resonance, space };
      soundMode = nextMode;
      ({ tone, resonance, space } = soundSettings[soundMode]);
      applySettingsToInterface();
      return true;
    }

    function setOutputLevel(target, value) {
      if (!Object.prototype.hasOwnProperty.call(outputLevels, target)) return false;
      const normalized = Math.max(0, Math.min(100, Number(value)));
      if (!Number.isFinite(normalized)) return false;
      outputLevels[target] = normalized;
      applyOutputLevels();
      return true;
    }

    function setMuted(muted) {
      if (operatingMode === 'auto' && audioCtx && isRunning && muted !== isMuted) {
        if (muted) { autoElapsed = autoTimeAt(audioCtx.currentTime); autoAnchor = null; }
        else autoAnchor = audioCtx.currentTime;
      }
      isMuted = muted;
      if (muted) {
        visualGeneration++;
        lightGeneration++;
        plannedBeats = [];
        lights.stop();
        setLed('left', 0); setLed('right', 0);
      }
      if (audioCtx && masterGain) {
        const now = audioCtx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(muted ? 0 : levelToGain(outputLevels.master), now, 0.012);
      }
      muteBtn.classList.toggle('active', muted);
      muteBtn.setAttribute('aria-pressed', String(muted));
      muteBtn.textContent = muted ? '消音解除' : '消音';
    }

    function startPerformance() {
      if (!audioCtx) initAudio();
      if (audioCtx.state === 'suspended') void audioCtx.resume();
      if (isRunning) return;
      rallyStrokeIndex = 0;
      isRunning = true;
      nextSoundAt = audioCtx.currentTime + 0.2;
      lightAutomationNext=nextSoundAt;notesUntil=nextSoundAt;lightChanges=[];lastAutomationLevels='';
      if (operatingMode === 'auto') {
        if(autoConfig.project&&!autoConfig.project.loop&&autoStartAt>=autoConfig.project.duration)autoStartAt=0;
        autoElapsed = autoStartAt; autoAnchor = isMuted ? null : nextSoundAt;
        leftSide = true;
      }
      leftLedNext = nextSoundAt;
      rightLedNext = nextSoundAt;
      chaosMask = 0;
      runBtn.textContent = '停止';
      runBtn.classList.add('active');
      schedulerTimerId = (window.PingSteadyTimer?.setInterval ?? window.setInterval)(schedulePerformance, SCHEDULER_TICK_MS);
      schedulePerformance();
    }

    function stopPerformance() {
      isRunning = false;
      autoElapsed = autoStartAt; autoAnchor = null; autoStage = '停止中';
      if (randomSound) randomSound.cycle = null;
      stopRallySources();
      lightChanges=[];lastAutomationLevels='';
      visualGeneration++;
      lightGeneration++;
      plannedBeats = [];
      lights.stop();
      if (schedulerTimerId !== null) {
        (window.PingSteadyTimer?.clearInterval ?? window.clearInterval)(schedulerTimerId);
        schedulerTimerId = null;
      }
      setLed('left', 0);
      setLed('right', 0);
      setSoundIndicator('left', false);
      setSoundIndicator('right', false);
      runBtn.textContent = '再生';
      runBtn.classList.remove('active');
    }

    function scheduleVisual(when, action) {
      const delayMs = Math.max(0, (when - audioCtx.currentTime) * 1000);
      const generation = visualGeneration;
      window.setTimeout(() => { if (generation === visualGeneration && !isMuted) action(); }, delayMs);
    }

    function schedulePerformanceBeat(when) {
      if (operatingMode === 'auto' && !isMuted) applyAutoProfile(when);
      const side = leftSide ? 'left' : 'right';
      const opposite = OUTPUT_CHANNELS[side].opposite;
      if (isMuted || (soundMode === 'PINGPONG' && rallyLoadState !== 'ready')) return;
      const profile=operatingMode==='auto'?window.PingPerformanceModes.autoProfile(autoTimeAt(when),autoConfig):null;
      if(profile&&(profile.done||profile.rally===false)) return;
      plannedBeats.push({ side, when });
      if (phase !== 'CHAOS') {
        const lightSide = phase === 'SPLIT' ? opposite : side;
        if (!reserveLight(lightSide === 'left' ? 1 : 2, when)) return;
      }
      const strength = (profile?.volume??100)/100;
      triggerSound({ type: 'trigger', channelId: side, strength, source: 'sequence', when });

      scheduleVisual(when, () => {
        if (!isRunning || strength <= 0) return;
        setSoundIndicator(side, true);
        setSoundIndicator(opposite, false);

        window.setTimeout(() => setSoundIndicator(side, false), 50);
      });

      leftSide = !leftSide;
    }

    function nextIntervalSeconds() {
      if (soundMode === 'PINGPONG') {
        return rallyComparison === 'BASELINE' ? realRallyMs(soundInterval) / 1000
          : playbackRallyMotion(Math.max(0, rallyStrokeIndex - 1)).interval;
      }
      return soundInterval / 1000;
    }

    function schedulePerformance() {
      if (!isRunning || !audioCtx) return;

      const now = audioCtx.currentTime;
      if(operatingMode==='auto'&&autoConfig.project&&!autoConfig.project.loop&&autoTimeAt(now)>=autoConfig.project.duration){
        const end=autoConfig.project.duration;stopPerformance();autoStartAt=end;autoElapsed=end;return;
      }
      if (nextSoundAt < now + 0.175) nextSoundAt = now + 0.2;
      plannedBeats = plannedBeats.filter(beat => beat.when >= now - 0.2);

      while (nextSoundAt < now + SCHEDULE_AHEAD_SECONDS) {
        schedulePerformanceBeat(nextSoundAt);
        nextSoundAt += nextIntervalSeconds();
      }
      if(operatingMode==='auto'&&autoConfig.project&&!isMuted){
        // Same lead as the rally (0.175 s): a note at -150 ms offset still reaches the lights in time.
        const from=Math.max(notesUntil,now+.175),to=now+SCHEDULE_AHEAD_SECONDS;
        if(to>from){
          const start=autoTimeAt(from),end=autoTimeAt(to);
          const hits=window.PingTimeline.notesBetween(autoConfig.project,start,end);
          for(let i=0;i<hits.length;){
            const elapsed=hits[i].elapsed,when=from+elapsed-start;
            const profile=window.PingPerformanceModes.autoProfile(elapsed,autoConfig);
            let mask=0;
            while(i<hits.length&&Math.abs(hits[i].elapsed-elapsed)<.0001){
              const hit=hits[i++],side=hit.side;
              applyAutoSound(profile);
              triggerSound({channelId:side,when,strength:hit.strength/100*profile.volume/100,source:'sequence'});
              const lightSide=profile.phase==='SPLIT'?OUTPUT_CHANNELS[side].opposite:side;
              mask|=lightSide==='left'?1:2;
              scheduleVisual(when,()=>{setSoundIndicator(side,true);setTimeout(()=>setSoundIndicator(side,false),50);});
            }
            if(profile.lights)reserveLight(mask,when,80,profile.offset,'note');
          }
          notesUntil=to;
        }
      }
      if ((phase === 'CHAOS' || operatingMode === 'auto') && !isMuted && isRunning) scheduleChaosLights(now);
      scheduleLightAutomation(now);
    }

    function autoTimeAt(when) {
      return autoElapsed + (autoAnchor === null ? 0 : Math.max(0,when-autoAnchor));
    }

    // A timeline may switch the sound (e.g. table tennis, then metal). The operator's own choice
    // is kept aside and comes back when the automatic mode ends.
    let drawSound = () => Math.random() < .5 ? 'PINGPONG' : 'METAL';
    function applyAutoSound(profile) {
      let wanted = profile?.sound;
      if (wanted === 'RANDOM') {
        // One coin toss each time the playback runs past the loop's end. A seek, a stop or a
        // restart puts the count back to the first pass; that keeps the sound already playing.
        if (!randomSound) randomSound = {cycle: profile.cycle, sound: drawSound()};
        else if (randomSound.cycle === null) randomSound.cycle = profile.cycle;
        else if (profile.cycle > randomSound.cycle) randomSound = {cycle: profile.cycle, sound: drawSound()};
        wanted = randomSound.sound;
      }
      if (!SOUND_ENGINES[wanted] || wanted === soundMode) return;
      soundBeforeAuto ??= soundMode;
      setSoundMode(wanted);
    }

    function applyAutoProfile(when) {
      const profile = window.PingPerformanceModes.autoProfile(autoTimeAt(when),autoConfig);
      applyAutoSound(profile);
      phase = profile.phase; soundInterval = profile.interval; autoStage = profile.stage;
      setPerformanceOffset(profile.offset);
      showSoundInterval();
      document.querySelectorAll('[data-phase]').forEach(button => button.classList.toggle('active',button.dataset.phase === phase));
    }

    function setOperatingMode(value) {
      if (!window.PingPerformanceModes.MODES.includes(value)) return false;
      if (value === operatingMode) return true;
      autoStartAt = 0;
      stopPerformance(); setMuted(true); calibrationActive = false;
      if (operatingMode === 'auto' && manualSettings) {
        phase = manualSettings.phase; soundInterval = manualSettings.soundInterval;
        setPerformanceOffset(manualSettings.offset); manualSettings = null;
      }
      if (soundBeforeAuto) { setSoundMode(soundBeforeAuto); soundBeforeAuto = null; }
      if (value === 'auto') manualSettings = {phase,soundInterval,offset:performanceOffsetMs};
      operatingMode = value;
      if (value === 'auto') applyAutoProfile(audioCtx?.currentTime || 0);
      document.getElementById('openSoundSettingsBtn').disabled = value === 'visitor';
      document.getElementById('lightOffset').disabled = value !== 'author';
      document.querySelectorAll('#soundSettingsDialog input, #soundSettingsDialog button, #exEmbeddedSound input, #exEmbeddedSound button').forEach(control => {
        control.disabled = value === 'visitor';
      });
      document.querySelectorAll('#phaseControls button, #performanceControls input, #performanceControls button').forEach(control => {
        control.disabled = value === 'auto';
      });
      showSoundInterval();
      document.querySelectorAll('[data-phase]').forEach(button => button.classList.toggle('active',button.dataset.phase === phase));
      return true;
    }

    function showSoundInterval() {
      speedSlider.value = soundInterval;
      speedValue.textContent = soundMode === 'PINGPONG'
        ? `${soundInterval} ms（卓球 ${(realRallyMs(soundInterval) / 1000).toFixed(2)}秒）` : `${soundInterval} ms`;
    }

    function updateControlLabels() {
      showSoundInterval();
      document.getElementById('settingsSoundName').textContent = soundMode === 'PINGPONG' ? '卓球音' : '金属音';
      if (soundMode === 'METAL') {
        const frequency = Math.round(3136 * Math.pow(2, ((tone - 50) * 0.12) / 12));
        toneLabel.textContent = '音の高さ';
        resonanceLabel.textContent = '余韻の長さ';
        spaceLabel.textContent = '反響';
        document.getElementById('resonanceLow').textContent = '短い';
        document.getElementById('resonanceHigh').textContent = '長い';
        toneValue.textContent = `${frequency} Hz`;
        const coreDecayMs = Math.round((0.045 + resonance * 0.00045) * 1000);
        resonanceValue.textContent = `${coreDecayMs} ms`;
        spaceValue.textContent = `${space}%`;
      } else {
        const semitones = (tone - 50) * 0.06;
        document.getElementById('resonanceLow').textContent = '柔らかい';
        document.getElementById('resonanceHigh').textContent = '硬い';
        toneLabel.textContent = '音の高さ';
        resonanceLabel.textContent = '打音の硬さ';
        spaceLabel.textContent = '空間の響き';
        toneValue.textContent = `${semitones >= 0 ? '+' : ''}${semitones.toFixed(1)} 半音`;
        resonanceValue.textContent = `${resonance}%`;
        spaceValue.textContent = `${space}%`;
      }
      for (const [id, label] of [['resonanceSlider', resonanceLabel.textContent], ['spaceSlider', spaceLabel.textContent]]) {
        document.querySelectorAll(`[data-adjust="${id}"]`).forEach(button => {
          button.setAttribute('aria-label', label + (Number(button.dataset.step) < 0 ? 'を下げる' : 'を上げる'));
        });
      }
    }

    function updateDataLine() {
      dataLine.textContent = soundMode === 'METAL'
        ? '金属音 ／ 短い反響'
        : rallyPairs.length
          ? '卓球音 ／ 1種類・空間の響き'
          : rallyLoadState === 'error'
            ? '卓球の録音素材を読み込めません。ページを再読み込みしてください。'
            : '卓球の録音素材を読み込み中';
    }

    function applySettingsToInterface() {
      ({ tone, resonance, space } = soundSettings[soundMode]);
      toneSlider.value = tone;
      resonanceSlider.value = resonance;
      spaceSlider.value = space;
      showSoundInterval();
      phaseDisplay.textContent = 'ping-pong';

      document.querySelectorAll('[data-phase]').forEach(button => {
        button.classList.toggle('active', button.dataset.phase === phase);
      });
      document.querySelectorAll('[data-sound]').forEach(button => {
        button.classList.toggle('active', button.dataset.sound === soundMode);
        button.setAttribute('aria-pressed', String(button.dataset.sound === soundMode));
      });

      applyOutputLevels();
      updateControlLabels();
      updateDataLine();
      updateRallyComparison();
    }

    function currentSettingsSnapshot() {
      soundSettings[soundMode] = { tone, resonance, space };
      return {
        phase: manualSettings?.phase ?? phase,
        soundMode: soundBeforeAuto ?? soundMode,
        soundInterval: manualSettings?.soundInterval ?? soundInterval,
        auto: {...autoConfig},
        lightLevels:{...lightLevels},
        sounds: soundSettings,
        levels: outputLevels
      };
    }

    function showSettingsStatus(message) {
      settingsStatus.textContent = message;
      window.clearTimeout(showSettingsStatus.timer);
      showSettingsStatus.timer = window.setTimeout(() => {
        settingsStatus.textContent = '';
      }, 2200);
    }

    function setLed(side, brightness) {
      const led=channelViews[side]?.led;
      led?.classList.toggle('on',brightness>0);
      led?.style?.setProperty('--light-level',Math.max(0,Math.min(255,brightness))/255);
    }
    
    function setSoundIndicator(side, active) {
      channelViews[side]?.indicator.classList.toggle('active', active);
    }
    

    function scheduleChaosLights(now) {
      if (Math.min(leftLedNext, rightLedNext) < now + 0.175) {
        leftLedNext = rightLedNext = now + 0.2;
      }
      while (Math.min(leftLedNext, rightLedNext) < now + SCHEDULE_AHEAD_SECONDS) {
        const left = leftLedNext <= rightLedNext;
        const when = left ? leftLedNext : rightLedNext;
        const bit = left ? 1 : 2;
        const automatic = operatingMode === 'auto'
          ? window.PingPerformanceModes.autoProfile(autoTimeAt(when),autoConfig) : null;
        chaosMask = Math.random() > 0.5 ? chaosMask | bit : chaosMask & ~bit;
        const mask = chaosMask;
        if ((!automatic || (automatic.phase === 'CHAOS'&&automatic.rally!==false&&automatic.lights!==false)) && !reserveLight(mask, when, 2000, automatic?.offset ?? performanceOffsetMs,'chaos')) return;
        const wait = automatic ? Math.max(300,automatic.interval) + Math.random()*automatic.interval
          : Math.random()*soundInterval*2 + 50;
        const next = when + wait / 1000;
        if (left) leftLedNext = next; else rightLedNext = next;
      }
    }

    document.getElementById('connectLightsBtn').addEventListener('click', async () => {
      stopPerformance(); setMuted(true);
      const button = document.getElementById('connectLightsBtn');
      button.disabled = true;
      try {
        if (lights.port) {
          lightsManualOff = true; clearTimeout(lightReconnectTimer);
          await lights.disconnect();
          lightsStatus.textContent = '照明 ／ 切断しました';
          button.textContent = '照明を接続 ／ 画面で操作';
        } else {
          lightsManualOff = false; clearTimeout(lightReconnectTimer);
          await lights.connect();
          button.textContent = '照明を切断 ／ 画面で操作';
          lightsStatus.textContent += ' ／ 消音解除 → 再生で再開';
        }
      } catch (error) { lightsStatus.textContent = `照明 ／ 接続を完了できませんでした。対象の接続口を選び直してください。`; }
      finally { button.disabled = false; }
    });
    document.getElementById('lightOffset').addEventListener('change', event => {
      if (operatingMode !== 'author') { event.target.value = lights.calibrationMs; return; }
      stopPerformance();
      const value = Number(event.target.value);
      lights.calibrationMs = Number.isFinite(value) ? Math.max(-20, Math.min(100, value)) : 0;
      event.target.value = lights.calibrationMs;
    });
    
    function enablePerformanceControls() {
      startBtn.classList.add('hidden');
      phaseControls.classList.remove('hidden');
      document.getElementById('performanceControls').classList.remove('hidden');
      controllerStatus.classList.remove('hidden');
    }

    startBtn.addEventListener('click', () => {
      enablePerformanceControls();
      handleInput({ type: 'start' });
    });

    runBtn.addEventListener('click', () => {
      enablePerformanceControls();
      handleInput({ type: isRunning ? 'stop' : 'start' });
    });

    const soundSettingsDialog = document.getElementById('soundSettingsDialog');
    const openSoundSettingsBtn = document.getElementById('openSoundSettingsBtn');
    openSoundSettingsBtn.setAttribute('aria-expanded', 'false');
    openSoundSettingsBtn.addEventListener('click', () => {
      soundSettingsDialog.showModal();
      openSoundSettingsBtn.setAttribute('aria-expanded', 'true');
    });
    document.getElementById('closeSoundSettingsBtn').addEventListener('click', () => soundSettingsDialog.close());
    soundSettingsDialog.addEventListener('close', () => openSoundSettingsBtn.setAttribute('aria-expanded', 'false'));
    soundSettingsDialog.addEventListener('click', event => {
      const bounds = soundSettingsDialog.getBoundingClientRect();
      if (event.target === soundSettingsDialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) soundSettingsDialog.close();
    });

    const audioTabs = ['sound', 'tuning', 'volume'];
    function selectAudioSettingsTab(value, focus = false) {
      if (!audioTabs.includes(value)) return;
      for (const tab of audioTabs) {
        const suffix = tab[0].toUpperCase() + tab.slice(1);
        const button = document.getElementById('audioTab' + suffix);
        const selected = tab === value;
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
        document.getElementById('audioPane' + suffix).hidden = !selected;
        if (selected && focus) button.focus();
      }
      soundLab.scrollTop = 0;
    }
    document.querySelectorAll('[data-audio-tab]').forEach(button => {
      button.addEventListener('click', () => selectAudioSettingsTab(button.dataset.audioTab));
      button.addEventListener('keydown', event => {
        const index = audioTabs.indexOf(button.dataset.audioTab);
        const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (direction || event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? audioTabs.length - 1 : (index + direction + audioTabs.length) % audioTabs.length;
          selectAudioSettingsTab(audioTabs[next], true);
        }
      });
    });
    document.querySelectorAll('[data-adjust]').forEach(button => {
      button.addEventListener('click', () => {
        const slider = document.getElementById(button.dataset.adjust);
        slider.value = Math.max(Number(slider.min), Math.min(Number(slider.max), Number(slider.value) + Number(button.dataset.step)));
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });

    async function auditionFromSettings(side) {
      if (isMuted) { showSettingsStatus('消音中です。上の「消音解除」から音を戻せます。'); return; }
      if (!audioCtx) initAudio();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      if (soundMode === 'PINGPONG' && rallyLoadPromise) await rallyLoadPromise;
      playCurrentSound(side);
    }

    muteBtn.addEventListener('click', () => {
      handleInput({ type: 'mute', value: !isMuted });
    });
    
    document.querySelectorAll('[data-phase]').forEach(btn => {
      btn.addEventListener('click', () => {
        handleInput({ type: 'phase', value: btn.dataset.phase });
      });
    });
    
    speedSlider.addEventListener('input', (e) => {
      handleInput({ type: 'interval', value: Number(e.target.value) });
    });

    document.getElementById('performanceOffset').addEventListener('input', event => handleInput({ type: 'offset', value: Number(event.target.value) }));
    document.getElementById('resetSyncBtn').addEventListener('click', () => handleInput({ type: 'sync' }));

    document.querySelectorAll('[data-sound]').forEach(btn => {
      btn.addEventListener('click', () => {
        handleInput({ type: 'mode', value: btn.dataset.sound });
      });
    });

    toneSlider.addEventListener('input', (e) => {
      tone = parseInt(e.target.value);
      soundSettings[soundMode].tone = tone;
      updateControlLabels();
    });

    resonanceSlider.addEventListener('input', (e) => {
      resonance = parseInt(e.target.value);
      soundSettings[soundMode].resonance = resonance;
      updateControlLabels();
    });

    spaceSlider.addEventListener('input', (e) => {
      space = parseInt(e.target.value);
      soundSettings[soundMode].space = space;
      updateControlLabels();
    });

    document.getElementById('testLeftBtn').addEventListener('click', () => {
      void auditionFromSettings('left');
    });
    document.getElementById('rallyBaselineBtn').addEventListener('click', () => setRallyComparison('BASELINE'));
    document.getElementById('rallyConnectedBtn').addEventListener('click', () => setRallyComparison('CONNECTED'));
    document.getElementById('rallyDepthBtn').addEventListener('click', () => setRallyComparison('DEPTH'));
    document.getElementById('rallyFlowBtn').addEventListener('click', () => setRallyComparison('FLOW'));
    document.getElementById('rallyRoomBtn').addEventListener('click', () => setRallyComparison('ROOM'));
    document.getElementById('rallyAttackBtn').addEventListener('click', () => setRallyComparison('ATTACK'));
    document.getElementById('rallyBounceBtn').addEventListener('click', () => setRallyComparison('BOUNCE'));
    document.getElementById('rallyPlacementBtn').addEventListener('click', () => setRallyComparison('PLACEMENT'));
    document.getElementById('rallySeparationBtn').addEventListener('click', () => setRallyComparison('SEPARATION'));

    document.getElementById('testRightBtn').addEventListener('click', () => {
      void auditionFromSettings('right');
    });

    masterLevelSlider.addEventListener('input', event => {
      outputLevels.master = parseInt(event.target.value);
      applyOutputLevels();
    });

    metalLevelSlider.addEventListener('input', event => {
      outputLevels.METAL = parseInt(event.target.value);
      applyOutputLevels();
    });

    pingpongLevelSlider.addEventListener('input', event => {
      outputLevels.PINGPONG = parseInt(event.target.value);
      applyOutputLevels();
    });

    document.getElementById('saveSettingsBtn').addEventListener('click', () => {
      settings = currentSettingsSnapshot();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        showSettingsStatus('設定を保存しました');
      } catch (error) {
        console.warn('Settings could not be saved.', error);
        showSettingsStatus('設定を保存できませんでした');
      }
    });

    document.getElementById('resetSettingsBtn').addEventListener('click', () => {
      if (operatingMode !== 'author') return;
      stopPerformance();
      setPerformanceOffset(0);
      settings = freshDefaultSettings();
      autoConfig = window.PingPerformanceModes.normalizeAuto();
      rallyComparison = 'BOUNCE';
      rallyStrokeIndex = 0;
      phase = settings.phase;
      soundMode = settings.soundMode;
      soundInterval = settings.soundInterval;
      soundSettings = settings.sounds;
      outputLevels = settings.levels;
      localStorage.removeItem(STORAGE_KEY);
      applySettingsToInterface();
      showSettingsStatus('初期設定に戻しました');
    });

    applySettingsToInterface();

    const gamepadAdapter = new window.PingGamepadAdapter.GamepadInputAdapter({
      dispatch: handleInput,
      getState: () => ({ running: isRunning, muted: isMuted, soundMode, phase, soundInterval, performanceOffsetMs }),
      onStatus: status => {
        controllerStatus.textContent = status.connected
          ? `コントローラー接続済み ／ ${status.id} ／ ボタン${status.buttons}個`
          : `コントローラー ／ ${{'DISCONNECTED':'切断しました。演奏は停止・消音しています', 'INPUT ERROR':'入力を読み取れません。接続を確認してください', 'GAMEPAD API UNAVAILABLE':'このブラウザーでは操作できません。別の対応ブラウザーで開いてください'}[status.reason] || '接続後にいずれかのボタンを押してください'}`;
      }
    });
    gamepadAdapter.start();

    // Stable adapter surface for a future BLE HID controller or local bridge.
    window.PingApp = Object.freeze({
      // Another window took over: stop, mute and free the USB port for it.
      releaseOutputs: () => {
        lightsManualOff = true; clearTimeout(lightReconnectTimer);
        stopPerformance(); setMuted(true);
        return lights.disconnect();
      },
      handleInput,
      gamepadAdapter,
      setPerformanceGuard: guard => { performanceGuard = typeof guard === 'function' ? guard : null; },
      setOperatingMode,
      getAutoPosition: () => ({autoElapsed:audioCtx?autoTimeAt(audioCtx.currentTime):autoElapsed,autoConfig:{...autoConfig}}),
      pauseAuto: () => {
        if (operatingMode!=='auto' || !isRunning) return false;
        const elapsed=autoTimeAt(audioCtx.currentTime);
        stopPerformance(); autoStartAt=elapsed; autoElapsed=elapsed;
        applyAutoProfile(audioCtx.currentTime);
        return true;
      },
      setLightOutputEnabled: value => {
        if (typeof value !== 'boolean') return false;
        if (value === lightOutputEnabled) return true;
        stopPerformance(); setMuted(true);
        lightOutputEnabled = value;
        return true;
      },
      seekAuto: seconds => {
        if (operatingMode !== 'auto' || calibrationActive || typeof seconds !== 'number' || !Number.isFinite(seconds) ||
            seconds < 0 || seconds > autoConfig.cycleSeconds) return false;
        const resume = isRunning;
        stopPerformance();
        autoStartAt = Math.min(seconds, autoConfig.cycleSeconds - .001);
        autoElapsed = autoStartAt;
        applyAutoProfile(audioCtx?.currentTime || 0);
        if (resume && (!performanceGuard || performanceGuard({type:'start'}))) startPerformance();
        return true;
      },
      configureAuto: value => {
        if (operatingMode === 'visitor') return false;
        const next = window.PingPerformanceModes.normalizeAuto(value);
        if(lightOutputEnabled&&lights.ready&&!lights.supportsPwm&&next.project&&window.PingTimeline.needsPwm(next.project)){stopPerformance();setMuted(true);}
        if (operatingMode === 'auto') {
          const elapsed = audioCtx ? autoTimeAt(audioCtx.currentTime) : autoElapsed;
          autoStartAt *= next.cycleSeconds / autoConfig.cycleSeconds;
          autoElapsed = elapsed * next.cycleSeconds / autoConfig.cycleSeconds;
          autoAnchor = isRunning && !isMuted && audioCtx ? audioCtx.currentTime : null;
          autoConfig = next;
          if (randomSound) randomSound.cycle = null;
          if (!isRunning || isMuted) applyAutoProfile(audioCtx?.currentTime || 0);
        } else {
          stopPerformance(); setMuted(true);
          autoConfig = next;
        }
        return true;
      },
      setLightLevel: (side,value)=>{
        if(operatingMode==='visitor'||!['left','right'].includes(side)||!Number.isFinite(value))return false;
        lightLevels[side]=Math.max(0,Math.min(100,value));
        if(lightOutputEnabled&&lights.ready&&!lights.supportsPwm&&value!==0&&value!==100){stopPerformance();setMuted(true);}
        lastAutomationLevels='';return true;
      },
      prepare: async () => {
        enablePerformanceControls();
        if (!audioCtx) initAudio();
        await audioCtx.resume();
        await rallyLoadPromise;
      },
      setCalibrationMode: value => {
        if (value && operatingMode !== 'author') return false;
        stopPerformance();
        calibrationActive = !!value;
        return true;
      },
      calibrate: async (side, kind, holdMs = 180) => {
        if (!calibrationActive || !['left', 'right'].includes(side) ||
            !['sound', 'light', 'paddle', 'paired'].includes(kind) || isMuted ||
            !Number.isInteger(holdMs) || holdMs < 50 || holdMs > 2000) return false;
        if (kind === 'paddle' && soundMode !== 'PINGPONG') return false;
        stopPerformance();
        const generation = visualGeneration;
        if (!audioCtx) initAudio();
        await audioCtx.resume();
        await rallyLoadPromise;
        if (!calibrationActive || generation !== visualGeneration || isMuted) return false;
        if (kind !== 'light' && soundMode === 'PINGPONG' && !rallyPairs.length) return false;
        const when = audioCtx.currentTime + 0.25;
        if (kind === 'light' || kind === 'paired') {
          const mask = side === 'left' ? 1 : 2;
          const duties=lightDuties(mask,when,'note');
          if (!sendLightDuties(duties,when,holdMs)) return false;
          scheduleVisual(when + lights.calibrationMs / 1000, () => {
            setLed(side, duties[side==='left'?0:1]);
            setTimeout(() => {
              if (generation === visualGeneration) setLed(side, 0);
            }, holdMs);
          });
        }
        if (kind === 'paddle') {
          if (!rallyPairs.length) return false;
          playConnectedRally(rallyPairs[0], side, when, 1, playbackRallyMotion(0), true, true);
        } else if (kind !== 'light') {
          SOUND_ENGINES[soundMode]({channelId: side, when, strength: 1});
        }
        return true;
      },
      setCalibration: value => {
        if (operatingMode !== 'author') return false;
        stopPerformance();
        lights.calibrationMs = Math.max(-20, Math.min(100, Number(value) || 0));
        document.getElementById('lightOffset').value = lights.calibrationMs;
      },
      setVolumeCap: value => {
        if (operatingMode === 'visitor') return false;
        volumeCap = Math.max(0, Math.min(100, Number(value) || 0));
        applyOutputLevels();
      },
      snapshot: () => JSON.parse(JSON.stringify(currentSettingsSnapshot())),
      getState: () => ({
        operatingMode,
        autoConfig: {...autoConfig},
        autoStage,
        autoElapsed: audioCtx ? autoTimeAt(audioCtx.currentTime) : autoElapsed,
        lightOutputEnabled,
        lightLevels:{...lightLevels},
        running: isRunning,
        muted: isMuted,
        phase,
        soundMode,
        soundInterval,
        rallyComparison,
        performanceOffsetMs,
        calibrationActive,
        calibrationMs: lights.calibrationMs,
        volumeCap,
        audioState: audioCtx?.state || '未準備',
        sampleState: rallyLoadState,
        lightsReady: lights.ready,
        lightingTiming: lights.diagnostics(),
        levels: { ...outputLevels }
      })
    });

    window.addEventListener('pagehide', () => {
      gamepadAdapter.stop(); stopPerformance(); setMuted(true); void lights.disconnect();
    }, { once: true });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch(error => {
          console.warn('Offline cache could not be enabled.', error);
        });
      }, { once: true });
    }
