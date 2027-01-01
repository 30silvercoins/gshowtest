import * as React from "react"
import { onNote, type Note } from "@/game"
import { blip } from "@/sound"

/** Pop-ups, one at a time, in the corner the room leaves free. */
export function Notices({ hold }: { hold: boolean }) {
  const [queue, set] = React.useState<Note[]>([])
  const [paused, setPaused] = React.useState(false)
  React.useEffect(() => onNote((n) => set((q) => [...q.slice(-3), n])), [])
  const note = hold ? undefined : queue[0]
  const drop = React.useCallback(() => set((q) => q.slice(1)), [])
  React.useEffect(() => {
    if (note) blip("toast")
  }, [note?.id])
  React.useEffect(() => {
    if (!note || paused) return
    const t = window.setTimeout(drop, queue.length > 1 || window.innerWidth <= 720 ? 3200 : 5200)
    return () => clearTimeout(t)
  }, [note?.id, paused, queue.length > 1])

  return (
    <div className="notices" role="status">
      {note && (
        <div className="notice" key={note.id} onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
          <img src={`/portrait-${note.face ?? "pro"}.jpg`} alt="" width={40} height={46} />
          <p>
            <b>{note.title}</b>
            <span>{note.text}</span>
          </p>
          <button type="button" onClick={() => { setPaused(false); drop() }} aria-label="Dismiss">×</button>
        </div>
      )}
    </div>
  )
}
