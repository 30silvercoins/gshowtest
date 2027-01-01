import * as React from "react"
import { OLD_SITES } from "@/content"
import { FaceEggs } from "@/components/FaceEggs"
import { Surveillance } from "@/components/Surveillance"
import { Wheel, type Spin } from "@/components/Wheel"
import { World, type Mode } from "@/voxel/world"
import { getWorld, notify, poke, secret, setDrawing, setGameMode, setWorld, verbs } from "@/game"
import { blip } from "@/sound"

export type { Mode }

const DOORS = [
  { id: "dead", href: OLD_SITES.denial, label: "A red poster on the wall" },
  { id: "exact", href: OLD_SITES.official, label: "The God exists in exact time poster" },
]

/** Keeps a DOM element glued to something in the 3D room. */
function place(el: HTMLElement | null, r: { left: number; top: number; width: number; height: number } | null) {
  if (!el) return
  el.style.display = r ? "" : "none"
  if (!r) return
  el.style.left = `${r.left}px`
  el.style.top = `${r.top}px`
  el.style.width = `${r.width}px`
  el.style.height = `${r.height}px`
}

export function Room({ mode, playing, watching, onReady }: { mode: Mode; playing: boolean; watching: boolean; onReady: () => void }) {
  const canvas = React.useRef<HTMLCanvasElement>(null)
  const [world, set] = React.useState<World | null>(null)
  const [broken, setBroken] = React.useState(false)
  const [wheel, setWheel] = React.useState<Spin | null>(null)
  const [hover, setHover] = React.useState<{ name: string; x: number; y: number } | null>(null)
  const doors = React.useRef<Record<string, HTMLAnchorElement | null>>({})
  const tag = React.useRef<HTMLAnchorElement>(null)
  const me = React.useRef<HTMLDivElement>(null)
  const faces = React.useRef<() => void>(null)

  React.useEffect(() => {
    let w: World
    try {
      w = new World(canvas.current!)
    } catch {
      setBroken(true)
      onReady()
      return
    }
    let gone = false
    w.load()
      .catch(() => setBroken(true))
      .then(() => {
        if (gone) return
        w.onSlow = () => notify("Shaders set to Fast", "This device was struggling. Change it under Camera.")
        set(w)
        setWorld(w)
        onReady()
      })
    const size = () => w.resize(document.documentElement.clientWidth, window.innerHeight)
    size()
    window.addEventListener("resize", size)
    return () => {
      gone = true
      window.removeEventListener("resize", size)
      setWorld(null)
      w.dispose()
    }
  }, [])

  React.useEffect(() => {
    setGameMode(mode)
    setWheel(null)
    if (!world) return
    world.setMode(mode)
    world.start() // safe to call again; it only ever runs one loop
  }, [world, mode])

  React.useEffect(() => {
    if (world) world.playing = playing
  }, [world, playing])

  React.useEffect(() => {
    if (!world) return
    return world.onFrame(() => {
      for (const d of DOORS) place(doors.current[d.id], mode === "personal" ? world.rect(d.id) : null)
      const head = world.headRect()
      const pad = 0
      place(tag.current, mode === "personal" && head ? { left: head.left - pad, top: head.top - pad, width: head.width + pad * 2, height: head.height + pad * 2 } : null)
      place(me.current, world.rect("daniel"))
    })
  }, [world, mode])

  React.useEffect(() => {
    setDrawing(mode === "personal" ? () => faces.current?.() : null)
  }, [mode])

  const openWheel = (id: string, x: number, y: number) => {
    const menu = verbs(id, OLD_SITES)
    if (!menu) return
    blip("select")
    setWheel({ x, y, ...menu })
  }

  /* Drag to look around, tap something to use it. */
  const drag = React.useRef<{ x: number; y: number; far: number; pinch: number; slide: boolean; mid?: { x: number; y: number } } | null>(null)
  const fingers = React.useRef(new Map<number, { x: number; y: number }>())
  const gap = () => {
    const [a, b] = [...fingers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const down = (e: React.PointerEvent) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    // Right button, middle button or Shift slides the view instead of turning it.
    drag.current = { x: e.clientX, y: e.clientY, far: 0, pinch: fingers.current.size === 2 ? gap() : 0, slide: e.button > 0 || e.shiftKey }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: React.PointerEvent) => {
    const w = getWorld()
    if (!w) return
    const d = drag.current
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (d && fingers.current.size === 2) {
      const g = gap()
      if (d.pinch) w.zoom(d.pinch / g)
      d.pinch = g
      const [a, b] = [...fingers.current.values()]
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      if (d.mid) w.pan(mid.x - d.mid.x, mid.y - d.mid.y)
      d.mid = mid
      d.far = 99
      return
    }
    if (d) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      d.far += Math.abs(dx) + Math.abs(dy)
      d.x = e.clientX
      d.y = e.clientY
      if (d.far > 6) {
        if (d.slide) w.pan(dx, dy)
        else w.orbit(dx * 0.006, dy * 0.004)
        setHover(null)
      }
      return
    }
    if (e.pointerType !== "mouse") return
    const hit = w.pick(e.clientX, e.clientY)
    const name = hit.cat ? "Cat" : hit.thing?.name
    // The posters keep their quiet, unlabelled doors.
    setHover(name && !["exact", "dead"].includes(hit.thing?.id ?? "") ? { name, x: e.clientX, y: e.clientY } : null)
    e.currentTarget.toggleAttribute("data-point", Boolean(name))
  }
  const up = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId)
    const d = drag.current
    drag.current = null
    const w = getWorld()
    if (!w || !d || d.far > 8 || e.button > 0 || e.type === "pointercancel") return
    if (wheel) return setWheel(null)
    const hit = w.pick(e.clientX, e.clientY)
    if (hit.cat) return openWheel("cat", e.clientX, e.clientY)
    if (hit.thing?.id === "daniel" && poke()) return
    if (hit.thing) return openWheel(hit.thing.id, e.clientX, e.clientY)
    if (hit.floor) w.walkTo(hit.floor)
  }

  /* Ctrl + scroll or a trackpad pinch zooms; on the bedroom side plain scrolling does too. */
  React.useEffect(() => {
    const el = canvas.current!
    const on = (e: WheelEvent) => {
      if (!e.ctrlKey && mode === "pro") return
      e.preventDefault()
      getWorld()?.zoom(Math.exp(e.deltaY * (e.ctrlKey ? 0.006 : 0.0012)))
    }
    el.addEventListener("wheel", on, { passive: false })
    return () => el.removeEventListener("wheel", on)
  }, [mode])

  return (
    <>
      <div className="room">
        <canvas ref={canvas} key="world" aria-label={mode === "pro" ? "Block-built study. Daniel works at his desk." : "Block-built bedroom. Daniel sits with his laptop."} role="img" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} onPointerLeave={() => setHover(null)} />
        {broken && <p className="no-3d">This browser can’t draw the 3D room. The menu still works.</p>}
        <div className="room-tint" />
        <div className="room-shade" />
      </div>
      {hover && !wheel && <span className="hover-tag" style={{ left: hover.x + 16, top: hover.y + 14 }} aria-hidden="true">{hover.name}</span>}
      {watching && <Surveillance mode={mode} />}
      {/* Keyboard route to the wheel: Tab to Daniel, press Enter. */}
      <div ref={me} className="me">
        <button type="button" className="me-button" onClick={(e) => { const r = e.currentTarget.parentElement!.getBoundingClientRect(); openWheel("daniel", r.left + r.width / 2, r.top + r.height / 3) }}>Actions for Daniel</button>
      </div>
      {mode === "personal" && (
        <>
          {/* Quiet doors to my older sites. No tooltip on purpose. */}
          {DOORS.map((d) => (
            <a key={d.id} ref={(el) => void (doors.current[d.id] = el)} className="egg" href={d.href} target="_blank" rel="noreferrer" aria-label={d.label} onClick={() => secret("door")} />
          ))}
          <a ref={tag} className="subject" href={OLD_SITES.official} target="_blank" rel="noreferrer" aria-label="The subject tag">
            <span aria-hidden="true">
              <small>Subject:</small>Daniel
            </span>
          </a>
          <FaceEggs trigger={faces} />
        </>
      )}
      {wheel && <Wheel spin={wheel} mode={mode} onClose={() => setWheel(null)} />}
    </>
  )
}
