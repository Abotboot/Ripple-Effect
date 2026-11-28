const KEY = 'ripple:motion'
export const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'
export const CHANGE_EVENT = 'ripple:motion-choice'

type MotionChoice = 'full' | 'reduce'

// Apply a saved opt-out before first paint.
export const MOTION_CHOICE_SCRIPT = `try{if(localStorage.getItem('${KEY}')==='reduce')delete document.documentElement.dataset.motion}catch(e){}`

export function deviceReducesMotion() {
  return typeof window !== 'undefined' && matchMedia(REDUCE_QUERY).matches
}

export function reducedMotion() {
  return typeof document !== 'undefined' && !document.documentElement.dataset.motion && deviceReducesMotion()
}

function applyMotionChoice(choice: MotionChoice) {
  if (choice === 'full') document.documentElement.dataset.motion = 'full'
  else delete document.documentElement.dataset.motion
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function syncMotionChoice(event: StorageEvent) {
  if (event.storageArea === localStorage && (event.key === KEY || event.key === null)) {
    applyMotionChoice(event.newValue === 'reduce' ? 'reduce' : 'full')
  }
}

export function setMotionChoice(choice: MotionChoice) {
  applyMotionChoice(choice)
  try { localStorage.setItem(KEY, choice) } catch { return }
  window.location.reload()
}
