import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import JSZip from 'jszip'
import { readFile } from 'node:fs/promises'

async function particleState(page: Page) {
  return page.evaluate(() => {
    const ide = window.__artlabIDE
    const ctx = ide?.preview?.context
    if (!ctx) return { count: undefined, color: undefined, error: ide?.diagnostics }
    // Imported sketches and host helpers can use separate Three module instances.
    const mesh = ctx.scene.children.find((object): object is import('three').InstancedMesh =>
      'isInstancedMesh' in object && object.isInstancedMesh === true)
    const isBasic = (material: import('three').Material | import('three').Material[] | undefined): material is import('three').MeshBasicMaterial =>
      !!material && !Array.isArray(material) && 'isMeshBasicMaterial' in material && material.isMeshBasicMaterial === true
    const color = isBasic(mesh?.material) ? mesh.material.color.getHex() : undefined
    return { count: mesh?.count, color, error: ide?.diagnostics }
  })
}

test('edit an example and its shared class, run, export, and reopen the same composition', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('./#physics-particles')
  const state = () => particleState(page)
  await expect.poll(async () => (await state()).count).toBe(2400)
  await expect(page.locator('#btn-run')).toBeEnabled()

  await page.locator('#environment-source summary').click()
  await page.getByRole('searchbox', { name: 'Search environment source' }).fill('InstanceField')
  await page.locator('#environment-source button', { hasText: 'scene/InstanceField.ts' }).click()
  await expect(page.locator('#st-file')).toHaveText('src/stdlib/scene/InstanceField.ts')
  await page.evaluate(() => {
    const ide = window.__artlabIDE
    if (!ide?.editor || !ide.manifest) throw new Error('Editor has no active package')
    ide.editor.setValue(ide.editor.getValue().replace(
      'this.object.frustumCulled = false',
      'this.object.frustumCulled = false\n    this.object.material.color.set(0x00ff00)',
    ))
    ide.openFile(ide.manifest.entry)
    ide.editor.setValue(ide.editor.getValue().replace('const COUNT = 2400', 'const COUNT = 72'))
  })
  await page.locator('#btn-run').click()
  await expect.poll(async () => (await state()).count).toBe(72)
  await expect.poll(async () => (await state()).color).toBe(0x00ff00)
  expect((await state()).error).toEqual([])

  const downloadPromise = page.waitForEvent('download')
  await page.locator('#btn-export').click()
  const download = await downloadPromise
  const downloadPath = await download.path()
  if (!downloadPath) throw new Error('Export did not produce a local download')
  const bytes = await readFile(downloadPath)
  const zip = await JSZip.loadAsync(bytes)
  const sharedSource = zip.file('src/stdlib/scene/InstanceField.ts')
  const sketchSource = zip.file('examples/physics-particles/physics-particles.ts')
  if (!sharedSource || !sketchSource) throw new Error('Export is missing edited source')
  expect(await sharedSource.async('string')).toContain('color.set(0x00ff00)')
  expect(await sketchSource.async('string')).toContain('const COUNT = 72')
  await page.evaluate(() => { location.hash = '#hello-cube' })
  await page.setInputFiles('#file-input', { name: 'edited.zip', mimeType: 'application/zip', buffer: bytes })
  await expect.poll(async () => (await state()).count).toBe(72)
  await expect.poll(async () => (await state()).color).toBe(0x00ff00)
})

