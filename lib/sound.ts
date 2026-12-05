// ghostkeys-style synthesized keypress sounds. Opt-in, tiny, no assets:
// every key is an oscillator + a filtered noise burst. Volume is kept low.

export type KeySoundKind = "key" | "enter" | "error" | "toggle";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  enabled = false;

  setEnabled(on: boolean) {
    this.enabled = on;
    if (on) this.ensure();
    if (this.master) this.master.gain.value = on ? 0.16 : 0;
  }

  private ensure(): boolean {
    if (typeof window === "undefined") return false;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.16 : 0;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return true;
  }

  /** short filtered noise burst = the mechanical "thock" */
  private noiseBurst(dur: number, freq: number, gain: number, type: BiquadFilterType = "bandpass") {
    if (!this.ctx || !this.master) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = freq;
    filt.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filt).connect(g).connect(this.master);
    src.start();
  }

  /** tiny square blip for feedback */
  private blip(freq: number, dur: number, gain: number, type: OscillatorType = "square") {
    if (!this.ctx || !this.master) return;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    o.connect(g).connect(this.master);
    o.start();
    o.stop(this.ctx.currentTime + dur);
  }

  play(kind: KeySoundKind) {
    if (!this.enabled) return;
    if (!this.ensure()) return;
    switch (kind) {
      case "key":
        // randomized pitch so it feels mechanical, not metronomic
        this.noiseBurst(0.018, 2400 + Math.random() * 1400, 0.5 + Math.random() * 0.25);
        this.blip(140 + Math.random() * 40, 0.03, 0.05, "triangle");
        break;
      case "enter":
        this.noiseBurst(0.03, 1400, 0.7);
        this.blip(90, 0.07, 0.10, "triangle");
        break;
      case "error":
        this.blip(110, 0.16, 0.12, "sawtooth");
        this.blip(104, 0.16, 0.10, "square");
        break;
      case "toggle":
        this.blip(660, 0.05, 0.07, "square");
        break;
    }
  }
}

export const sound = new SoundEngine();
