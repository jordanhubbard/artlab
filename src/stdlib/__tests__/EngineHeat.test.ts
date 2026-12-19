import { expect, it } from 'vitest'
import { EngineHeat } from '../scene/EngineHeat.ts'

const cylinders = [1, 3, 2, 4].map((n, i) => ({ n, fire: 180 * i, side: n % 2 ? -1 : 1 }))
const assembled = () => false

it('counts firing crossings, excluding the endpoint and including wrapped cycles', () => {
  const heat = new EngineHeat()
  heat.advance(0.01, 0, 180, cylinders, assembled)
  expect(heat.temperature('cyl_assy_1')).toBeGreaterThan(22)
  expect(heat.temperature('cyl_assy_3')).toBeCloseTo(20, 2)
  heat.advance(0.1, 710, 1450, cylinders, assembled)
  expect(heat.temperature('cyl_assy_1')).toBeGreaterThan(27)
  expect(heat.temperature('cyl_assy_3')).toBeLessThan(26)
})

it('conducts through installed parts, freezes on pause and cools without ignition', () => {
  const heat = new EngineHeat()
  const removed = (part: string) => part === 'core_crankcase_half_lh' || part === 'piston_assy_2'
  for (let i = 0; i < 20; i++) heat.advance(0.1, 0, 1440, cylinders, removed)
  for (const id of ['core_crankcase_half_rh', 'oil_sump_casting', 'piston_assy_1', 'exhaust_crossover_muffler']) {
    expect(heat.temperature(id)).toBeGreaterThan(20)
  }
  for (const id of ['core_crankcase_half_lh', 'piston_assy_2']) {
    expect(heat.temperature(id)).toBe(20)
  }
  // With no piston, #2 only receives conducted heat via the shared exhaust.
  expect(heat.temperature('cyl_assy_2')).toBeGreaterThan(20)
  expect(heat.temperature('cyl_assy_2')).toBeLessThan(heat.temperature('cyl_assy_4') / 2)
  const peak = heat.temperature('cyl_assy_1')
  heat.advance(0, 0, 720, cylinders, assembled)
  expect(heat.temperature('cyl_assy_1')).toBe(peak)
  const sump = heat.temperature('oil_sump_casting')
  heat.advance(0.3, 0, 0, cylinders, removed)
  expect(heat.temperature('oil_sump_casting')).toBeGreaterThan(sump)
  expect(heat.temperature('cyl_assy_1')).toBeLessThan(peak)
  for (let i = 0; i < 1200; i++) heat.advance(0.3, 0, 0, cylinders, removed)
  expect(heat.temperature('cyl_assy_1')).toBe(20)
})

function run(size: 320 | 360, load = 1, seconds = 10) {
  const heat = new EngineHeat(size)
  heat.load = load
  for (let i = 0; i < 60 * seconds; i++) heat.advance(1 / 60, i * 270 % 720, 270, cylinders, assembled)
  return heat
}

it('delays gas release until the exhaust stroke and heats metal downstream', () => {
  const heat = new EngineHeat()
  heat.advance(0.005, 0, 135, cylinders, assembled)
  expect(heat.exhaust(1, 0, true)).toBe(20)
  heat.advance(0.005, 135, 135, cylinders, assembled)
  expect(heat.exhaust(1, 0, true)).toBeGreaterThan(heat.exhaust(1))
  expect(heat.exhaust(1)).toBeGreaterThan(heat.exhaust(1, 7))
  expect(heat.exhaust(3, 0, true)).toBe(20)
})

it('keeps a visible full-power gradient and shows post-shutdown heat soak', () => {
  const heat = run(320, 1, 60)
  const temps = [heat.exhaust(1, 0, true), heat.exhaust(1), heat.exhaust(1, 7), heat.exhaust(0, 7)]
  expect(temps[3]).toBeGreaterThan(180)
  for (let i = 1; i < temps.length; i++) expect(temps[i - 1]).toBeGreaterThan(temps[i])
  const pixels = new Uint8Array(32)
  expect(heat.paint(1, 0, pixels)).toBe(true)
  expect(pixels.slice(0, 4)).not.toEqual(pixels.slice(-4))
  expect(heat.paint(1, 0, pixels)).toBe(false)
  const sump = heat.temperature('oil_sump_casting')
  for (let i = 0; i < 50; i++) heat.advance(0.1, 0, 0, cylinders, assembled)
  expect(heat.temperature('oil_sump_casting')).toBeGreaterThan(sump)
  expect(heat.exhaust(1)).toBeLessThan(temps[1])
})

it('responds to load, displacement, shaft airflow and removed pipes', () => {
  const hot = run(320)
  const windmilling = run(320)
  expect(run(360).exhaust(1)).toBeGreaterThan(hot.exhaust(1))
  expect(run(320, 0.25).exhaust(1)).toBeLessThan(hot.exhaust(1))
  for (let i = 0; i < 20; i++) {
    hot.advance(0.1, 0, 0, cylinders, assembled)
    windmilling.advance(0.1, 0, 0, cylinders, assembled, 1500)
  }
  expect(windmilling.temperature('cyl_assy_1')).toBeLessThan(hot.temperature('cyl_assy_1'))
  const detached = new EngineHeat()
  for (let i = 0; i < 20; i++) detached.advance(0.1, 0, 1440, cylinders, id => id === 'exhaust_risers_lh')
  expect(detached.exhaust(2)).toBe(20)
  expect(detached.exhaust(1)).toBeGreaterThan(20)
})
