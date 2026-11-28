'use client'

import { useSyncExternalStore } from 'react'
import { CHANGE_EVENT, REDUCE_QUERY, deviceReducesMotion, reducedMotion, setMotionChoice, syncMotionChoice } from '@/lib/motion-choice'

type State = 'none' | 'on' | 'off'

function subscribe(onChange: () => void) {
  const query = matchMedia(REDUCE_QUERY)
  query.addEventListener('change', onChange)
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', syncMotionChoice)
  return () => {
    query.removeEventListener('change', onChange)
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', syncMotionChoice)
  }
}

function read(): State {
  if (!deviceReducesMotion()) return 'none'
  return reducedMotion() ? 'off' : 'on'
}

export function MotionSwitch() {
  const state = useSyncExternalStore(subscribe, read, () => 'none' as State)
  if (state === 'none') return null
  return (
    <button type="button" className="motion-switch" onClick={() => setMotionChoice(state === 'on' ? 'reduce' : 'full')}>
      {state === 'on' ? 'Turn animations off' : 'Turn animations on'}
    </button>
  )
}
