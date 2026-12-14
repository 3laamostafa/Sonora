/**
 * Sonora audio engine.
 *
 * Every soundscape is synthesized live with the Web Audio API —
 * filtered noise, slow LFOs and small scheduled events (rain patter,
 * fire crackle, distant birds, crickets). There are no recordings
 * and no audio files. Each voice gets its own gain node into a
 * master gain + gentle compressor, so layers mix cleanly and fade
 * smoothly in and out.
 */

export type SoundId = 'rain' | 'ocean' | 'fireplace' | 'wind' | 'forest' | 'night' | 'thunder' | 'gulls' | 'birds' | 'stream' | 'crickets' | 'owl' | 'waterfall'
export type PresetId = 'focus' | 'relax' | 'sleep'

export const BASE_SOUND_IDS: SoundId[] = ['rain', 'ocean', 'fireplace', 'wind', 'forest', 'night']
export const EXTRA_SOUND_IDS: SoundId[] = ['thunder', 'gulls', 'birds', 'stream', 'crickets', 'owl', 'waterfall']
export const SOUND_IDS: SoundId[] = [...BASE_SOUND_IDS, ...EXTRA_SOUND_IDS]

/** Preset mixes: volume 0–1 per layer (0 = layer off). */
const NO_EXTRAS = { thunder: 0, gulls: 0, birds: 0, stream: 0, crickets: 0, owl: 0, waterfall: 0 }
export const PRESETS: Record<PresetId, Record<SoundId, number>> = {
  focus:     { rain: 0.55, ocean: 0,    fireplace: 0.18, wind: 0.12, forest: 0.28, night: 0 , ...NO_EXTRAS },
  relax:     { rain: 0.22, ocean: 0.6,  fireplace: 0.38, wind: 0.1,  forest: 0,    night: 0 , ...NO_EXTRAS },
  sleep:     { rain: 0.28, ocean: 0.26, fireplace: 0,    wind: 0,    forest: 0,    night: 0.58 , ...NO_EXTRAS },
}

export const DEFAULT_VOLUMES: Record<SoundId, number> = {
  rain: 0.55, ocean: 0.55, fireplace: 0.5, wind: 0.45, forest: 0.45, night: 0.5,
  thunder: 0.4, gulls: 0.35, birds: 0.35, stream: 0.45, crickets: 0.4, owl: 0.35, waterfall: 0.5,
}

/** Pure helper (unit-testable): volumes a preset produces. */
export function presetVolumes(preset: PresetId): Record<SoundId, number> {
  return { ...PRESETS[preset] }
}

type NoiseKind = 'white' | 'pink' | 'brown'

interface Voice {
  gain: GainNode
  nodes: AudioNode[]
  sources: AudioBufferSourceNode[]
  timers: number[]
  stopped: boolean
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
/** Perceptual curve so slider travel feels even. */
const curve = (v: number) => clamp01(v) ** 1.6

class SonoraEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private buffers = new Map<NoiseKind, AudioBuffer>()
  private voices = new Map<SoundId, Voice>()
  private masterVolume = 0.8

  /** Create/resume the context. Must be called from a user gesture. */
  ensure(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AC()
      const comp = this.ctx.createDynamicsCompressor()
      comp.threshold.value = -18
      comp.knee.value = 24
      comp.ratio.value = 4
      comp.attack.value = 0.08
      comp.release.value = 0.4
      comp.connect(this.ctx.destination)
      this.master = this.ctx.createGain()
      this.master.gain.value = curve(this.masterVolume)
      this.master.connect(comp)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  isPlaying(id: SoundId): boolean {
    const v = this.voices.get(id)
    return !!v && !v.stopped
  }

  setMaster(volume: number, fadeSeconds = 0.25) {
    this.masterVolume = clamp01(volume)
    if (!this.ctx || !this.master) return
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setValueAtTime(this.master.gain.value, t)
    this.master.gain.linearRampToValueAtTime(curve(this.masterVolume), t + fadeSeconds)
  }

  /** Fade the whole mix to silence over `seconds` (sleep timer). */
  fadeMasterToSilence(seconds: number) {
    if (!this.ctx || !this.master) return
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setValueAtTime(this.master.gain.value, t)
    this.master.gain.linearRampToValueAtTime(0.0001, t + seconds)
  }

  /** Restore master gain after a sleep fade (instant, while silent). */
  restoreMaster() {
    if (!this.ctx || !this.master) return
    this.master.gain.cancelScheduledValues(this.ctx.currentTime)
    this.master.gain.setValueAtTime(curve(this.masterVolume), this.ctx.currentTime)
  }

  start(id: SoundId, volume: number) {
    const ctx = this.ensure()
    const existing = this.voices.get(id)
    if (existing && !existing.stopped) {
      this.setVolume(id, volume)
      return
    }
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(this.master!)
    const voice: Voice = { gain, nodes: [gain], sources: [], timers: [], stopped: false }
    this.voices.set(id, voice)
    BUILDERS[id](this, voice)
    const t = ctx.currentTime
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(curve(volume), t + 1.6)
  }

  setVolume(id: SoundId, volume: number) {
    const voice = this.voices.get(id)
    if (!voice || voice.stopped || !this.ctx) return
    const t = this.ctx.currentTime
    voice.gain.gain.cancelScheduledValues(t)
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, t)
    voice.gain.gain.linearRampToValueAtTime(curve(volume), t + 0.35)
  }

