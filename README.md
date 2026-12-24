# RevealRow

**Buttery swipe-to-reveal actions for React lists — powered by native scroll physics, not JavaScript animation.**

[![npm version](https://img.shields.io/npm/v/@present-day/reveal-row?color=cb3837&logo=npm)](https://www.npmjs.com/package/@present-day/reveal-row)
[![CI](https://github.com/present-day/reveal-row/actions/workflows/ci.yml/badge.svg)](https://github.com/present-day/reveal-row/actions/workflows/ci.yml)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@present-day/reveal-row?label=gzip)](https://bundlephobia.com/package/@present-day/reveal-row)
[![types](https://img.shields.io/npm/types/@present-day/reveal-row)](https://www.npmjs.com/package/@present-day/reveal-row)
[![license](https://img.shields.io/npm/l/@present-day/reveal-row)](./LICENSE)

The swipe-to-reveal pattern every mobile inbox and to-do list has made second nature — as a headless React component. Swipe (or drag, or scroll) a row horizontally to reveal action buttons on the **right**, the **left**, or **both** sides, with three crisp snap positions: left · center · right.

**[▶ Try it in Storybook](https://present-day.github.io/reveal-row/)**

<img width="295" height="640" alt="RevealRow demo — swiping a list row to reveal actions" src="https://github.com/user-attachments/assets/932021d4-5224-479f-9df9-c7045bf12afb" />

## In Cue Quest

[Cue Quest](https://cue.quest), our free map of bars and billiard spots with pool tables, uses RevealRow in its notifications. Swipe a row left for Mark read, Profile and Message, or right to hide it.

<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/cue-quest-notifications.gif" width="390" alt="Cue Quest's notifications list: the first row swipes left to reveal Mark read, Profile and Message, then right to reveal a red Hide action, then closes" />

## What it looks like

Every screenshot below is a [Storybook](https://present-day.github.io/reveal-row/) story, so you can swipe the real thing.

<picture>
  <source srcset="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/options.webp" type="image/webp" />
  <img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/options.gif" width="792" alt="Six rows, each labeled with its options, swipe open and closed twice, in light mode and then dark: a right-only row reveals Delete, a left-only row reveals Pin, a row with both sides reveals Delete and then Pin, a row with three actions reveals Delete, Pin and Archive, and two cards with actionPlacement behind slide away to uncover round Share and Archive buttons, and a Pin button on the left for the second" />
</picture>

The [Overview](https://present-day.github.io/reveal-row/?path=/story/revealrow--overview) story shows the same rows.

<p>
<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/right-mode-closed.png" width="280" alt="A dark list of rows at rest, each with a small drag handle on the right edge" />
<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/right-mode-revealed.png" width="280" alt="The same list with the first row swiped left, revealing a red Delete action on the right" />
</p>

<p>
<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/behind-reveal-demo.gif" width="280" alt="Animation of a rounded row card sliding left while a round Archive button stays fixed in place behind it, then sliding back to cover them" />
<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/behind-both-sides-revealed.png" width="280" alt="Behind placement on both sides: the first card slid right to uncover a single Pin button, the second slid left to uncover Share and Archive buttons" />
</p>

## Why RevealRow?

- 🍦 **Native scroll physics** — momentum, rubber-banding, and snap come from the browser's own scroll engine (CSS scroll-snap), not a JS animation loop. It feels right because it _is_ the real thing.
- 🎨 **Headless & unstyled** — no bundled CSS. Every sub-element takes your class names, so it drops into Tailwind, CSS Modules, or plain CSS without a fight.
- 📱 **Touch, trackpad, and mouse** — one component, every input. Works inside vertically scrolling lists without gesture conflicts.
- 🪶 **Tiny & dependency-free** — just `react` and `react-dom` as peers. Tree-shakeable, `sideEffects: false`, ESM + CJS + types.
- ♿ **Accessible by default** — focus-driven reveal for keyboard users, `prefers-reduced-motion` support, configurable ARIA labels, and a click-guard so a swipe never fires an accidental row activation.
- 🎛️ **Fully controllable** — imperative ref API (`reveal('left')`, `close()`), settled-position callbacks, and a `disabled`/`isActive` protocol for coordinating whole lists.

## Install

```bash
bun add @present-day/reveal-row
# or
npm i @present-day/reveal-row
```

Peer dependencies: `react`, `react-dom` (v18 or v19).

## Quick start

```tsx
import { RevealRow } from '@present-day/reveal-row'
import { useState } from 'react'

export default function App() {
  const [items, setItems] = useState(['Milk', 'Eggs', 'Bread'])

  return items.map((item) => (
    <RevealRow
      key={item}
      right={
        <button onClick={() => setItems(items.filter((i) => i !== item))}>
          Delete {item}
        </button>
      }
    >
      <p>{item}</p>
    </RevealRow>
  ))
}
```

Swipe a row left to reveal its button. Pass `left`, `right` or both:

```tsx
// Right mode — swipe left to reveal
<RevealRow right={<button onClick={handleDelete}>Delete</button>}>
  <MyRowContent />
</RevealRow>

// Left mode — swipe right to reveal
<RevealRow left={<button onClick={handlePin}>Pin</button>}>
  <MyRowContent />
</RevealRow>

// Both modes — swipe either direction
<RevealRow
  left={<button onClick={handlePin}>Pin</button>}
  right={<button onClick={handleDelete}>Delete</button>}
>
  <MyRowContent />
</RevealRow>
```

<p>
<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/left-mode-revealed.png" width="280" alt="Left mode: the first row swiped right, revealing a blue Pin action on the left" />
<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/both-mode.png" width="280" alt="Both mode: the first row swiped right to reveal Pin, the second swiped left to reveal Delete" />
</p>

## Multiple actions per side

A side slot is a single column that **auto-sizes to its content** (with an 88px floor) — to show several buttons side by side (say, Delete + Pin), lay them out with flex and give each button its own width. No math required:

```tsx
;<RevealRow
  right={
    <div style={{ display: 'flex', height: '100%' }}>
      <button style={{ width: 88 }} onClick={handleDelete}>
        Delete
      </button>
      <button style={{ width: 88 }} onClick={handlePin}>
        Pin
      </button>
    </div>
  }
>
  <MyRowContent />
</RevealRow>
```

<p>
<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/multiple-actions.png" width="280" alt="A row swiped left to reveal two side-by-side actions, a red Delete and an amber Pin" />
</p>

Passing `actionWidthLeft`/`actionWidthRight` a number still gives you a fixed-width column, exactly as before.

**[▶ See it live in Storybook](https://present-day.github.io/reveal-row/?path=/story/revealrow--multiple-actions)** under "Multiple Actions".

## Accessibility

- **Focus-driven reveal** — tabbing into an off-screen action button snaps that side cleanly into view (instead of the browser's un-snapped scroll-into-view). When focus leaves the row, a focus-initiated reveal closes again — so keyboard users never leave rows stuck open. Swipe-opened rows are not affected by focus loss.
- **Reduced motion** — preset animations become instant under `prefers-reduced-motion: reduce`. An explicit `animationConfig` is treated as an intentional override and left untouched.
- **State hooks for styling and testing** — the root carries `data-reveal-position="left | center | right"` (settled position) alongside `data-reveal-mode`.
- **Screen readers** — the drag handle is decorative (`aria-hidden`) with a configurable sr-only description (`handleAriaLabel`).
- **Discoverable gesture** — tapping or clicking the handle briefly peeks the actions and springs back (released before the snap point), teaching the swipe without committing to a revealed state. Disable with `peekOnHandleTap={false}`; it's skipped automatically under reduced motion or `animationPreset="none"`.

## Behind reveal

By default the action columns sit in the scroll track, so they slide into view _alongside_ the row. Set `actionPlacement="behind"` for the other pattern (the iOS Messages / Claude session list): the whole row slides away and the actions stay put, already in place underneath it.

```tsx
;<RevealRow
  actionPlacement="behind"
  classNames={{ main: 'px-4 py-1.5' }}
  right={
    <div className="flex h-full items-center gap-3 px-4">
      <button aria-label="Edit" onClick={handleEdit}>
        ✎
      </button>
      <button aria-label="Archive" onClick={handleArchive}>
        🗄
      </button>
    </div>
  }
>
  <div className="rounded-3xl bg-zinc-950 p-5">Row content</div>
</RevealRow>
```

<p>
<img src="https://raw.githubusercontent.com/present-day/reveal-row/main/docs/images/behind-right-revealed.png" width="280" alt="Behind placement: the first card slid left past the edge, uncovering a round Archive button that stays fixed on the list background" />
</p>

Works with `left`, `right` and `both`, fixed or content-sized columns, and keeps everything else: scroll-snap feel, `onRevealChange`, the ref API, handle peek, focus-driven reveal, `disabled`, `isActive` and reduced motion.

- **How it works** — the action columns stay in the same scroll track (so scroll width, snapping and hit testing are the native ones) but are `position: sticky` to the scrollport edge and layered under the main column. Because they are real elements in the scroller, a revealed button is clickable with no gesture code of its own.
- **Cover the actions** — the actions are always rendered, so whatever should hide them while the row is closed needs an opaque background. Put the background on your row content, and keep any gutter as `padding` on `classNames.main` (a transparent area would show the buttons through it). Leave at least a gutter's width of padding inside the action column on the outer side.
- **Accessibility is unchanged** — as with `inline`, covered actions are neither `inert` nor `aria-hidden`; tabbing to one reveals it.

## Modes

| `mode`  | Slots used         | Resting ("closed") scroll                |
| ------- | ------------------ | ---------------------------------------- |
| `right` | `right` only       | `scrollLeft = 0` (left edge)             |
| `left`  | `left` only        | `scrollLeft = wL` (after leading column) |
| `both`  | `left` and `right` | `scrollLeft = wL` (main fills viewport)  |

Omit `mode` and it's inferred: both slots → `both`, only `left` → `left`, otherwise `right`.

## Props

| Prop                | Type                            | Default                                   | Description                                                                                                                       |
| ------------------- | ------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `children`          | `ReactNode`                     | —                                         | Primary row content                                                                                                               |
| `left`              | `ReactNode`                     | —                                         | Leading action column                                                                                                             |
| `right`             | `ReactNode`                     | —                                         | Trailing action column                                                                                                            |
| `mode`              | `'left' \| 'right' \| 'both'`   | inferred                                  | Override mode detection                                                                                                           |
| `actionPlacement`   | `'inline' \| 'behind'`          | `'inline'`                                | `behind` pins the actions under the row, which slides away to uncover them (see [Behind reveal](#behind-reveal))                  |
| `actionWidthLeft`   | `number`                        | auto (min 88px)                           | Fixed width (px) of the left column; omit to size to content                                                                      |
| `actionWidthRight`  | `number`                        | auto (min 88px)                           | Fixed width (px) of the right column; omit to size to content                                                                     |
| `classNames`        | `RevealRowClassNames`           | `{}`                                      | Class names for each sub-element                                                                                                  |
| `showHandle`        | `boolean`                       | `true`                                    | Render the default 6-dot drag affordance                                                                                          |
| `handle`            | `ReactNode`                     | —                                         | Replace the default handle with custom content. A button in it gets its clicks; the row peeks too unless `peekOnHandleTap` is off |
| `handlePosition`    | `'start' \| 'end'`              | `'start'` in left mode, `'end'` otherwise | Where the handle strip sits in the row                                                                                            |
| `handleTitle`       | `string`                        | `'Drag horizontally…'`                    | Tooltip on the default handle                                                                                                     |
| `handleAriaLabel`   | `string`                        | `'Drag horizontally…'`                    | Screen-reader text on the default handle                                                                                          |
| `peekOnHandleTap`   | `boolean`                       | `true`                                    | Tapping the handle briefly peeks the actions and springs back, hinting at the swipe gesture                                       |
| `onRevealChange`    | `(pos: RevealPosition) => void` | —                                         | Fires when the settled position changes (debounced)                                                                               |
| `onScroll`          | `UIEventHandler`                | —                                         | Raw scroll events                                                                                                                 |
| `disabled`          | `boolean`                       | `false`                                   | Disables swiping                                                                                                                  |
| `resetWhenDisabled` | `boolean`                       | `true`                                    | Snap closed when `disabled` becomes true                                                                                          |
| `isActive`          | `boolean`                       | `false`                                   | Snap closed (e.g. another row was selected)                                                                                       |
| `className`         | `string`                        | —                                         | Added to the root scroll element                                                                                                  |
| `style`             | `CSSProperties`                 | —                                         | Added to the root scroll element                                                                                                  |

## Ref API

```tsx
const ref = useRef<RevealRowHandle>(null)

<RevealRow ref={ref} right={<DeleteButton />}>
  <MyRowContent />
</RevealRow>

// Programmatic control
ref.current?.close()                    // snap to center
ref.current?.reveal('left')            // snap to left action
ref.current?.reveal('right')           // snap to right action
ref.current?.reveal('center')          // alias for close
```

## Styling with classNames

All sub-elements accept class names, so styling is entirely yours:

```tsx
<RevealRow
  classNames={{
    root: 'my-row',          // scroll container
    main: 'my-row__main',    // main content track
    mainInner: '',           // flex wrapper inside main
    left: 'my-row__left',   // left action column
    right: 'my-row__right', // right action column
    handleContainer: '',    // outer handle strip
    handleIcon: '',         // icon wrapper inside handle
  }}
>
```

## Integration notes

**Nested vertical scroll** — the root uses `touch-action: pan-x pan-y` so a parent list can still scroll vertically.

**Overscroll / browser back gestures** — if horizontal swipes compete with iOS back or macOS trackpad history navigation, set `overscroll-behavior-x: none` on a suitable ancestor (e.g. a full-screen container).

**Preventing row activation on swipe** — the component guards against triggering a click after a horizontal drag. If you wrap the row in a command palette item or similar, keep the built-in `onClickCapture` behaviour intact, or replicate it.

**Focus styles** — the row root is a scroll container, and CSS clips anything drawn outside the scrollport, including focus outlines (on both axes). Draw focus rings _inward_ on action buttons and row content: `outline-offset: -2px`, or Tailwind's `focus-visible:ring-2 focus-visible:ring-inset`.

**Single-axis scrolling** — the root pins `overflow-y: hidden` so rows only ever scroll horizontally; vertical overflow clips instead of scrolling.

**Rounded list corners** — don't rely on a parent's `overflow: hidden` + `border-radius` to clip action buttons: scroll containers are composited on their own layers, and browsers can skip ancestor rounded clipping mid-scroll, exposing square button corners. Instead, put the matching radius on the buttons that touch the container's edges — the outermost button of the group, on the first and last rows only. Drive it from a token so the radius stays in one place:

```css
:root {
  --row-radius: 12px;
}
.list {
  border-radius: var(--row-radius);
}
.list > :first-child [data-reveal-row-right] button:last-child {
  border-top-right-radius: var(--row-radius);
}
.list > :last-child [data-reveal-row-right] button:last-child {
  border-bottom-right-radius: var(--row-radius);
}
.list > :first-child [data-reveal-row-left] button:first-child {
  border-top-left-radius: var(--row-radius);
}
.list > :last-child [data-reveal-row-left] button:first-child {
  border-bottom-left-radius: var(--row-radius);
}
```

The stories implement the same idea with an index-aware helper (`edgeCorners` in `stories/demo.tsx`).

## CSS tokens

The component is headless, but its one built-in dimension is themeable via a CSS custom property:

| Token                           | Default | Effect                                                                              |
| ------------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `--reveal-row-action-min-width` | `88px`  | Minimum width of an auto-sized action column (the floor under content-based sizing) |

Set it on `:root` or any ancestor: `[data-reveal-mode] { --reveal-row-action-min-width: 72px; }`. Explicit `actionWidthLeft`/`actionWidthRight` props bypass the token. The stories layer their own tokens on top (`--row-radius`, `--action-width`) in `stories/demo.css` — retheme everything from one place.

## Development

```bash
bun run storybook   # http://localhost:6006 (toolbar: Theme)
bun run test
bun run build
bun run test:e2e   # Chromium, Firefox and WebKit; run `bunx playwright install` once first
bun run test:size   # fails when the gzipped size is over its budget
```

**Testing on a phone** — swipe gestures are easiest to judge without the Storybook manager UI around the story. Open a story's standalone iframe instead, e.g. `http://<your-lan-ip>:6006/iframe.html?id=revealrow--multiple-actions` locally, or [the deployed one](https://present-day.github.io/reveal-row/iframe.html?id=revealrow--multiple-actions). Every story shows its own event log at the bottom of the screen.

## Publishing (maintainers)

Commits on `main` that start with `fix:` or `feat:` keep a release pull request open, with the next version and `CHANGELOG.md`. Merging it tags the release and publishes it from the same `publish-npm.yml` run, through npm trusted publishing (OIDC, no token). The release pull request is opened by GitHub Actions, so CI does not run on it; `main` has already passed. A `vX.Y.Z` tag pushed by hand still publishes.

## Made by Present Day

[Present Day](https://present.day) is a small New York studio that designs and builds apps that ship. See what else we've made, or hire us to build yours, at [present.day](https://present.day).

## License

[MIT](./LICENSE) © [Present Day](https://present.day)
