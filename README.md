# Sonora — A world shaped by sound

Sonora is the sound environment you choose to live and work inside: thirteen
layered natural sounds (Rain, Ocean, Fireplace, Wind, Forest, Night, Thunder,
Gulls, Birds, Stream, Crickets, Owl, Waterfall), ready-made mixes, a mixer
with presets and a sleep timer, and a split-flap focus (pomodoro) timer —
in one calm, editorial page. Natural sound only: no music, no instruments.

> Find Your Focus — Less noise. More of what matters.
> Create the atmosphere you need.

## Run it

```bash
npm install
npm run dev      # local development (Vite prints the URL)
npm run build    # type-check + production build into dist/
npm run preview  # preview the production build
```

Requires Node 18+. No environment variables, no API keys, no backend.

## Honest audio note

**Soundscapes are synthesized live in your browser.** There are no
recordings and no audio files: each layer is generated with the Web Audio
API (filtered white/pink/brown noise, slow LFO swells, and small scheduled
details — rain patter, fire crackle, distant birds, crickets). Audio starts
only after a user gesture, as browsers require. Because the sound is
generated on-device, it keeps playing without a connection once the page
has loaded (the page and images themselves still load from the web first).

## What's inside

- **Hero** — dark teal wave-lines background that answers the mouse gently,
  mouse-reactive canvas wave, minimal text and a minimal player
  (Focus / Relax / Sleep presets + play).
- **Mix Room** — six ready-made layered atmospheres, first; one touch sets
  every layer in the mixer, a second touch pauses.
- **Sound Spaces** — room cards with images, All/Focus/Relax/Sleep/Mix filtering,
  per-card play toggles and volume sliders. Layers can play together.
- **Mixer** — layered mix visual, per-sound sliders for all thirteen layers
  (six at a time, arrow-scrolled; raising one joins the mix), master volume,
  presets, and a 15/30/60-minute sleep timer that fades the whole mix to silence.
  Every layer breathes at its own slow period, with occasional natural events
  (distant thunder, birds, fire crackle) so the sound never sits flat.
- **Focus timer** — split-flap flip clock (digits fold each second),
  Latin numerals, user-set focus / short
  break / long break minutes, pomodoro cycles with session dots, an
  expand button / double-click fullscreen view, and a silent toast on
  completion (no sound ever interrupts the atmosphere). Works while
  ambience plays.
- **States** — Focus / Relax / Sleep cards with real multi-angle nature
  video; clicking one plays its preset and opens the scene fullscreen
  (no video controls — Esc or the leave button exits).
- **Story, A quiet ritual** — the three directions (Find Your
  State, Beyond the Noise, Sound of Balance) and a three-step ritual.
- **Sticky player bar** — appears while anything plays: active layers,
  master volume, sleep-timer countdown, pause and stop-all.
- Motion: Lenis smooth scroll + GSAP ScrollTrigger — cards arriving from
  the sides, image clip reveals with parallax, slow drifting philosophy
  lines and marquee, magnetic buttons. Under `prefers-reduced-motion` the
  motion runs gentler rather than stopping.
  Keyboard accessible (labelled sliders, `aria-pressed` toggles, focus
  rings) and responsive down to small phones.

## Structure (kept deliberately simple)

```
index.html                  title, meta, fonts (Fraunces + Inter + IBM Plex)
vercel.json                 Vite framework + SPA rewrite
public/assets/              logo + scene images + video clip parts (logo used faithfully)
src/
  main.tsx
  App.tsx                   all sections + app state + focus timer
  data.ts                   sounds, mixes, preset labels, video manifest
  index.css                 Tailwind + grain, sliders, flip-clock, marquee
  audio/engine.ts           Web Audio synthesis engine + presets
  components/
    FlipClock.tsx           split-flap digit clock
    timerLogic.ts           pure pomodoro/numeral helpers (unit-testable)
    SoundCard.tsx           soundscape card (+ shared play icon)
    MixCard.tsx             ready-made mix card
    StateVideo.tsx          state card previews + fullscreen montage
    PlayerBar.tsx           sticky bottom player
    WaveCanvas.tsx          mouse-reactive wave lines
```

Stack: Vite + React + TypeScript + Tailwind CSS + GSAP (ScrollTrigger) +
Lenis. Nothing else.

## Deploy

`vercel.json` is already configured for Vercel (framework `vite`, build
`npm run build`, output `dist`, SPA rewrite). Import the project or run
`vercel` from this folder. No settings need changing.

© 3LAA / ZEDAN

## Video footage credits

The Focus / Relax / Sleep scenes use real nature footage from
[Pexels](https://www.pexels.com/license/) under the Pexels License
(free to use, including commercially; attribution not required — credited
here anyway). Clips were trimmed, resized to 720p, and stripped of audio;
the sound you hear is still Sonora's live synthesis.

- Focus: [Downpour in Forest](https://www.pexels.com/video/downpour-in-forest-13446069/) by Casey Whalen ·
  [A Forest River on a Rainy Day](https://www.pexels.com/video/a-forest-river-on-a-rainy-day-14213663/) by binary Ego ·
  [Rain Falling on the Trees](https://www.pexels.com/video/rain-falling-on-the-trees-9328701/) by Anis Azinan
- Relax: [Waves Rushing to Seashore](https://www.pexels.com/video/waves-rushing-to-seashore-in-slow-motion-4441009/) by cottonbro studio ·
  [Crashing Waves on the Sand](https://www.pexels.com/video/crashing-waves-on-the-sand-4942181/) by Jarod Barton ·
  [Strong Waves Crashing the Rocky Shore](https://www.pexels.com/video/strong-waves-of-the-sea-crashing-the-rocky-shore-3132080/) by Peter Fowler
- Sleep: [Trees and Night Sky with Moon](https://www.pexels.com/video/trees-and-night-sky-with-moon-11533576/) by Wayne Speedy ·
  [Starry Night Sky Timelapse](https://www.pexels.com/video/starry-night-sky-timelapse-5818973/) by Postcard Pictures ·
  [Close-up View of a Full Moon](https://www.pexels.com/video/close-up-view-of-a-full-moon-3579501/) by Tom Fisk
