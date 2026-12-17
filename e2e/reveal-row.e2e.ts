import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { expect, type Locator, type Page, test } from '@playwright/test'
import {
  centerOf,
  expectNoAxeViolations,
  expectOnScreen,
  finger,
  settled,
  swipe,
} from './helpers'

const row = (page: Page, n = 0) => page.locator('[data-reveal-mode]').nth(n)
const main = (page: Page, n = 0) =>
  row(page, n).locator('[data-reveal-row-main]')
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })

/** Every part of the target is inside the row and the screen. */
async function expectShown(target: Locator) {
  const clipped = await target.evaluate((el) => {
    const a = el.getBoundingClientRect()
    const b = (
      el.closest('[data-reveal-mode]') as HTMLElement
    ).getBoundingClientRect()
    return Math.max(b.left - a.left, a.right - b.right, b.top - a.top)
  })
  expect(clipped).toBeLessThanOrEqual(1)
  await expectOnScreen(target)
}

async function expectPosition(page: Page, position: string, n = 0) {
  await expect(row(page, n)).toHaveAttribute('data-reveal-position', position)
  await settled(row(page, n))
  await expect(row(page, n)).toHaveAttribute('data-reveal-position', position)
  if (position === 'center') await expectShown(main(page, n))
}

async function tabTo(page: Page, name: string, key = 'Tab') {
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press(key)
    const focused = await button(page, name).evaluate(
      (el) => el === document.activeElement,
    )
    if (focused) return
  }
  throw new Error(`Tab never reached ${name}`)
}

test.describe('gesture', () => {
  for (const query of ['/?', '/?behind&'])
    test(`a swipe reveals each side (${query})`, async ({ page }, {
      project,
    }) => {
      test.skip(project.name !== 'touch')
      await page.goto(query)
      const { x, y } = await centerOf(row(page))
      await swipe(page, { x: x + 80, y }, { x: x - 80, y })
      await expectPosition(page, 'right')
      await expectShown(button(page, 'Delete Message 1'))
      await swipe(page, { x: x - 70, y }, { x: x + 70, y })
      await expectPosition(page, 'center')
      await swipe(page, { x: x - 80, y }, { x: x + 80, y })
      await expectPosition(page, 'left')
      await expectShown(button(page, 'Pin Message 1'))
    })

  test('a hard flick closes the row without opening the other side', async ({
    page,
  }, { project }) => {
    test.skip(project.name !== 'touch')
    await page.goto('/')
    await button(page, 'Reveal right').tap()
    await expectPosition(page, 'right')
    const { x, y } = await centerOf(row(page))
    await swipe(page, { x: x - 60, y }, { x: x + 60, y }, 3)
    await expectPosition(page, 'center')
  })

  test('a horizontal wheel reveals the actions', async ({ page }, {
    project,
  }) => {
    test.skip(project.name === 'touch')
    await page.goto('/')
    await row(page).hover()
    await page.mouse.wheel(170, 0)
    await expectPosition(page, 'right')
    await button(page, 'Delete Message 1').click()
    await expect(page.getByTestId('log')).toContainText('Delete Message 1')
  })

  test('a swipe never opens the message', async ({ page }, { project }) => {
    test.skip(project.name !== 'touch')
    await page.goto('/')
    const { x, y } = await centerOf(row(page))
    await swipe(page, { x: x + 80, y }, { x: x - 80, y })
    await expectPosition(page, 'right')
    await expect(page.getByTestId('log')).not.toContainText('Open')
  })

  test('a vertical swipe on a row scrolls the list', async ({ page }, {
    project,
  }) => {
    test.skip(project.name !== 'touch')
    await page.goto('/')
    const { x, y } = await centerOf(row(page, 4))
    await swipe(page, { x, y }, { x, y: y - 150 })
    await expect
      .poll(() => page.getByTestId('list').evaluate((el) => el.scrollTop))
      .toBeGreaterThan(80)
    await expect(row(page, 4)).toHaveAttribute('data-reveal-position', 'center')
  })

  test('a tap on the message opens it', async ({ page }) => {
    await page.goto('/')
    await button(page, 'Message 1').click()
    await expect(page.getByTestId('log')).toContainText('Open Message 1')
  })
})

test.describe('keyboard', () => {
  for (const query of ['/?', '/?behind&'])
    test(`each stop is fully visible and works (${query})`, async ({
      page,
    }) => {
      await page.goto(query)
      const stops = [
        ['Pin Message 1', 'left', 'Pin Message 1'],
        ['Message 1', 'center', 'Open Message 1'],
        ['Archive Message 1', 'right', 'Archive Message 1'],
        ['Delete Message 1', 'right', 'Delete Message 1'],
      ] as const
      for (const [name, position, result] of stops) {
        await tabTo(page, name)
        await expectPosition(page, position)
        await expectShown(button(page, name))
        await page.keyboard.press('Enter')
        await expect(page.getByTestId('log')).toContainText(result)
      }
      await tabTo(page, 'Pin Message 2')
      await expectPosition(page, 'center')
      await tabTo(page, 'Delete Message 1', 'Shift+Tab')
      await expectPosition(page, 'right')
      await expectShown(button(page, 'Delete Message 1'))
    })
})