  stop(id: SoundId, fadeSeconds = 1.1) {
    const voice = this.voices.get(id)
    if (!voice || voice.stopped || !this.ctx) return
    voice.stopped = true
    const t = this.ctx.currentTime
    voice.gain.gain.cancelScheduledValues(t)
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, t)
    voice.gain.gain.linearRampToValueAtTime(0, t + fadeSeconds)
    voice.timers.forEach((timer) => window.clearTimeout(timer))
    window.setTimeout(() => {
      voice.sources.forEach((s) => { try { s.stop() } catch { /* already stopped */ } })
      voice.nodes.forEach((n) => { try { n.disconnect() } catch { /* noop */ } })
      if (this.voices.get(id) === voice) this.voices.delete(id)
    }, fadeSeconds * 1000 + 120)
  }

  stopAll(fadeSeconds = 1.1) {
    SOUND_IDS.forEach((id) => this.stop(id, fadeSeconds))
  }


  /* ---------- building blocks (used by the voice builders) ---------- */

  private noiseBuffer(kind: NoiseKind): AudioBuffer {
    const cached = this.buffers.get(kind)
    if (cached) return cached
    const ctx = this.ctx!
    const seconds = 4
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    if (kind === 'white') {
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    } else if (kind === 'pink') {
      // Paul Kellet's pink-noise approximation.
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1
        b0 = 0.99886 * b0 + w * 0.0555179
        b1 = 0.99332 * b1 + w * 0.0750759
        b2 = 0.969 * b2 + w * 0.153852
        b3 = 0.8665 * b3 + w * 0.3104856
        b4 = 0.55 * b4 + w * 0.5329522
        b5 = -0.7616 * b5 - w * 0.016898
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
        b6 = w * 0.115926
      }
    } else {
      // Brown noise: leaky integration of white noise.
      let last = 0
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1
        last = (last + 0.02 * w) / 1.02
        data[i] = last * 3.5
      }
    }
    this.buffers.set(kind, buffer)
    return buffer
  }

  /** Looping noise source (random offset so layers never phase-lock). */
  noise(voice: Voice, kind: NoiseKind): AudioBufferSourceNode {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(kind)
    src.loop = true
    voice.sources.push(src)
    voice.nodes.push(src)
    src.start(0, Math.random() * 3.5)
    return src
  }

  filter(voice: Voice, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const f = this.ctx!.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    voice.nodes.push(f)
    return f
  }

  gainNode(voice: Voice, value: number): GainNode {
    const g = this.ctx!.createGain()
    g.gain.value = value
    voice.nodes.push(g)
    return g
  }

  /** Slow LFO wired into an AudioParam around its current value. */
  lfo(voice: Voice, freq: number, depth: number, param: AudioParam, phase = 0) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    const g = ctx.createGain()
    g.gain.value = depth
    osc.connect(g).connect(param)
    voice.nodes.push(osc, g)
    // Negative start offset approximation: start now, phase via detune is
    // unreliable — instead delay start for phase-shifted swells.
    osc.start(ctx.currentTime + phase)
    // Keep it in sources-like cleanup via nodes disconnect + stop timer.
    voice.timers.push(window.setTimeout(() => { try { osc.stop() } catch { /* noop */ } }, 1000 * 60 * 60))
    return osc
  }

  /**
   * Breathing dynamics: two incommensurate slow LFOs on one gain, so the
   * swell never repeats on a predictable cycle — each layer lives at its
   * own period and depth (ocean waves, rain gusts, wind, night air…).
   */
  breathe(voice: Voice, param: AudioParam, depth: number, periodSeconds: number) {
    const f = 1 / periodSeconds
    this.lfo(voice, f, depth * 0.72, param, Math.random() * periodSeconds * 0.5)
    this.lfo(voice, f * 0.37, depth * 0.45, param, Math.random() * periodSeconds)
  }

  /** Recurring random event while the voice lives (patter, crackle…). */
  every(voice: Voice, minMs: number, maxMs: number, fn: () => void) {
    const tick = () => {
      if (voice.stopped) return
      fn()
      voice.timers.push(window.setTimeout(tick, minMs + Math.random() * (maxMs - minMs)))
    }
    voice.timers.push(window.setTimeout(tick, minMs + Math.random() * (maxMs - minMs)))
  }

  /** One short filtered-noise burst (a droplet, a crackle pop). */
  burst(voice: Voice, opts: { kind?: NoiseKind; type: BiquadFilterType; freq: number; q?: number; gain: number; decay: number }) {
    if (voice.stopped || !this.ctx) return
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(opts.kind ?? 'white')
    const f = ctx.createBiquadFilter()
    f.type = opts.type
    f.frequency.value = opts.freq
    f.Q.value = opts.q ?? 1
    const g = ctx.createGain()
    const t = ctx.currentTime
    g.gain.setValueAtTime(opts.gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.decay)
    src.connect(f).connect(g).connect(voice.gain)
    src.start(t, Math.random() * 3)
    src.stop(t + opts.decay + 0.05)
  }

  /** One soft oscillator tone with a pitch glide (bird, cricket). */
  tone(voice: Voice, opts: { from: number; to: number; gain: number; duration: number; delay?: number; type?: OscillatorType }) {
    if (voice.stopped || !this.ctx) return
    const ctx = this.ctx
    const osc = ctx.createOscillator()
    osc.type = opts.type ?? 'sine'
    const t = ctx.currentTime + (opts.delay ?? 0)
    osc.frequency.setValueAtTime(opts.from, t)
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.to), t + opts.duration)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(opts.gain, t + opts.duration * 0.3)
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration)
    osc.connect(g).connect(voice.gain)
    osc.start(t)
    osc.stop(t + opts.duration + 0.05)
  }
}

