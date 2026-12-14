import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import {
  engine,
  presetVolumes,
  DEFAULT_VOLUMES,
  SOUND_IDS,
  type PresetId,
  type SoundId,
} from './audio/engine'
import SoundCard, { PlayIcon } from './components/SoundCard'
import MixCard from './components/MixCard'
import { SOUNDS, ALL_SOUNDS, MIXES, PRESET_LABELS, STATE_VIDEOS, type MixMeta } from './data'
import { StateCardVideo, StateSceneVideo } from './components/StateVideo'
import PlayerBar from './components/PlayerBar'
import FlipClock from './components/FlipClock'
import WaveCanvas from './components/WaveCanvas'
import {
  clampMinutes,
  nextMode,
  type TimerDurations,
  type TimerMode,
} from './components/timerLogic'

type Filter = 'all' | PresetId | 'mix'
type Volumes = Record<SoundId, number>
type Active = Record<SoundId, boolean>

const noActive = (): Active => Object.fromEntries(SOUND_IDS.map((id) => [id, false])) as Active

export default function App() {
  const [volumes, setVolumes] = useState<Volumes>({ ...DEFAULT_VOLUMES })
  const [active, setActive] = useState<Active>(noActive)
  const [master, setMaster] = useState(0.8)
  const [selectedPreset, setSelectedPreset] = useState<PresetId>('focus')
  const [filter, setFilter] = useState<Filter>('all')
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null)
  const pausedMix = useRef<Volumes | null>(null)
  const lenisRef = useRef<Lenis | null>(null)

  const anyActive = SOUND_IDS.some((id) => active[id])
  const activeNames = ALL_SOUNDS.filter((s) => active[s.id]).map((s) => s.name)
  const [selectedMix, setSelectedMix] = useState<string | null>(null)
  const [layerStart, setLayerStart] = useState(0)
  const [stateScene, setStateScene] = useState<PresetId | null>(null)
  const stateOverlayRef = useRef<HTMLDivElement | null>(null)

  /* ---------------- audio state ---------------- */

  const applyMix = useCallback((mix: Volumes) => {
    engine.ensure()
    const nextActive = noActive()
    SOUND_IDS.forEach((id) => {
      if (mix[id] > 0.01) {
        nextActive[id] = true
        engine.start(id, mix[id])
      } else {
        engine.stop(id)
      }
    })
    setVolumes({ ...mix })
    setActive(nextActive)
    pausedMix.current = null
  }, [])

  const applyPreset = useCallback(
    (preset: PresetId) => {
      setSelectedPreset(preset)
      setSelectedMix(null)
      applyMix(presetVolumes(preset))
    },
    [applyMix],
  )

  const applyNamedMix = useCallback(
    (mix: MixMeta) => {
      // Clicking the playing mix again pauses it, like the layer toggle.
      if (selectedMix === mix.id && SOUND_IDS.some((id) => active[id])) {
        pausedMix.current = { ...volumes }
        SOUND_IDS.forEach((id) => {
          if (!active[id] && pausedMix.current) pausedMix.current[id] = 0
        })
        engine.stopAll()
        setActive(noActive())
        return
      }
      const full = Object.fromEntries(SOUND_IDS.map((id) => [id, 0])) as Volumes
      Object.assign(full, mix.mix)
      setSelectedMix(mix.id)
      applyMix(full)
    },
    [applyMix, selectedMix, active, volumes],
  )

  const toggleSound = useCallback(
    (id: SoundId) => {
      engine.ensure()
      if (active[id]) {
        engine.stop(id)
        setActive((a) => ({ ...a, [id]: false }))
      } else {
        const volume = volumes[id] > 0.01 ? volumes[id] : DEFAULT_VOLUMES[id]
        setVolumes((v) => ({ ...v, [id]: volume }))
        engine.start(id, volume)
        setActive((a) => ({ ...a, [id]: true }))
      }
      pausedMix.current = null
      setSelectedMix(null)
    },
    [active, volumes],
  )

  const changeVolume = useCallback(
    (id: SoundId, volume: number, fromMixer = false) => {
      setVolumes((v) => ({ ...v, [id]: volume }))
      if (volume <= 0.01 && active[id]) {
        engine.stop(id)
        setActive((a) => ({ ...a, [id]: false }))
      } else if (volume > 0.01 && active[id]) {
        engine.setVolume(id, volume)
      } else if (volume > 0.01 && fromMixer && !active[id]) {
        engine.ensure()
        engine.start(id, volume)
        setActive((a) => ({ ...a, [id]: true }))
      }
    },
    [active],
  )

  const changeMaster = useCallback((volume: number) => {
    setMaster(volume)
    engine.setMaster(volume)
  }, [])

  const pauseAll = useCallback(() => {
    pausedMix.current = { ...volumes }
    // Remember only what was actually playing.
    SOUND_IDS.forEach((id) => {
      if (!active[id] && pausedMix.current) pausedMix.current[id] = 0
    })
    engine.stopAll()
    setActive(noActive())
  }, [active, volumes])

  const stopAll = useCallback(() => {
    engine.stopAll()
    engine.restoreMaster()
    setActive(noActive())
    setSleepRemaining(null)
    pausedMix.current = null
    setSelectedMix(null)
  }, [])

  const masterToggle = useCallback(() => {
    if (anyActive) pauseAll()
    else if (pausedMix.current) applyMix(pausedMix.current)
    else applyPreset(selectedPreset)
  }, [anyActive, pauseAll, applyMix, applyPreset, selectedPreset])

  /* ---------------- sleep timer ---------------- */

  const setSleep = useCallback((minutes: number | null) => {
    if (minutes === null) {
      setSleepRemaining(null)
      engine.restoreMaster()
    } else {
      engine.restoreMaster() // in case a previous fade was already running
      setSleepRemaining(minutes * 60)
    }
  }, [])

  useEffect(() => {
    if (sleepRemaining === null) return
    const timer = window.setInterval(() => {
      setSleepRemaining((prev) => {
        if (prev === null) return null
        const next = prev - 1
        if (next === 5) engine.fadeMasterToSilence(5)
        if (next <= 0) {
          window.clearInterval(timer)
          engine.stopAll(0.4)
          window.setTimeout(() => engine.restoreMaster(), 600)
          setActive(noActive())
          pausedMix.current = null
          return null
        }
        return next
      })
    }, 1000)
    return () => window.clearInterval(timer)
    // Only (re)start the ticker when a sleep timer is armed/cleared,
    // not on every second tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleepRemaining === null])

  /* ---------------- motion: Lenis + GSAP ---------------- */

  useEffect(() => {
    // NOTE: do NOT bail out on prefers-reduced-motion. Windows with
    // animation effects off makes Chrome report "reduce", which left
    // the whole site static for the owner. Sonora is a motion demo he
    // explicitly asked for, so keep motion running — gentler instead:
    // smaller travel, same visibility.
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const amp = reduced ? 0.55 : 1

    gsap.registerPlugin(ScrollTrigger)
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true })
    lenisRef.current = lenis
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    const ctx = gsap.context(() => {
      // Scroll progress — a thin cyan thread that fills as you travel.
      gsap.fromTo('[data-progress]', { scaleX: 0 }, {
        scaleX: 1, ease: 'none',
        scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 0.3 },
      })
      // Copy blocks rise THROUGH the viewport, scrubbed to scroll so the
      // movement is visible at any scroll speed (not a one-shot that
      // finishes before you look at it).
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
        gsap.fromTo(el, { y: 90, opacity: 0.08 }, {
          y: 0, opacity: 1, ease: 'none',
          scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 55%', scrub: 0.6 },
        })
      })
      // Rooms/panels travel in from far off their side, scrubbed: you see
      // them crossing the screen while you scroll, alternating left/right.
      gsap.utils.toArray<HTMLElement>('[data-slide]').forEach((el) => {
        const fromLeft = el.dataset.slide !== 'right'
        gsap.fromTo(el,
          { xPercent: (fromLeft ? -52 : 52) * amp, y: 70 * amp, rotation: (fromLeft ? -3.5 : 3.5) * amp, scale: 0.93, opacity: 0.05 },
          {
            xPercent: 0, y: 0, rotation: 0, scale: 1, opacity: 1, ease: 'none',
            scrollTrigger: { trigger: el, start: 'top 108%', end: 'top 46%', scrub: 0.55 },
          })
      })
      // Headline lines: masked rise + slow sideways drift in ONE tween
      // (previously two tweens fought over the same transform).
      gsap.utils.toArray<HTMLElement>('[data-line]').forEach((el, i) => {
        gsap.fromTo(el,
          { yPercent: 112, xPercent: i % 2 === 0 ? -1.1 : 1.1 },
          {
            yPercent: 0, xPercent: i % 2 === 0 ? 1.1 : -1.1, ease: 'none',
            scrollTrigger: { trigger: el, start: 'top 98%', end: 'bottom 35%', scrub: 0.7 },
          })
      })
      // Images un-clip from one side while the photo settles from a zoom,
      // scrubbed across the whole entry.
      gsap.utils.toArray<HTMLElement>('[data-img-reveal]').forEach((el, i) => {
        const img = el.querySelector('img')
        const tl = gsap.timeline({
          scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 38%', scrub: 0.6 },
        })
        tl.fromTo(el,
          { clipPath: i % 2 === 0 ? 'inset(4% 82% 4% 0% round 24px)' : 'inset(4% 0% 4% 82% round 24px)', opacity: 0.25 },
          { clipPath: 'inset(0% 0% 0% 0% round 24px)', opacity: 1, ease: 'none' })
        if (img) tl.fromTo(img, { scale: 1.38 }, { scale: 1.04, ease: 'none' }, 0)
      })
      // Strong parallax inside image frames.
      gsap.utils.toArray<HTMLElement>('[data-parallax]').forEach((el) => {
        gsap.fromTo(el, { yPercent: -13, scale: 1.22 }, {
          yPercent: 13, scale: 1.22, ease: 'none',
          scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
        })
      })
      // Hero entrance: content sweeps in from the left and settles.
      gsap.fromTo('[data-hero]', { x: -110 * amp, y: 30 * amp, opacity: 0 }, {
        x: 0, y: 0, opacity: 1, duration: 1.35, stagger: 0.14, ease: 'power3.out', delay: 0.1,
      })
      // Hero background: ALWAYS drifting (slow breathing zoom/pan) so the
      // hero is visibly alive even without touching anything…
      gsap.fromTo('[data-hero-bg]', { scale: 1.08, xPercent: -1.6 }, {
        scale: 1.22, xPercent: 1.6, duration: 16, ease: 'sine.inOut', yoyo: true, repeat: -1,
      })
      // …and it parallaxes away strongly as you scroll out of the hero.
      gsap.to('[data-hero-content]', {
        yPercent: -22, opacity: 0.15, ease: 'none',
        scrollTrigger: { trigger: '[data-hero-section]', start: 'top top', end: 'bottom top', scrub: true },
      })
    })

    // Hero background answers the mouse, very gently.
    const heroSection = document.querySelector<HTMLElement>('[data-hero-section]')
    const heroBg = document.querySelector<HTMLElement>('[data-hero-bg]')
    let heroCleanup = () => {}
    if (heroSection && heroBg) {
      const bgX = gsap.quickTo(heroBg, 'x', { duration: 0.9, ease: 'power3.out' })
      const bgY = gsap.quickTo(heroBg, 'y', { duration: 0.9, ease: 'power3.out' })
      const move = (e: PointerEvent) => {
        const r = heroSection.getBoundingClientRect()
        bgX(((e.clientX - r.left) / r.width - 0.5) * -64)
        bgY(((e.clientY - r.top) / r.height - 0.5) * -40)
      }
      const leave = () => { bgX(0); bgY(0) }
      heroSection.addEventListener('pointermove', move)
      heroSection.addEventListener('pointerleave', leave)
      heroCleanup = () => {
        heroSection.removeEventListener('pointermove', move)
        heroSection.removeEventListener('pointerleave', leave)
      }
    }

    // Magnetic buttons: lean a few pixels toward the cursor.
    const magnets = Array.from(document.querySelectorAll<HTMLElement>('[data-magnetic]'))
    const cleanups = magnets.map((el) => {
      const xTo = gsap.quickTo(el, 'x', { duration: 0.4, ease: 'power3.out' })
      const yTo = gsap.quickTo(el, 'y', { duration: 0.4, ease: 'power3.out' })
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect()
        xTo((e.clientX - (r.left + r.width / 2)) * 0.22)
        yTo((e.clientY - (r.top + r.height / 2)) * 0.22)
      }
      const leave = () => { xTo(0); yTo(0) }
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerleave', leave)
      return () => {
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerleave', leave)
      }
    })

    const refresh = () => ScrollTrigger.refresh()
    window.addEventListener('load', refresh)
    const refreshTimer = window.setTimeout(refresh, 900)
    return () => {
      window.removeEventListener('load', refresh)
      window.clearTimeout(refreshTimer)
      heroCleanup()
      cleanups.forEach((fn) => fn())
      ctx.revert()
      gsap.ticker.remove(tick)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  // Leaving native fullscreen (Esc) also leaves the state scene.
  useEffect(() => {
    if (!stateScene) return
    const onFsChange = () => {
      if (!document.fullscreenElement) setStateScene(null)
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [stateScene])

  const scrollTo = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id)
    if (!target) return
    e.preventDefault()
    if (lenisRef.current) lenisRef.current.scrollTo(target, { offset: -72 })
    else target.scrollIntoView({ behavior: 'smooth' })
  }

  const visibleSounds = useMemo(
    () => SOUNDS.filter((s) => filter === 'all' || (filter !== 'mix' && s.states.includes(filter))),
    [filter],
  )
  const layerWindow = ALL_SOUNDS.slice(layerStart, layerStart + 6)
  const maxLayerStart = ALL_SOUNDS.length - 6

  return (
    <div className="grain relative min-h-screen">
      {/* ---------------- nav ---------------- */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-ink/75 backdrop-blur-xl">
        <nav className="mx-auto flex h-[68px] max-w-7xl items-center gap-6 px-5 sm:px-8" aria-label="Main">
          <a href="#top" onClick={(e) => scrollTo(e, 'top')} className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded-full">
            <img src="/assets/logo.jpg" alt="Sonora logo" className="h-10 w-10 rounded-full object-cover ring-1 ring-white/15" />
            <span className="font-display text-[22px] font-light tracking-wide">Sonora</span>
          </a>
          <div className="ml-6 hidden items-center gap-7 text-sm text-muted lg:flex">
            {[
              ['Mix Room', 'mix-room'],
              ['Spaces', 'sounds'],
              ['Mixer', 'mixer'],
              ['Timer', 'timer'],
              ['States', 'states'],
              ['Story', 'story'],
              ['Ritual', 'ritual'],
            ].map(([label, id]) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={(e) => scrollTo(e, id)}
                className="transition hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded"
              >
                {label}
              </a>
            ))}
          </div>
          <button
            type="button"
            data-magnetic
            onClick={masterToggle}
            aria-pressed={anyActive}
            className="ml-auto flex items-center gap-2.5 rounded-full border border-cyan/40 bg-cyan/10 px-5 py-2.5 text-sm font-medium text-cyan-soft transition hover:bg-cyan hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
          >
            <PlayIcon playing={anyActive} className="h-3.5 w-3.5" />
            {anyActive ? 'Pause' : 'Play'}
          </button>
        </nav>
        <div data-progress aria-hidden="true" className="h-[2px] origin-left bg-gradient-to-r from-cyan to-cyan-soft" />
      </header>

      <main id="top">
        {/* ---------------- hero ---------------- */}
        <section data-hero-section className="relative overflow-hidden pt-[68px]">
          <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_78%_88%,rgba(20,125,140,0.34),transparent_52%),linear-gradient(180deg,#06090c_0%,#071017_58%,#06090c_100%)]" aria-hidden="true">
            {/* Full-bleed wave, oversized so GSAP drift/mouse parallax can
                never expose an edge; every side fades into the page bg. */}
            <img
              data-hero-bg
              src="/assets/hero-wave.jpg"
              alt=""
              className="absolute inset-0 h-full w-full scale-[1.14] object-cover object-[68%_78%] opacity-60 will-change-transform [mask-image:radial-gradient(ellipse_92%_88%_at_62%_72%,black_42%,transparent_98%)]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-ink via-ink/45 to-ink" />
            <div className="absolute inset-0 bg-gradient-to-r from-ink via-transparent to-ink/70" />
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />
            <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink to-transparent" />
          </div>
          <WaveCanvas className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] block h-[62%] min-h-[300px] w-full opacity-100 mix-blend-screen" />
          <div data-hero-content className="relative z-[2] mx-auto flex min-h-[560px] max-w-7xl flex-col justify-center px-5 pb-36 pt-14 sm:px-8 lg:min-h-[620px] lg:pb-40 lg:pl-24 lg:pt-16 xl:pl-36">
            <p data-hero className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">
              Sonora — A world shaped by sound
            </p>
            <h1 data-hero className="mt-7 max-w-[7.5ch] font-display text-[clamp(3.4rem,8vw,6rem)] font-light leading-[0.94] tracking-tight [text-shadow:0_4px_36px_rgba(0,0,0,0.55)]">
              Find your
              <span className="block pl-[0.72em] font-normal italic text-cyan-soft">Focus</span>
            </h1>
            <p data-hero className="mt-7 max-w-[34ch] text-lg leading-relaxed text-white/78">
              Create the atmosphere you need.
            </p>

            {/* minimal interactive player */}
            <div data-hero className="mt-9 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-magnetic
                onClick={masterToggle}
                aria-pressed={anyActive}
                aria-label={anyActive ? 'Pause Sonora' : `Play the ${PRESET_LABELS[selectedPreset].name} atmosphere`}
                className="grid h-14 w-14 place-items-center rounded-full bg-cyan text-ink shadow-[0_10px_36px_rgba(37,194,232,0.35)] transition hover:bg-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-soft focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
              >
                <PlayIcon playing={anyActive} className="h-5 w-5" />
              </button>
              <div className="flex rounded-full border border-white/15 bg-ink/55 p-1 backdrop-blur" role="group" aria-label="Choose an atmosphere">
                {(Object.keys(PRESET_LABELS) as PresetId[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selectedPreset === preset}
                    onClick={() => (anyActive ? applyPreset(preset) : setSelectedPreset(preset))}
                    className={`rounded-full px-4 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan sm:px-5 ${
                      selectedPreset === preset ? 'bg-white/12 text-paper' : 'text-muted hover:text-paper'
                    }`}
                  >
                    {PRESET_LABELS[preset].name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- manifesto ---------------- */}
        <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:py-36" aria-label="Philosophy">
          <p data-reveal className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">The philosophy</p>
          <h2 className="mt-8 max-w-5xl font-display text-[clamp(2.1rem,5.2vw,4.3rem)] font-light leading-[1.12]">
            <span className="-mx-3 block overflow-hidden px-3 pb-2 -mb-1"><span data-line className="block will-change-transform">The world is full of noise.</span></span>
            <span className="-mx-3 block overflow-hidden px-3 pb-2 -mb-1"><span data-line className="block will-change-transform">Create your own <em className="italic text-cyan-soft">atmosphere</em> —</span></span>
            <span className="-mx-3 block overflow-hidden px-3 pb-2 -mb-1"><span data-line className="block will-change-transform">then live inside it for a while.</span></span>
          </h2>
          <div className="mt-12 grid gap-10 lg:grid-cols-12">
            <p data-reveal className="max-w-[52ch] leading-relaxed text-muted lg:col-span-6 lg:col-start-6">
              Silence is not always rest. At night it can feel heavier than sound; at a desk
              it can leave your thoughts echoing. Sonora lets you shape the room you are
              already in — rain against the glass, a fire settling, the shore doing its
              slow work — until the space starts working with you instead of against you.
            </p>
            <p data-reveal className="font-display text-2xl font-light italic leading-snug text-paper/85 lg:col-span-4 lg:col-start-9">
              Focus deeper. Feel better.
            </p>
          </div>
        </section>

        {/* marquee */}
        <div className="overflow-hidden border-y border-white/[0.07] py-5" aria-hidden="true">
          <div className="marquee-track gap-0">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex shrink-0 items-center">
                {[
                  'Find your flow',
                  'Make room for clarity',
                  'Let the noise fade away',
                  'Create the atmosphere you need',
                  'Your space · Your sound · Your rhythm',
                ].map((line) => (
                  <span key={line} className="flex items-center whitespace-nowrap font-display text-xl font-light italic text-muted">
                    <span className="px-7">{line}</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan/70" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ---------------- mix room ---------------- */}
        <section id="mix-room" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 lg:py-32">
          <p data-reveal className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">Mix Room</p>
          <h2 data-reveal className="mt-5 max-w-[20ch] font-display text-[clamp(2.2rem,4.6vw,3.8rem)] font-light leading-[1.05]">
            Ready-made <em className="italic text-cyan-soft">atmospheres</em>
          </h2>
          <p data-reveal className="mt-5 max-w-[48ch] leading-relaxed text-muted">
            Nature, layered for you. One touch sets every layer in the mixer — then
            adjust it until it feels like yours.
          </p>
          <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-12">
            {MIXES.map((mix, i) => (
              <div key={mix.id} data-slide={i % 2 === 0 ? 'left' : 'right'} className="lg:col-span-4">
                <MixCard mix={mix} active={selectedMix === mix.id && anyActive} onPlay={applyNamedMix} />
              </div>
            ))}
          </div>
        </section>

        {/* ---------------- soundscapes ---------------- */}
        <section id="sounds" className="mx-auto max-w-7xl scroll-mt-24 px-5 pb-24 sm:px-8 lg:pb-32">
          <div className="flex flex-wrap items-end justify-between gap-8">
            <div>
              <p data-reveal className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">Sound Spaces</p>
              <h2 data-reveal className="mt-5 max-w-[16ch] font-display text-[clamp(2.2rem,4.6vw,3.8rem)] font-light leading-[1.05]">
                Sound <em className="italic text-cyan-soft">Spaces</em>
              </h2>
              <p data-reveal className="mt-5 max-w-[48ch] leading-relaxed text-muted">
                Rooms to live in — play one, or layer them. Each soundscape is
                synthesized live in your browser — no recordings, nothing to download.
              </p>
            </div>
            <div data-reveal className="flex max-w-full flex-wrap justify-center rounded-3xl border border-white/12 bg-panel p-1 sm:rounded-full" role="group" aria-label="Filter soundscapes by state">
              {(['all', 'focus', 'relax', 'sleep', 'mix'] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => { setFilter(f); window.setTimeout(() => ScrollTrigger.refresh(), 80) }}
                  className={`rounded-full px-4 py-2 text-sm capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan sm:px-5 ${
                    filter === f ? 'bg-cyan text-ink' : 'text-muted hover:text-paper'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-12">
            {filter === 'mix'
              ? MIXES.map((mix, i) => (
                  <div key={mix.id} data-slide={i % 2 === 0 ? 'left' : 'right'} className="lg:col-span-4">
                    <MixCard mix={mix} active={selectedMix === mix.id && anyActive} onPlay={applyNamedMix} />
                  </div>
                ))
              : visibleSounds.map((sound, i) => (
              <div key={sound.id} data-slide={i % 2 === 0 ? 'left' : 'right'} className="lg:col-span-4">
                <SoundCard
                  sound={sound}
                  index={SOUNDS.indexOf(sound)}
                  active={active[sound.id]}
                  volume={volumes[sound.id]}
                  onToggle={toggleSound}
                  onVolume={(id, v) => changeVolume(id, v)}
                />
              </div>
                ))}
          </div>
        </section>

        {/* ---------------- mixer ---------------- */}
        <section id="mixer" className="scroll-mt-24 border-y border-white/[0.07] bg-panel/40">
          <div className="mx-auto grid max-w-7xl gap-14 px-5 py-24 sm:px-8 lg:grid-cols-12 lg:py-32">
            <div className="lg:col-span-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">The mixer</p>
              <h2 className="mt-5 font-display text-[clamp(2.2rem,4.6vw,3.8rem)] font-light leading-[1.05]">
                Layer it until the room <em className="italic text-cyan-soft">feels right</em>
              </h2>
              <p className="mt-6 max-w-[44ch] leading-relaxed text-muted">
                A little rain under the ocean. Firelight behind the forest. Move a slider
                and that layer joins the room; pull it to zero and it leaves, gently.
              </p>

              <div className="relative mt-10 overflow-hidden rounded-3xl border border-white/10">
                <img src="/assets/wave.jpg" alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-45" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" />
                <div className="relative flex h-56 items-end gap-3 px-6 pb-6 sm:gap-5 sm:px-8" aria-hidden="true">
                  {SOUNDS.map((sound) => (
                    <div key={sound.id} className="flex flex-1 flex-col items-center gap-3">
                      <div className="flex h-36 w-full items-end justify-center">
                        <div
                          className={`w-full max-w-[34px] rounded-t-md transition-all duration-700 ease-out ${
                            active[sound.id] ? 'bg-gradient-to-t from-cyan/25 to-cyan' : 'bg-white/15'
                          }`}
                          style={{ height: `${Math.max(4, (active[sound.id] ? volumes[sound.id] : 0.04) * 100)}%` }}
                        />
                      </div>
                      <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/60">
                        {sound.name.slice(0, 4)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Mixer presets">
                {(Object.keys(PRESET_LABELS) as PresetId[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selectedPreset === preset && anyActive}
                    onClick={() => applyPreset(preset)}
                    className="rounded-full border border-white/15 px-5 py-2.5 text-sm text-muted transition hover:border-cyan/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
                  >
                    {PRESET_LABELS[preset].name} preset
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 lg:pl-6">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-faint">
                  Layers {layerStart + 1}–{layerStart + layerWindow.length} of {ALL_SOUNDS.length}
                </p>
                <div className="flex gap-2">
                  <button type="button" aria-label="Previous layers" disabled={layerStart === 0}
                    onClick={() => setLayerStart((v) => Math.max(0, v - 3))}
                    className="grid h-9 w-9 place-items-center rounded-full border border-white/15 text-muted transition enabled:hover:border-cyan/60 enabled:hover:text-paper disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true"><path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  <button type="button" aria-label="More layers" disabled={layerStart >= maxLayerStart}
                    onClick={() => setLayerStart((v) => Math.min(maxLayerStart, v + 3))}
                    className="grid h-9 w-9 place-items-center rounded-full border border-white/15 text-muted transition enabled:hover:border-cyan/60 enabled:hover:text-paper disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true"><path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                </div>
              </div>
              <div className="divide-y divide-white/[0.07] rounded-3xl border border-white/10 bg-ink/50 px-6 py-2 sm:px-8">
                {layerWindow.map((sound) => (
                  <div key={sound.id} className="flex items-center gap-4 py-5">
                    <button
                      type="button"
                      onClick={() => toggleSound(sound.id)}
                      aria-pressed={active[sound.id]}
                      aria-label={active[sound.id] ? `Pause ${sound.name}` : `Play ${sound.name}`}
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan ${
                        active[sound.id]
                          ? 'border-cyan bg-cyan text-ink'
                          : 'border-white/20 text-muted hover:border-cyan/60 hover:text-paper'
                      }`}
                    >
                      <PlayIcon playing={active[sound.id]} className="h-3.5 w-3.5" />
                    </button>
                    <span className={`w-20 shrink-0 font-display text-base sm:w-24 sm:text-lg font-light ${active[sound.id] ? 'text-paper' : 'text-muted'}`}>
                      {sound.name}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(volumes[sound.id] * 100)}
                      aria-label={`${sound.name} volume in mixer`}
                      onChange={(e) => changeVolume(sound.id, Number(e.target.value) / 100, true)}
                      className="sonora-range min-w-0 flex-1"
                      style={{ ['--fill' as string]: `${volumes[sound.id] * 100}%` }}
                    />
                    <span className="w-9 shrink-0 text-right font-mono text-xs text-muted">
                      {Math.round(volumes[sound.id] * 100)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <div className="rounded-3xl border border-white/10 bg-ink/50 px-6 py-6">
                  <label htmlFor="master-volume" className="font-mono text-[10px] uppercase tracking-[0.24em] text-faint">
                    Master volume
                  </label>
                  <div className="mt-4 flex items-center gap-4">
                    <input
                      id="master-volume"
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(master * 100)}
                      onChange={(e) => changeMaster(Number(e.target.value) / 100)}
                      className="sonora-range flex-1"
                      style={{ ['--fill' as string]: `${master * 100}%` }}
                    />
                    <span className="w-9 text-right font-mono text-xs text-muted">{Math.round(master * 100)}</span>
                  </div>
                </div>
                <div className="rounded-3xl border border-white/10 bg-ink/50 px-6 py-6">
                  <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-faint">
                    Sleep timer{sleepRemaining !== null && (
                      <span className="ml-3 normal-case tracking-normal text-cyan">
                        {Math.floor(sleepRemaining / 60)}:{String(sleepRemaining % 60).padStart(2, '0')} left
                      </span>
                    )}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Sleep timer">
                    {[15, 30, 60].map((minutes) => (
                      <button
                        key={minutes}
                        type="button"
                        aria-pressed={sleepRemaining !== null && Math.ceil(sleepRemaining / 60) === minutes}
                        onClick={() => setSleep(minutes)}
                        className="rounded-full border border-white/15 px-4 py-2 text-sm text-muted transition hover:border-cyan/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
                      >
                        {minutes} min
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-pressed={sleepRemaining === null}
                      onClick={() => setSleep(null)}
                      className="rounded-full border border-white/15 px-4 py-2 text-sm text-muted transition hover:border-cyan/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
                    >
                      Off
                    </button>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-faint">
                    The mix fades out on its own when the timer ends.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- focus timer ---------------- */}
        <FocusTimer />

        {/* ---------------- states / rituals ---------------- */}
        <section id="states" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 lg:py-32">
          <p data-reveal className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">States &amp; rituals</p>
          <h2 data-reveal className="mt-5 max-w-[20ch] font-display text-[clamp(2.2rem,4.6vw,3.8rem)] font-light leading-[1.05]">
            Choose the state. <em className="italic text-cyan-soft">Sound</em> does the rest.
          </h2>
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {(
              [
                { preset: 'focus' as PresetId, image: '/assets/rain.jpg', title: 'Focus', ritual: 'One task, one atmosphere. Rain forward, the world at arm’s length.', action: 'Enter focus' },
                { preset: 'relax' as PresetId, image: '/assets/ocean.jpg', title: 'Relax', ritual: 'Ocean and firelight for the hour when nothing is required of you.', action: 'Unwind' },
                { preset: 'sleep' as PresetId, image: '/assets/night.jpg', title: 'Sleep', ritual: 'Night air, a distant shore, and a timer that lets go for you.', action: 'Drift off' },
              ]
            ).map((card, i) => (
              <article
                key={card.preset}
                data-slide={i % 2 === 0 ? 'left' : 'right'}
                className={`group relative overflow-hidden rounded-3xl border border-white/10 ${i === 1 ? 'md:mt-10' : ''}`}
              >
                <div className="aspect-[3/4] overflow-hidden">
                  <StateCardVideo clip={STATE_VIDEOS[card.preset][0]} poster={card.image} />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-ink/92 via-ink/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-7">
                  <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-cyan-soft">
                    {String(i + 1).padStart(2, '0')} — Ritual
                  </p>
                  <h3 className="mt-3 font-display text-4xl font-light">{card.title}</h3>
                  <p className="mt-3 max-w-[32ch] text-sm leading-relaxed text-white/75">{card.ritual}</p>
                  <button
                    type="button"
                    onClick={() => {
                      applyPreset(card.preset)
                      setStateScene(card.preset)
                      window.setTimeout(() => {
                        stateOverlayRef.current?.requestFullscreen?.().catch(() => {})
                      }, 60)
                    }}
                    aria-pressed={selectedPreset === card.preset && anyActive}
                    className="mt-6 flex items-center gap-2.5 rounded-full border border-white/30 bg-ink/40 px-5 py-2.5 text-sm backdrop-blur transition hover:border-cyan hover:bg-cyan hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
                  >
                    <PlayIcon playing={selectedPreset === card.preset && anyActive} className="h-3.5 w-3.5" />
                    {card.action}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ---------------- story / brand ---------------- */}
        <section id="story" className="scroll-mt-24 border-y border-white/[0.07] bg-panel/40">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:py-32">
            <div className="grid gap-12 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <img src="/assets/logo.jpg" alt="Sonora geometric logo" data-reveal className="w-36 rounded-3xl border border-white/10 sm:w-44" />
                <p data-reveal className="mt-8 font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">The story</p>
                <h2 data-reveal className="mt-5 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-light leading-[1.08]">
                  A world shaped <em className="italic text-cyan-soft">by sound</em>
                </h2>
                <p data-reveal className="mt-6 max-w-[40ch] leading-relaxed text-muted">
                  Sonora began with a simple observation: people do their best work, and
                  their best resting, inside a chosen atmosphere — a rainy
                  window, a fireside, a shore at dusk. So we built the atmosphere itself, and let you
                  carry it anywhere.
                </p>
              </div>
              <div className="lg:col-span-8 lg:pl-10">
                {[
                  {
                    n: '01',
                    title: 'Find Your State',
                    line: 'Focus deeper. Feel better.',
                    body: 'Name the state first — focus, relax, sleep — and Sonora shapes the room around it. The atmosphere is the interface.',
                  },
                  {
                    n: '02',
                    title: 'Beyond the Noise',
                    line: 'Let the noise fade away.',
                    body: 'Not louder sound, but chosen sound. Layers that cover the city, the hallway, the restless quiet — without demanding attention.',
                  },
                  {
                    n: '03',
                    title: 'Sound of Balance',
                    line: 'Your space. Your sound. Your rhythm.',
                    body: 'Mix, timer, and sleep fade move at your pace. Sonora holds the atmosphere so your mind does not have to.',
                  },
                ].map((d, i) => (
                  <div key={d.n} data-slide={i % 2 === 0 ? 'left' : 'right'} className="grid gap-4 border-t border-white/[0.08] py-10 sm:grid-cols-12 sm:gap-6">
                    <span className="font-mono text-sm text-cyan sm:col-span-2">{d.n}</span>
                    <div className="sm:col-span-10">
                      <h3 className="font-display text-3xl font-light">{d.title}</h3>
                      <p className="mt-2 font-display text-lg font-light italic text-cyan-soft/90">{d.line}</p>
                      <p className="mt-4 max-w-[58ch] leading-relaxed text-muted">{d.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- a quiet ritual ---------------- */}
        <section id="ritual" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 lg:py-32">
          <p data-reveal className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">A quiet ritual</p>
          <h2 className="mt-8 max-w-5xl font-display text-[clamp(2.1rem,5.2vw,4.3rem)] font-light leading-[1.12]">
            <span className="-mx-3 block overflow-hidden px-3 pb-2 -mb-1"><span data-line className="block will-change-transform">Enter slowly.</span></span>
            <span className="-mx-3 block overflow-hidden px-3 pb-2 -mb-1"><span data-line className="block will-change-transform">Stay a while. <em className="italic text-cyan-soft">Leave lighter.</em></span></span>
          </h2>
          <div className="mt-16 grid gap-5 md:grid-cols-3">
            {[
              {
                n: '01',
                title: 'Enter',
                image: '/assets/wind.jpg',
                body: 'Pick the state you need — focus, relax, or sleep — and let one atmosphere open the door. No setup, no accounts, nothing to download.',
              },
              {
                n: '02',
                title: 'Settle',
                image: '/assets/forest.jpg',
                body: 'Layer the room until it feels like yours: rain under the ocean, firelight behind the forest. Every soundscape is synthesized live in your browser, so it can play forever without looping.',
              },
              {
                n: '03',
                title: 'Stay',
                image: '/assets/night.jpg',
                body: 'Work inside it, rest inside it, or let the sleep timer fade it to silence for you. The atmosphere holds, so your mind does not have to.',
              },
            ].map((step, i) => (
              <article key={step.n} data-slide={i % 2 === 0 ? 'left' : 'right'} className="group">
                <div data-img-reveal className="relative overflow-hidden rounded-3xl border border-white/10">
                  <div className="aspect-[4/3] overflow-hidden">
                    <img src={step.image} alt="" aria-hidden="true" loading="lazy" data-parallax className="h-[114%] w-full object-cover will-change-transform" />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
                  <span className="absolute bottom-5 left-6 font-mono text-[11px] tracking-[0.28em] text-cyan-soft">{step.n}</span>
                </div>
                <h3 className="mt-6 font-display text-3xl font-light">{step.title}</h3>
                <p className="mt-3 max-w-[38ch] leading-relaxed text-muted">{step.body}</p>
              </article>
            ))}
          </div>
          <p data-reveal className="mx-auto mt-20 max-w-[46ch] text-center font-display text-2xl font-light italic leading-snug text-paper/85">
            “Every moment deserves its own atmosphere.”
          </p>
        </section>

        {/* ---------------- closing ---------------- */}
        <section className="relative overflow-hidden border-t border-white/[0.07]">
          <img src="/assets/wave.jpg" alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-b from-ink via-transparent to-ink" />
          <div className="relative mx-auto max-w-7xl px-5 py-28 text-center sm:px-8 lg:py-36">
            <p data-reveal className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">Begin anywhere</p>
            <h2 data-reveal className="mx-auto mt-6 max-w-[18ch] font-display text-[clamp(2.4rem,5.5vw,4.6rem)] font-light leading-[1.05]">
              Create the atmosphere <em className="italic text-cyan-soft">you need</em>
            </h2>
            <button
              type="button"
              data-reveal
              data-magnetic
              onClick={masterToggle}
              aria-pressed={anyActive}
              className="mt-10 inline-flex items-center gap-3 rounded-full bg-cyan px-8 py-4 font-medium text-ink shadow-[0_12px_40px_rgba(37,194,232,0.35)] transition hover:bg-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-soft focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
            >
              <PlayIcon playing={anyActive} className="h-4 w-4" />
              {anyActive ? 'Pause the atmosphere' : 'Find your flow'}
            </button>
          </div>
        </section>
      </main>

      {/* ---------------- footer ---------------- */}
      <footer className="border-t border-white/[0.07] pb-32 pt-14">
        <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-10 px-5 sm:px-8">
          <div>
            <div className="flex items-center gap-3">
              <img src="/assets/logo.jpg" alt="" aria-hidden="true" className="h-9 w-9 rounded-full object-cover ring-1 ring-white/15" />
              <span className="font-display text-xl font-light">Sonora</span>
            </div>
            <p className="mt-4 max-w-[36ch] text-sm leading-relaxed text-muted">
              A world shaped by sound. Soundscapes are synthesized live in your browser.
            </p>
            <p className="mt-6 max-w-[42ch] text-sm leading-relaxed text-muted">
              Built by Alaa Mostafa Zedan — a full-stack .NET developer crafting calm,
              focused digital spaces.
            </p>
            <address className="mt-5 flex flex-col gap-2.5 text-sm not-italic">
              <a href="mailto:3laa.m.zedan@gmail.com" className="w-fit text-muted transition hover:text-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded">3laa.m.zedan@gmail.com</a>
              <a href="tel:+201095505127" className="w-fit text-muted transition hover:text-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded">+20 109 550 5127</a>
              <span className="flex gap-5">
                <a href="https://www.linkedin.com/in/3laa-zedan-29b547361" target="_blank" rel="noreferrer" aria-label="Alaa Mostafa Zedan on LinkedIn" className="group inline-flex items-center gap-2 text-muted transition hover:text-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-[18px] w-[18px] shrink-0 transition group-hover:-translate-y-0.5" aria-hidden="true"><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45Z"/></svg>
                  LinkedIn
                </a>
                <a href="https://github.com/3laamostafa" target="_blank" rel="noreferrer" aria-label="Alaa Mostafa Zedan on GitHub" className="group inline-flex items-center gap-2 text-muted transition hover:text-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-[18px] w-[18px] shrink-0 transition group-hover:-translate-y-0.5" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12Z"/></svg>
                  GitHub
                </a>
              </span>
            </address>
          </div>
          <nav className="flex gap-14 text-sm" aria-label="Footer">
            <div className="flex flex-col gap-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-faint">Listen</span>
              {[['Soundscapes', 'sounds'], ['Mixer', 'mixer'], ['States', 'states']].map(([label, id]) => (
                <a key={id} href={`#${id}`} onClick={(e) => scrollTo(e, id)} className="text-muted transition hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded">{label}</a>
              ))}
            </div>
            <div className="flex flex-col gap-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-faint">Sonora</span>
              {[['Focus timer', 'timer'], ['Story', 'story'], ['Ritual', 'ritual']].map(([label, id]) => (
                <a key={id} href={`#${id}`} onClick={(e) => scrollTo(e, id)} className="text-muted transition hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded">{label}</a>
              ))}
            </div>
          </nav>
        </div>
        <div className="mx-auto mt-12 flex max-w-7xl flex-wrap justify-between gap-4 border-t border-white/[0.07] px-5 pt-7 text-sm text-faint sm:px-8">
          <p>© 3LAA / ZEDAN</p>
          <p>Less noise. More of what matters.</p>
        </div>
      </footer>

      {stateScene && (
        <div
          ref={stateOverlayRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${PRESET_LABELS[stateScene].name} scene`}
          tabIndex={-1}
          autoFocus
          onKeyDown={(e) => { if (e.key === 'Escape') { setStateScene(null); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) } }}
          className="state-overlay fixed inset-0 z-[80] overflow-hidden bg-ink outline-none"
        >
          <StateSceneVideo
            clips={STATE_VIDEOS[stateScene]}
            poster={stateScene === 'focus' ? '/assets/rain.jpg' : stateScene === 'relax' ? '/assets/ocean.jpg' : '/assets/night.jpg'}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-transparent to-ink/40" />
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-6 p-8 sm:p-12">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan-soft">Sonora — {PRESET_LABELS[stateScene].name}</p>
              <h3 className="mt-3 font-display text-5xl font-light">{PRESET_LABELS[stateScene].name}</h3>
              <p className="mt-3 max-w-[40ch] text-white/75">{PRESET_LABELS[stateScene].line}</p>
            </div>
            <button
              type="button"
              onClick={() => { setStateScene(null); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) }}
              className="rounded-full border border-white/30 bg-ink/40 px-6 py-3 text-sm backdrop-blur transition hover:border-cyan hover:bg-cyan hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
            >
              Leave the scene
            </button>
          </div>
        </div>
      )}

      <PlayerBar
        layers={activeNames}
        master={master}
        sleepRemaining={sleepRemaining}
        onMaster={changeMaster}
        onPause={pauseAll}
        onStopAll={stopAll}
      />
    </div>
  )
}

/* ================= focus timer ================= */

const MODE_LABELS: Record<TimerMode, string> = {
  focus: 'Focus',
  short: 'Short break',
  long: 'Long break',
}

function FocusTimer() {
  const [durations, setDurations] = useState<TimerDurations>({ focus: 25, short: 5, long: 15 })
  const [mode, setMode] = useState<TimerMode>('focus')
  const [remaining, setRemaining] = useState(25 * 60)
  const [running, setRunning] = useState(false)
  const [completed, setCompleted] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const endAt = useRef<number | null>(null)
  const overlayRef = useRef<HTMLDivElement | null>(null)

  const selectMode = (next: TimerMode) => {
    setRunning(false)
    endAt.current = null
    setMode(next)
    setRemaining(durations[next] * 60)
  }

  const toggleRunning = () => {
    if (running) {
      if (endAt.current) setRemaining(Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000)))
      endAt.current = null
      setRunning(false)
    } else {
      endAt.current = Date.now() + remaining * 1000
      setRunning(true)
    }
  }

  const reset = () => {
    setRunning(false)
    endAt.current = null
    setRemaining(durations[mode] * 60)
  }

  const changeDuration = (key: TimerMode, raw: string) => {
    const minutes = clampMinutes(Number(raw), durations[key])
    setDurations((d) => ({ ...d, [key]: minutes }))
    if (!running && mode === key) setRemaining(minutes * 60)
  }

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      if (!endAt.current) return
      const left = Math.ceil((endAt.current - Date.now()) / 1000)
      if (left > 0) {
        setRemaining(left)
        return
      }
      // Session complete: silent toast only (never interrupt the
      // atmosphere with a sound), advance the cycle, keep going.
      setToast(
        mode === 'focus'
          ? 'Focus complete — time for a break'
          : 'Break complete — back to focus',
      )
      const nextCompleted = mode === 'focus' ? completed + 1 : completed
      const next = nextMode(mode, nextCompleted)
      setCompleted(nextCompleted)
      setMode(next)
      const seconds = durations[next] * 60
      setRemaining(seconds)
      endAt.current = Date.now() + seconds * 1000
    }, 200)
    return () => window.clearInterval(timer)
  }, [running, mode, completed, durations])

  // Toast auto-dismiss.
  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 6000)
    return () => window.clearTimeout(t)
  }, [toast])

  const openExpanded = useCallback(() => setExpanded(true), [])
  const closeExpanded = useCallback(() => {
    setExpanded(false)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }, [])

  // Fullscreen the overlay when it opens (falls back to the fixed
  // full-page overlay if the browser refuses); Esc / native exit closes it.
  useEffect(() => {
    if (!expanded) return
    const el = overlayRef.current
    if (el && !document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {})
    }
    const onFsChange = () => {
      if (!document.fullscreenElement) setExpanded(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeExpanded()
    }
    document.addEventListener('fullscreenchange', onFsChange)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange)
      document.removeEventListener('keydown', onKey)
    }
  }, [expanded, closeExpanded])

  const dotsFilled = completed === 0 ? 0 : ((completed - 1) % 4) + 1
  const num = (n: number) => String(n)

  return (
    <section id="timer" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 lg:py-32">
      <div className="grid items-center gap-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p data-reveal className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan">Focus timer</p>
          <h2 data-reveal className="mt-5 font-display text-[clamp(2.2rem,4.4vw,3.6rem)] font-light leading-[1.06]">
            Time, flipping <em className="italic text-cyan-soft">quietly</em> by
          </h2>
          <p data-reveal className="mt-6 max-w-[42ch] leading-relaxed text-muted">
            A split-flap clock for your pomodoro rhythm. Set your own focus and break
            lengths — the ambience keeps playing, and a quiet note marks each change. No sound ever interrupts your atmosphere.
            Make room for clarity, one session at a time.
          </p>

          <div data-reveal className="mt-9 grid grid-cols-3 gap-3">
            {(Object.keys(MODE_LABELS) as TimerMode[]).map((key) => (
              <label key={key} className="rounded-2xl border border-white/10 bg-panel px-4 py-4">
                <span className="block font-mono text-[9px] uppercase tracking-[0.2em] text-faint">
                  {MODE_LABELS[key]}
                </span>
                <span className="mt-2 flex items-baseline gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={durations[key]}
                    aria-label={`${MODE_LABELS[key]} minutes`}
                    onChange={(e) => changeDuration(key, e.target.value)}
                    className="w-14 bg-transparent font-display text-2xl font-light text-paper outline-none focus:text-cyan-soft"
                  />
                  <span className="text-xs text-faint">min</span>
                </span>
              </label>
            ))}
          </div>

        </div>

        <div data-slide="right" className="lg:col-span-8">
          <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-b from-panel2 to-ink px-5 py-10 sm:px-10 sm:py-14">
            <div className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-cyan/10 blur-3xl" aria-hidden="true" />
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div className="flex rounded-full border border-white/12 bg-ink/60 p-1" role="group" aria-label="Timer mode">
                {(Object.keys(MODE_LABELS) as TimerMode[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={mode === key}
                    onClick={() => selectMode(key)}
                    className={`rounded-full px-4 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan ${mode === key ? 'bg-cyan text-ink' : 'text-muted hover:text-paper'}`}
                  >
                    {MODE_LABELS[key]}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-faint">
                  Session {num(completed + (mode === 'focus' ? 1 : 0))} · {MODE_LABELS[mode]}
                </p>
                <button
                  type="button"
                  onClick={openExpanded}
                  aria-label="Expand timer to fullscreen"
                  title="Expand timer"
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-muted transition hover:border-cyan/60 hover:text-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
                >
                  <ExpandIcon />
                </button>
              </div>
            </div>

            <div
              className="relative mt-10 flex cursor-pointer select-none justify-center"
              onDoubleClick={openExpanded}
              title="Double-click to expand"
            >
              <FlipClock seconds={remaining} label={MODE_LABELS[mode]} />
            </div>
            <p className="relative mt-5 text-center font-mono text-[10px] uppercase tracking-[0.24em] text-faint">
              Double-click the clock to expand
            </p>

            <div className="relative mt-10 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                data-magnetic
                onClick={toggleRunning}
                aria-pressed={running}
                className="flex items-center gap-3 rounded-full bg-cyan px-8 py-3.5 font-medium text-ink transition hover:bg-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-soft focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
              >
                <PlayIcon playing={running} className="h-4 w-4" />
                {running ? 'Pause' : remaining < durations[mode] * 60 ? 'Resume' : 'Start'}
              </button>
              <button
                type="button"
                onClick={reset}
                className="rounded-full border border-white/15 px-6 py-3.5 text-muted transition hover:border-cyan/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
              >
                Reset
              </button>
              <div className="flex items-center gap-2" aria-label={`${dotsFilled} of 4 focus sessions in this cycle`}>
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-full transition-all duration-500 ${i < dotsFilled ? 'bg-cyan shadow-[0_0_10px_rgba(37,194,232,0.7)]' : 'bg-white/15'}`}
                  />
                ))}
                <span className="ml-2 text-xs text-faint">
                  {completed > 0 ? `${num(completed)} focus done` : 'Your cycle'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {toast && !expanded && <TimerToast text={toast} onClose={() => setToast(null)} />}

      {expanded && (
        <div
          ref={overlayRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${MODE_LABELS[mode]} timer, fullscreen`}
          onDoubleClick={closeExpanded}
          className="timer-overlay fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-ink px-5"
        >
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[54rem] max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan/10 blur-3xl" aria-hidden="true" />
          <button
            type="button"
            onClick={closeExpanded}
            aria-label="Exit fullscreen timer"
            title="Exit (Esc)"
            className="absolute right-5 top-5 grid h-11 w-11 place-items-center rounded-full border border-white/15 text-muted transition hover:border-cyan/60 hover:text-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan sm:right-8 sm:top-8"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-[18px] w-[18px]" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <p className="relative font-mono text-[11px] uppercase tracking-[0.34em] text-cyan">
            {MODE_LABELS[mode]}
          </p>
          <p className="relative mt-3 font-mono text-[10px] uppercase tracking-[0.24em] text-faint">
            Session {num(completed + (mode === 'focus' ? 1 : 0))} · Sonora
          </p>
          <div
            className="relative mt-10 flex justify-center"
            style={{ ['--flip-size' as string]: 'min(19vw, 36vh, 15rem)' }}
          >
            <FlipClock seconds={remaining} label={MODE_LABELS[mode]} />
          </div>
          <div className="relative mt-12 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={toggleRunning}
              aria-pressed={running}
              className="flex items-center gap-3 rounded-full bg-cyan px-8 py-3.5 font-medium text-ink transition hover:bg-cyan-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-soft focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
            >
              <PlayIcon playing={running} className="h-4 w-4" />
              {running ? 'Pause' : remaining < durations[mode] * 60 ? 'Resume' : 'Start'}
            </button>
            <button
              type="button"
              onClick={reset}
              className="rounded-full border border-white/15 px-6 py-3.5 text-muted transition hover:border-cyan/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={closeExpanded}
              className="rounded-full border border-white/15 px-6 py-3.5 text-muted transition hover:border-cyan/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
            >
              Exit
            </button>
          </div>
          {toast && <TimerToast text={toast} onClose={() => setToast(null)} inOverlay />}
        </div>
      )}
    </section>
  )
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true">
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
    </svg>
  )
}

function TimerToast({
  text,
  onClose,
  inOverlay = false,
}: {
  text: string
  onClose: () => void
  inOverlay?: boolean
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`timer-toast ${inOverlay ? 'absolute' : 'fixed'} left-1/2 top-24 z-[80] flex -translate-x-1/2 items-center gap-3 rounded-full border border-cyan/30 bg-panel2/95 py-3 pl-5 pr-3 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl`}
    >
      <span className="h-2 w-2 shrink-0 rounded-full bg-cyan shadow-[0_0_10px_rgba(37,194,232,0.8)]" aria-hidden="true" />
      <p className="whitespace-nowrap text-sm text-paper">{text}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notification"
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted transition hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  )
}
