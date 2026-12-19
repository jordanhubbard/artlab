/**
 * Per-example end-to-end tests.
 *
 * For every example registered in the IDE:
 *  1. Navigate via URL hash (#example-name)
 *  2. Wait for setup() to complete (up to 4 s; 6 s for heavier examples)
 *  3. Assert no .preview-error overlay is showing
 *  4. Assert WebGL context is present on the canvas
 *  5. Assert no unfiltered console errors occurred
 *
 * Media examples (camera / microphone) that legitimately cannot run in a
 * headless environment are tested with a softer check — we verify they don't
 * crash the IDE outright, but we skip the preview-error assertion because a
 * "permission denied" error overlay is expected and acceptable.
 */
import { test, expect } from '@playwright/test'
import { EXAMPLES } from '../src/examples/catalog.ts'
import { loadExample, hasPreviewError, canvasHasWebGL } from './helpers.ts'

// Examples that require live camera or microphone — they will always get a
// permission/device-not-found error in CI, so we only do a crash check.
const MEDIA_EXAMPLES = new Set([
  'audio-pulse',
  'video-fx',
  'video-broadcast',
  'video-kaleidoscope',
  'motion-scale-lantern',
  'signal-salvage',
])

// Examples with heavier async setup (texture loads, audio graph, many bodies).
// Give them extra time before asserting.
const SLOW_EXAMPLES = new Set([
  'solar-system',
  'fluid-2d',
  'n-body-gravity',
  'cloth-sim',
  'marble-run',
  'flocking-boids',
  'terrain-flyover',
  'audio-terrain',
  'music-synth',
  'music-visualizer',
  'synth-keyboard',
  'reaction-diffusion',
  'tide-eroded-vessel',
  'bell-orrery',
  'printable-bracket',
  'signal-salvage',
])



for (const { name } of EXAMPLES) {
  const isEngine = name === 'lycoming-o-320' || name === 'superior-io-360'
  const isMedia = MEDIA_EXAMPLES.has(name)
  const isSlow  = SLOW_EXAMPLES.has(name)
  const waitMs  = isSlow ? 6000 : 4000

  test.describe(name, () => {
    test(`loads without crashing`, async ({ page }) => {
      // Both engine viewers draw a second WebGL scene with over a million
      // triangles. Software GL can block page evaluation during the first render.
      if (isEngine) {
        // Software rendering can take several seconds per frame on CI.
        // The engine caps simulated time per frame, so reserve a separate
        // warm-up window for heat to reach the sump after the UI checks.
        test.setTimeout(420_000)
        // An example must run even when the raw module path is unavailable.
        await page.route('**/assets/engine.mjs', route => route.fulfill({ status: 404 }))
      }
      const { errors } = await loadExample(page, name, waitMs)

      // WebGL must be available regardless of example type
      expect(await canvasHasWebGL(page)).toBe(true)

      if (isEngine) {
        // The viewer loads its own module and canvas after the IDE starts.
        const title = name === 'lycoming-o-320' ? 'Lycoming O-320' : 'Superior Vantage IO-360'
        const viewer = page.getByRole('region', { name: title, exact: true })
        const canvas = viewer.locator('canvas').first()
        await expect(canvas).toBeVisible({ timeout: 120_000 })
        await expect(viewer.locator('[aria-label="Parts tree"]')).toBeVisible({ timeout: 30_000 })

        const speed = viewer.getByRole('slider', { name: 'Time scale' })
        const readout = viewer.locator('[data-slowmo-readout]')
        await expect(readout).toHaveText('1.00×')
        await speed.fill('5')
        await expect(readout).toHaveText('0.05×')
        await speed.fill('100')
        await expect(readout).toHaveText('1.00×')

        const search = viewer.getByRole('textbox', { name: 'Search parts' })
        await search.fill('piston')
        await viewer.getByRole('button', { name: 'Hide parts tree' }).click()
        await expect(search).toBeHidden()
        await viewer.getByRole('button', { name: 'Show parts tree' }).click()
        await expect(search).toHaveValue('piston')
        await search.fill('')

        // Click the rendered engine itself. Tree selection bypasses mesh picking.
        const bounds = await canvas.boundingBox()
        if (!bounds) throw new Error('Missing engine canvas')
        const clickPart = () => page.mouse.click(bounds.x + bounds.width * 0.61, bounds.y + bounds.height * 0.46)
        const mode = viewer.getByRole('checkbox', { name: 'Transparency' })
        const clear = viewer.getByRole('button', { name: 'Clear (1)', exact: true })
        await mode.check()
        await clickPart()
        await expect(clear).toBeVisible()
        await clickPart()
        await expect(clear).toHaveCount(0)
        await mode.uncheck()
        await clickPart()
        const inspector = viewer.getByLabel('Part inspector', { exact: true })
        await expect(inspector.locator('h2')).toBeVisible({ timeout: 30_000 })
        const visible = inspector.getByRole('button', { name: 'Visible', exact: true })
        await expect(visible).toHaveAttribute('aria-pressed', 'true')
        await visible.click()
        await expect(visible).toHaveAttribute('aria-pressed', 'false')
        await expect(clear).toBeVisible()
        await visible.click()
        await expect(visible).toHaveAttribute('aria-pressed', 'true')
        await expect(clear).toHaveCount(0)
        // Render only the selected assembly while the whole thermal network runs.
        await inspector.getByRole('button', { name: 'Isolate', exact: true }).click()
        const heat = viewer.getByRole('button', { name: 'Heat', exact: true })
        await heat.click()
        const strip = viewer.getByRole('region', { name: 'Engine temperatures' })
        await expect(strip.locator('strong')).toHaveCount(6)
        const load = strip.getByRole('slider', { name: 'Engine load' })
        await load.fill('50')
        await expect(strip).toContainText('Load 50%')
        await load.fill('100')
        const temperatures = viewer.locator('[data-heat]')
        await expect(temperatures).toHaveText('Peak cyl 20°C · Sump 20°C')
        await viewer.locator('[data-rpm-preset]').filter({ hasText: '2400' }).click()
        await expect(temperatures).not.toContainText('cyl 20°C', { timeout: 30_000 })
        await expect(temperatures).not.toContainText('Sump 20°C', { timeout: 180_000 })
        await expect(strip.locator('strong').nth(1)).toHaveText(/^[1-9]\d+ \/ [1-9]\d{2} \/ [1-9]\d+$/)
        // Avoid waiting for consecutive stable frames during software animation.
        const run = viewer.locator('footer .run-btn')
        await run.dispatchEvent('click')
        await expect(run).not.toHaveClass(/\bon\b/, { timeout: 30_000 })
        await heat.dispatchEvent('click')
        await expect(temperatures).toHaveCount(0)
        await expect(strip).toHaveCount(0)
        if (name === 'superior-io-360') {
          await expect(inspector.locator('a').first()).toHaveAttribute('href', /SVOHM01\.pdf#page=\d+$/)
        }
      }

      if (isMedia) {
        // Media examples: just confirm the IDE itself didn't crash with a JS error
        // (a "permission denied" preview-error is acceptable in headless CI)
        expect(errors.filter(e => !/permission|NotAllowed|NotFound|device/i.test(e))).toHaveLength(0)
      } else {
        // All other examples: no preview-error overlay and no console errors
        const overlay = await hasPreviewError(page)
        if (overlay) {
          const msg = await page.evaluate(() =>
            document.querySelector('.preview-error')?.textContent?.trim() ?? ''
          )
          expect.soft(overlay, `preview-error visible: ${msg}`).toBe(false)
        }
        expect(errors).toHaveLength(0)
      }
    })
  })
}
