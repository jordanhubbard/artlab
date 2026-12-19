// Lycoming O-320 • The supplied model catalog covers the O-320 series.
import { Scene, defineScene } from '../../src/stdlib/scene/Scene.ts'
import { EngineHeat } from '../../src/stdlib/scene/EngineHeat.ts'
import { CylinderAudio } from '../../src/stdlib/scene/CylinderAudio.ts'
import { loadEngine, type Command } from './engine.ts'

// The original O-320-B2B opens fully assembled. Uncomment commands to compose
// another starting view, then use Run. All viewer controls stay interactive.
const start: Command[] = [
  // { type: 'set_configuration', patch: { model: 'O-320-A1A' } },
  // { type: 'set_camera', presetOrPose: 'core', instant: true },
  // { type: 'set_explode', value: 0.35 },
  // { type: 'set_xray', enabled: true },
  // { type: 'set_cutaway', enabled: true },
  // { type: 'set_stage', stage: 3 },
  // { type: 'set_load', percent: 100 },
  // { type: 'set_heat', enabled: true },
  // { type: 'set_running', running: true, rpm: 800, timeScale: 1 },
]

export class LycomingO320 extends Scene {
  async setup() {
    const { ctx, scope } = this
    ctx.setHelp('Lycoming O-320 · Fullscreen for detail · Drag to orbit · Wheel to zoom · Space to run')
    const container = ctx.renderer.domElement.parentElement
    if (!container) throw new Error('Mount the canvas before opening Lycoming O-320')
    const controller = new AbortController()
    scope.defer(() => controller.abort())
    const { createEngine } = await loadEngine(controller.signal)
    if (scope.disposed) return

    const host = document.createElement('section')
    host.setAttribute('aria-label', 'Lycoming O-320')
    host.tabIndex = 0
    Object.assign(host.style, {
      position: 'absolute', inset: '0', zIndex: '2', outline: 'none',
      transformOrigin: 'top left', containerType: 'inline-size',
    })
    scope.append(container, host)
    const fit = () => {
      const w = container.clientWidth, h = container.clientHeight
      if (!w || !h) return
      const scale = Math.min(1, w / 1280, h / 720)
      host.style.width = Math.ceil(w / scale) + 'px'
      host.style.height = Math.ceil(h / scale) + 'px'
      host.style.transform = 'scale(' + scale + ')'
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(container)
    scope.defer(() => observer.disconnect())

    // Keep the assembly in Artlab's graph. Its own multisampled renderer draws
    // the transparent and AO passes, so exclude it from the default camera pass.
    const mount = this.add(new ctx.Three.Group())
    mount.name = 'Lycoming O-320'
    mount.visible = false
    const assembly = new ctx.Three.Group()
    assembly.name = 'Engine and stand'
    const audio = scope.own(new CylinderAudio(165))
    const engine = this.use(createEngine(host, mount, assembly, audio, new EngineHeat(320)))
    const viewer = await engine.ready
    if (!viewer || scope.disposed) return
    mount.userData.viewer = viewer
    for (const command of start) viewer.dispatch(command)
  }
}

export const { setup, update, teardown } = defineScene(LycomingO320)
