'use client'

import type {
  CSSProperties,
  FocusEvent,
  ForwardedRef,
  MouseEvent,
  TouchEvent,
  UIEvent,
  WheelEvent,
} from 'react'
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'

import { DefaultHandleIcon } from './DefaultHandleIcon'
import { getRevealFromScroll, getScrollClosed } from './getRevealFromScroll'
import {
  ACTION_PLACEMENT,
  ANIMATION_PRESET,
  ANIMATION_PRESETS,
  type AnimationConfig,
  type AnimationPreset,
  REVEAL_HANDLE_POSITION,
  REVEAL_MODE,
  REVEAL_POSITION,
  type RevealHandlePosition,
  type RevealMode,
  type RevealPosition,
  type RevealRowClassNames,
  type RevealRowHandle,
  type RevealRowProps,
} from './types'
import { useIsoLayoutEffect } from './useIsoLayoutEffect'

function cx(...parts: (string | undefined)[]) {
  return parts.filter(Boolean).join(' ')
}

function getMaxScroll(el: HTMLElement) {
  return Math.max(0, el.scrollWidth - el.clientWidth)
}

// RTL scrolls from 0 down to negative values. The row works in distance from
// the leading edge, so every read and write of scrollLeft goes through these.
function scrollSign(el: HTMLElement) {
  return getComputedStyle(el).direction === 'rtl' ? -1 : 1
}

// Safari also reports the stretch past the leading edge, as the opposite sign.
function getOffset(el: HTMLElement) {
  return Math.max(0, el.scrollLeft * scrollSign(el))
}

function setOffset(el: HTMLElement, offset: number) {
  el.scrollLeft = offset * scrollSign(el)
}

