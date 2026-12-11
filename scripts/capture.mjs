// Captures README screenshots and a short demo GIF from the production build.
// Usage: npm run build && npx vite preview --port 4173 & node scripts/capture.mjs
import { writeFileSync } from 'node:fs'
import { chromium, devices } from '@playwright/test'
import gifenc from 'gifenc'
import { PNG } from 'pngjs'

const { GIFEncoder, quantize, applyPalette } = gifenc
const BASE = process.env.CAPTURE_URL ?? 'http://localhost:4173/'
const OUT = 'docs/screenshots'

const browser = await chromium.launch()

async function shoot(page, name, opts = {}) {
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/${name}.png`, ...opts })
  console.log('saved', name)
}

// Desktop screenshots
{
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 }, locale: 'en-GB' })
  await page.goto(BASE)
  await page.getByText('Showing 20 of 20').waitFor()
  await shoot(page, 'ward-list')

  await page.goto(`${BASE}#/patients/pat-2`)
  await page.getByRole('button', { name: 'Suggest draft' }).click()
  await page.getByText('Draft — review required').waitFor()
  await shoot(page, 'patient-draft')

  await page
    .getByRole('region', { name: 'Patient summary' })
    .getByRole('button', { name: /^Source: Respiration/ })
    .first()
    .click()
  await page.waitForTimeout(800)
  await shoot(page, 'citation-highlight')

  await page.getByRole('button', { name: 'de', exact: true }).click()
  await page.goto(BASE)
  await page.getByText(/von 20 angezeigt/).waitFor()
  await shoot(page, 'ward-list-de')
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.close()
}

// Tablet screenshot
{
  const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], locale: 'en-GB' })
  const page = await ctx.newPage()
  await page.goto(`${BASE}#/patients/pat-3`)
  await page.getByRole('heading', { name: 'NEWS2 (latest observations)' }).waitFor()
  await shoot(page, 'ipad-patient')
  await ctx.close()
}

// Demo GIF: frames of the core flow
{
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, locale: 'en-GB' })
  const frames = []
  const frame = async (holdMs) => {
    await page.waitForTimeout(350)
    frames.push({ png: PNG.sync.read(await page.screenshot()), delay: holdMs })
  }
  await page.goto(BASE)
  await page.getByText('Showing 20 of 20').waitFor()
  await frame(2200)
  await page.getByRole('button', { name: /^High/ }).click()
  await frame(1800)
  await page.getByRole('listitem').first().click()
  await page.getByRole('heading', { name: 'NEWS2 (latest observations)' }).waitFor()
  await frame(2200)
  await page.getByRole('button', { name: 'Suggest draft' }).click()
  await page.getByText('Draft — review required').waitFor()
  await frame(2400)
  await page
    .getByRole('region', { name: 'Patient summary' })
    .getByRole('button', { name: /^Source: Pulse/ })
    .first()
    .click()
  await page.waitForTimeout(700)
  await frame(2200)
  await page
    .getByRole('region', { name: 'Illness severity' })
    .getByRole('button', { name: /^Accept/ })
    .click()
  await page
    .getByRole('region', { name: 'Patient summary' })
    .getByRole('button', { name: /^Accept/ })
    .click()
  await page.getByRole('textbox', { name: /Patient summary/ }).scrollIntoViewIfNeeded()
  await frame(2400)
  await page.getByRole('button', { name: 'de', exact: true }).click()
  await frame(2400)

  const { width, height } = frames[0].png
  const gif = GIFEncoder()
  for (const { png, delay } of frames) {
    const palette = quantize(png.data, 256)
    gif.writeFrame(applyPalette(png.data, palette), width, height, { palette, delay })
  }
  gif.finish()
  writeFileSync(`${OUT}/demo.gif`, gif.bytes())
  console.log('saved demo.gif', frames.length, 'frames')
  await page.close()
}

await browser.close()