test('a custom handle gets its click and key press', async ({ page }) => {
  await page.goto('/?handle')
  await button(page, 'Menu Message 1').click()
  await expect(page.getByTestId('log')).toContainText('Menu Message 1')
  await page.waitForTimeout(1000)
  await expectPosition(page, 'center')
  await button(page, 'Menu Message 2').press('Enter')
  await expect(page.getByTestId('log')).toContainText('Menu Message 2')
})

test('a row itself is not a keyboard stop', async ({ page }) => {
  await page.goto('/')
  const onRow = () =>
    page.evaluate(() =>
      document.activeElement?.hasAttribute('data-reveal-position'),
    )
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab')
    expect(await onRow()).toBe(false)
  }
})

test.describe('interrupting', () => {
  test('a finger takes over a reveal under way', async ({ page }, {
    project,
  }) => {
    test.skip(project.name !== 'touch')
    await page.goto('/?slow')
    const { x, y } = await centerOf(row(page))
    await button(page, 'Reveal right').click()
    await page.waitForTimeout(200)
    const touch = await finger(page)
    await touch.down({ x, y })
    await touch.move({ x: x + 60, y }, 6)
    const read = () => row(page).evaluate((el) => el.scrollLeft)
    const held = await read()
    await page.waitForTimeout(400)
    expect(Math.abs((await read()) - held)).toBeLessThanOrEqual(2)
    await touch.up()
    await page.waitForTimeout(800)
    await expectPosition(page, 'center')
  })

  test('a finger back down before the row settles holds it', async ({ page }, {
    project,
  }) => {
    test.skip(project.name !== 'touch')
    await page.goto('/?slow')
    const { x, y } = await centerOf(row(page))
    await button(page, 'Reveal right').click()
    await page.waitForTimeout(200)
    await swipe(page, { x, y }, { x: x + 30, y }, 4)
    await page.waitForTimeout(40)
    const touch = await finger(page)
    await touch.down({ x, y })
    await page.waitForTimeout(50)
    const read = () => row(page).evaluate((el) => el.scrollLeft)
    const held = await read()
    await page.waitForTimeout(600)
    expect(Math.abs((await read()) - held)).toBeLessThanOrEqual(1)
    await touch.up()
  })

  test('a wheel takes over a reveal under way', async ({ page }, {
    project,
  }) => {
    test.skip(project.name === 'touch')
    await page.goto('/?slow')
    await row(page).hover()
    await button(page, 'Reveal right').evaluate((el: HTMLElement) => el.click())
    await page.waitForTimeout(200)
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(-40, 0)
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(1200)
    await settled(row(page))
    await expect(row(page)).not.toHaveAttribute('data-reveal-position', 'right')
  })

  for (const query of ['/?slow', '/?slow&disabled'])
    test(`a tap doesn't stop a reveal (${query})`, async ({ page }, {
      project,
    }) => {
      test.skip(project.name !== 'touch')
      await page.goto(query)
      const { x, y } = await centerOf(row(page))
      await button(page, 'Reveal right').evaluate((el: HTMLElement) =>
        el.click(),
      )
      await page.waitForTimeout(200)
      await page.touchscreen.tap(x, y)
      await page.waitForTimeout(1500)
      await expectPosition(page, 'right')
    })

  test('lets go when the touched element is gone', async ({ page }, {
    project,
  }) => {
    test.skip(project.name !== 'touch')
    await page.goto('/?slow&remount')
    const { x, y } = await centerOf(
      page.getByText('Message 1', { exact: true }),
    )
    await button(page, 'Reveal right').evaluate((el: HTMLElement) => el.click())
    await page.waitForTimeout(150)
    const touch = await finger(page)
    await touch.down({ x, y })
    await page.waitForTimeout(100)
    await touch.up()
    await page.waitForTimeout(1500)
    await expectPosition(page, 'right')
    await expect(row(page)).toHaveCSS('scroll-snap-type', 'x mandatory')
  })

  test('closing mid-reveal closes', async ({ page }) => {
    await page.goto('/?slow')
    await button(page, 'Reveal right').evaluate((el: HTMLElement) => el.click())
    await page.waitForTimeout(200)
    await button(page, 'Close').evaluate((el: HTMLElement) => el.click())
    await page.waitForTimeout(1300)
    await expectPosition(page, 'center')
  })
})

