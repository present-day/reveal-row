import { expect, type Page, test } from '@playwright/test'
import { finger, random, randomSeeds } from './helpers'

const QUERIES = [
  '',
  'behind',
  'slow',
  'dir=rtl',
  'side=right',
  'dir=rtl&behind',
  'slow&behind',
]
const BUTTONS = ['Reveal right', 'Close'] as const
const GAPS = [0, 8, 20, 40, 80, 150, 250, 400, 700]

/** Presses each button from the page, waiting its gap in ms afterwards. */
const press = (page: Page, presses: (readonly [string, number])[]) =>
  page.evaluate(async (presses) => {
    for (const [name, gap] of presses) {
      for (const button of document.querySelectorAll('button'))
        if (button.textContent?.trim() === name) {
          button.click()
          break
        }
      if (gap) await new Promise((resolve) => setTimeout(resolve, gap))
    }
  }, presses)

const read = (page: Page) =>
  page.evaluate(() => {
    const content = (row: number) =>
      document
        .querySelector(`.list li:nth-child(${row}) .content`)
        ?.getBoundingClientRect() ?? new DOMRect()
    const widthOf = (names: string[]) =>
      [...document.querySelectorAll('.list li:first-child button.action')]
        .filter((button) => names.includes(button.textContent ?? ''))
        .reduce((sum, button) => sum + button.getBoundingClientRect().width, 0)
    const list =
      document.querySelector('.list')?.getBoundingClientRect() ?? new DOMRect()
    const first = content(1)
    const reported = (
      document.querySelector('[data-testid=log]')?.textContent ?? ''
    )
      .split(',')
      .filter((line) => ['left', 'right', 'center'].includes(line))
    return {
      moved: Math.abs(Math.round(first.left - content(5).left)),
      right: Math.round(widthOf(['Archive', 'Delete'])),
      left: Math.round(widthOf(['Pin'])),
      reported: reported[reported.length - 1] ?? 'center',
      grip: {
        x: Math.min(
          list.right - 60,
          Math.max(list.left + 60, (first.left + first.right) / 2),
        ),
        y: (first.top + first.bottom) / 2,
      },
      width: innerWidth,
    }
  })

/** What is wrong with a row at rest, if anything. */
function wrong(
  { moved, right, left, reported }: Awaited<ReturnType<typeof read>>,
  expected: string | null,
) {
  const near = (width: number) => Math.abs(moved - width) <= 2
  let at = 'between stops'
  if (moved <= 2) at = 'center'
  else if (near(right) && reported === 'right') at = 'right'
  else if (near(left) && reported === 'left') at = 'left'
  else if (near(right) || near(left)) at = 'a stop'
  if (at === 'between stops') return at
  if (at !== reported) return `at ${at}, but reported ${reported}`
  if (expected && at !== expected) return `at ${at}, not ${expected}`
  return null
}

for (const seed of randomSeeds()) {
  test(`random use, seed ${seed}`, async ({ page }, { project }) => {
    const { below, pick } = random(seed)
    const query = pick(QUERIES)
    const log: string[] = []
    let expected: string | null = null
    await page.goto(`/?${query}`)

    const steps = 3 + below(6)
    if (project.name !== 'touch') {
      const presses = Array.from(
        { length: steps },
        () => [pick(BUTTONS), pick(GAPS)] as const,
      )
      log.push(...presses.map(([name, gap]) => `${name}, ${gap}ms`))
      await press(page, presses)
      expected = presses[steps - 1]?.[0] === 'Close' ? 'center' : 'right'
    } else {
      const touching = await finger(page)
      for (let step = 0; step < steps; step++) {
        if (below(10) < 3) {
          const name = pick(BUTTONS)
          log.push(name)
          await press(page, [[name, 0]])
        } else {
          const { grip, width } = await read(page)
          const by = pick([-260, -120, -40, 40, 120, 260])
          const moves = 1 + below(8)
          const held = below(8) === 0 ? pick(BUTTONS) : null
          log.push(`swipe ${by} in ${moves}${held ? `, ${held} held` : ''}`)
          await touching.down(grip)
          await touching.move(
            { x: Math.min(width - 2, Math.max(2, grip.x + by)), y: grip.y },
            moves,
          )
          if (held) await press(page, [[held, 0]])
          await touching.up()
        }
        const gap = pick([0, 15, 50, 120, 250, 600])
        log.push(`${gap}ms`)
        await page.waitForTimeout(gap)
      }
    }

    let found: string | null = null
    for (let calm = 0, reads = 0; calm < 5 && reads < 30; reads++) {
      await page.waitForTimeout(150)
      found = wrong(await read(page), expected)
      calm = found ? 0 : calm + 1
    }
    expect(
      found,
      `random use failed: seed ${seed} in ${project.name} (?${query}) ended ${found}: ${log.join(', ')}`,
    ).toBeNull()
  })
}
