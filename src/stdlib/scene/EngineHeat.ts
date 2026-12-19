interface Cylinder { n: number, fire: number, side: number }

// Lumped thermal network. Values are degrees above 20 °C, with illustrative
// relative heat capacities and accelerated time constants for the viewer.
export class EngineHeat {
  private readonly rise = new Map<string, number>()
  private readonly capacity = new Map<string, number>()
  private readonly links: [string, string, number][] = []

  constructor() {
    this.add('oil_sump_casting', 4)
    this.add('exhaust_crossover_muffler', 2)
    for (const bank of ['rh', 'lh']) {
      const block = 'core_crankcase_half_' + bank
      const pipe = 'exhaust_risers_' + bank
      this.add(block, 3)
      this.add(pipe, 1)
      this.links.push([block, 'oil_sump_casting', 0.55], [pipe, 'exhaust_crossover_muffler', 0.35])
      for (const n of bank === 'rh' ? [1, 3] : [2, 4]) {
        const head = 'cyl_assy_' + n
        const piston = 'piston_assy_' + n
        this.add(head, 1)
        this.add(piston, 0.5)
        this.links.push([head, piston, 0.25], [head, block, 0.2], [head, pipe, 0.08])
      }
    }
  }

  private add(part: string, capacity: number) {
    this.rise.set(part, 0)
    this.capacity.set(part, capacity)
  }

  temperature(part: string) {
    return 20 + (this.rise.get(part) ?? 0)
  }

  advance(dt: number, theta: number, degrees: number, cylinders: readonly Cylinder[], removed: (part: string) => boolean) {
    if (!(dt > 0)) return false
    // Count ignition crossings in [theta, theta + degrees), including wrap.
    if (degrees > 0 && degrees <= 8 * 720) {
      for (const { n, fire, side } of cylinders) {
        const hits = Math.ceil((degrees - (fire - theta + 720) % 720) / 720)
        const head = 'cyl_assy_' + n
        if (!hits || removed(head) || removed('piston_assy_' + n)) continue
        const pipe = side < 0 ? 'exhaust_risers_rh' : 'exhaust_risers_lh'
        this.rise.set(head, this.rise.get(head)! + hits * 2.6)
        if (!removed(pipe)) this.rise.set(pipe, this.rise.get(pipe)! + hits * 1.9)
      }
    }
    if (![...this.rise.values()].some(value => value > 0)) return false

    // Exchange equal and opposite energy along each installed connection.
    // Substep the viewer's maximum 300 ms frame to limit splitting error.
    const steps = Math.ceil(dt / 0.025)
    const h = dt / steps
    const cooling = Math.exp(-h * 0.14)
    for (let i = 0; i < steps; i++) {
      for (const [a, b, k] of this.links) {
        if (removed(a) || removed(b)) continue
        const energy = (this.rise.get(a)! - this.rise.get(b)!) * k * h
        this.rise.set(a, this.rise.get(a)! - energy / this.capacity.get(a)!)
        this.rise.set(b, this.rise.get(b)! + energy / this.capacity.get(b)!)
      }
      for (const [part, value] of this.rise) this.rise.set(part, value * cooling)
    }
    // Only round to ambient when the entire assembly has cooled. Small
    // transfers to the sump must accumulate even at slow playback rates.
    if (Math.max(...this.rise.values()) < 0.01) {
      for (const part of this.rise.keys()) this.rise.set(part, 0)
    }
    return true
  }
}
