interface Cylinder { n: number, fire: number, side: number }

const ambient = 20
const collector = 'exhaust_crossover_muffler'
const sump = 'oil_sump_casting'
const cells = 8
const stops = [[20, 0, 0, 0], [100, 0.32, 0.008, 0], [220, 1, 0.06, 0],
      [360, 1.6, 0.32, 0], [520, 2, 1.2, 0.04], [750, 2, 2, 2]]
const bank = (n: number) => n % 2 ? 'rh' : 'lh'
const riser = (n: number) => 'exhaust_risers_' + bank(n)
const head = (n: number) => 'cyl_assy_' + n
const piston = (n: number) => 'piston_assy_' + n

// Temperatures are rises above ambient. The gas moves forward, the wall
// conducts in both directions. One cell represents 1/8 of the tube length.
class Pipe {
  gas = new Float64Array(cells)
  wall = new Float64Array(cells)
  port = 0

  step(h: number, speed: number, inlet: number, cooling: number) {
    const flow = 1 - Math.exp(-speed * h)
    // Sweep backwards so each cell reads the previous step's upstream gas.
    for (let i = cells - 1; i >= 0; i--) {
      const upstream = i ? this.gas[i - 1] : inlet
      this.gas[i] += flow * (upstream - this.gas[i])
      const transfer = (this.gas[i] - this.wall[i]) * h * (0.25 + speed * 0.12)
      this.gas[i] -= transfer
      this.wall[i] += transfer * 0.08 // relative gas / metal heat capacity
      this.gas[i] *= Math.exp(-h * 0.5)
      this.wall[i] *= cooling
      if (i > 0) {
        const flux = (this.wall[i] - this.wall[i - 1]) * h * 0.42
        this.wall[i] -= flux
        this.wall[i - 1] += flux
      }
    }
  }
}

/** Accelerated, illustrative heat balance for the two flat-four viewers. */
export class EngineHeat {
  private readonly rise = new Map<string, number>()
  private readonly capacity = new Map<string, number>()
  private readonly links: [string, string, number][] = []
  private readonly pipes = Array.from({ length: 4 }, () => new Pipe())
  private readonly downstream = new Pipe()
  private readonly pending = new Float64Array(4)
  private warm = false
  load = 1

  private readonly displacement: number
  constructor(displacement: 320 | 360 = 320) {
    this.displacement = displacement
    this.add(sump, 4)
    for (const side of ['rh', 'lh']) {
      const block = 'core_crankcase_half_' + side
      this.add(block, 3)
      this.links.push([block, sump, 0.55])
      for (const n of side === 'rh' ? [1, 3] : [2, 4]) {
        this.add(head(n), 1)
        this.add(piston(n), 0.5)
        this.links.push([head(n), piston(n), 0.25], [head(n), block, 0.2])
      }
    }
  }

  private add(part: string, capacity: number) {
    this.rise.set(part, 0)
    this.capacity.set(part, capacity)
  }

  // Channel 0 is the collector. Channels 1–4 start at the cylinder ports.
  exhaust(channel: number, index = 0, gas = false) {
    const pipe = channel ? this.pipes[channel - 1] : this.downstream
    return ambient + (gas ? pipe.gas : pipe.wall)[index]
  }

  temperature(part: string) {
    if (part === collector) return this.exhaust(0, 4)
    if (part === riser(1)) return (this.exhaust(1) + this.exhaust(3)) / 2
    if (part === riser(2)) return (this.exhaust(2) + this.exhaust(4)) / 2
    return ambient + (this.rise.get(part) ?? 0)
  }

  // Linear RGB false color with separate ranges for warm cases, hot heads
  // and exhaust metal. Interpolate to white only at the top of the scale.
  color(temp: number) {
    let i = 1
    while (i < stops.length - 1 && temp > stops[i][0]) i++
    const a = stops[i - 1], b = stops[i]
    const f = Math.min(1, Math.max(0, (temp - a[0]) / (b[0] - a[0])))
    return [1, 2, 3].map(k => a[k] + f * (b[k] - a[k]))
  }

