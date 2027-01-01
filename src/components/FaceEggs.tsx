import * as React from "react"
import { face, faceName, FACES } from "@/content"
import { blip } from "@/sound"

/*  My drawings are hidden: each "Show a drawing" on the wheel turns up one more. */

const KEY = "portfolio-faces"
const read = () => {
  try {
    return Math.max(0, Number(localStorage.getItem(KEY)) || 0)
  } catch {
    return 0
  }
}

export function FaceEggs({ trigger }: { trigger: React.RefObject<(() => void) | null> }) {
  const [found, setFound] = React.useState(read)
  const [shown, setShown] = React.useState<number | null>(null)

  React.useEffect(() => {
    if (shown === null) return
    const on = (e: KeyboardEvent) => e.key === "Escape" && setShown(null)
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [shown])

  const poke = () => {
    // New faces first; after all twenty, go round again.
    setShown(found < FACES.length ? found : ((shown ?? -1) + 1) % FACES.length)
    const next = Math.min(FACES.length, found + 1)
    setFound(next)
    blip("select")
    try {
      localStorage.setItem(KEY, String(next))
    } catch {
      /* optional */
    }
  }

  // The wheel's "Show a drawing" calls this.
  React.useImperativeHandle(trigger, () => poke)

  return (
    <>
      {shown !== null && (
        <figure className="found" key={shown}>
          <img src={face(FACES[shown])} alt={`Drawing of me: ${faceName(FACES[shown])}`} width={420} height={560} />
          <figcaption role="status">
            <b>{faceName(FACES[shown])}</b>
            <span>{found} of {FACES.length} found</span>
          </figcaption>
          <button type="button" onClick={() => setShown(null)} aria-label="Put the drawing away">×</button>
        </figure>
      )}
    </>
  )
}