test('reduced motion reveals at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const at = await button(page, 'Reveal right').evaluate(
    async (el: HTMLElement) => {
      el.click()
      await new Promise(requestAnimationFrame)
      const row = document.querySelector('[data-reveal-mode]') as HTMLElement
      return row.scrollWidth - row.clientWidth - row.scrollLeft
    },
  )
  expect(at).toBeLessThanOrEqual(1)
  await expectPosition(page, 'right')
})

test.describe('right to left', () => {
  test('rests closed', async ({ page }) => {
    for (const query of [
      '/?dir=rtl',
      '/?dir=rtl&side=left',
      '/?dir=rtl&side=right',
    ]) {
      await page.goto(query)
      await expectPosition(page, 'center')
    }
  })

  test('reveals and closes from code', async ({ page }) => {
    await page.goto('/?dir=rtl')
    await button(page, 'Reveal right').click()
    await expectPosition(page, 'right')
    await expectShown(button(page, 'Delete Message 1'))
    await button(page, 'Close').click()
    await expectPosition(page, 'center')
  })

  test('each keyboard stop is visible', async ({ page }) => {
    await page.goto('/?dir=rtl')
    for (const name of ['Pin Message 1', 'Message 1', 'Delete Message 1']) {
      await tabTo(page, name)
      await page.waitForTimeout(400)
      await settled(row(page))
      await expectShown(button(page, name))
    }
  })
})

test("the handle's hidden label takes no room", async ({ page }) => {
  await page.goto('/')
  const strip = page.locator('[data-reveal-row-handle]').first()
  const width = () => strip.evaluate((el) => el.getBoundingClientRect().width)
  const before = await width()
  await page.addStyleTag({
    content: '[data-reveal-row-handle] { gap: 12px }',
  })
  expect(await width()).toBe(before)
})

test('rows never make the page scroll sideways', async ({ page }) => {
  for (const query of ['/', '/?dir=rtl', '/?side=left', '/?side=right']) {
    await page.goto(query)
    await settled(row(page))
    const extra = await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement
      return scrollWidth - clientWidth
    })
    expect(extra, query).toBeLessThanOrEqual(0)
  }
})

test('is usable on a 568x320 screen', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await page.goto('/')
  await button(page, 'Reveal right').click()
  await expectPosition(page, 'right')
  await expectShown(button(page, 'Delete Message 1'))
  await expectNoAxeViolations(page)
})

test('actions fit with text at 200%', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?text=200%25')
  await button(page, 'Reveal right').click()
  await expectPosition(page, 'right')
  for (const name of ['Archive Message 1', 'Delete Message 1']) {
    await expectShown(button(page, name))
    const cut = await button(page, name).evaluate(
      (el) => el.scrollWidth - el.clientWidth,
    )
    expect(cut).toBeLessThanOrEqual(1)
  }
})

test.describe('semantics', () => {
  for (const query of [
    '/?',
    '/?behind&',
    '/?side=left&',
    '/?side=right&',
    '/?dir=rtl&',
  ])
    test(`no axe violations at ${query}`, async ({ page }) => {
      await page.goto(query)
      await settled(row(page))
      await expectNoAxeViolations(page)
      await button(page, 'Reveal right').click()
      await settled(row(page))
      await expectNoAxeViolations(page)
    })

  test('every action is in the accessibility tree while closed', async ({
    page,
  }) => {
    await page.goto('/')
    for (const name of ['Pin Message 1', 'Archive Message 1', 'Message 1'])
      await expect(button(page, name)).toBeAttached()
  })
})

test.describe('server rendering', () => {
  const render = (load: string) =>
    execFileSync(
      'node',
      [
        '--input-type=module',
        '-e',
        `import * as React from 'react'
         import { renderToString } from 'react-dom/server'
         import { createRequire } from 'node:module'
         import { ssrTree } from './e2e/app/tree.mjs'
         const require = createRequire(import.meta.url)
         const lib = ${load}
         process.stdout.write(renderToString(ssrTree(React, lib)))`,
      ],
      { cwd: path.join(__dirname, '..'), encoding: 'utf8' },
    )

  test('loads and renders in Node, as ESM and CommonJS', () => {
    const html = render(`await import('./dist/index.mjs')`)
    expect(html).toContain('data-reveal-mode="both"')
    expect(render(`require('./dist/index.js')`)).toBe(html)
  })

  test('hydrates without a mismatch', async ({ page }) => {
    const problems: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text())
    })
    page.on('pageerror', (error) => problems.push(error.message))
    const html = render(`await import('./dist/index.mjs')`)
    await page.addInitScript((value) => {
      ;(window as { ssrHtml?: string }).ssrHtml = value
    }, html)
    await page.goto('/')
    await expectPosition(page, 'center')
    expect(problems).toEqual([])
  })
})
