import { expect, test } from '@playwright/test'

test('music reaches the shared output after leaving Solar System and Bell Orrery', async ({ page }) => {
  test.setTimeout(150_000)
  await page.goto('./#solar-system')
  await page.locator('#start-btn').click({ timeout: 80_000 })
  // Tap the output in the page. Headless Chromium has no physical speakers.
  const meter = await page.evaluateHandle(async () => {
    const Tone = await import('tone')
    const wave = new Tone.Waveform(2048)
    Tone.getDestination().connect(wave)
    return () => Tone.getContext().state === 'running' && Math.max(...wave.getValue()) > 0.0001
  })
  const expectSound = () => expect.poll(() => meter.evaluate(read => read()), { timeout: 15_000 }).toBe(true)
  await expectSound()

  for (const [name, start] of [
    ['music-synth', 'Start Music'],
    ['rerun', 'Start Music'],
    ['bell-orrery', 'Start Bells'],
    ['music-synth', 'Start Music'],
  ]) {
    if (name === 'rerun') await page.locator('#btn-run').click()
    else await page.locator(`.ex-row[data-name="${name}"]`).click()
    const button = page.getByRole('button', { name: start, exact: true })
    await expect(button).toBeVisible({ timeout: 15_000 })
    await expect.poll(() => meter.evaluate(read => read())).toBe(false)
    await button.click()
    await expectSound()
  }
})
