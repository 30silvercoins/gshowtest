import * as React from "react"

const TIPS = ["Laying the floor planks", "Stacking the bookshelf", "Lighting the desk lamp", "Stitching Daniel's skin", "Waking him up"]
const SEEN = "portfolio-loaded"
const quick = () => {
  try {
    return sessionStorage.getItem(SEEN) === "1" || window.matchMedia("(prefers-reduced-motion: reduce)").matches
  } catch {
    return false
  }
}

/** A column of blocks stacks up while the room is being built. */
export function Loading({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const [p, setP] = React.useState(0)
  const [gone, setGone] = React.useState(false)
  const short = React.useMemo(quick, [])

  React.useEffect(() => {
    const start = performance.now()
    const length = short ? 300 : 2200
    const id = window.setInterval(() => {
      // Hold at 90% until the room has really finished.
      setP(Math.min(ready ? 100 : 90, ((performance.now() - start) / length) * 100))
    }, 60)
    return () => clearInterval(id)
  }, [ready, short])

  React.useEffect(() => {
    if (p < 100 || gone) return
    try { sessionStorage.setItem(SEEN, "1") } catch { /* optional */ }
    setGone(true)
    window.setTimeout(onDone, 450)
  }, [p])

  return (
    <div className="loading" data-gone={gone} role="progressbar" aria-label="Loading the room" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <div className="stack" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="cube" style={{ "--i": i } as React.CSSProperties}>
            <i /><i /><i />
          </div>
        ))}
      </div>
      <h2>Daniel</h2>
      <p>{TIPS[Math.min(TIPS.length - 1, Math.floor((p / 100) * TIPS.length))]}…</p>
      <div className="bar" aria-hidden="true">
        {Array.from({ length: 20 }, (_, i) => <i key={i} data-on={i < p / 5} />)}
      </div>
      <small>Click anything in the room. Drag to look around.</small>
    </div>
  )
}
