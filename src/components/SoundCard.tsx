import type { SoundId } from '../audio/engine'

export interface SoundMeta {
  id: SoundId
  name: string
  line: string
  image: string
  states: Array<'focus' | 'relax' | 'sleep'>
}

export function PlayIcon({ playing, className = 'h-4 w-4' }: { playing: boolean; className?: string }) {
  return playing ? (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.5-6.86a1.04 1.04 0 0 0 0-1.76L9.56 4.26A1.04 1.04 0 0 0 8 5.14Z" />
    </svg>
  )
}

export default function SoundCard({
  sound,
  active,
  volume,
  index,
  onToggle,
  onVolume,
}: {
  sound: SoundMeta
  active: boolean
  volume: number
  index: number
  onToggle: (id: SoundId) => void
  onVolume: (id: SoundId, volume: number) => void
}) {
  return (
    <article
      onClick={() => onToggle(sound.id)}
      className={`sound-card group relative cursor-pointer overflow-hidden rounded-2xl border bg-panel transition-colors duration-500 ${
        active ? 'border-cyan/50' : 'border-line hover:border-white/20'
      }`}
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <img
          src={sound.image}
          alt={`${sound.name} soundscape`}
          loading="lazy"
          data-parallax className="h-[114%] w-full object-cover will-change-transform"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/10 to-transparent" />
        {active && (
          <span className="eq absolute right-4 top-4" aria-hidden="true">
            <span /><span /><span /><span />
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
          <div>
            <h3 className="font-display text-2xl font-light text-paper">{sound.name}</h3>
            <p className="mt-1 max-w-[26ch] text-sm leading-snug text-white/70">{sound.line}</p>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggle(sound.id) }}
            aria-pressed={active}
            aria-label={active ? `Pause ${sound.name}` : `Play ${sound.name}`}
            className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border backdrop-blur transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan ${
              active
                ? 'border-cyan bg-cyan text-ink'
                : 'border-white/30 bg-ink/40 text-paper hover:border-cyan hover:text-cyan-soft'
            }`}
          >
            <PlayIcon playing={active} />
          </button>
        </div>
      </div>
      <div className="flex items-center gap-4 px-5 py-4">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-faint">
          {sound.states.join(' · ')}
        </span>
        <label className="ml-auto flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
          <span className="sr-only">{sound.name} volume</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            aria-label={`${sound.name} volume`}
            onChange={(e) => onVolume(sound.id, Number(e.target.value) / 100)}
            className="sonora-range w-28 sm:w-32"
            style={{ ['--fill' as string]: `${volume * 100}%` }}
          />
          <span className="w-8 text-right font-mono text-xs text-muted">{Math.round(volume * 100)}</span>
        </label>
      </div>
    </article>
  )
}