/* ------------------------- voice recipes ------------------------- */

type Builder = (e: SonoraEngine, v: Voice) => void

const BUILDERS: Record<SoundId, Builder> = {
  rain(e, v) {
    // Body: pink noise through a low-pass, like rain on a roof.
    const body = e.gainNode(v, 0.85)
    e.noise(v, 'pink').connect(e.filter(v, 'lowpass', 1350)).connect(body).connect(v.gain)
    e.breathe(v, body.gain, 0.2, 23) // rain gusts, ~23s weather
    // Hiss: a whisper of highpassed white noise.
    const hiss = e.gainNode(v, 0.05)
    e.noise(v, 'white').connect(e.filter(v, 'highpass', 3800)).connect(hiss).connect(v.gain)
    // Patter: individual droplets on glass.
    e.every(v, 70, 240, () =>
      e.burst(v, { type: 'bandpass', freq: 1700 + Math.random() * 2600, q: 6, gain: 0.012 + Math.random() * 0.03, decay: 0.05 + Math.random() * 0.06 }),
    )
    // Far-off thunder now and then — felt more than heard.
    e.every(v, 26000, 65000, () =>
      e.burst(v, { kind: 'brown', type: 'lowpass', freq: 95, gain: 0.16, decay: 3.6 }),
    )
  },

  ocean(e, v) {
    // Swell: brown noise, gain + filter breathing on a ~14s cycle.
    const swell = e.gainNode(v, 0.62)
    const lp = e.filter(v, 'lowpass', 520)
    e.noise(v, 'brown').connect(lp).connect(swell).connect(v.gain)
    e.breathe(v, swell.gain, 0.4, 14) // wave-like swell
    e.lfo(v, 0.07, 230, lp.frequency)
    // Foam: pink noise arriving slightly after the swell.
    const foam = e.gainNode(v, 0.1)
    e.noise(v, 'pink').connect(e.filter(v, 'lowpass', 950)).connect(foam).connect(v.gain)
    e.lfo(v, 0.07, 0.085, foam.gain, 2.2)
  },

  fireplace(e, v) {
    // Low rumble of the fire bed.
    const bed = e.gainNode(v, 0.9)
    e.noise(v, 'brown').connect(e.filter(v, 'lowpass', 300)).connect(bed).connect(v.gain)
    e.breathe(v, bed.gain, 0.2, 9) // fire flares and settles
    // Soft mid hiss of burning wood.
    const hiss = e.gainNode(v, 0.045)
    e.noise(v, 'pink').connect(e.filter(v, 'bandpass', 650, 0.6)).connect(hiss).connect(v.gain)
    // Crackles: frequent small pops, occasional bigger snap.
    e.every(v, 50, 420, () =>
      e.burst(v, { type: 'highpass', freq: 900 + Math.random() * 1600, gain: 0.015 + Math.random() * 0.07, decay: 0.02 + Math.random() * 0.05 }),
    )
    e.every(v, 1400, 5200, () =>
      e.burst(v, { type: 'bandpass', freq: 500 + Math.random() * 700, q: 2, gain: 0.12 + Math.random() * 0.12, decay: 0.09 }),
    )
  },

  wind(e, v) {
    // Main body sweeping through a band-pass.
    const body = e.gainNode(v, 0.5)
    const bp = e.filter(v, 'bandpass', 460, 0.65)
    e.noise(v, 'pink').connect(bp).connect(body).connect(v.gain)
    e.lfo(v, 0.045, 250, bp.frequency)
    e.breathe(v, body.gain, 0.3, 17) // wind gusts
    // A thinner, higher whistle far behind it.
    const thin = e.gainNode(v, 0.05)
    const bp2 = e.filter(v, 'bandpass', 1150, 2.2)
    e.noise(v, 'pink').connect(bp2).connect(thin).connect(v.gain)
    e.lfo(v, 0.06, 420, bp2.frequency, 3)
    e.lfo(v, 0.09, 0.035, thin.gain, 1.5)
  },

  forest(e, v) {
    // Airy green hush.
    const air = e.gainNode(v, 0.34)
    e.noise(v, 'pink').connect(e.filter(v, 'lowpass', 850)).connect(air).connect(v.gain)
    e.breathe(v, air.gain, 0.13, 19)
    // Leaves rustling high up.
    const leaves = e.gainNode(v, 0.035)
    e.noise(v, 'white').connect(e.filter(v, 'bandpass', 3300, 0.8)).connect(leaves).connect(v.gain)
    e.lfo(v, 0.04, 0.026, leaves.gain, 2)
    // A distant bird, now and then — kept very soft.
    e.every(v, 4500, 12000, () => {
      const base = 2300 + Math.random() * 900
      const chirps = 2 + Math.floor(Math.random() * 2)
      for (let i = 0; i < chirps; i++) {
        e.tone(v, { from: base, to: base * 1.28, gain: 0.016, duration: 0.16, delay: i * 0.24 })
        e.tone(v, { from: base * 1.28, to: base * 1.05, gain: 0.013, duration: 0.14, delay: i * 0.24 + 0.15 })
      }
    })
  },

  night(e, v) {
    // Deep, quiet air — for the hours when silence itself feels loud.
    const air = e.gainNode(v, 0.75)
    e.noise(v, 'brown').connect(e.filter(v, 'lowpass', 230)).connect(air).connect(v.gain)
    e.breathe(v, air.gain, 0.18, 31) // night air, slowest
    const hush = e.gainNode(v, 0.02)
    e.noise(v, 'pink').connect(e.filter(v, 'lowpass', 600)).connect(hush).connect(v.gain)
    // Crickets: short, soft pulse trains, far away.
    e.every(v, 1600, 3400, () => {
      const freq = 4100 + Math.random() * 500
      const pulses = 3 + Math.floor(Math.random() * 3)
      for (let i = 0; i < pulses; i++) {
        e.tone(v, { from: freq, to: freq, gain: 0.0075, duration: 0.055, delay: i * 0.09 })
      }
    })
  },
  thunder(e, v) {
    // Distant rolling thunder: brown-noise swells with a slow decay.
    const bed = e.gainNode(v, 0.16)
    e.noise(v, 'brown').connect(e.filter(v, 'lowpass', 140)).connect(bed).connect(v.gain)
    e.breathe(v, bed.gain, 0.09, 41)
    e.every(v, 9000, 22000, () => {
      e.burst(v, { kind: 'brown', type: 'lowpass', freq: 110, gain: 0.55, decay: 3.2 })
      e.burst(v, { kind: 'brown', type: 'lowpass', freq: 70, gain: 0.4, decay: 4.5 })
    })
  },
  gulls(e, v) {
    const air = e.gainNode(v, 0.1)
    e.noise(v, 'pink').connect(e.filter(v, 'lowpass', 700)).connect(air).connect(v.gain)
    e.breathe(v, air.gain, 0.05, 15)
    e.every(v, 5000, 13000, () => {
      const base = 1150 + Math.random() * 350
      const calls = 1 + Math.floor(Math.random() * 3)
      for (let i = 0; i < calls; i++)
        e.tone(v, { from: base, to: base * 0.72, gain: 0.02, duration: 0.42, delay: i * 0.55, type: 'triangle' })
    })
  },
  birds(e, v) {
    const air = e.gainNode(v, 0.12)
    e.noise(v, 'pink').connect(e.filter(v, 'lowpass', 900)).connect(air).connect(v.gain)
    e.breathe(v, air.gain, 0.05, 13)
    e.every(v, 2200, 6500, () => {
      const base = 2600 + Math.random() * 1200
      const chirps = 2 + Math.floor(Math.random() * 4)
      for (let i = 0; i < chirps; i++)
        e.tone(v, { from: base, to: base * (1.15 + Math.random() * 0.25), gain: 0.02, duration: 0.13, delay: i * 0.2 })
    })
  },
  stream(e, v) {
    const body = e.gainNode(v, 0.4)
    const bp = e.filter(v, 'bandpass', 900, 0.5)
    e.noise(v, 'pink').connect(bp).connect(body).connect(v.gain)
    e.lfo(v, 0.35, 260, bp.frequency)
    e.breathe(v, body.gain, 0.12, 7) // stream babble
    e.every(v, 180, 700, () =>
      e.burst(v, { type: 'bandpass', freq: 1400 + Math.random() * 1800, q: 5, gain: 0.015 + Math.random() * 0.025, decay: 0.09 }))
  },
  crickets(e, v) {
    const air = e.gainNode(v, 0.08)
    e.noise(v, 'brown').connect(e.filter(v, 'lowpass', 200)).connect(air).connect(v.gain)
    e.every(v, 900, 2200, () => {
      const freq = 4300 + Math.random() * 600
      const pulses = 4 + Math.floor(Math.random() * 4)
      for (let i = 0; i < pulses; i++)
        e.tone(v, { from: freq, to: freq, gain: 0.011, duration: 0.05, delay: i * 0.085 })
    })
  },
  owl(e, v) {
    const air = e.gainNode(v, 0.1)
    e.noise(v, 'brown').connect(e.filter(v, 'lowpass', 180)).connect(air).connect(v.gain)
    e.every(v, 11000, 26000, () => {
      e.tone(v, { from: 340, to: 300, gain: 0.035, duration: 0.5, type: 'sine' })
      e.tone(v, { from: 330, to: 285, gain: 0.04, duration: 0.7, delay: 0.75, type: 'sine' })
    })
  },
  waterfall(e, v) {
    const body = e.gainNode(v, 0.55)
    e.noise(v, 'pink').connect(e.filter(v, 'lowpass', 1100)).connect(body).connect(v.gain)
    e.breathe(v, body.gain, 0.13, 12)
    const spray = e.gainNode(v, 0.07)
    e.noise(v, 'white').connect(e.filter(v, 'highpass', 3200)).connect(spray).connect(v.gain)
    e.lfo(v, 0.13, 0.03, spray.gain, 1.2)
  },
}

export const engine = new SonoraEngine()