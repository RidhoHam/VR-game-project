export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.loops = new Map();
    this.ambientStarted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer(2.0);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.ambientStarted && this.ctx) {
      this._startAmbient();
      this.ambientStarted = true;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  _createNoiseBuffer(seconds) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.96 * b0 + 0.04 * white;
      ch[i] = white * 0.65 + b0 * 1.4;
    }
    return buf;
  }

  _startAmbient() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    const g = this.ctx.createGain();
    g.gain.value = 0.032;

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
  }

  setLoop(name, active, intensity = 0.5) {
    if (!this.ctx) return;
    if (!active) {
      const l = this.loops.get(name);
      if (l) {
        const now = this.ctx.currentTime;
        l.gain.gain.setTargetAtTime(0.0001, now, 0.04);
        setTimeout(() => {
          try {
            l.nodes.forEach((n) => n.stop && n.stop());
            l.gain.disconnect();
          } catch (_) {}
        }, 140);
        this.loops.delete(name);
      }
      return;
    }

    let l = this.loops.get(name);
    const now = this.ctx.currentTime;
    if (!l) {
      l = this._createLoop(name);
      if (!l) return;
      this.loops.set(name, l);
    }
    if (l.modulate) l.modulate(intensity, now);
  }

  _createLoop(name) {
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.connect(this.master);
    const nodes = [];

    if (name === 'grind') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 112;
      const oscGain = this.ctx.createGain();
      oscGain.gain.value = 0.22;
      osc.connect(oscGain);
      oscGain.connect(g);

      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      nSrc.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1350;
      bp.Q.value = 1.2;
      nSrc.connect(bp);
      bp.connect(g);

      osc.start(now);
      nSrc.start(now);
      nodes.push(osc, nSrc);
      g.gain.setTargetAtTime(0.24, now, 0.04);
      return {
        gain: g,
        nodes,
        modulate: (v, t) => {
          osc.frequency.setTargetAtTime(106 + v * 18, t, 0.05);
          bp.frequency.setTargetAtTime(1100 + v * 650, t, 0.05);
        },
      };
    }

    if (name === 'brew') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 54;
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 108;
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      nSrc.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;

      const og = this.ctx.createGain();
      og.gain.value = 0.26;
      osc.connect(og);
      osc2.connect(og);
      og.connect(g);
      nSrc.connect(lp);
      lp.connect(g);

      osc.start(now);
      osc2.start(now);
      nSrc.start(now);
      nodes.push(osc, osc2, nSrc);
      g.gain.setTargetAtTime(0.18, now, 0.06);
      return {
        gain: g,
        nodes,
        modulate: (v, t) => {
          lp.frequency.setTargetAtTime(340 + v * 520, t, 0.08);
          g.gain.setTargetAtTime(0.14 + v * 0.08, t, 0.06);
        },
      };
    }

    if (name === 'steam') {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      nSrc.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 4200;
      bp.Q.value = 0.7;
      nSrc.connect(bp);
      bp.connect(g);
      nSrc.start(now);
      nodes.push(nSrc);
      g.gain.setTargetAtTime(0.24, now, 0.05);
      return {
        gain: g,
        nodes,
        modulate: (tempNorm, t) => {
          // Pitch lowers from crisp screaming air to deeper creamy vortex as milk heats
          bp.frequency.setTargetAtTime(4800 - tempNorm * 2900, t, 0.08);
          g.gain.setTargetAtTime(0.24 - tempNorm * 0.06, t, 0.08);
        },
      };
    }

    if (name === 'frother') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 235;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 920;
      osc.connect(lp);
      lp.connect(g);
      osc.start(now);
      nodes.push(osc);
      g.gain.setTargetAtTime(0.11, now, 0.04);
      return {
        gain: g,
        nodes,
        modulate: (v, t) => {
          osc.frequency.setTargetAtTime(220 + v * 45, t, 0.05);
        },
      };
    }

    if (name === 'pour' || name === 'rinser') {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      nSrc.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = name === 'rinser' ? 2800 : 1200;
      bp.Q.value = name === 'rinser' ? 0.9 : 1.6;
      nSrc.connect(bp);
      bp.connect(g);
      nSrc.start(now);
      nodes.push(nSrc);
      g.gain.setTargetAtTime(name === 'rinser' ? 0.25 : 0.16, now, 0.04);
      return {
        gain: g,
        nodes,
        modulate: (v, t) => {
          const base = name === 'rinser' ? 2400 : 950;
          bp.frequency.setTargetAtTime(base + v * 900, t, 0.06);
        },
      };
    }

    return null;
  }

  playTone(freq, dur = 0.08, type = 'sine', vol = 0.15, endFreq = null) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playGrab() {
    this.playTone(320, 0.05, 'triangle', 0.11, 520);
  }

  playPlace(material = 'ceramic') {
    if (material === 'glass') {
      this.playTone(1240, 0.09, 'sine', 0.12, 920);
      this.playTone(2320, 0.06, 'sine', 0.07);
    } else if (material === 'metal') {
      this.playTone(540, 0.07, 'triangle', 0.14, 340);
    } else {
      this.playTone(420, 0.06, 'sine', 0.12, 260);
    }
  }

  playIceClink() {
    if (!this.ctx || this.muted) return;
    const jitter = 0.94 + Math.random() * 0.14;
    this.playTone(2460 * jitter, 0.08, 'sine', 0.12);
    this.playTone(3890 * jitter, 0.065, 'sine', 0.09);
    this.playTone(5340 * jitter, 0.05, 'sine', 0.06);
  }

  playFizz() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.7);
  }

  playKnock() {
    this.playTone(115, 0.14, 'sine', 0.36, 42);
    this.playTone(190, 0.08, 'triangle', 0.16, 68);
  }

  playTamp() {
    this.playTone(145, 0.1, 'sine', 0.22, 65);
  }

  playDrawer(open = true) {
    this.playTone(open ? 180 : 240, 0.11, 'triangle', 0.1, open ? 280 : 140);
  }

  playTrashDispose() {
    if (!this.ctx || this.muted) return;
    // Brief stainless pedal-lid clack + soft disposal whoosh
    this.playTone(150, 0.12, 'triangle', 0.22, 68);
    setTimeout(() => this.playTone(230, 0.08, 'sine', 0.14, 120), 95);
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.18);
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.22);
  }

  playServiceBell() {
    if (!this.ctx || this.muted) return;
    const partials = [
      [1174.66, 0.24, 2.2],
      [2349.32, 0.12, 1.8],
      [3520.0, 0.08, 1.3],
      [4698.64, 0.04, 0.9],
    ];
    for (const [f, v, d] of partials) {
      this.playTone(f, d, 'sine', v);
    }
  }

  playSuccess() {
    this.playTone(587.33, 0.14, 'triangle', 0.12);
    setTimeout(() => this.playTone(880.0, 0.24, 'triangle', 0.13), 85);
  }
}
