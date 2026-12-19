/**
 * AudioEngine — wraps Tone.js for procedural space ambient music.
 * Must call start() from a user-gesture handler before audio plays.
 *
 * Supports both singleton usage (AudioEngine.getInstance()) and direct
 * constructor instantiation — both work identically.
 */
import type * as ToneTypes from 'tone'
export class AudioEngine {
  private static _instance?: AudioEngine
  started = false
  private _Tone: typeof ToneTypes | null = null
  reverb: ToneTypes.Reverb | null = null
  delay: ToneTypes.FeedbackDelay | null = null
  limiter: ToneTypes.Limiter | null = null
  master: ToneTypes.Volume | null = null
  constructor() {
    this.started   = false
    this._Tone     = null
    this.reverb    = null
    this.delay     = null
    this.limiter   = null
    this.master    = null
  }

  // ── Singleton ──────────────────────────────────────────────────────────────

  static getInstance() {
    if (!AudioEngine._instance) {
      AudioEngine._instance = new AudioEngine()
    }
    return AudioEngine._instance
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  async start() {
    if (this.started) return

    try {
      const Tone = await import('tone')
      this._Tone = Tone

      await Tone.start()
      // latencyHint is a performance hint only; in some Tone.js / browser
      // combinations it's a getter-only property, so failing to set it must
      // not abort start().
      try { Reflect.set(Tone.getContext(), 'latencyHint', 'playback') } catch (_) {}

      // Master chain: pad → delay → reverb → limiter → out
      this.limiter = new Tone.Limiter(-3).toDestination()
      this.reverb  = new Tone.Reverb({ decay: 10.0, wet: 0.55 }).connect(this.limiter)
      this.delay   = new Tone.FeedbackDelay({ delayTime: '8n', feedback: 0.35, wet: 0.25 }).connect(this.reverb)

      // Master volume — synths and pads connect here
      this.master = new Tone.Volume(-6).connect(this.delay)

      this.started = true
      console.info('[audio] Tone.js started')
    } catch (e) {
      await this.stop()
      throw e
    }
  }

  // ── Accessors ──────────────────────────────────────────────────────────────

  /** Tone.js module reference — may be null before start() */
  get Tone() { return this._Tone }

  /** Output node for connecting synths (alias kept for SynthPads compatibility) */
  get output() { return this.master ?? null }

  /** Master gain/volume node */
  get masterGain() { return this.master ?? null }

  /**
   * Raw Web Audio AudioContext from Tone.js.
   * Available after start() resolves.
   * Required by AudioAssetLoader and ArtlabAudio.
   * @returns {AudioContext|null}
   */
  get audioContext() {
    if (!this._Tone) return null
    try {
      return this._Tone.getContext().rawContext
    } catch (_) {
      return null
    }
  }

  // ── Teardown ───────────────────────────────────────────────────────────────

  // Tone owns the page-wide context. Closing or replacing it invalidates
  // the Transport and Destination that other examples already imported.
  async stop() {
    try { this.master?.dispose()  } catch (_) {}
    try { this.delay?.dispose()   } catch (_) {}
    try { this.reverb?.dispose()  } catch (_) {}
    try { this.limiter?.dispose() } catch (_) {}

    this.master  = null
    this.delay   = null
    this.reverb  = null
    this.limiter = null

    this.started = false
    this._Tone = null
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /**
   * Create a Web Audio BufferSource connected to master.
   * Useful for one-shot audio playback outside of Tone.js.
   *
   * @param {AudioBuffer} buffer
   * @returns {AudioBufferSourceNode|null}  null if not yet started
   */
  createSource(buffer: AudioBuffer) {
    const ctx = this.audioContext
    if (!ctx) return null

    const source = ctx.createBufferSource()
    source.buffer = buffer

    // Connect into the Tone.js destination so master chain applies
    const dest = this._Tone?.getDestination()?.input ?? ctx.destination
    if (this._Tone) this._Tone.connect(source, dest)
    else source.connect(ctx.destination)

    return source
  }
}
