import { RevealRow, type RevealRowHandle } from '@present-day/reveal-row'
import * as React from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './style.css'
import { ssrTree } from './tree.mjs'

const params = new URLSearchParams(location.search)
document.documentElement.dir = params.get('dir') ?? 'ltr'
document.documentElement.style.fontSize = params.get('text') ?? ''

const side = params.get('side') ?? 'both'
const placement = params.has('behind') ? 'behind' : 'inline'
const names = Array.from({ length: 20 }, (_, i) => `Message ${i + 1}`)

function Row({
  name,
  say,
  handle,
}: {
  name: string
  say: (line: string) => void
  handle?: React.Ref<RevealRowHandle>
}) {
  const [touched, setTouched] = React.useState(0)
  const action = (label: string) => (
    <button
      type="button"
      className="action"
      aria-label={`${label} ${name}`}
      onClick={() => say(`${label} ${name}`)}
    >
      {label}
    </button>
  )
  return (
    <RevealRow
      ref={handle}
      actionPlacement={placement}
      disabled={params.has('disabled')}
      resetWhenDisabled={false}
      handle={
        params.has('handle') ? (
          <button type="button" onClick={() => say(`Menu ${name}`)}>
            Menu {name}
          </button>
        ) : undefined
      }
      animationConfig={
        params.has('slow') ? { duration: 1000, easing: 'ease-out' } : undefined
      }
      onRevealChange={(position) => say(position)}
      left={
        side !== 'right' ? (
          <div className="actions">{action('Pin')}</div>
        ) : undefined
      }
      right={
        side !== 'left' ? (
          <div className="actions">
            {action('Archive')}
            {action('Delete')}
          </div>
        ) : undefined
      }
    >
      <button
        type="button"
        className="content"
        onTouchStart={() => params.has('remount') && setTouched(touched + 1)}
        onClick={() => say(`Open ${name}`)}
      >
        <span key={touched}>{name}</span>
      </button>
    </RevealRow>
  )
}

function Demo() {
  const [lines, setLines] = React.useState<string[]>([])
  const first = React.useRef<RevealRowHandle>(null)
  const say = React.useCallback(
    (line: string) => setLines((all) => [...all, line]),
    [],
  )
  return (
    <>
      <h1>Inbox</h1>
      <ul className="list" data-testid="list">
        {names.map((name, i) => (
          <li key={name}>
            <Row name={name} say={say} handle={i === 0 ? first : undefined} />
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => first.current?.reveal('right')}>
        Reveal right
      </button>
      <button type="button" onClick={() => first.current?.close()}>
        Close
      </button>
      <output data-testid="log">{lines.join(',')}</output>
    </>
  )
}

const root = document.getElementById('root') as HTMLElement
const ssr = (window as { ssrHtml?: string }).ssrHtml
if (ssr) {
  root.innerHTML = ssr
  hydrateRoot(root, ssrTree(React, { RevealRow }), {
    onRecoverableError: (error) => console.error(error),
  })
} else {
  createRoot(root).render(<Demo />)
}
