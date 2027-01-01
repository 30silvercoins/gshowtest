import * as React from "react"
import { getWorld } from "@/game"
import { PixelArt } from "@/components/PixelArt"
import { blip } from "@/sound"
import type { Quality, View } from "@/voxel/world"

const VIEWS: [View, string][] = [["desk", "Desk"], ["close", "Close-up"], ["left", "Left"], ["right", "Right"], ["above", "Above"], ["behind", "Behind"]]

export function CameraControls() {
  const [open, setOpen] = React.useState(false)
  const [quality, setQuality] = React.useState<Quality>("fancy")
  React.useEffect(() => { if (open) setQuality(getWorld()?.quality ?? "fancy") }, [open])
  const root = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { const t = e.target as Element; if (!root.current?.contains(t) && t.tagName !== "CANVAS") setOpen(false) }
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("pointerdown", away)
    window.addEventListener("keydown", esc)
    return () => { window.removeEventListener("pointerdown", away); window.removeEventListener("keydown", esc) }
  }, [open])

  return (
    <div className="camera" ref={root}>
      <button type="button" aria-expanded={open} aria-label="Camera" title="Camera" onClick={() => { setOpen(!open); blip("select") }}>
        <PixelArt name="camera" size={18} />
      </button>
      {open && (
        <div className="camera-pop" role="group" aria-label="Camera position">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => { getWorld()?.view(id); blip("select") }}>{label}</button>
          ))}
          <button type="button" onClick={() => { getWorld()?.tour(); blip("select") }}>360° tour</button>
          <div>
            <button type="button" aria-label="Zoom in" onClick={() => getWorld()?.zoom(0.85)}>+</button>
            <button type="button" aria-label="Zoom out" onClick={() => getWorld()?.zoom(1.18)}>−</button>
          </div>
          <button type="button" onClick={() => { const w = getWorld(); if (w) setQuality(w.setQuality(w.quality === "fancy" ? "fast" : "fancy")); blip("select") }}>Shaders: {quality === "fancy" ? "Fancy" : quality === "fast" ? "Fast" : "Off"}</button>
          <p>Drag to circle the room. Right-drag or two fingers to slide. Scroll or pinch to zoom.</p>
        </div>
      )}
    </div>
  )
}
