/**
 * IDE shell smoke tests — verifies the app loads and basic structure is present
 * before any example is selected.
 */
import { test, expect } from '@playwright/test'

test.describe('IDE shell', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' })
  })

  test('page title is Artlab', async ({ page }) => {
    await expect(page).toHaveTitle(/artlab/i)
  })

  test('canvas is present', async ({ page }) => {
    await expect(page.locator('#canvas-container canvas')).toBeVisible()
    await expect(page.locator('#preview-failure')).toBeHidden()
    await expect(page.locator('#preview-help')).toBeHidden()
  })

  test('examples nav is populated', async ({ page }) => {
    // Wait for JS to build the nav (at least 10 rows)
    const rows = page.locator('.ex-row')
    await expect(rows.first()).toBeVisible({ timeout: 10000 })
    expect(await rows.count()).toBeGreaterThanOrEqual(10)
  })

  test('hash routing: #aurora loads aurora example', async ({ page }) => {
    await page.goto('./#aurora', { waitUntil: 'domcontentloaded' })
    // Wait for sidebar to build then for aurora row to get active class
    await expect(page.locator('.ex-row[data-name="aurora"]')).toHaveClass(/active/, { timeout: 10000 })
  })

  test('failed example loads appear as diagnostics without crashing the IDE', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await expect(page.locator('.ex-row[data-name="aurora"]')).toBeVisible()
    await page.evaluate(() => {
      const ide = window.__artlabIDE
      if (!ide) throw new Error('IDE did not initialize')
      ide.library.example = async () => { throw new Error('Example source unavailable') }
      location.hash = '#aurora'
    })
    await expect(page.locator('#out-errors')).toContainText('Example source unavailable')
    expect(errors).toEqual([])
  })

  test('switching away from solar-system clears its planet labels', async ({ page }) => {
    // solar-system loads textures and an audio graph before any label appears.
    test.setTimeout(45_000)
    // CSS2D labels are DOM nodes in an overlay rather than scene objects, so a
    // teardown that only detaches meshes leaves them stranded on screen.
    const labelCount = () => page.evaluate(() => {
      const names = ['MERCURY', 'VENUS', 'EARTH', 'MARS', 'JUPITER', 'SATURN', 'URANUS', 'NEPTUNE']
      return [...document.querySelectorAll('div')]
        .filter(d => d.children.length === 0 && names.includes(d.textContent.trim()))
        .length
    })

    await page.goto('./#solar-system', { waitUntil: 'domcontentloaded' })
    await expect.poll(labelCount, { timeout: 15000 }).toBeGreaterThan(0)

    await page.evaluate(() => { location.hash = '#hello-cube' })
    await expect.poll(labelCount, { timeout: 10000 }).toBe(0)
  })

  test('Signal Salvage plays with keyboard fallback and tears down cleanly', async ({ page }) => {
    test.setTimeout(75_000)
    // Exercise denial deterministically even when the host has available devices
    // and the suite grants media permissions to its other examples.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')) },
      })
    })
    await page.goto('./#signal-salvage', { waitUntil: 'domcontentloaded' })
    const game = page.locator('[data-signal-salvage]')
    await expect(game.getByRole('button', { name: 'START MISSION' })).toBeVisible()
    await expect(game).toContainText('Camera → signal veil & motion ripples')
    await expect(game).toContainText('Microphone → pulse charge & world intensity')
    await game.getByRole('button', { name: 'START MISSION' }).click()

    const hud = game.locator('pre')
    await expect(hud).toContainText('PLAYING', { timeout: 15000 })
    await expect(hud).toContainText(/CAMERA\s+(DENIED|UNAVAILABLE)/)
    await expect(hud).toContainText(/MIC\s+(DENIED|UNAVAILABLE)/)

    await page.keyboard.down('ArrowRight')
    await page.waitForTimeout(250)
    await page.keyboard.up('ArrowRight')
    await page.keyboard.down('Space')
    await page.waitForTimeout(250)
    await page.keyboard.up('Space')
    await page.waitForTimeout(750)
    await expect(hud).toContainText(/TIME\s+8[0-9]/)
    // The first anomaly is telegraphed 4.5s into mission time, but the example
    // clamps each frame's delta to 50ms so a stall cannot tunnel entities
    // through the player. Under software WebGL the render loop can fall below
    // that clamp, which makes mission time run slower than wall clock, so this
    // wait has to be several times the nominal 4.5s.
    await expect(hud).toContainText(
      /EVENT\s+(WARNING:|DEBRIS|CORRUPTION|GRAVITY|BLACKOUT|SIGNAL)/,
      { timeout: 30_000 },
    )

    await page.evaluate(() => { location.hash = '#hello-cube' })
    await expect(game).toHaveCount(0)
  })

  test('Signal Salvage makes synthetic camera and microphone input visible', async ({ page }) => {
    test.setTimeout(45_000)
    await page.evaluate(() => {
      window.__signalInitError = null
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 64
        canvas.height = 48
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Synthetic camera has no 2D context')
        const cameraStream = canvas.captureStream(0)
        const videoTrack = cameraStream.getVideoTracks()[0]
        let phase = false
        const animation = window.setInterval(() => {
          phase = !phase
          context.fillStyle = '#001122'
          context.fillRect(0, 0, 64, 48)
          context.fillStyle = '#ffffff'
          context.fillRect(phase ? 0 : 32, 0, 32, 48)
          if ('requestFrame' in videoTrack && typeof videoTrack.requestFrame === 'function') videoTrack.requestFrame()
        }, 80)
        const sourceContext = new AudioContext()
        const oscillator = sourceContext.createOscillator()
        const gain = sourceContext.createGain()
        const destination = sourceContext.createMediaStreamDestination()
        gain.gain.value = 0.65
        oscillator.connect(gain).connect(destination)
        oscillator.start()
        window.__signalSyntheticMedia = {
          animation,
          cameraStream,
          sourceContext,
          oscillator,
          microphoneStream: destination.stream,
        }
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: {
            getUserMedia: (constraints: MediaStreamConstraints) => Promise.resolve(
              constraints.video ? cameraStream : destination.stream,
            ),
          },
        })
      } catch (error) {
        window.__signalInitError = error instanceof Error ? error.message : String(error)
      }
    })
    await page.goto('./#signal-salvage', { waitUntil: 'domcontentloaded' })
    expect(await page.evaluate(() => window.__signalInitError)).toBeNull()
    await page.getByRole('button', { name: 'START MISSION' }).click()
    const hud = page.locator('[data-signal-salvage] pre')

    await expect(hud).toContainText(/CAMERA\s+ACTIVE/, { timeout: 15_000 })
    await expect(hud).toContainText(/MIC\s+ACTIVE/, { timeout: 15_000 })
    await expect.poll(async () => hud.textContent()).not.toMatch(/CAM MOTION\s+░{10}/)
    await expect.poll(async () => hud.textContent()).not.toMatch(/MIC ENERGY\s+░{10}/)

    await page.evaluate(() => { location.hash = '#hello-cube' })
    await page.evaluate(async () => {
      const media = window.__signalSyntheticMedia
      if (!media) throw new Error('Synthetic media did not initialize')
      clearInterval(media.animation)
      media.oscillator.stop()
      await media.sourceContext.close()
    })
  })

  test('Signal Salvage stops media that resolves after switching examples', async ({ page }) => {
    test.setTimeout(45_000)
    await page.evaluate(() => {
      const pending: PendingMedia[] = []
      const probe: SignalProbe = { pending, error: null }
      window.__signalProbe = probe
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 32
        canvas.height = 24
        const cameraStream = canvas.captureStream(5)
        const sourceContext = new AudioContext()
        const oscillator = sourceContext.createOscillator()
        const destination = sourceContext.createMediaStreamDestination()
        oscillator.connect(destination)
        oscillator.start()
        const microphoneStream = destination.stream
        probe.media = {
          cameraStream,
          microphoneStream,
          sourceContext,
          oscillator,
        }
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: {
            getUserMedia: (constraints: MediaStreamConstraints) => new Promise<MediaStream>(resolve => {
              pending.push({ resolve, video: Boolean(constraints.video) })
            }),
          },
        })
      } catch (error) {
        probe.error = error instanceof Error ? error.message : String(error)
      }
    })

    await page.goto('./#signal-salvage', { waitUntil: 'domcontentloaded' })
    expect(await page.evaluate(() => window.__signalProbe?.error)).toBeNull()
    await page.getByRole('button', { name: 'START MISSION' }).click()
    await expect.poll(() => page.evaluate(() => window.__signalProbe?.pending.length)).toBe(2)
    await page.evaluate(() => { location.hash = '#hello-cube' })
    await page.evaluate(() => {
      const probe = window.__signalProbe
      if (!probe?.media) throw new Error('Synthetic media did not initialize')
      for (const request of probe.pending) {
        request.resolve(request.video ? probe.media.cameraStream : probe.media.microphoneStream)
      }
    })

    await expect.poll(() => page.evaluate(() => {
      const probe = window.__signalProbe
      if (!probe?.media) throw new Error('Synthetic media did not initialize')
      return [...probe.media.cameraStream.getTracks(), ...probe.media.microphoneStream.getTracks()]
        .every(track => track.readyState === 'ended')
    })).toBe(true)
    await page.evaluate(async () => {
      const media = window.__signalProbe?.media
      if (!media) throw new Error('Synthetic media did not initialize')
      media.oscillator.stop()
      await media.sourceContext.close()
    })
  })

  test('no JS errors on cold load', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('./', { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(2000)
    expect(errors).toHaveLength(0)
  })
})

