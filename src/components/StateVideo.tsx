import { useEffect, useRef, useState } from 'react'
import type { StateClip } from '../data'

/**
 * Clips ship as small parts (the deploy channel caps single-file size) and
 * are reassembled into a Blob URL here, cached per clip.
 */
const cache = new Map<string, Promise<string>>()

function loadClip(clip: StateClip): Promise<string> {
  let pending = cache.get(clip.base)
  if (!pending) {
    pending = Promise.all(
      Array.from({ length: clip.parts }, (_, i) =>
        fetch(`/assets/video/${clip.base}.mp4.part${String(i).padStart(2, '0')}`).then((r) => {
          if (!r.ok) throw new Error(`clip part ${r.status}`)
          return r.arrayBuffer()
        }),
      ),
    ).then((chunks) => URL.createObjectURL(new Blob(chunks, { type: 'video/mp4' })))
    cache.set(clip.base, pending)
  }
  return pending
}

function useClipSrc(clip: StateClip, enabled: boolean): string | undefined {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    if (!enabled) return
    let alive = true
    loadClip(clip)
      .then((url) => alive && setSrc(url))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [clip, enabled])
  return src
}

/** Card preview: muted looping clip, lazy — loads and plays only on screen. */
export function StateCardVideo({ clip, poster }: { clip: StateClip; poster: string }) {
  const ref = useRef<HTMLVideoElement | null>(null)
  const [visible, setVisible] = useState(false)
  const src = useClipSrc(clip, visible)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting)
        if (entry.isIntersecting) void el.play().catch(() => {})
        else el.pause()
      },
      { threshold: 0.25 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (src && visible) void ref.current?.play().catch(() => {})
  }, [src, visible])

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden="true"
      className="h-full w-full object-cover"
    />
  )
}

function SceneClip({ clip, poster, active }: { clip: StateClip; poster?: string; active: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null)
  const src = useClipSrc(clip, true)

  useEffect(() => {
    const el = ref.current
    if (!el || !src) return
    if (active) {
      el.currentTime = 0
      void el.play().catch(() => {})
    } else {
      // Keep rolling through the crossfade, then rest.
      const t = window.setTimeout(() => el.pause(), 1400)
      return () => window.clearTimeout(t)
    }
  }, [active, src])

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      aria-hidden="true"
      className="absolute inset-0 h-full w-full object-cover transition-opacity duration-[1400ms] ease-in-out"
      style={{ opacity: active ? 1 : 0 }}
    />
  )
}

/**
 * Fullscreen scene: a slow multi-angle montage. Clips crossfade into each
 * other; no controls, ever — leaving is the parent's Esc / button.
 */
export function StateSceneVideo({ clips, poster }: { clips: StateClip[]; poster: string }) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setIndex((i) => (i + 1) % clips.length), 8000)
    return () => window.clearInterval(t)
  }, [clips.length])

  return (
    <>
      {clips.map((clip, i) => (
        <SceneClip key={clip.base} clip={clip} poster={i === 0 ? poster : undefined} active={i === index} />
      ))}
    </>
  )
}
