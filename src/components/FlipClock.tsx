import { useEffect, useRef, useState } from 'react'
import { timeUnits } from './timerLogic'

/**
 * Split-flap clock. Each digit lives on a dark card split by a
 * horizontal line; when it changes, the top half folds down and the
 * new bottom half unfolds — like a station departure board.
 */

function DigitFace({ char, half }: { char: string; half: 'top' | 'bottom' }) {
  return (
    <span className={`flip-face flip-face-${half}`} aria-hidden="true">
      <span className="flip-char">{char}</span>
    </span>
  )
}

function FlipDigit({ char }: { char: string }) {
  const [prev, setPrev] = useState<string | null>(null)
  const current = useRef(char)

  useEffect(() => {
    if (current.current !== char) {
      setPrev(current.current)
      current.current = char
      const t = window.setTimeout(() => setPrev(null), 620)
      return () => window.clearTimeout(t)
    }
  }, [char])

  const flipping = prev !== null && prev !== char
  return (
    <span className="flip-digit" aria-hidden="true">
      {/* static halves: new digit on top, old digit still below until the flap lands */}
      <DigitFace char={char} half="top" />
      <DigitFace char={flipping ? prev! : char} half="bottom" />
      {flipping && (
        <>
          <span key={`t-${char}`} className="flip-flap flip-flap-top">
            <span className="flip-char">{prev}</span>
          </span>
          <span key={`b-${char}`} className="flip-flap flip-flap-bottom">
            <span className="flip-char">{char}</span>
          </span>
        </>
      )}
      <span className="flip-split" aria-hidden="true" />
    </span>
  )
}

export default function FlipClock({
  seconds,
  label,
}: {
  seconds: number
  label: string
}) {
  const units = timeUnits(seconds)
  return (
    <div
      className="flip-clock"
      role="timer"
      aria-label={`${label}: ${units.join(':')} remaining`}
    >
      {units.map((unit, i) => (
        <span key={i} className="flex items-center gap-[0.35em]">
          {i > 0 && (
            <span className="flip-colon" aria-hidden="true">
              <span />
              <span />
            </span>
          )}
          <span className="flex gap-[0.14em]">
            {unit
              .split('')
              .map((char, j) => (
                <FlipDigit key={j} char={char} />
              ))}
          </span>
        </span>
      ))}
    </div>
  )
}