test('WebGL 2 unavailable shows recovery steps and keeps editing available', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype
    canvas.getContext = new Proxy(canvas.getContext, {
      apply(target, receiver, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(target, receiver, args)
      },
    })
  })
  await page.goto('./#hello-cube')
  const dialog = page.getByRole('dialog', { name: 'Preview unavailable' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('WebGL 2')
  await expect(dialog).toContainText('chrome://settings/system')
  await dialog.getByText('Technical details').click()
  await expect(dialog.locator('#preview-failure-detail')).toContainText('WebGL')
  await dialog.getByRole('button', { name: 'Continue editing' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('#btn-export')).toBeEnabled()
  await expect(page.locator('#btn-run')).toBeDisabled()
  await expect(page.locator('#canvas-container canvas')).toHaveCount(0)
  await page.locator('.ex-row[data-name="aurora"]').click()
  await expect(page.locator('#pkg-name')).toContainText('aurora')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: /Show help/ }).click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('opens an example from its original manifest when a lazy chunk is missing', async ({ page }) => {
  await page.goto('./#marble-run')
  await expect(page.locator('#canvas-help')).toContainText('tilt model', { timeout: 25_000 })
  await page.route('**/assets/artlab-*.js', route => route.abort())
  const manifest = page.waitForResponse('**/examples/motion-scale-lantern/artlab.json')
  await page.locator('.ex-row[data-name="motion-scale-lantern"]').click()
  expect((await manifest).ok()).toBe(true)
  await expect(page).toHaveURL(/#motion-scale-lantern$/)
})
