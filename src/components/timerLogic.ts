/** Pure focus-timer helpers (kept separate so they can be unit-tested). */

export type TimerMode = 'focus' | 'short' | 'long'

export interface TimerDurations {
  focus: number // minutes
  short: number
  long: number
}

/**
 * Split remaining seconds into display units.
 * Under an hour: [MM, SS]. An hour or more: [HH, MM, SS].
 */
export function timeUnits(totalSeconds: number): string[] {
  const s = Math.max(0, Math.ceil(totalSeconds))
  const pad = (n: number) => String(n).padStart(2, '0')
  if (s >= 3600) {
    return [pad(Math.floor(s / 3600)), pad(Math.floor((s % 3600) / 60)), pad(s % 60)]
  }
  return [pad(Math.floor(s / 60)), pad(s % 60)]
}

/**
 * Pomodoro flow: focus → short break (long break every 4th focus),
 * any break → focus. `completedFocus` counts finished focus sessions
 * including the one that just ended.
 */
export function nextMode(current: TimerMode, completedFocus: number): TimerMode {
  if (current !== 'focus') return 'focus'
  return completedFocus > 0 && completedFocus % 4 === 0 ? 'long' : 'short'
}

export function clampMinutes(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(180, Math.max(1, Math.round(value)))
}
