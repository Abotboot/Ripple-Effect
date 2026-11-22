'use client'

import { useState, useSyncExternalStore } from 'react'
import { CHANGE_EVENT, REDUCE_QUERY, deviceReducesMotion, motionChoice, setMotionChoice } from '@/lib/motion-choice'

type State = 'none' | 'ask' | 'on' | 'off'

function subscribe(onChange: () => void) {
  const query = matchMedia(REDUCE_QUERY)
  query.addEventListener('change', onChange)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    query.removeEventListener('change', onChange)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

function read(): State {
  if (!deviceReducesMotion()) return 'none'
  const choice = motionChoice()
  return choice === null ? 'ask' : choice === 'full' ? 'on' : 'off'
}

const useMotionState = () => useSyncExternalStore(subscribe, read, () => 'none' as State)

export function MotionNotice() {
  const state = useMotionState()
  const [dismissed, setDismissed] = useState(false)
  if (state !== 'ask' || dismissed) return null
  return (
    <div className="motion-notice" role="region" aria-label="Animations">
      <span>Your device is set to reduce motion.</span>
      <button type="button" className="pill pill--mint" onClick={() => setMotionChoice('full')}>Turn animations on</button>
      <button type="button" className="motion-switch" onClick={() => { setMotionChoice('reduce', false); setDismissed(true) }}>Keep animations off</button>
    </div>
  )
}

export function MotionSwitch() {
  const state = useMotionState()
  if (state === 'none') return null
  return (
    <button type="button" className="motion-switch" onClick={() => setMotionChoice(state === 'on' ? 'reduce' : 'full')}>
      {state === 'on' ? 'Turn animations off' : 'Turn animations on'}
    </button>
  )
}
