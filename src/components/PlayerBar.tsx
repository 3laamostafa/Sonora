import { PlayIcon } from './SoundCard'

export default function PlayerBar({
  layers,
  master,
  sleepRemaining,
  onMaster,
  onPause,
  onStopAll,
}: {
  layers: string[]
  master: number
  sleepRemaining: number | null
  onMaster: (v: number) => void
  onPause: () => void
  onStopAll: () => void
}) {
  const visible = layers.length > 0
  const sleepLabel =
    sleepRemaining === null
      ? null
      : `${Math.floor(sleepRemaining / 60)}:${String(sleepRemaining % 60).padStart(2, '0')}`

  return (
    <div
      aria-hidden={!visible}
      className={`fixed inset-x-0 bottom-0 z-40 transition-all duration-500 ease-out ${
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0'
      }`}
    >
      <div className="mx-auto max-w-6xl px-3 pb-3 sm:px-6 sm:pb-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-white/10 bg-panel2/90 px-4 py-3 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:px-5">
          <button
            type="button"
            onClick={onPause}
            tabIndex={visible ? 0 : -1}
            aria-label="Pause all soundscapes"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-cyan text-ink transition hover:bg-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-soft"
          >
            <PlayIcon playing />
          </button>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-faint">Now shaping your space</p>
            <p className="truncate text-sm text-paper">{layers.join('  ·  ')}</p>
          </div>
          {sleepLabel && (
            <p className="flex items-center gap-2 text-sm text-muted">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 text-cyan" aria-hidden="true">
                <path d="M20 13.2A8.5 8.5 0 1 1 10.8 4 6.8 6.8 0 0 0 20 13.2Z" strokeLinejoin="round" />
              </svg>
              <span className="font-mono">{sleepLabel}</span>
              <span className="hidden sm:inline">to silence</span>
            </p>
          )}
          <label className="ml-auto flex items-center gap-3">
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-faint md:inline">Master</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(master * 100)}
              tabIndex={visible ? 0 : -1}
              aria-label="Master volume"
              onChange={(e) => onMaster(Number(e.target.value) / 100)}
              className="sonora-range w-24 sm:w-32"
              style={{ ['--fill' as string]: `${master * 100}%` }}
            />
          </label>
          <button
            type="button"
            onClick={onStopAll}
            tabIndex={visible ? 0 : -1}
            className="rounded-full border border-white/15 px-4 py-2 text-sm text-muted transition hover:border-cyan/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
          >
            Stop all
          </button>
        </div>
      </div>
    </div>
  )
}
