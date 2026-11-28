(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PingSerialLights = api;
})(typeof window === 'undefined' ? null : window, function () {
  // Worker-driven timers keep the heartbeat on time in a hidden window (steady-timer.js).
  const every = (callback, ms) => (globalThis.PingSteadyTimer?.setInterval ?? setInterval)(callback, ms);
  const stopEvery = id => (globalThis.PingSteadyTimer?.clearInterval ?? clearInterval)(id);

  function outputTime(context, when, now) {
    const stamp = context.getOutputTimestamp?.();
    if (stamp?.contextTime > 0 && stamp.performanceTime > 0) {
      return stamp.performanceTime + (when - stamp.contextTime) * 1000;
    }
    return now + (when - context.currentTime +
      (context.baseLatency || 0) + (context.outputLatency || 0)) * 1000;
  }

  class SerialLights {
    constructor({ serial = globalThis.navigator?.serial, now = () => performance.now(),
      onStatus = () => {}, onFault = () => {} } = {}) {
      Object.assign(this, { serial, now, onStatus, onFault });
      this.pending = new Map();
      this.sequence = 0;
      this.ready = false;
      this.supportsPwm = false;
      this.offset = null;
      this.calibrationMs = 0;
      this.writes = Promise.resolve();
      this.events = [];
      this.generation = 0;
      this.bestRtt = null;
      this.lastRtt = null;
      this.minSendLead = null;
    }
    // port: an already granted SerialPort; without it the browser's port chooser opens.
    async connect({ port } = {}) {
      if (this.port) return;
      this.supportsPwm=false;
      if (!this.serial) throw new Error('Chrome / Edgeで開いてください');
      this.port = port || await this.serial.requestPort();
      this.lastPort = this.port;
      try {
        await this.port.open({ baudRate: 115200 });
        this.writer = this.port.writable.getWriter();
        this.reader = this.port.readable.getReader();
        this.readTask = this.read();
        await this.request('HELLO', 'PING-LIGHTS 1');
        let best = null;
        for (let i = 0; i < 5; i++) {
          const sample = await this.sync();
          if (!best || sample.rtt < best.rtt) best = sample;
        }
        if (best.rtt > 20) throw new Error('USBの応答が遅いため再接続してください');
        this.offset = best.offset;
        this.bestRtt = this.lastRtt = best.rtt;
        this.minSendLead = null;
        this.lastSync = this.now();
        await this.request('ARM', 'ARMED');
        this.ready = true;
        this.lastPong = this.now();
        this.timer = every(() => this.heartbeat(), 200);
        this.eventTimer = every(() => this.flush(), 10);
        this.syncTimer = every(() => {
          if (this.syncing) return;
          this.syncing = true;
          this.syncBest(3).then(sample => {
            this.lastRtt = sample.rtt;
            if (sample.rtt <= 20) {
              this.offset = sample.offset; this.lastSync = this.now();
              this.bestRtt = Math.min(this.bestRtt ?? sample.rtt,sample.rtt);
            }
          }).catch(error => this.fail(error)).finally(() => { this.syncing = false; });
        }, 2000);
        this.onStatus(`照明 ／ 接続済み ／ 通信の往復 ${best.rtt.toFixed(1)} ミリ秒`);
      } catch (error) { await this.disconnect(); throw error; }
    }
    // Reopens a port the user granted earlier (no chooser). The handshake rejects other devices.
    async reconnect() {
      if (this.port || this.closing || !this.serial?.getPorts) return false;
      const ports = await this.serial.getPorts();
      const ordered = ports.includes(this.lastPort) ? [this.lastPort, ...ports.filter(p => p !== this.lastPort)] : ports;
      for (const port of ordered) {
        try { await this.connect({ port }); return true; } catch (_) { /* try the next granted port */ }
      }
      return false;
    }
    write(line, { generation, target, beforeWrite } = {}) {
      const writer = this.writer;
      if (!writer) return Promise.reject(new Error('照明が未接続です'));
      const operation = this.writes.then(() => {
        // A STOP invalidates ATs that are still waiting in the browser write queue.
        if (generation !== undefined && generation !== this.generation) return false;
        if (writer !== this.writer || this.closing) throw new Error('照明の接続が変更されました');
        if (target !== undefined) {
          const lead = target - this.now();
          if (lead < 5) throw new Error('USB送信待ちで点灯予約が遅れました');
          this.minSendLead = Math.min(this.minSendLead ?? lead,lead);
        }
        beforeWrite?.();
        const value = typeof line === 'function' ? line() : line;
        return writer.write(new TextEncoder().encode(value + '\n'));
      });
      this.writes = operation.catch(() => {});
      return operation;
    }
    request(line, key, options) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending.delete(key); reject(new Error(`USB応答なし: ${key}`));
        }, 1000);
        this.pending.set(key, { resolve, reject, timer });
        this.write(line,options).catch(error => {
          clearTimeout(timer); this.pending.delete(key); reject(error);
        });
      });
    }
    async sync() {
      const id = ++this.sequence;
      let start;
      const reply = await this.request(`SYNC ${id}`, `TIME ${id}`, {beforeWrite:() => {start = this.now();}});
      const end = this.now();
      const deviceMs = Number(reply.split(' ')[2]) / 1000;
      if (!Number.isFinite(deviceMs) || deviceMs < 0) throw new Error('照明の時計応答が不正です');
      return { rtt: end - start, offset: deviceMs - (start + end) / 2 };
    }
    async syncBest(count) {
      let best = null;
      for (let i=0;i<count;i++) {
        const sample = await this.sync();
        if (!best || sample.rtt < best.rtt) best = sample;
      }
      return best;
    }
    diagnostics() {
      return {ready:this.ready,lastClockRttMs:this.lastRtt,bestClockRttMs:this.bestRtt,
        minUsbSendMarginMs:this.minSendLead,queuedEvents:this.events.length,supportsPwm:this.supportsPwm};
    }
    receive(line) {
      if(line==='CAPS PWM8'){this.supportsPwm=true;return;}
      if (line.startsWith('ERR')) { this.fail(new Error(line)); return; }
      if (/^PONG \d+$/.test(line)) this.lastPong = this.now();
      const key = line.startsWith('TIME ') ? line.split(' ').slice(0, 2).join(' ') : line;
      const pending = this.pending.get(key);
      if (pending) {
        clearTimeout(pending.timer); this.pending.delete(key); pending.resolve(line);
      }
    }
    async read() {
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        while (true) {
          const { value, done } = await this.reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let end;
          while ((end = buffer.indexOf('\n')) >= 0) {
            this.receive(buffer.slice(0, end).trim()); buffer = buffer.slice(end + 1);
          }
          if (buffer.length > 1024) throw new Error('USB応答が不正です');
        }
        if (!this.closing) this.fail(new Error('USB切断'));
      } catch (error) { if (!this.closing) this.fail(error); }
    }
    heartbeat() {
      if (!this.ready) return;
      if (this.now() - this.lastPong > 600) { this.fail(new Error('照明の応答が途切れました')); return; }
      if (this.now() - this.lastSync > 10000) { this.fail(new Error('照明の時計を同期できません')); return; }
      this.write(`PING ${++this.sequence}`).catch(error => this.fail(error));
    }
    scheduleLevels(left,right,context,when,hold=2000) {
      if(![left,right].every(value=>Number.isInteger(value)&&value>=0&&value<=255)){
        this.fail(new Error('光量が範囲外です'));return false;
      }
      const mask=(left?1:0)|(right?2:0);
      if(!this.supportsPwm){
        if([left,right].some(value=>value!==0&&value!==255)){
          this.fail(new Error('実機の光量調整には調光対応ファームウェアが必要です'));return false;
        }
        return this.schedule(mask,context,when,hold);
      }
      return this.schedule(mask,context,when,hold,[left,right]);
    }
    schedule(mask, context, when, hold = 2000, levels=null) {
      if (!this.ready) return false;
      const target = outputTime(context, when, this.now()) + this.calibrationMs;
      const lead = target - this.now();
      if (!Number.isInteger(mask) || mask < 0 || mask > 3 || !Number.isInteger(hold)||hold<1||hold>2000|| !Number.isFinite(lead) || lead < 5 || lead > 1000 || this.events.length >= 128) {
        this.fail(new Error('照明予約が時間範囲外です')); return false;
      }
      this.events.push({ target, mask, hold, levels });
      this.events.sort((a, b) => a.target - b.target);
      this.flush();
      return true;
    }
    flush() {
      if (!this.ready) return;
      while (this.events.length && this.events[0].target - this.now() <= 200) {
        const { target, mask, hold, levels } = this.events.shift();
        if (target - this.now() < 5) { this.fail(new Error('照明予約が遅れました')); return; }
        const id = ++this.sequence;
        this.write(() => levels?`LEVEL ${id} ${Math.round((target + this.offset) * 1000)} ${levels[0]} ${levels[1]} ${hold}`:`AT ${id} ${Math.round((target + this.offset) * 1000)} ${mask} ${hold}`,
          {generation:this.generation,target})
          .catch(error => this.fail(error));
      }
    }
    stop() { this.generation++; this.events = []; if (this.writer) this.write('STOP').catch(error => this.fail(error)); }
    fail(error) {
      if (this.closing || this.faulted) return;
      this.faulted = true;
      this.generation++;
      this.ready = false;
      stopEvery(this.timer); stopEvery(this.syncTimer);
      stopEvery(this.eventTimer); this.events = [];
      this.onStatus('照明 ／ 通信または点灯予約に問題があり、停止しました。再接続してください');
      this.onFault(error);
      void this.disconnect();
    }
    async disconnect() {
      if (this.closing) return;
      this.closing = true;
      this.generation++;
      this.ready = false;
      stopEvery(this.timer); stopEvery(this.syncTimer);
      stopEvery(this.eventTimer); this.events = [];
      // Cancel reads and abort a stalled USB write so cleanup cannot wait forever.
      await Promise.allSettled([this.reader?.cancel(), this.writer?.abort()]);
      await this.readTask;
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer); pending.reject(new Error('USB切断'));
      }
      this.pending.clear();
      this.reader?.releaseLock(); this.writer?.releaseLock();
      await this.port?.close().catch(() => {});
      this.port = this.reader = this.writer = null;
      this.offset = null; this.writes = Promise.resolve();
      this.syncing = false;
      this.closing = false; this.faulted = false;
    }
  }
  return { SerialLights, outputTime };
});
