import * as React from "react"
import { found, getMode, getWorld, notify, perform, secret, SECRETS, sleep } from "@/game"
import { applyTheme } from "@/components/Themes"
import { blip } from "@/sound"

const HELP = [
  "wave, dance, jump, stretch, think, sleep, sit",
  "time day | time night",
  "weather rain | weather clear",
  "lamp, party, gravity low | normal",
  "size big | tiny | normal, bighead",
  "camera desk | close | left | right | above | behind",
  "tour, shaders fancy | fast | off",
  "theme crimson | amber | emerald | cobalt | violet",
  "secrets, clear, close",
]

/** Runs one line and returns what the console prints back. */
function run(line: string): string[] {
  const w = getWorld()
  if (!w) return ["The room is still loading."]
  const [cmd, arg = ""] = line.toLowerCase().replace(/^\//, "").trim().split(/\s+/)
  const personal = getMode() === "personal"
  switch (cmd) {
    case "help": return HELP
    case "wave": case "dance": case "jump": case "stretch": case "think":
      perform(cmd, cmd === "dance" ? 8 : 3)
      return [`Daniel will ${cmd}.`]
    case "sit": case "work": perform("sit"); return ["Back to the desk."]
    case "sleep": sleep(); return ["Goodnight."]
    case "time":
      if (arg !== "day" && arg !== "night") return ["Try: time day"]
      w.day(arg === "day"); return [`It is now ${arg}.`]
    case "weather":
      if (arg !== "rain" && arg !== "clear") return ["Try: weather rain"]
      w.weather(arg === "rain"); return [arg === "rain" ? "Rain, indoors. Sorry." : "Clear skies."]
    case "lamp": return [w.lamp() ? "Lamp on." : "Lamp off."]
    case "party": w.party = !w.party; if (w.party) perform("dance", 10); return [w.party ? "Party on." : "Party over."]
    case "gravity": w.lowGravity = arg !== "normal"; if (w.lowGravity) perform("jump", 6); return [w.lowGravity ? "Gravity is optional now." : "Gravity restored."]
    case "bighead": w.setScale(1.8); return ["Ego mode."]
    case "size":
      if (arg === "big") w.setScale(1, 1.18)
      else if (arg === "tiny") w.setScale(1, 0.55)
      else w.setScale(1, 1)
      return ["Done."]
    case "camera":
      if (!["desk", "close", "left", "right", "above", "behind"].includes(arg)) return ["Try: camera above"]
      w.view(arg as "desk"); return ["Camera moved."]
    case "tour": w.tour(); return ["One lap of the room."]
    case "shaders":
      if (arg !== "fancy" && arg !== "fast" && arg !== "off") return [`Shaders are ${w.quality}. Try: shaders fancy`]
      w.setQuality(arg); return [`Shaders: ${arg}.`]
    case "theme": {
      const t = applyTheme(arg)
      if (t !== arg) return ["No such theme."]
      try { localStorage.setItem("portfolio-theme", t) } catch { /* optional */ }
      return [`Theme: ${t}. (The picker updates when you switch sides.)`]
    }
    case "secrets": {
      const have = found()
      return [`${have.length} of ${Object.keys(SECRETS).length} found.`, ...have.map((k) => `+ ${SECRETS[k]}`), have.length < 5 ? "Most of them hide on the Personal side." : ""].filter(Boolean)
    }
    /* Not listed in help. */
    case "larp": case "godmode":
      if (!personal) return ["Not at work. Try the other side."]
      w.lowGravity = false; w.party = false
      perform("stretch", 5); w.burst("#ffd166", undefined, 90); secret("larp")
      return ["Class unlocked: God Of Larp."]
    case "cat":
      if (!personal) return ["No pets in the office."]
      w.cat(true); secret("cat"); blip("meow"); return ["Mrrp."]
    case "judas": if (!personal) return ["Unknown command. Try: help"]; w.moon(true); window.setTimeout(() => w.moon(false), 9000); secret("moon"); return ["Thirty pieces."]
    case "rm": notify("Nice try", "Permission denied.", "personal"); perform("dizzy", 2); return ["rm: permission denied"]
    case "hello": case "hi": perform("wave", 2.5); return ["Hello."]
    default: return [`Unknown command: ${cmd || "?"}. Try: help`]
  }
}

export function Console({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [log, setLog] = React.useState<string[]>(["Cheat console. Type help."])
  const [value, setValue] = React.useState("")
  const past = React.useRef<string[]>([])
  const at = React.useRef(0)
  const input = React.useRef<HTMLInputElement>(null)
  const out = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => { if (open) input.current?.focus({ preventScroll: true }) }, [open])
  React.useEffect(() => { out.current?.scrollTo(0, out.current.scrollHeight) }, [log, open])
  if (!open) return null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const line = value.trim()
    if (!line) return
    setValue("")
    past.current.push(line)
    at.current = past.current.length
    if (/^\/?(clear)$/i.test(line)) return setLog([])
    if (/^\/?(close|exit)$/i.test(line)) return onClose()
    blip("select")
    setLog((l) => [...l.slice(-60), `> ${line}`, ...run(line)])
  }
  const history = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return onClose()
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
    e.preventDefault()
    at.current = Math.max(0, Math.min(past.current.length, at.current + (e.key === "ArrowUp" ? -1 : 1)))
    setValue(past.current[at.current] ?? "")
  }

  return (
    <dialog open className="console" aria-label="Cheat console">
      <div ref={out} aria-live="polite">{log.map((l, i) => <p key={i} data-you={l.startsWith(">")}>{l}</p>)}</div>
      <form onSubmit={submit}>
        <label htmlFor="cheat">&gt;</label>
        <input ref={input} id="cheat" aria-label="Command" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={history} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="help" />
        <button type="button" onClick={onClose} aria-label="Close console">×</button>
      </form>
    </dialog>
  )
}