function resolveMode(
  left: RevealRowProps['left'],
  right: RevealRowProps['right'],
  mode: RevealMode | undefined,
): RevealMode {
  if (mode) return mode
  if (left != null && right != null) return REVEAL_MODE.both
  if (left != null) return REVEAL_MODE.left
  return REVEAL_MODE.right
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function resolveAnimationConfig(
  animated: boolean | AnimationPreset | AnimationConfig | undefined,
  defaultPreset: AnimationPreset,
  customConfig?: AnimationConfig,
): AnimationConfig {
  let config: AnimationConfig
  // An explicit AnimationConfig object is an intentional override and is not
  // reduced; booleans and presets defer to the OS reduced-motion setting.
  let explicit = false

  if (animated === false) {
    config = ANIMATION_PRESETS[ANIMATION_PRESET.none]
  } else if (animated === true || animated === undefined) {
    if (customConfig) {
      config = customConfig
      explicit = true
    } else {
      config = ANIMATION_PRESETS[defaultPreset]
    }
  } else if (typeof animated === 'string') {
    config = ANIMATION_PRESETS[animated]
  } else {
    config = animated
    explicit = true
  }

  if (!explicit && prefersReducedMotion()) {
    return { ...config, duration: 0 }
  }

  // Validate and clamp duration to be >= 0
  return {
    ...config,
    duration: Math.max(
      0,
      Number.isFinite(config.duration) ? config.duration : 0,
    ),
  }
}

const SCROLL_REVEAL_DEBOUNCE_MS = 64
const restEpsilon = 2

// Handle-tap peek: how far into the action column to scroll (kept well under
// the wR/2 snap threshold) and the out/return micro-animation timings.
const PEEK_FRACTION = 0.35
const PEEK_OUT_ANIMATION: AnimationConfig = {
  duration: 120,
  easing: 'ease-out',
}
const PEEK_RETURN_ANIMATION: AnimationConfig = {
  duration: 180,
  easing: 'ease-out',
}
// Past the return animation's finalize fallback (duration + 100ms), so snap is
// restored and trailing scroll events have flushed before suppression clears.
const PEEK_SETTLE_BUFFER_MS = 120

const rootScrollStyle: CSSProperties = {
  display: 'grid',
  overflowX: 'auto',
  // `overflow-x: auto` would otherwise force `overflow-y` to compute to
  // `auto` — pin it so rows only ever scroll on one axis.
  overflowY: 'hidden',
  scrollSnapType: 'x mandatory',
  scrollbarWidth: 'none',
  WebkitOverflowScrolling: 'touch',
  overscrollBehaviorX: 'contain',
  touchAction: 'pan-x pan-y',
}

const rootScrollStyleDisabled: CSSProperties = {
  ...rootScrollStyle,
  overflowX: 'hidden',
  touchAction: 'pan-y',
}

// Behind variant: the action columns stay in the scroll track (so scroll
// width, snap and hit testing are unchanged) but are sticky-pinned to the
// scrollport edge, under the main column, which scrolls away to uncover them.
// Browsers compute a sticky element's snap area from its pinned position, which
// would collapse the snap points, so the columns carry no snap alignment and
// an inert marker in each column's natural cell provides it instead. Every
// item gets an explicit cell so the markers can share one with their column.
const behindLeft: CSSProperties = {
  position: 'sticky',
  insetInlineStart: 0,
  zIndex: 0,
}
const behindRight: CSSProperties = {
  position: 'sticky',
  insetInlineEnd: 0,
  zIndex: 0,
}
const behindMain: CSSProperties = { position: 'relative', zIndex: 1 }
const behindMarker: CSSProperties = { gridRow: 1, pointerEvents: 'none' }

const snapStart: CSSProperties = { scrollSnapAlign: 'start' }
const snapEnd: CSSProperties = { scrollSnapAlign: 'end' }
// A flick that closes the row stops there instead of opening the other side.
const snapMain: CSSProperties = { ...snapStart, scrollSnapStop: 'always' }

type InnerProps = RevealRowProps & {
  forwardedRef: ForwardedRef<RevealRowHandle>
}

function RevealRowInner({
  children,
  left,
  right,
  as: Element = 'div',
  mode: modeProp,
  actionPlacement = ACTION_PLACEMENT.inline,
  actionWidthLeft: wLIn,
  actionWidthRight: wRIn,
  classNames = {} as RevealRowClassNames,
  showHandle = true,
  handle: handleOverride,
  handlePosition: handlePositionProp,
  handleTitle = 'Drag horizontally to show actions',
  handleAriaLabel = 'Drag horizontally to show actions',
  peekOnHandleTap = true,
  onRevealChange,
  onScroll: onScrollProp,
  resetWhenDisabled = true,
  disabled = false,
  isActive = false,
  className,
  style,
  animationPreset = ANIMATION_PRESET.quick,
  animationConfig,
  forwardedRef,
}: InnerProps) {
  const mode = resolveMode(left, right, modeProp)
  const behind = actionPlacement === ACTION_PLACEMENT.behind
  const hasL = mode === REVEAL_MODE.left || mode === REVEAL_MODE.both
  const hasR = mode === REVEAL_MODE.right || mode === REVEAL_MODE.both

  const handlePosition: RevealHandlePosition =
    handlePositionProp ??
    (mode === REVEAL_MODE.left
      ? REVEAL_HANDLE_POSITION.start
      : REVEAL_HANDLE_POSITION.end)

  const containerRef = useRef<HTMLElement>(null)
  const leftRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  const handleStripRef = useRef<HTMLDivElement>(null)
  const peekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastEmitted = useRef<RevealPosition | null>(null)
  const swipedRef = useRef(false)
  const focusRevealedRef = useRef(false)
  const [settledPosition, setSettledPosition] = useState<RevealPosition>(
    REVEAL_POSITION.center,
  )

  // Effective action-column widths. With an explicit prop this is a constant;
  // without one the column is content-sized (minmax(88px, max-content) track)
  // and the rendered width is read live — only ever inside handlers that
  // already read layout, so no extra reflow cost. `|| 88` covers pre-mount
  // and environments without layout.
  const getWL = useCallback(
    () => (hasL ? (wLIn ?? (leftRef.current?.offsetWidth || 88)) : 0),
    [hasL, wLIn],
  )
  const getWR = useCallback(
    () => (hasR ? (wRIn ?? (rightRef.current?.offsetWidth || 88)) : 0),
    [hasR, wRIn],
  )
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasAppliedInitialScroll = useRef(false)
  const isAnimatingRef = useRef(false)
  const rafIdRef = useRef<number | null>(null)
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const finalizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const originalSnapRef = useRef('')
  /** The user stopped an animation, so snapping is still off until they let go. */
  const takenOverRef = useRef(false)
  const takenOverAtRef = useRef(0)
  /** Finishes the animation that was taken over, if the user didn't scroll. */
  const resumeRef = useRef<() => void>(() => {})
  const touchesRef = useRef(new Set<number>())

  const readPosition = useCallback((): RevealPosition => {
    const el = containerRef.current
    if (!el) return REVEAL_POSITION.center
    return getRevealFromScroll(
      getOffset(el),
      getMaxScroll(el),
      getWL(),
      getWR(),
      mode,
    )
  }, [getWL, getWR, mode])

  // Read when it fires, so an inline callback doesn't rerun the effects that
  // close an active or disabled row.
  const onRevealChangeRef = useRef(onRevealChange)
  useEffect(() => {
    onRevealChangeRef.current = onRevealChange
  })

  const emitReveal = useCallback((position: RevealPosition) => {
    setSettledPosition(position)
    if (lastEmitted.current === position) return
    lastEmitted.current = position
    onRevealChangeRef.current?.(position)
  }, [])

  const cancelPeek = useCallback(() => {
    if (peekTimerRef.current !== null) clearTimeout(peekTimerRef.current)
    peekTimerRef.current = null
  }, [])

  const scrollToPosition = useCallback(
    (target: number, animationOptions: AnimationConfig) => {
      const el = containerRef.current
      if (!el) return

      const { duration, easing } = animationOptions
      const sign = scrollSign(el)

      // Cancel any existing animation
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current)
        settleTimerRef.current = null
      }
      if (finalizeTimerRef.current !== null) {
        clearTimeout(finalizeTimerRef.current)
        finalizeTimerRef.current = null
      }
      takenOverRef.current = false

      const finish = () => {
        el.scrollLeft = target * sign
        if (isAnimatingRef.current) {
          el.style.scrollSnapType = originalSnapRef.current || 'x mandatory'
          isAnimatingRef.current = false
        }
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current)
          rafIdRef.current = null
        }
        if (finalizeTimerRef.current !== null) {
          clearTimeout(finalizeTimerRef.current)
          finalizeTimerRef.current = null
        }
      }

      if (duration === 0) {
        finish()
        return
      }

      // Disable scroll snap during animation. Only capture the original value
      // when no animation is in flight — mid-animation it reads back our own
      // 'none' and would get restored permanently.
      if (!isAnimatingRef.current) {
        originalSnapRef.current = el.style.scrollSnapType
      }
      isAnimatingRef.current = true
      el.style.scrollSnapType = 'none'

      // rAF is frozen on hidden/occluded pages — guarantee the animation
      // completes (and snap is restored) via a timer fallback.
      finalizeTimerRef.current = setTimeout(finish, duration + 100)

      const start = getOffset(el)
      const distance = target - start
      const startTime = performance.now()

      const animate = (currentTime: number) => {
        const elapsed = currentTime - startTime
        const progress = Math.min(elapsed / duration, 1)

        let easedProgress = progress
        if (easing === 'ease-out') {
          easedProgress = 1 - (1 - progress) ** 2
        } else if (easing === 'ease-in-out') {
          easedProgress =
            progress < 0.5
              ? 2 * progress * progress
              : 1 - (-2 * progress + 2) ** 2 / 2
        } else if (easing.startsWith('cubic-bezier')) {
          // For the bounce effect, we'll use a simplified approximation
          easedProgress = progress * progress * (3 - 2 * progress)
          if (easing.includes('-0.55')) {
            // Bounce effect approximation
            easedProgress =
              progress < 0.5
                ? 4 * progress * progress * progress
                : 1 - (-2 * progress + 2) ** 3 / 2
            // Add overshoot for bounce
            if (progress > 0.7 && progress < 1) {
              easedProgress +=
                Math.sin((progress - 0.7) * Math.PI * 10) * 0.1 * (1 - progress)
            }
          }
        }

        el.scrollLeft = (start + distance * easedProgress) * sign

        if (progress < 1) {
          rafIdRef.current = requestAnimationFrame(animate)
        } else {
          rafIdRef.current = null
          finish()
        }
      }

      rafIdRef.current = requestAnimationFrame(animate)
    },
    [],
  )

  const scrollToClosed = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    cancelPeek()
    scrollToPosition(
      getScrollClosed(getWL(), getWR(), getMaxScroll(el), mode),
      ANIMATION_PRESETS.none,
    )
  }, [cancelPeek, getWL, getWR, mode, scrollToPosition])

  // Briefly scroll partway into an action column and spring back, teaching
  // the swipe affordance without committing to a revealed state. Returns
  // whether a peek actually started, so the caller can consume the click.
  const peekActions = useCallback((): boolean => {
    const el = containerRef.current
    if (!el || disabled) return false
    if (isAnimatingRef.current || peekTimerRef.current !== null) return false
    const defaultConfig = resolveAnimationConfig(
      undefined,
      animationPreset,
      animationConfig,
    )
    if (defaultConfig.duration === 0) return false

    const m = getMaxScroll(el)
    const wL = getWL()
    const wR = getWR()
    const closed = getScrollClosed(wL, wR, m, mode)
    if (Math.abs(getOffset(el) - closed) > restEpsilon) return false

    // Peek toward the handle's side when that side has actions, otherwise
    // toward whichever side exists.
    const peekRight =
      handlePosition === REVEAL_HANDLE_POSITION.end ? hasR : !hasL
    const target = peekRight
      ? Math.min(m, closed + wR * PEEK_FRACTION)
      : Math.max(0, closed - wL * PEEK_FRACTION)
    if (target === closed) return false

    scrollToPosition(target, PEEK_OUT_ANIMATION)
    peekTimerRef.current = setTimeout(() => {
      scrollToPosition(closed, PEEK_RETURN_ANIMATION)
      peekTimerRef.current = setTimeout(() => {
        peekTimerRef.current = null
        // The peek's own scrolling flags the row as swiped; the row is back
        // at rest, so don't let that eat the user's next click.
        swipedRef.current = false
      }, PEEK_RETURN_ANIMATION.duration + PEEK_SETTLE_BUFFER_MS)
    }, PEEK_OUT_ANIMATION.duration)
    return true
  }, [
    animationConfig,
    animationPreset,
    disabled,
    getWL,
    getWR,
    handlePosition,
    hasL,
    hasR,
    mode,
    scrollToPosition,
  ])

  const closeRow = useCallback(
    (animated?: boolean | AnimationPreset | AnimationConfig) => {
      const el = containerRef.current
      if (!el) return

      cancelPeek()
      resumeRef.current = () => closeRow(animated)
      const m = getMaxScroll(el)
      const closed = getScrollClosed(getWL(), getWR(), m, mode)
      const animConfig = resolveAnimationConfig(
        animated,
        animationPreset,
        animationConfig,
      )

      scrollToPosition(closed, animConfig)

      // Update position after animation or immediately if no animation
      const delay = animConfig.duration > 0 ? animConfig.duration : 0
      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current)
      }
      settleTimerRef.current = setTimeout(() => {
        emitReveal(readPosition())
        settleTimerRef.current = null
      }, delay)
    },
    [
      animationConfig,
      animationPreset,
      emitReveal,
      getWL,
      getWR,
      mode,
      readPosition,
      scrollToPosition,
    ],
  )

  const revealRow = useCallback(
    (
      position: RevealPosition,
      animated?: boolean | AnimationPreset | AnimationConfig,
    ) => {
      const el = containerRef.current
      if (!el) return
      const max = getMaxScroll(el)
      const wL = getWL()
      const wR = getWR()

      let targetScroll: number
      if (position === REVEAL_POSITION.center) {
        targetScroll = getScrollClosed(wL, wR, max, mode)
      } else if (
        position === REVEAL_POSITION.left &&
        (mode === REVEAL_MODE.left || mode === REVEAL_MODE.both)
      ) {
        targetScroll = 0
      } else if (
        position === REVEAL_POSITION.right &&
        (mode === REVEAL_MODE.right || mode === REVEAL_MODE.both)
      ) {
        targetScroll = max
      } else {
        return
      }

      const animConfig = resolveAnimationConfig(
        animated,
        animationPreset,
        animationConfig,
      )
      cancelPeek()
      resumeRef.current = () => revealRow(position, animated)
      scrollToPosition(targetScroll, animConfig)

      // Update position after animation or immediately if no animation
      const delay = animConfig.duration > 0 ? animConfig.duration : 0
      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current)
      }
      settleTimerRef.current = setTimeout(() => {
        emitReveal(getRevealFromScroll(targetScroll, max, wL, wR, mode))
        settleTimerRef.current = null
      }, delay)
    },
    [
      animationConfig,
      animationPreset,
      emitReveal,
      getWL,
      getWR,
      mode,
      scrollToPosition,
    ],
  )

  useImperativeHandle(
    forwardedRef,
    () => ({ close: closeRow, reveal: revealRow }),
    [closeRow, revealRow],
  )

  // Snapping is off while an animation runs, and switching it back on under a
  // finger would jump the row. So it stays off until the user's own scroll has
  // stopped, and the row then glides to the nearest stop. After a mere tap, it
  // carries on to where it was going.
  const settleSoon = useCallback(() => {
    if (settleTimerRef.current !== null) clearTimeout(settleTimerRef.current)
    settleTimerRef.current = null
    if (touchesRef.current.size > 0) return
    settleTimerRef.current = setTimeout(() => {
      settleTimerRef.current = null
      const el = containerRef.current
      if (!el) return
      const moved = Math.abs(getOffset(el) - takenOverAtRef.current) > 1
      if (moved) revealRow(readPosition())
      else resumeRef.current()
    }, SCROLL_REVEAL_DEBOUNCE_MS)
  }, [readPosition, revealRow])

  const takeOver = useCallback(() => {
    const el = containerRef.current
    if (!el || !isAnimatingRef.current) return
    if (takenOverRef.current) {
      settleSoon()
      return
    }
    if (peekTimerRef.current !== null) resumeRef.current = closeRow
    for (const ref of [finalizeTimerRef, peekTimerRef, settleTimerRef]) {
      if (ref.current !== null) clearTimeout(ref.current)
      ref.current = null
    }
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current)
    rafIdRef.current = null
    takenOverRef.current = true
    takenOverAtRef.current = getOffset(el)
    settleSoon()
  }, [closeRow, settleSoon])

  const handleTouchStart = useCallback(
    (e: TouchEvent) => {
      if (disabled) return
      const { target } = e
      const touches = touchesRef.current
      for (const { identifier } of Array.from(e.changedTouches))
        touches.add(identifier)
      takeOver()
      // On the target itself: if a render removes it while it's held, its
      // events no longer reach the row.
      const onEnd = (ended: Event) => {
        const { changedTouches, targetTouches } = ended as globalThis.TouchEvent
        for (const { identifier } of Array.from(changedTouches))
          touches.delete(identifier)
        if (targetTouches.length === 0) {
          target.removeEventListener('touchend', onEnd)
          target.removeEventListener('touchcancel', onEnd)
        }
        if (takenOverRef.current) settleSoon()
      }
      target.addEventListener('touchend', onEnd)
      target.addEventListener('touchcancel', onEnd)
    },
    [disabled, settleSoon, takeOver],
  )

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      if (disabled) return
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) takeOver()
    },
    [disabled, takeOver],
  )

  // Keyboard support: tabbing into an off-screen action column snaps it
  // cleanly into view (instead of the browser's un-snapped scroll-into-view),
  // and a focus-initiated reveal closes again once focus leaves the row.
  // Swipe-opened rows are untouched by focus loss.
  const handleRootFocus = useCallback(
    (e: FocusEvent<HTMLElement>) => {
      const t = e.target as Node | null
      if (!t) return
      if (leftRef.current?.contains(t)) {
        focusRevealedRef.current = true
        revealRow(REVEAL_POSITION.left)
      } else if (rightRef.current?.contains(t)) {
        focusRevealedRef.current = true
        revealRow(REVEAL_POSITION.right)
      } else if (focusRevealedRef.current) {
        focusRevealedRef.current = false
        closeRow()
      }
    },
    [closeRow, revealRow],
  )

  const handleRootBlur = useCallback(
    (e: FocusEvent<HTMLElement>) => {
      if (!focusRevealedRef.current) return
      const next = e.relatedTarget as Node | null
      if (next && containerRef.current?.contains(next)) return
      focusRevealedRef.current = false
      closeRow()
    },
    [closeRow],
  )

  useIsoLayoutEffect(() => {
    if (mode === REVEAL_MODE.right) {
      return
    }
    const el = containerRef.current
    if (!el) return
    if (!hasAppliedInitialScroll.current) {
      setOffset(el, getWL())
      hasAppliedInitialScroll.current = true
    }
  }, [mode, getWL])

  useEffect(() => {
    if (disabled && resetWhenDisabled) {
      hasAppliedInitialScroll.current = true
      scrollToClosed()
      emitReveal(readPosition())
    }
  }, [disabled, emitReveal, readPosition, resetWhenDisabled, scrollToClosed])

  useEffect(() => {
    if (isActive) {
      hasAppliedInitialScroll.current = true
      scrollToClosed()
      emitReveal(readPosition())
    }
  }, [emitReveal, isActive, readPosition, scrollToClosed])

  useEffect(
    () => () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current)
      }
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
      }
      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current)
      }
      if (finalizeTimerRef.current !== null) {
        clearTimeout(finalizeTimerRef.current)
      }
      if (peekTimerRef.current !== null) {
        clearTimeout(peekTimerRef.current)
      }
    },
    [],
  )

  const handleScroll = useCallback(
    (e: UIEvent<HTMLElement>) => {
      onScrollProp?.(e)
      const el = containerRef.current
      if (!el) return
      const m = getMaxScroll(el)
      const wL = getWL()
      const wR = getWR()
      const pos = getRevealFromScroll(getOffset(el), m, wL, wR, mode)
      const closed = getScrollClosed(wL, wR, m, mode)
      if (Math.abs(getOffset(el) - closed) > restEpsilon) {
        swipedRef.current = true
      }
      if (takenOverRef.current) settleSoon()
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current)
      }
      debounceTimer.current = setTimeout(() => {
        debounceTimer.current = null
        // Back at rest, so the next click is a fresh one.
        if (pos === REVEAL_POSITION.center) swipedRef.current = false
        emitReveal(pos)
      }, SCROLL_REVEAL_DEBOUNCE_MS)
    },
    [emitReveal, getWL, getWR, mode, onScrollProp, settleSoon],
  )

  const onClickCapture = useCallback(
    (e: MouseEvent) => {
      const t = e.target as Node | null
      if (t) {
        if (leftRef.current?.contains(t) || rightRef.current?.contains(t)) {
          return
        }
      }
      // A click from the keyboard is never the tail of a swipe.
      const fromKeyboard = e.detail === 0 && e.nativeEvent.isTrusted
      const onHandle = !!t && !!handleStripRef.current?.contains(t)
      const control =
        t instanceof globalThis.Element
          ? t.closest('a, button, input, select, textarea, [role="button"]')
          : null
      // A custom handle's button does something of its own with the click.
      const onHandleControl =
        onHandle && handleStripRef.current?.contains(control)
      if (swipedRef.current && !fromKeyboard && !onHandleControl) {
        e.preventDefault()
        e.stopPropagation()
        swipedRef.current = false
        return
      }
      if (peekOnHandleTap && onHandle && peekActions() && !onHandleControl) {
        // The tap was aimed at the handle, not the row content.
        e.preventDefault()
        e.stopPropagation()
      }
    },
    [peekActions, peekOnHandleTap],
  )

  // `100%` for the main track (not `1fr`) so total row width > viewport: otherwise both
  // columns can shrink to fit with no overflow and the action stays visible.
  // Without an explicit width the column is content-sized via a `max-content`
  // track — `minmax(88px, max-content)` would never grow, because the `100%`
  // main track leaves no free space for minmax growth. The 88px floor for
  // stretchy content lives on the column element's `minWidth` instead, which
  // floors its sizing contribution to the track.
  const trackL = wLIn != null ? `${wLIn}px` : 'max-content'
  const trackR = wRIn != null ? `${wRIn}px` : 'max-content'
  const gridTemplateColumns =
    mode === REVEAL_MODE.right
      ? `100% ${trackR}`
      : mode === REVEAL_MODE.left
        ? `${trackL} 100%`
        : `${trackL} 100% ${trackR}`

  const handleContent = showHandle ? (
    handleOverride !== undefined ? (
      handleOverride
    ) : (
      <>
        <span
          className="sr-only"
          style={{
            // Absolute, it would widen the page or need a positioned parent.
            position: 'fixed',
            width: 1,
            height: 1,
            padding: 0,
            margin: -1,
            overflow: 'hidden',
            clip: 'rect(0,0,0,0)',
            border: 0,
          }}
        >
          {handleAriaLabel}
        </span>
        <span className={classNames.handleIcon} aria-hidden>
          <DefaultHandleIcon />
        </span>
      </>
    )
  ) : null

  const handleStrip = showHandle ? (
    <div
      ref={handleStripRef}
      role="presentation"
      className={classNames.handleContainer}
      data-reveal-row-handle
      style={{
        flexShrink: 0,
        alignSelf: 'stretch',
        display: 'flex',
        alignItems: 'center',
      }}
      title={handleOverride === undefined ? handleTitle : undefined}
    >
      {handleContent}
    </div>
  ) : null

  const mainColumn = (
    <div
      className={classNames.main}
      data-reveal-row-main
      style={{
        ...(behind
          ? { ...behindMain, gridRow: 1, gridColumn: hasL ? 2 : 1 }
          : null),
        ...snapMain,
        minWidth: 0,
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div
        className={classNames.mainInner}
        style={{
          display: 'flex',
          minWidth: 0,
          width: '100%',
          alignItems: 'flex-start',
        }}
      >
        {handlePosition === REVEAL_HANDLE_POSITION.start && handleStrip}
        <div style={{ minWidth: 0, flex: 1, flexBasis: 0 }}>{children}</div>
        {handlePosition === REVEAL_HANDLE_POSITION.end && handleStrip}
      </div>
    </div>
  )

  return (
    <Element
      // biome-ignore lint/suspicious/noExplicitAny: Required for polymorphic ref compatibility
      ref={containerRef as any}
      // Firefox makes every scroller a Tab stop; here its buttons already are.
      tabIndex={-1}
      data-reveal-mode={mode}
      data-action-placement={actionPlacement}
      data-reveal-position={settledPosition}
      className={cx(classNames.root, className)}
      onScroll={handleScroll}
      onClickCapture={onClickCapture}
      onFocus={handleRootFocus}
      onBlur={handleRootBlur}
      onTouchStart={handleTouchStart}
      onWheel={handleWheel}
      style={{
        ...(disabled ? rootScrollStyleDisabled : rootScrollStyle),
        ...style,
        gridTemplateColumns,
      }}
    >
      {hasL ? (
        <div
          ref={leftRef}
          className={classNames.left}
          data-reveal-row-left
          style={{
            ...(behind
              ? { ...behindLeft, gridRow: 1, gridColumn: 1 }
              : snapStart),
            ...(wLIn != null
              ? { minWidth: 0, width: wLIn }
              : { minWidth: 'var(--reveal-row-action-min-width, 88px)' }),
          }}
        >
          {left}
        </div>
      ) : null}
      {mainColumn}
      {behind && hasL ? (
        <div
          aria-hidden
          style={{ ...behindMarker, ...snapStart, gridColumn: 1 }}
        />
      ) : null}
      {behind && hasR ? (
        <div
          aria-hidden
          style={{
            ...behindMarker,
            ...snapEnd,
            gridColumn: hasL ? 3 : 2,
          }}
        />
      ) : null}
      {hasR ? (
        <div
          ref={rightRef}
          className={classNames.right}
          data-reveal-row-right
          style={{
            ...(behind
              ? { ...behindRight, gridRow: 1, gridColumn: hasL ? 3 : 2 }
              : snapEnd),
            ...(wRIn != null
              ? { minWidth: 0, width: wRIn }
              : { minWidth: 'var(--reveal-row-action-min-width, 88px)' }),
          }}
        >
          {right}
        </div>
      ) : null}
    </Element>
  )
}

export const RevealRow = forwardRef<RevealRowHandle, RevealRowProps>(
  function RevealRow(props, ref) {
    return <RevealRowInner {...props} forwardedRef={ref} />
  },
)
