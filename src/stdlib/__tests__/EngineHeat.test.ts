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
  for (let i = 0; i < 300; i++) heat.advance(0.3, 0, 0, cylinders, removed)
  expect(heat.temperature('cyl_assy_1')).toBe(20)
})
