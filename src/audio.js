// Timber Billionaire — Pure Web Audio Synthesizer (Zero External Files)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.sellChain = 0;
    this.lastSellTime = 0;
  }

  setMuted(m) {
    this.muted = Boolean(m);
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx && typeof window !== "undefined") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  _tone(freq, dur, type = "triangle", gainVal = 0.12, delay = 0, freqEnd = null) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playChop() {
    this.unlock();
    const pitch = 135 + Math.random() * 35;
    this._tone(pitch, 0.08, "triangle", 0.16, 0, pitch * 0.55);
    this._tone(pitch * 2.2, 0.045, "square", 0.05, 0, pitch * 0.9);
  }

  playTreeFall(golden = false) {
    this.unlock();
    this._tone(160, 0.22, "sawtooth", 0.09, 0, 58);
    this._tone(92, 0.16, "triangle", 0.14, 0.18, 42);
    if (golden) {
      this._tone(880, 0.14, "sine", 0.11, 0.05);
      this._tone(1174, 0.18, "sine", 0.11, 0.13);
    }
  }

  playPickup(golden = false) {
    this.unlock();
    const base = golden ? 740 : 480 + Math.random() * 80;
    this._tone(base, 0.08, "sine", 0.08, 0, base * 1.45);
  }

  playSell(count = 1) {
    this.unlock();
    const now = performance.now();
    if (now - this.lastSellTime > 1200) this.sellChain = 0;
    this.lastSellTime = now;
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const chimes = Math.min(5, Math.max(1, Math.ceil(count / 2)));
    for (let i = 0; i < chimes; i++) {
      const f = notes[(this.sellChain + i) % notes.length];
      this._tone(f, 0.16, "sine", 0.11, i * 0.055);
      this._tone(f * 2, 0.10, "triangle", 0.04, i * 0.055);
    }
    this.sellChain = (this.sellChain + 1) % notes.length;
  }

  playBuy() {
    this.unlock();
    this._tone(523.25, 0.10, "triangle", 0.12, 0);
    this._tone(659.25, 0.11, "triangle", 0.12, 0.06);
    this._tone(783.99, 0.18, "sine", 0.13, 0.12);
  }

  playUnlock() {
    this.unlock();
    const chord = [392, 493.88, 587.33, 783.99];
    chord.forEach((f, idx) => {
      this._tone(f, 0.24, "triangle", 0.12, idx * 0.07);
    });
  }

  playBillionFanfare() {
    this.unlock();
    const melody = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5, 1567.98];
    melody.forEach((f, idx) => {
      this._tone(f, 0.28, "triangle", 0.14, idx * 0.095);
      this._tone(f * 0.5, 0.26, "sine", 0.08, idx * 0.095);
    });
  }
}