  // Store half-intensity linear RGB for a 2× emissive material.
  paint(channel: number, start: number, pixels: Uint8Array) {
    let changed = false
    for (let i = 0; i < pixels.length; i += 4) {
      const rgb = this.color(this.exhaust(channel, start + i / 4))
      for (let k = 0; k < 4; k++) {
        const value = k === 3 ? 255 : Math.round(rgb[k] * 127.5)
        if (pixels[i + k] !== value) {
          pixels[i + k] = value
          changed = true
        }
      }
    }
    return changed
  }

  advance(dt: number, theta: number, degrees: number, cylinders: readonly Cylinder[],
    removed: (part: string) => boolean, rpm = degrees / (6 * dt)) {
    if (!(dt > 0 && dt <= 0.3)) return false
    const firing = degrees > 0 && degrees <= 8 * 720
    if (!firing) this.pending.fill(0)
    if (!firing && !this.warm) return false
    const airflow = Math.sqrt(Math.min(1, Math.max(0, rpm / 2700)))
    const size = this.displacement / 320
    const power = 0.18 + 0.82 * this.load
    const steps = Math.max(Math.ceil(dt * 120), firing ? Math.ceil(degrees / 150) : 1)
    const h = dt / steps
    const solidCooling = Math.exp(-h * (0.028 + 0.115 * airflow))
    const wallCooling = Math.exp(-h * (0.055 + 0.065 * airflow))
    const speed = 24 * airflow * size
    const connected = !removed(collector)
    const links = this.links.filter(([a, b]) => !removed(a) && !removed(b))
    const heads = cylinders.map(({ n }) => !removed(head(n)))
    const installed = cylinders.map(({ n }, i) => heads[i] && !removed(piston(n)))
    const attached = cylinders.map(({ n }) => !removed(riser(n)))
    for (let step = 0; step < steps; step++) {
      const start = (theta + degrees * step / steps) % 720
      const span = degrees / steps
      let outlet = 0, count = 0
      for (let j = 0; j < cylinders.length; j++) {
        const { n, fire } = cylinders[j]
        const pipe = this.pipes[n - 1]
        const id = head(n)
        const active = installed[j] && attached[j]
        if (!active) this.pending[n - 1] = pipe.port = 0
        // Half-open crank intervals. A charge leaves on exhaust opening,
        // 150 degrees after ignition, including across the 720° boundary.
        if (firing && installed[j] && (fire - start + 720) % 720 < span) {
          this.rise.set(id, this.rise.get(id)! + 2.1 * size * power)
          if (active) this.pending[n - 1] = 320 + 560 * power
          this.warm = true
        }
        if (firing && (fire + 150 - start + 720) % 720 < span) {
          pipe.port = this.pending[n - 1]
          this.pending[n - 1] = 0
        }
        pipe.port *= Math.exp(-h * (firing ? 1.8 : 12))
        pipe.step(h, active ? speed : 0, pipe.port, wallCooling)
        if (heads[j] && attached[j]) {
          const flux = (pipe.wall[0] - this.rise.get(id)!) * 0.026 * h
          this.rise.set(id, this.rise.get(id)! + flux)
          pipe.wall[0] -= flux / 0.16
        }
        if (active) {
          outlet += pipe.gas[cells - 1]
          count++
        }
        if (attached[j] && connected) {
          const flux = (pipe.wall[cells - 1] - this.downstream.wall[0]) * 0.22 * h
          pipe.wall[cells - 1] -= flux
          this.downstream.wall[0] += flux / 4
        }
      }
      this.downstream.step(h, connected ? speed * count / 4 : 0, count ? outlet / count : 0, wallCooling)
      for (const [a, b, k] of links) {
        const energy = (this.rise.get(a)! - this.rise.get(b)!) * k * h
        this.rise.set(a, this.rise.get(a)! - energy / this.capacity.get(a)!)
        this.rise.set(b, this.rise.get(b)! + energy / this.capacity.get(b)!)
      }
      for (const [part, value] of this.rise) this.rise.set(part, value * solidCooling)
    }
    if (!firing && Math.max(...this.rise.values()) < 0.01 &&
        [...this.pipes, this.downstream].every(p => Math.max(...p.wall, ...p.gas, p.port) < 0.01)) {
      this.warm = false
      for (const part of this.rise.keys()) this.rise.set(part, 0)
      for (const pipe of [...this.pipes, this.downstream]) {
        pipe.port = 0
        pipe.gas.fill(0)
        pipe.wall.fill(0)
      }
    }
    return true
  }
}
