// Spatial bell orrery — five FM bowls orbit an obelisk; listener follows the camera.
import * as Three from 'three'
import * as Tone from 'tone'
import { Trail } from '../../src/stdlib/scene/Trail.ts'
import { engine } from '../../src/stdlib/audio.ts'
import type { ArtlabContext } from '../../src/runtime/contracts.ts'

interface Bell {
  pivot: Three.Object3D;
  mesh: Three.Mesh<Three.TorusGeometry, Three.MeshStandardMaterial>;
  trail: Trail['object']; trailBuffer: Trail;
  speed: number; note: string; prevZ: number; glow: number;
  synth: Tone.FMSynth | null;
  spatial: { update(object: Three.Object3D): void; disconnect(): void } | null;
}

const NOTES = ['C3', 'E3', 'G3', 'A3', 'D4']
const COLORS = [0xc9a227, 0xd4b45a, 0xaa8844, 0xe8d48a, 0x8a7030]
const RADII = [6.5, 5.2, 4.1, 3.2, 2.3]
const INCLINE = [0.35, -0.22, 0.48, -0.4, 0.15]
const SPEEDS = [0.22, 0.33, 0.47, 0.61, 0.79]

let added: Three.Object3D[] = []
let bells: Bell[] = []
let startBtn: HTMLButtonElement | null = null
let started = false
let starting = false
let showTrails = true
let onKey: ((event: KeyboardEvent) => void) | null = null
let onClick: ((event: MouseEvent) => void) | null = null
let _pos = new Three.Vector3()
let _fwd = new Three.Vector3()
let _ndc = new Three.Vector2()
let raycaster = new Three.Raycaster()

function styleButton(btn: HTMLButtonElement) {
  btn.style.cssText = [
    'position:absolute', 'bottom:50%', 'left:50%', 'transform:translate(-50%,50%)',
    'background:rgba(10,12,24,0.92)', 'border:1px solid rgba(201,162,39,0.55)',
    'color:#e8d48a', 'padding:14px 40px', 'cursor:pointer', 'z-index:100',
    'font-family:monospace', 'letter-spacing:0.18em', 'font-size:13px',
    'border-radius:4px',
  ].join(';')
}

function makeBell(i: number): Bell {
  const pivot = new Three.Object3D()
  pivot.rotation.x = INCLINE[i]
  const geo = new Three.TorusGeometry(1.05 - i * 0.08, 0.08, 10, 48)
  const mat = new Three.MeshStandardMaterial({
    color: COLORS[i],
    metalness: 0.85,
    roughness: 0.28,
    emissive: new Three.Color(COLORS[i]),
    emissiveIntensity: 0.18,
  })
  const mesh = new Three.Mesh(geo, mat)
  mesh.position.x = RADII[i]
  mesh.rotation.x = Math.PI / 2
  pivot.add(mesh)

  const trailBuffer = new Trail(48, { color: COLORS[i], transparent: true, opacity: 0.35 })
  const trail = trailBuffer.object
  trail.visible = showTrails

  return {
    pivot, mesh, trail, trailBuffer,
    speed: SPEEDS[i],
    note: NOTES[i],
    prevZ: mesh.position.z,
    glow: 0,
    synth: null,
    spatial: null,
  }
}

function strike(bell: Bell) {
  bell.synth?.triggerAttackRelease(bell.note, '8n')
  bell.glow = 1
}

function syncListener(camera: Three.Camera) {
  const listener = engine.audioContext?.listener
  if (!listener) return
  camera.getWorldPosition(_pos)
  camera.getWorldDirection(_fwd)
  if (listener.positionX) {
    listener.positionX.value = _pos.x
    listener.positionY.value = _pos.y
    listener.positionZ.value = _pos.z
    listener.forwardX.value = _fwd.x
    listener.forwardY.value = _fwd.y
    listener.forwardZ.value = _fwd.z
    listener.upX.value = 0
    listener.upY.value = 1
    listener.upZ.value = 0
  }
}

async function startAudio() {
  await engine.start()
  if (!bells.length) {
    await engine.stop()
    return
  }
  for (const bell of bells) {
    const synth = new Tone.FMSynth({
      harmonicity: 3.4,
      modulationIndex: 8,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.01, decay: 0.4, sustain: 0.05, release: 1.4 },
      modulation: { type: 'square' },
      volume: -10,
    })
    // Tone sources must be panned by a Tone node: stdlib spatialize() builds its
    // PannerNode on the raw AudioContext, which Tone's wrapper won't accept as a
    // connect target. Panner3D writes to the same native listener syncListener uses.
    const panner = new Tone.Panner3D({
      panningModel: 'HRTF',
      refDistance: 2.5,
      maxDistance: 40,
      rolloffFactor: 1.2,
    }).toDestination()
    synth.connect(panner)
    bell.synth = synth
    bell.spatial = {
      update(obj) {
        obj.getWorldPosition(_pos)
        panner.positionX.value = _pos.x
        panner.positionY.value = _pos.y
        panner.positionZ.value = _pos.z
      },
      disconnect() { panner.dispose() },
    }
  }
  // The first orbital crossing can be several seconds away.
  strike(bells[0])
  started = true
}

