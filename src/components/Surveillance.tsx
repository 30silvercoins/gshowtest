import * as React from "react"
import { getWorld } from "@/game"
import type { Mode } from "@/voxel/world"

const TARGETS: Record<Mode, [id: string, label: string][]> = {
  pro: [["daniel", "Subject: Daniel"], ["window", "City feed"], ["lamp", "Light source"], ["board", "Blueprints"], ["bookshelf", "Archive"], ["laptop", "Workstation"], ["plant", "Flora"], ["mug", "Fuel"]],
  personal: [["bookshelf", "Lore archive"], ["window", "Night window"], ["alarm", "Alarm"], ["laptop", "Workstation"]],
}

export function Surveillance({ mode }: { mode: Mode }) {
  const boxes = React.useRef<(HTMLDivElement | null)[]>([])
  React.useEffect(() => {
    let raf = requestAnimationFrame(function tick() {
      TARGETS[mode].forEach(([id], n) => {
        const el = boxes.current[n]
        if (!el) return
        const r = getWorld()?.rect(id)
        // Skip things that are (almost) out of shot, e.g. on narrow phones.
        const out = !r || r.left + r.width < 60 || r.left > window.innerWidth - 60
        el.style.display = out ? "none" : ""
        if (out) return
        Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
        // Keep the tag on screen when the box runs off an edge or under the top bar.
        const tag = el.firstElementChild as HTMLElement
        tag.style.left = `${Math.max(0, -r.left + 18)}px`
        tag.toggleAttribute("data-low", r.top < 100)
      })
      raf = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(raf)
  }, [mode])
  return (
    <div className="watch" aria-hidden="true" key={mode}>
      {TARGETS[mode].map(([id, label], n) => (
        <div key={id} className="track" ref={(el) => void (boxes.current[n] = el)} style={{ "--n": n, display: "none" } as React.CSSProperties}>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}
