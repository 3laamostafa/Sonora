import { useEffect, useRef } from 'react'

/**
 * Flowing teal wave field for the lower/right hero. It undulates
 * continuously and visibly bulges/ripples around the cursor: lines
 * near the pointer are pushed away with a local gaussian falloff,
 * so moving across the hero parts the water around your hand.
 */
export default function WaveCanvas({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let w = 0
    let h = 0
    let raf = 0
    // Cursor in canvas pixels; strength eases in while the pointer is
    // over the hero and relaxes back to calm when it leaves.
    const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, strength: 0, targetStrength: 0 }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = rect.width
      h = rect.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      // Respond across the whole hero: the canvas sits in the lower
      // field, but a cursor anywhere above it still stirs the crest.
      const heroTop = rect.top - window.innerHeight * 0.55
      mouse.tx = x
      mouse.ty = Math.max(-h * 0.35, Math.min(h * 1.15, y))
      mouse.targetStrength = e.clientY > heroTop && e.clientY < rect.bottom + 40 ? 1 : 0
      if (mouse.x < -1000) {
        mouse.x = mouse.tx
        mouse.y = mouse.ty
      }
    }
    const onLeave = () => {
      mouse.targetStrength = 0
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)

    const LINES = 42
    const draw = (time: number) => {
      ctx.clearRect(0, 0, w, h)
      mouse.x += (mouse.tx - mouse.x) * 0.085
      mouse.y += (mouse.ty - mouse.y) * 0.085
      mouse.strength += (mouse.targetStrength - mouse.strength) * 0.055
      const t = time * 0.00062 * speed
      const radius = Math.max(150, w * 0.17)

      for (let i = 0; i < LINES; i++) {
        const p = i / (LINES - 1) // 0 crest … 1 deep field
        const baseY = h * (0.1 + p * 0.86)
        const amp = 13 + p * 46
        const alpha = 0.16 + Math.sin(p * Math.PI) * 0.72
        ctx.beginPath()
        for (let x = 0; x <= w; x += 5) {
          const nx = x / Math.max(1, w)
          const swell =
            Math.sin(nx * 4.2 + t * 2.3 + p * 2.7) * 0.58 +
            Math.sin(nx * 8.6 - t * 1.55 + p * 5.4) * 0.27 +
            Math.sin(nx * 2.0 + t * 1.15) * 0.34
          let y = baseY + swell * amp * Math.sin(p * Math.PI * 0.9 + 0.14)

          if (mouse.strength > 0.01) {
            const dx = x - mouse.x
            const dy = y - mouse.y
            const dist2 = dx * dx + dy * dy
            const falloff = Math.exp(-dist2 / (radius * radius))
            // Push lines away from the cursor (bulge) with a ripple
            // ring travelling outward — clearly visible locally.
            const direction = dy >= 0 ? 1 : -1
            const bulge = direction * falloff * 58 * bulgeScale * mouse.strength
            const ripple =
              Math.sin(Math.sqrt(dist2) * 0.055 - time * 0.006) *
              falloff *
              15 *
              mouse.strength
            y += bulge + ripple
          }

          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = `rgba(46, 205, 190, ${alpha.toFixed(3)})`
        ctx.lineWidth = p > 0.72 ? 2.1 : 1.7
        ctx.stroke()
      }

      // Soft glow that follows the cursor through the field.
      if (mouse.strength > 0.02) {
        const glow = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, radius * 1.15)
        glow.addColorStop(0, `rgba(37, 194, 232, ${(0.16 * mouse.strength).toFixed(3)})`)
        glow.addColorStop(1, 'rgba(37, 194, 232, 0)')
        ctx.fillStyle = glow
        ctx.fillRect(mouse.x - radius * 1.15, mouse.y - radius * 1.15, radius * 2.3, radius * 2.3)
      }
    }

    // Keep the wave alive even under prefers-reduced-motion (see App):
    // slower undulation, gentler bulge — never a frozen frame.
    const speed = reduced ? 0.45 : 1
    const bulgeScale = reduced ? 0.55 : 1
    {
      const loop = (time: number) => {
        draw(time)
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    }

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return <canvas ref={ref} className={className} aria-hidden="true" />
}
