'use client'

import { useEffect, useRef } from 'react'
import { CHANGE_EVENT, REDUCE_QUERY, reducedMotion } from '@/lib/motion-choice'
import type { createScene } from './scene'

type Stage = ReturnType<typeof createScene>
type QA = {
  setProgress(storyP: number | null): void
  stats(): { splats: number; fps: number; quality: string }
}
declare global {
  interface Window { __splatStage?: QA }
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const phone = () => window.innerWidth < 760 || matchMedia('(pointer: coarse)').matches

// The analytical spring stays stable when frame times vary.
function spring(rate = 32) {
  let value = 0
  let velocity = 0
  return (target: number, dt: number, snap = false) => {
    const distance = value - target
    if (snap || (Math.abs(distance) < 1e-7 && Math.abs(velocity) < 1e-6)) {
      value = target
      velocity = 0
      return value
    }
    const speed = velocity + rate * distance
    const decay = Math.exp(-rate * dt)
    value = target + (distance + speed * dt) * decay
    velocity = (velocity - rate * speed * dt) * decay
    return value
  }
}

export function SplatStage() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const layer = canvas?.parentElement
    const opening = canvas?.closest<HTMLElement>('.opening')
    const hero = opening?.querySelector<HTMLElement>('.hero')
    const story = opening?.querySelector<HTMLElement>('.story')
    const stage = story?.querySelector<HTMLElement>('.story-stage')
    const bar = stage?.querySelector<HTMLElement>('.story-bar span')
    if (!canvas || !layer || !opening || !hero || !story || !stage || !bar) return

    const shortViewport = matchMedia('(max-height: 520px)')
    const wantsStillFrame = () => reducedMotion() || shortViewport.matches
    let still = wantsStillFrame()
    let mobile = phone()
    let ratio = Math.min(devicePixelRatio || 1, 1)
    let sparse = false, onDemand = false, stillDrawn = false
    let visible = false, dead = false, lost = false, failed = false, loading = false
    let engine: Stage | undefined
    let drawing: Promise<void> | undefined, retiring = false, resizePending = false
    let generation = 0, poseRevision = 0, paintFrame = 0, idle = 0, renderFrame = 0, scrollFrame = 0
    let heartbeat = 0, drawRequested = true, settleUntil = 0
    let heroTop = 0, heroHeight = 1, storyTop = 0, storySpan = 1
    let barProgress = -1
    let width = 0, height = 0, heroP = 0, storyP = 0, override: number | null = null
    let pointerX = 0, pointerY = 0, lastRipple = -1, rippleX = -2, rippleY = -2
    let lastTime = 0, time = 2.1, fps = 0, warmUntil = 0
    let lastPresented = 0, sampleDuration = 0, samples = 0, slowWindows = 0
    let longGaps = 0, longGapDuration = 0
    const easeHero = spring(), easeStory = spring(), easeX = spring(16), easeY = spring(16)
    let warned = false
    const warn = (error: unknown) => {
      if (!warned && process.env.NODE_ENV === 'development') console.warn('[splat opening]', error)
      warned = true
    }
    const canDraw = () => !dead && !lost && !failed && visible && !document.hidden
    const quality = () => failed || lost ? 'fallback' : still ? (shortViewport.matches ? 'still' : 'reduced') : onDemand ? 'on-demand' : sparse ? 'sparse' : `${ratio}x`
    const setQuality = () => { canvas.dataset.quality = quality() }

    function readScroll() {
      const y = window.scrollY
      const nextHero = override === null ? clamp((y - heroTop) / heroHeight) : 1
      if (nextHero !== heroP) {
        heroP = nextHero
        layer!.style.setProperty('--story-mix', String(heroP))
      }
      storyP = override ?? clamp((y - storyTop) / storySpan)
      if (!canvas!.dataset.ready) showProgress(storyP)
      drawRequested = true
      settleUntil = performance.now() + 240
      schedule()
    }
    function showProgress(progress: number) {
      if (still || failed || lost) return
      const step = String(Math.min(4, Math.floor(progress * 5)))
      if (stage!.dataset.step !== step) stage!.dataset.step = step
      if (progress !== barProgress) {
        barProgress = progress
        bar!.style.transform = `scaleX(${progress.toFixed(4)})`
      }
    }
    function queueScroll() {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0
        readScroll()
      })
    }
    function stopFrames() {
      cancelAnimationFrame(renderFrame)
      renderFrame = 0
      window.clearTimeout(heartbeat)
      heartbeat = 0
      poseRevision++
      lastTime = fps = 0
      lastPresented = sampleDuration = samples = slowWindows = longGaps = longGapDuration = 0
    }
    function cancelLoad() {
      cancelAnimationFrame(paintFrame)
      paintFrame = 0
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
      idle = 0
    }
    function release() {
      generation++
      stopFrames()
      cancelLoad()
      const instance = engine
      engine = undefined
      if (instance && drawing) {
        const pending = drawing
        retiring = true
        const finish = () => {
          if (!timer) return
          window.clearTimeout(timer)
          timer = 0
          if (drawing === pending) drawing = undefined
          instance.dispose()
          retiring = false
          deferLoad()
        }
        let timer = window.setTimeout(finish, 1500)
        void pending.then(finish, finish)
      } else instance?.dispose()
      loading = stillDrawn = false
      warmUntil = fps = 0
      drawRequested = true
      delete canvas!.dataset.ready
      delete opening!.dataset.splat
    }
    function fail(error: unknown) {
      failed = true
      release()
      delete stage!.dataset.step
      setQuality()
      warn(error)
    }
    function pace(ms: number) {
      if (!warmUntil) warmUntil = ms + 2500
      const previous = lastPresented
      lastPresented = ms
      const gap = ms - previous
      if (!previous || gap <= 0) return
      if (!onDemand && gap > 250) {
        longGapDuration += gap
        if (++longGaps === 3) {
          fps = Math.round(1000 * longGaps / longGapDuration)
          stepDown()
        }
        return
      }
      longGaps = longGapDuration = 0
      if (previous < warmUntil) return
      sampleDuration += gap
      samples++
      if (sampleDuration < 1250) return
      const measured = 1000 * samples / sampleDuration
      fps = Math.round(measured)
      sampleDuration = samples = 0
      if (onDemand) return
      slowWindows = measured < (mobile ? 30 : 55) ? slowWindows + 1 : 0
      if (slowWindows >= 2) stepDown()
    }
    function stepDown() {
      slowWindows = sampleDuration = samples = longGaps = longGapDuration = 0
      if (ratio > 0.5) {
        ratio = ratio > 0.75 ? 0.75 : 0.5
        resizePending = true
      } else if (!sparse) {
        engine!.thin()
        sparse = true
      } else {
        onDemand = true
        fps = 0
      }
      setQuality()
    }
    function schedule() {
      if (!canDraw() || !engine || loading || drawing || renderFrame || (still && stillDrawn)) return
      if (onDemand && !still && !drawRequested && performance.now() >= settleUntil) {
        if (!heartbeat) heartbeat = window.setTimeout(() => {
          heartbeat = 0
          drawRequested = true
          schedule()
        }, Math.max(0, 250 - (performance.now() - lastTime)))
        return
      }
      window.clearTimeout(heartbeat)
      heartbeat = 0
      renderFrame = requestAnimationFrame(draw)
    }
    function draw(ms: number) {
      renderFrame = 0
      const instance = engine
      if (!instance || !canDraw()) return
      if (resizePending) {
        try { instance.resize(width, height, ratio) } catch (error) { fail(error); return }
        resizePending = false
      }
      drawRequested = false
      const elapsed = (lastTime ? ms - lastTime : 16.7) / 1000
      const dt = Math.min(onDemand && elapsed > 0.08 ? 1 / 30 : 0.15, elapsed)
      lastTime = ms
      if (!still) time += Math.min(elapsed, onDemand ? 0.25 : 0.15)
      const revision = poseRevision
      const live = () => engine === instance && revision === poseRevision && canDraw()
      const firstFrame = !canvas!.dataset.ready
      const easedStory = still ? 0 : clamp(easeStory(storyP, dt, firstFrame))
      const pending = instance.draw(
        still ? 2.1 : time, still ? 0 : clamp(easeHero(heroP, dt, firstFrame)),
        easedStory, still ? 0 : easeX(pointerX, dt),
        still ? 0 : easeY(pointerY, dt), live,
      ).then(presented => {
        if (!live() || !presented) return
        showProgress(easedStory)
        if (!canvas!.dataset.ready) {
          canvas!.dataset.ready = '1'
          opening!.dataset.splat = 'ready'
        }
        if (still) stillDrawn = true
        else pace(performance.now())
      }).catch(error => { if (engine === instance) fail(error) }).finally(() => {
        if (drawing === pending) drawing = undefined
        if (engine === instance) schedule()
      })
      drawing = pending
    }
    async function load() {
      if (!canDraw() || loading || engine || retiring) return
      loading = true
      const ticket = generation
      try {
        const { createScene } = await import('./scene')
        if (dead || ticket !== generation) return
        if (!canDraw()) { loading = false; return }
        engine = createScene(canvas!, mobile, warn)
        await engine.ready
        if (dead || ticket !== generation) return
        if (sparse) engine.thin()
        resizePending = true
        loading = false
        schedule()
      } catch (error) {
        if (!dead && ticket === generation) fail(error)
      }
    }
    function deferLoad() {
      if (!canDraw() || loading || engine || retiring || paintFrame || idle) return
      paintFrame = requestAnimationFrame(() => {
        paintFrame = 0
        const start = () => { idle = 0; void load() }
        idle = window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 64)
      })
    }
    function visibility() {
      stopFrames()
      if (!canDraw()) { cancelLoad(); return }
      drawRequested = true
      deferLoad()
      schedule()
    }
    function measure() {
      const bounds = canvas!.getBoundingClientRect()
      if (mobile !== phone()) {
        mobile = phone()
        release()
        ratio = Math.min(devicePixelRatio || 1, 1)
        sparse = onDemand = false
        setQuality()
        deferLoad()
      }
      const w = Math.max(1, Math.round(bounds.width)), h = Math.max(1, Math.round(bounds.height))
      if (w !== width || h !== height) {
        width = w
        height = h
        stillDrawn = false
        poseRevision++
        resizePending = true
      }
      heroTop = hero!.getBoundingClientRect().top + window.scrollY
      heroHeight = Math.max(1, hero!.offsetHeight)
      storyTop = story!.getBoundingClientRect().top + window.scrollY
      storySpan = Math.max(1, story!.offsetHeight - stage!.offsetHeight)
      readScroll()
    }
    function motion() {
      const nextStill = wantsStillFrame()
      if (still === nextStill) { setQuality(); return }
      still = nextStill
      stillDrawn = false
      if (still || failed || lost) delete stage!.dataset.step
      else stage!.dataset.step = '0'
      stopFrames()
      measure()
      setQuality()
      schedule()
    }
    function pointer(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !engine || !canDraw() || still || onDemand) return
      const bounds = canvas!.getBoundingClientRect()
      pointerX = 2 * (event.clientX - bounds.left) / width - 1
      pointerY = 1 - 2 * (event.clientY - bounds.top) / height
      const click = event.type === 'pointerdown'
      if (click || (time - lastRipple > 0.14 && Math.hypot(pointerX - rippleX, pointerY - rippleY) > 0.09)) {
        lastRipple = time
        rippleX = pointerX
        rippleY = pointerY
        engine.ripple(pointerX, pointerY, time, click ? 1.35 : 0.40)
      }
    }
    const leave = () => { pointerX = pointerY = 0 }
    const onLost = (event: Event) => { event.preventDefault(); lost = true; fail(new Error('WebGL context lost')) }
    const onRestored = () => {
      lost = failed = false
      showProgress(storyP)
      measure()
      setQuality()
      deferLoad()
    }
    const qa: QA = {
      setProgress(p) {
        override = p === null || !Number.isFinite(p) ? null : clamp(p)
        queueScroll()
      },
      stats: () => ({ splats: engine?.count() ?? 0, fps, quality: quality() }),
    }

    if (!still) stage.dataset.step = '0'
    measure()
    setQuality()
    const resize = new ResizeObserver(measure)
    for (const node of [canvas, hero, story, stage]) resize.observe(node)
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; visibility() })
    seen.observe(opening)
    const preference = matchMedia(REDUCE_QUERY)
    preference.addEventListener('change', motion)
    shortViewport.addEventListener('change', motion)
    window.addEventListener(CHANGE_EVENT, motion)
    window.addEventListener('scroll', queueScroll, { passive: true })
    document.addEventListener('visibilitychange', visibility)
    opening.addEventListener('pointermove', pointer, { passive: true })
    opening.addEventListener('pointerdown', pointer, { passive: true })
    opening.addEventListener('pointerleave', leave)
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    window.__splatStage = qa
    return () => {
      dead = true
      release()
      cancelAnimationFrame(scrollFrame)
      resize.disconnect()
      seen.disconnect()
      preference.removeEventListener('change', motion)
      shortViewport.removeEventListener('change', motion)
      window.removeEventListener(CHANGE_EVENT, motion)
      window.removeEventListener('scroll', queueScroll)
      document.removeEventListener('visibilitychange', visibility)
      opening.removeEventListener('pointermove', pointer)
      opening.removeEventListener('pointerdown', pointer)
      opening.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      delete stage.dataset.step
      layer.style.removeProperty('--story-mix')
      if (window.__splatStage === qa) delete window.__splatStage
    }
  }, [])
  return <div className="splat-layer" aria-hidden="true"><canvas ref={ref} className="splat-canvas" aria-hidden="true" /></div>
}