export function setup(ctx: ArtlabContext) {
  ctx.setHelp('Start  •  Click a ring to strike  •  Space: trails  •  orbit the camera to move the listener')
  ctx.setBloom(0.55)
  ctx.camera.position.set(0, 9, 16)
  ctx.camera.lookAt(0, 2, 0)
  if (ctx.controls) {
    ctx.controls.target.set(0, 2, 0)
    ctx.controls.update?.()
  }

  const amb = new Three.AmbientLight(0x223344, 0.7)
  ctx.add(amb)
  added.push(amb)
  const key = new Three.DirectionalLight(0xffe6aa, 1.1)
  key.position.set(6, 14, 8)
  ctx.add(key)
  added.push(key)

  const grid = new Three.GridHelper(24, 24, 0x223344, 0x111820)
  ctx.add(grid)
  added.push(grid)

  const obelisk = new Three.Mesh(
    new Three.BoxGeometry(0.7, 5.5, 0.7),
    new Three.MeshStandardMaterial({ color: 0x14141c, roughness: 0.9, metalness: 0.2 }),
  )
  obelisk.position.y = 2.75
  ctx.add(obelisk)
  added.push(obelisk)

  bells = []
  for (let i = 0; i < 5; i++) {
    const bell = makeBell(i)
    ctx.add(bell.pivot)
    ctx.add(bell.trail)
    added.push(bell.pivot, bell.trail)
    bells.push(bell)
  }

  const container = ctx.renderer.domElement.parentElement
  if (!container) throw new Error('Bell Orrery requires a canvas container')
  container.style.position = 'relative'
  startBtn = document.createElement('button')
  startBtn.textContent = 'Start Bells'
  styleButton(startBtn)
  const button = startBtn
  // Hide before awaiting: if audio init stalls the button must not linger,
  // and it has to come back clickable when init fails outright.
  startBtn.addEventListener('click', async () => {
    if (started || starting) return
    starting = true
    button.style.display = 'none'
    try {
      await startAudio()
      startBtn?.remove()
      startBtn = null
    } catch (err) {
      console.error('bell-orrery: audio init failed', err)
      button.textContent = 'Retry Bells'
      button.style.display = ''
    } finally {
      starting = false
    }
  })
  container.appendChild(startBtn)

  onKey = (e) => {
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault()
      showTrails = !showTrails
      for (const b of bells) b.trail.visible = showTrails
    }
  }
  window.addEventListener('keydown', onKey)

  onClick = (e) => {
    if (!started) return
    const rect = ctx.renderer.domElement.getBoundingClientRect()
    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(_ndc, ctx.camera)
    const hits = raycaster.intersectObjects(bells.map(b => b.mesh))
    if (hits[0]) {
      const bell = bells.find(b => b.mesh === hits[0].object)
      if (bell) {
        bell.speed *= 1.06
        strike(bell)
      }
    }
  }
  ctx.renderer.domElement.addEventListener('click', onClick)
}

export function update(ctx: ArtlabContext, dt: number) {
  syncListener(ctx.camera)
  for (const bell of bells) {
    bell.pivot.rotation.y += bell.speed * dt
    bell.mesh.getWorldPosition(_pos)
    if (started && bell.prevZ >= 0 && _pos.z < 0) strike(bell)
    bell.prevZ = _pos.z

    if (bell.spatial) bell.spatial.update(bell.mesh)

    bell.glow = Math.max(0, bell.glow - dt * 2.2)
    bell.mesh.material.emissiveIntensity = 0.18 + bell.glow * 1.4

    bell.trailBuffer.push(_pos)
  }
}

export async function teardown(ctx: ArtlabContext) {
  if (onKey) window.removeEventListener('keydown', onKey)
  if (onClick) ctx.renderer.domElement.removeEventListener('click', onClick)
  startBtn?.remove()
  startBtn = null
  for (const bell of bells) {
    bell.trailBuffer.dispose()
    bell.spatial?.disconnect()
    bell.synth?.dispose()
  }
  bells = []
  for (const obj of added) ctx.remove(obj)
  added = []
  started = false
  starting = false
  await engine.stop()
}
