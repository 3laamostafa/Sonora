import type { PresetId, SoundId } from './audio/engine'
import type { SoundMeta } from './components/SoundCard'

export const SOUNDS: SoundMeta[] = [
  { id: 'rain', name: 'Rain', line: 'Steady rain on glass, close enough to think beside.', image: '/assets/rain.jpg', states: ['focus', 'relax', 'sleep'] },
  { id: 'ocean', name: 'Ocean', line: 'Slow swells that arrive, breathe, and leave again.', image: '/assets/ocean.jpg', states: ['relax', 'sleep'] },
  { id: 'fireplace', name: 'Fireplace', line: 'A low fire bed with soft, irregular crackle.', image: '/assets/fireplace.jpg', states: ['focus', 'relax'] },
  { id: 'wind', name: 'Wind', line: 'Air moving over open ground, never in a hurry.', image: '/assets/wind.jpg', states: ['focus', 'relax'] },
  { id: 'forest', name: 'Forest', line: 'Leaves, distance, and a bird now and then.', image: '/assets/forest.jpg', states: ['focus', 'relax'] },
  { id: 'night', name: 'Night', line: 'Deep quiet with crickets far away. For when silence is too much.', image: '/assets/night.jpg', states: ['sleep', 'relax'] },
]

export const EXTRA_SOUNDS: Array<{ id: SoundId; name: string }> = [
  { id: 'thunder', name: 'Thunder' },
  { id: 'gulls', name: 'Gulls' },
  { id: 'birds', name: 'Birds' },
  { id: 'stream', name: 'Stream' },
  { id: 'crickets', name: 'Crickets' },
  { id: 'owl', name: 'Owl' },
  { id: 'waterfall', name: 'Waterfall' },
]
export const ALL_SOUNDS: Array<{ id: SoundId; name: string }> = [
  ...SOUNDS.map((s) => ({ id: s.id, name: s.name })),
  ...EXTRA_SOUNDS,
]

export interface MixMeta {
  id: string
  name: string
  ingredients: string
  image: string
  mix: Partial<Record<SoundId, number>>
}
export const MIXES: MixMeta[] = [
  { id: 'storm-window', name: 'Storm Window', ingredients: 'Rain + Thunder + Wind', image: '/assets/mix-storm.jpg', mix: { rain: 0.6, thunder: 0.5, wind: 0.3 } },
  { id: 'open-shore', name: 'Open Shore', ingredients: 'Ocean + Wind + Gulls', image: '/assets/mix-shore.jpg', mix: { ocean: 0.6, wind: 0.28, gulls: 0.4 } },
  { id: 'forest-stream', name: 'Forest Stream', ingredients: 'Forest + Birds + Stream', image: '/assets/mix-forest-stream.jpg', mix: { forest: 0.45, birds: 0.4, stream: 0.5 } },
  { id: 'fireside-rain', name: 'Fireside Rain', ingredients: 'Fireplace + Rain', image: '/assets/mix-fireside-rain.jpg', mix: { fireplace: 0.55, rain: 0.45 } },
  { id: 'night-meadow', name: 'Night Meadow', ingredients: 'Night + Crickets + Owl', image: '/assets/mix-night-meadow.jpg', mix: { night: 0.55, crickets: 0.45, owl: 0.4 } },
  { id: 'hidden-falls', name: 'Hidden Falls', ingredients: 'Waterfall + Forest + Wind', image: '/assets/mix-waterfall.jpg', mix: { waterfall: 0.55, forest: 0.3, wind: 0.18 } },
]

export const PRESET_LABELS: Record<PresetId, { name: string; line: string }> = {
  focus: { name: 'Focus', line: 'Rain forward, forest behind it. Find your flow.' },
  relax: { name: 'Relax', line: 'Ocean and firelight. Let the noise fade away.' },
  sleep: { name: 'Sleep', line: 'Night air and a distant shore. Make room for clarity, then rest.' },
}


/** Real nature footage per state — three angles each, crossfaded in the
 *  fullscreen scene. Stored as small parts and reassembled in the browser
 *  (the deploy channel caps single-file size). Sources credited in README (Pexels License). */
export interface StateClip { base: string; parts: number }
export const STATE_VIDEOS: Record<PresetId, StateClip[]> = {
  focus: [{ base: 'focus-1', parts: 13 }, { base: 'focus-2', parts: 15 }, { base: 'focus-3', parts: 15 }],
  relax: [{ base: 'relax-1', parts: 15 }, { base: 'relax-2', parts: 11 }, { base: 'relax-3', parts: 15 }],
  sleep: [{ base: 'sleep-1', parts: 7 }, { base: 'sleep-2', parts: 5 }, { base: 'sleep-3', parts: 2 }],
}
