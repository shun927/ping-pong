// Before-declick METAL renderer only, extracted from the preserved 2026-10-18 baseline.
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

      if (echoAmount > 0) {
        const reflectionTimes = [1, 2.6, 5.2, 9, 14.5, 21.5];
        const reflectionLevels = [1, 0.7, 0.49, 0.34, 0.22, 0.13];
        reflectionTimes.forEach((timeScale, index) => {
          const delay = audioCtx.createDelay(0.35);
          const reflection = audioCtx.createGain();
          delay.delayTime.value = echoTime * timeScale;
          reflection.gain.value = echoAmount * reflectionLevels[index];
          panner.connect(delay);
          delay.connect(reflection);
          reflection.connect(destination);
        });
      }
    }

    function playMode(frequency, decay, gainAmount, side, when, echo = 0) {
      const osc = audioCtx.createOscillator();
      trackSynthSource(osc);
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, when);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(gainAmount, when + 0.001);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      osc.connect(gain);
      connectVoice(gain, side, 1, echo);
      osc.start(when);
      osc.stop(when + decay + 0.02);
    }

    function playClippedBeep(frequency, side, when, hold, amount, echoAmount = 0) {
      const osc = audioCtx.createOscillator();
      trackSynthSource(osc);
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
      connectVoice(gain, side, 1, echoAmount, 0.011);
      osc.start(when);
      osc.stop(when + hold + 0.025);
    }

    function playNoiseStrike(side, when, duration, centerFrequency, amount, echo = 0) {
      const source = audioCtx.createBufferSource();
      trackSynthSource(source);
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      source.buffer = noiseBuffer;
      filter.type = 'bandpass';
      filter.frequency.value = centerFrequency;
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(amount, when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      source.connect(filter);
      filter.connect(gain);
      connectVoice(gain, side, 1, echo);
      source.start(when);
      source.stop(when + duration + 0.01);
    }

    function trackSynthSource(source) {
      // Cancel future synthesized strikes with the same STOP path as recordings.
      activeRallySources.add(source);
      source.onended = () => { activeRallySources.delete(source); source.disconnect(); };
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


