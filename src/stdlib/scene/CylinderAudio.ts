interface Cylinder {
  n: number
  fire: number
  side: number
}

// A short pressure transient, a falling chamber resonance and a little high
// frequency crackle. Generate once per cylinder, keeping pitch independent of RPM.
function pressurePulse(context: AudioContext, cylinder: Cylinder, pitch: number) {
  const rate = context.sampleRate
  const buffer = context.createBuffer(2, Math.ceil(rate * 0.065), rate)
  const left = buffer.getChannelData(0)
  const right = buffer.getChannelData(1)
  const frequency = pitch * (1 + 0.013 * (cylinder.n - 2.5))
  for (let i = 0; i < left.length; i++) {
    const t = i / rate
    const phase = 2 * Math.PI * frequency * (t + 0.006 * (1 - Math.exp(-t / 0.004)))
    const body = Math.sin(phase) * Math.exp(-t / 0.011)
    const crack = (Math.random() * 2 - 1) * Math.exp(-t / 0.0025)
    const pulse = Math.min(1, t / 0.0003) * (0.19 * body + 0.12 * crack)
    left[i] = pulse * (1 - 0.2 * cylinder.side)
    right[i] = pulse * (1 + 0.2 * cylinder.side)
  }
  return buffer
}

/** A private Web Audio graph for the crank-driven engine viewers. */
export class CylinderAudio {
  private context?: AudioContext
  private buffers = new Map<number, AudioBuffer>()
  private playing = new Set<AudioBufferSourceNode>()
  private cursor = 0

  constructor(private readonly pitch: number) {}

  // Called by the engine's Run, Space or Sound gesture.
  async start() {
    const context = this.context ??= new AudioContext()
    if (context.state !== 'running') await context.resume()
  }

  advance(theta: number, degrees: number, dt: number, cylinders: readonly Cylinder[], installed: (id: number) => boolean) {
    const context = this.context
    if (!context || context.state !== 'running') return
    // The viewer caps a tick at 0.3 s (6.75 cycles at 2700 RPM).
    // Bound work even if an edited startup command supplies an invalid speed.
    if (!(dt > 0 && degrees > 0 && degrees <= 8 * 720)) {
      this.stop()
      return
    }

    // Queue a frame's crossings on the audio clock. Carry fractional frame
    // timing forward, but re-anchor after a stall instead of replaying a backlog.
    const now = context.currentTime
    if (this.cursor > now + 0.08) this.stop()
    if (this.cursor <= now) this.cursor = now + 0.012
    for (const cylinder of cylinders) {
      // Half-open interval includes an initial firing at 0°, never counts an
      // endpoint twice and handles multiple complete cycles in one slow frame.
      const first = (cylinder.fire - theta + 720) % 720
      if (first >= degrees || !installed(cylinder.n)) continue
      let buffer = this.buffers.get(cylinder.n)
      if (!buffer) {
        buffer = pressurePulse(context, cylinder, this.pitch)
        this.buffers.set(cylinder.n, buffer)
      }
      for (let offset = first; offset < degrees; offset += 720) {
        const source = context.createBufferSource()
        source.buffer = buffer
        source.connect(context.destination)
        source.onended = () => this.playing.delete(source)
        this.playing.add(source)
        source.start(this.cursor + dt * offset / degrees)
      }
    }
    this.cursor += dt
  }

  stop() {
    this.cursor = 0
    for (const source of this.playing) source.stop()
    this.playing.clear()
  }

  async dispose() {
    this.stop()
    this.buffers.clear()
    if (this.context && this.context.state !== 'closed') await this.context.close()
  }
}