test('runs an imported TypeScript entry and helper, and reports a broken helper', async ({ page }) => {
  test.setTimeout(60_000)
  const zip = new JSZip()
  zip.file('artlab.json', JSON.stringify({ name: 'typed-scene', version: '1.0.0', entry: 'main.ts' }))
  zip.file('main.ts', `
    import { Palette } from './Palette'
    export async function setup(ctx: any): Promise<void> {
      const marker = await (await fetch(new URL('./assets/marker.txt', import.meta.url))).text()
      const palette: Palette = new Palette()
      const cube = ctx.add(ctx.mesh(ctx.box(), { color: palette.color }))
      cube.userData.marker = marker
    }
  `)
  zip.file('Palette.ts', 'export class Palette { readonly color: number = 0x123456 }')
  zip.file('assets/marker.txt', 'loaded from the ZIP')
  zip.file('assets/raw.bin', Buffer.from([0, 255, 128, 1]))
  await page.goto('./')
  await expect(page.locator('.ex-row').first()).toBeVisible()
  await page.setInputFiles('#file-input', { name: 'typed.zip', mimeType: 'application/zip', buffer: await zip.generateAsync({ type: 'nodebuffer' }) })
  const importedState = () => page.evaluate(() => {
    const ctx = window.__artlabIDE?.preview?.context
    if (!ctx) return null
    const mesh = ctx.scene.children.find((object): object is import('three').Mesh => 'isMesh' in object && object.isMesh === true)
    const isStandard = (material: import('three').Material | import('three').Material[] | undefined): material is import('three').MeshStandardMaterial =>
      !!material && !Array.isArray(material) && 'isMeshStandardMaterial' in material && material.isMeshStandardMaterial === true
    if (!mesh || !isStandard(mesh.material)) return null
    const marker: unknown = mesh.userData.marker
    return { color: mesh.material.color.getHex(), marker: typeof marker === 'string' ? marker : undefined }
  })
  await expect.poll(async () => (await importedState())?.color).toBe(0x123456)
  expect((await importedState())?.marker).toBe('loaded from the ZIP')
  await page.reload()
  await expect.poll(async () => (await importedState())?.marker).toBe('loaded from the ZIP')
  const download = page.waitForEvent('download')
  await page.locator('#btn-export').click()
  const path = await (await download).path()
  if (!path) throw new Error('Missing download')
  const bytes = await readFile(path)
  const exported = await JSZip.loadAsync(bytes)
  expect(await exported.file('assets/raw.bin')?.async('nodebuffer')).toEqual(Buffer.from([0, 255, 128, 1]))
  await page.evaluate(async data => {
    await window.__artlabIDE?.loadPackage(new File([new Uint8Array(data)], 'reopened.zip'))
  }, [...bytes])
  expect((await importedState())?.marker).toBe('loaded from the ZIP')
  await page.evaluate(() => {
    const ide = window.__artlabIDE
    if (!ide?.editor) throw new Error('Editor did not initialize')
    ide.openFile('Palette.ts')
    ide.editor.setValue('export class Palette { broken = ; }')
  })
  await page.locator('#btn-run').click()
  await expect(page.locator('#tb-build')).toContainText('Error')
  await expect(page.locator('#out-errors')).toContainText('Palette.ts')
})

test('a helper edit survives reloading a bookmarked example', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('./#physics-particles')
  await expect.poll(async () => (await particleState(page)).count).toBe(2400)
  await page.evaluate(async () => {
    const ide = window.__artlabIDE
    if (!ide?.editor) throw new Error('Editor did not initialize')
    await ide.openSource('src/stdlib/scene/InstanceField.ts')
    ide.editor.setValue(ide.editor.getValue().replace('this.object.frustumCulled = false', 'this.object.frustumCulled = false\n    this.object.material.color.set(0x00ff00)'))
    await ide.compile()
  })
  await page.reload()
  await expect.poll(async () => (await particleState(page)).color).toBe(0x00ff00)
})

test('a stale or failed directory import leaves the latest ZIP intact', async ({ page }) => {
  const zip = new JSZip()
  zip.file('artlab.json', JSON.stringify({ name: 'latest', entry: 'main.ts' }))
  zip.file('main.ts', 'export function setup() {}')
  await page.goto('./#hello-cube')
  await expect(page.locator('#tb-build')).toContainText('OK')
  const result = await page.evaluate(async bytes => {
    const ide = window.__artlabIDE
    if (!ide) throw new Error('IDE unavailable')
    let release!: () => void
    let started!: () => void
    const pending = new Promise<void>(resolve => { release = resolve })
    const reading = new Promise<void>(resolve => { started = resolve })
    const file = (name: string, source: string) => [name, { kind: 'file', getFile: async () => new File([source], name) }]
    let fail = false
    Object.defineProperty(window, 'showDirectoryPicker', { value: async () => ({
      async *entries() {
        yield file('artlab.json', '{"name":"old","entry":"old.ts"}')
        started()
        await pending
        if (fail) throw new Error('read failed')
        yield file('old.ts', 'export function setup() {}')
      },
    }) })
    const old = ide.loadDirectory()
    await reading
    await ide.loadPackage(new File([new Uint8Array(bytes)], 'latest.zip'))
    release()
    await old
    fail = true
    await ide.loadDirectory()
    return { name: ide.manifest?.name, files: [...ide.artFiles.keys()].sort() }
  }, [...await zip.generateAsync({ type: 'uint8array' })])
  expect(result).toEqual({ name: 'latest', files: ['artlab.json', 'main.ts'] })
})

test('preview waits for deferred cleanup on replacement and shutdown', async ({ page }) => {
  await page.goto('./#hello-cube')
  await expect(page.locator('#tb-build')).toContainText('OK')
  const order = await page.evaluate(async () => {
    const preview = window.__artlabIDE?.preview
    if (!preview) throw new Error('No preview')
    const events: string[] = []
    const delayed = async () => {
      await new Promise(resolve => setTimeout(resolve, 20))
      events.push(preview.canvas.isConnected ? 'disposed' : 'detached')
    }
    await preview.runFromModule({ setup(ctx) {
      ctx.scope.defer(delayed)
      ctx.scope.defer(async () => { throw new Error('test cleanup failure') })
    } })
    await preview.runFromModule({ setup(ctx) {
      events.push('replacement')
      ctx.scope.defer(delayed)
    } })
    await preview.dispose()
    if (!preview.canvas.isConnected) events.push('removed')
    return events
  })
  expect(order).toEqual(['disposed', 'replacement', 'disposed', 'removed'])
})
