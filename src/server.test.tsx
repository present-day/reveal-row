import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const layoutEffects = vi.hoisted(() => vi.fn())
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useLayoutEffect: layoutEffects,
}))

afterEach(() => vi.unstubAllGlobals())

describe('server rendering', () => {
  it('runs no layout effect, which React 18 warns about', async () => {
    vi.stubGlobal('window', undefined)
    const { RevealRow } = await import('./RevealRow')
    expect(renderToString(<RevealRow left="Pin">Row</RevealRow>)).toContain(
      'Pin',
    )
    expect(layoutEffects).not.toHaveBeenCalled()
  })
})
