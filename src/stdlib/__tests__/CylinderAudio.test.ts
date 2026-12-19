import { afterEach, expect, it, vi } from 'vitest'
import { CylinderAudio } from '../scene/CylinderAudio.ts'

const cylinders = [
  { n: 1, side: -1, fire: 0 }, { n: 2, side: 1, fire: 360 },
  { n: 3, side: -1, fire: 180 }, { n: 4, side: 1, fire: 540 },
]

function setup() {
  const hits: { time: number, buffer: AudioBuffer }[] = []
  const stop = vi.fn()
  const close = vi.fn()
  const buffers: Float32Array[][] = []
  class Context {
    state = 'running'
    currentTime = 1
    sampleRate = 48000
    close = close
    createBuffer(channels: number, length: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      buffers.push(data)
      return { getChannelData: (channel: number) => data[channel] }
    }
    createBufferSource() {
      return {
        buffer: null as AudioBuffer | null, connect() {}, stop,
        start(time: number) {
          if (!this.buffer) throw new Error('missing firing pulse')
          hits.push({ time, buffer: this.buffer })
        },
      }
    }
  }
  vi.stubGlobal('AudioContext', Context)
  return { audio: new CylinderAudio(165), hits, buffers, stop, close }
}

afterEach(() => vi.unstubAllGlobals())

it('spaces all 2400 RPM firings across a slow frame and reuses the four pulses', async () => {
  const { audio, hits, buffers } = setup()
  await audio.start()
  audio.advance(0, 1440, 0.1, cylinders, () => true)
  hits.sort((a, b) => a.time - b.time)
  expect(hits).toHaveLength(8)
  expect(buffers).toHaveLength(4)
  for (const [i, hit] of hits.entries()) {
    expect(hit.time - hits[0].time).toBeCloseTo(i / 80, 6)
    expect(hit.buffer).toBe(hits[i % 4].buffer)
  }
  for (const [left, right] of buffers) {
    expect(Math.max(...left)).toBeGreaterThan(0.05)
    expect(Math.max(...right)).toBeGreaterThan(0.05)
  }
})

it('fires once at wraparound, skips removed cylinders and cancels on pause or disposal', async () => {
  const { audio, hits, stop, close } = setup()
  await audio.start()
  audio.advance(700, 20, 0.01, cylinders, () => true)
  expect(hits).toHaveLength(0)
  audio.advance(0, 400, 0.1, cylinders, n => n !== 3)
  expect(hits).toHaveLength(2)
  audio.advance(400, 0, 0, cylinders, () => true)
  expect(stop).toHaveBeenCalledTimes(2)
  audio.advance(400, 180, 0.05, cylinders, () => true)
  await audio.dispose()
  expect(stop).toHaveBeenCalledTimes(3)
  expect(close).toHaveBeenCalledOnce()
})
