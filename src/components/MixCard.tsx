import { PlayIcon } from './SoundCard'
import type { MixMeta } from '../data'

export default function MixCard({ mix, active, onPlay }: { mix: MixMeta; active: boolean; onPlay: (mix: MixMeta) => void }) {
  return (
    <article onClick={() => onPlay(mix)} className={`group relative cursor-pointer overflow-hidden rounded-2xl border bg-panel transition-colors duration-500 ${active ? 'border-cyan/50' : 'border-line hover:border-white/20'}`}>
      <div className="relative aspect-[4/3] overflow-hidden">
        <img src={mix.image} alt={`${mix.name} atmosphere`} loading="lazy" data-parallax className="h-[114%] w-full object-cover will-change-transform" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/88 via-ink/10 to-transparent" />
        {active && (<span className="eq absolute right-4 top-4" aria-hidden="true"><span /><span /><span /><span /></span>)}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
          <div>
            <h3 className="font-display text-2xl font-light text-paper">{mix.name}</h3>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-soft/90">{mix.ingredients}</p>
          </div>
          <button type="button" onClick={(e) => { e.stopPropagation(); onPlay(mix) }} aria-pressed={active}
            aria-label={active ? `Pause the ${mix.name} mix` : `Play the ${mix.name} mix`}
            className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border backdrop-blur transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan ${active ? 'border-cyan bg-cyan text-ink' : 'border-white/30 bg-ink/40 text-paper hover:border-cyan hover:text-cyan-soft'}`}>
            <PlayIcon playing={active} />
          </button>
        </div>
      </div>
    </article>
  )
}

