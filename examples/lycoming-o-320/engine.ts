export type Command =
  | { type: 'set_configuration', patch: { model: string } }
  | { type: 'set_camera', presetOrPose: 'front' | 'front_rh' | 'rear' | 'left' | 'right' | 'top' | 'under' | 'core', instant?: boolean }
  | { type: 'set_explode', value: number }
  | { type: 'set_xray' | 'set_cutaway' | 'set_hide_unselected', enabled: boolean }
  | { type: 'set_stage', stage: number }
  | { type: 'select_part', partId: string, focus?: boolean }
  | { type: 'set_sound' | 'set_heat', enabled: boolean }
  | { type: 'set_load', percent: number }
  | { type: 'set_running', running: boolean, mag?: 'OFF' | 'L' | 'R' | 'BOTH', rpm?: number, timeScale?: number }
  | { type: 'set_crank_angle', thetaDeg: number }
  | { type: 'set_panels', panels: { tree?: boolean, inspector?: boolean, dock?: boolean } }
  | { type: 'restore_all' }

import type { EngineHeat } from '../../src/stdlib/scene/EngineHeat.ts'
import type { CylinderAudio } from '../../src/stdlib/scene/CylinderAudio.ts'
import type { Group } from 'three'

export interface Viewer {
  dispatch(command: Command): void
  getState(): { running: boolean, sound: boolean, heat: boolean, load: number, configuration: { model: string } }
  getParts(): Array<{ id: string, name: string, stage: number }>
  getStats(): { triangles: number, glError: number }
}

export interface Engine {
  ready: Promise<Viewer | null>
  update(dt: number): void
  dispose(): void
}

interface EngineModule {
  createEngine(host: HTMLElement, mount: Group, assembly: Group, audio: CylinderAudio, thermal: EngineHeat): Engine
}

export async function loadEngine(signal: AbortSignal): Promise<EngineModule> {
  const response = await fetch(new URL('./assets/engine.mjs', import.meta.url), { signal })
  if (!response.ok) throw new Error('Missing engine module')
  const url = URL.createObjectURL(new Blob([await response.arrayBuffer()], {type: 'text/javascript'}))
  try {
    const module = await import(/* @vite-ignore */ url)
    if (typeof module.createEngine !== 'function') throw new Error('Invalid engine module')
    return module
  } finally {
    URL.revokeObjectURL(url)
  }
}
