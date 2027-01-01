import * as React from "react"
import { PixelArt } from "@/components/PixelArt"
import type { Verb } from "@/game"
import type { Mode } from "@/voxel/world"

export interface Spin {
  x: number
  y: number
  title: string
  list: Verb[]
}

/** The click-the-room wheel: choices in a ring around whatever was clicked. */
export function Wheel({ spin, mode, onClose }: { spin: Spin; mode: Mode; onClose: () => void }) {
  const root = React.useRef<HTMLDialogElement>(null)
  const n = spin.list.length
  const R = n > 6 ? 124 : n > 2 ? 104 : 86
  // Keep the whole ring on screen.
  const clamp = (v: number, max: number, pad: number) => Math.min(Math.max(v, pad), Math.max(pad, max - pad))
  const x = clamp(spin.x, window.innerWidth, R + 58)
  const y = clamp(spin.y, window.innerHeight, R + 44)

  React.useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    root.current?.querySelector<HTMLButtonElement>(".slot")?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose()
      const step = ["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 0
      if (!step) return
      e.preventDefault()
      const all = [...root.current!.querySelectorAll<HTMLButtonElement>(".slot")]
      all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length].focus()
    }
    const outside = (e: PointerEvent) => {
      const t = e.target as Element
      if (!root.current?.contains(t) && t.tagName !== "CANVAS") onClose()
    }
    window.addEventListener("keydown", key)
    window.addEventListener("pointerdown", outside)
    window.addEventListener("scroll", onClose, { passive: true, once: true })
    return () => {
      window.removeEventListener("keydown", key)
      window.removeEventListener("pointerdown", outside)
      window.removeEventListener("scroll", onClose)
      before?.focus?.({ preventScroll: true })
    }
  }, [spin])

  // An open dialog also tells the main menu to ignore its letter shortcuts.
  return (
    <dialog open ref={root} className="wheel" aria-label={`${spin.title} actions`} style={{ left: x, top: y }}>
      <p className="hub">
        {spin.title === "Daniel" ? <img src={`/portrait-${mode}.jpg`} alt="" width={64} height={76} /> : null}
        <b>{spin.title}</b>
      </p>
      <ul>
        {spin.list.map((v, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2 + (n === 2 ? Math.PI / 2 : 0)
          return (
            <li key={v.label} style={{ "--x": `${Math.cos(a) * R}px`, "--y": `${Math.sin(a) * R}px`, "--i": i } as React.CSSProperties}>
              <button type="button" className="slot" onClick={() => { onClose(); v.run() }}>
                <PixelArt name={v.icon} />
                <span>{v.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </dialog>
  )
}
