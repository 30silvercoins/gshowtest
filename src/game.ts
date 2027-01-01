/* The playful layer: the live world, notifications, secrets and what each object can do. */
import type { World, Act, Mode } from "@/voxel/world"
import { blip } from "@/sound"

/* ---------- the world, shared with whoever needs it ---------- */
let world: World | null = null
const waiting = new Set<(w: World | null) => void>()
export const getWorld = () => world
export function setWorld(w: World | null) {
  world = w
  waiting.forEach((fn) => fn(w))
}
export function onWorld(fn: (w: World | null) => void) {
  waiting.add(fn)
  fn(world)
  return () => void waiting.delete(fn)
}

/* ---------- notifications ---------- */
export interface Note {
  id: number
  title: string
  text: string
  face?: "pro" | "personal"
}
let next = 1
const listeners = new Set<(n: Note) => void>()
export function notify(title: string, text: string, face?: Note["face"]) {
  const note = { id: next++, title, text, face }
  listeners.forEach((fn) => fn(note))
}
export function onNote(fn: (n: Note) => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

/* ---------- secrets ---------- */
export const SECRETS: Record<string, string> = {
  drawing: "Found one of my drawings",
  vault: "Knocked four times on my name",
  negative: "Turned the world inside out",
  cat: "Met whoever lives under the bed",
  moon: "Made the moon bleed",
  alarm: "Survived the 3:33 alarm",
  chapter: "Just one more chapter",
  monitor: "Woke the old monitor",
  poke: "Poked him until he snapped",
  dream: "Had the dream",
  larp: "Claimed godhood",
  door: "Read between the posters",
}
const KEY = "portfolio-secrets"
export function found(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v.filter((k) => k in SECRETS) : []
  } catch {
    return []
  }
}
export function secret(id: keyof typeof SECRETS) {
  const have = found()
  if (have.includes(id)) return
  have.push(id)
  try {
    localStorage.setItem(KEY, JSON.stringify(have))
  } catch {
    /* remembering is optional */
  }
  blip("secret")
  notify(`Secret ${have.length} of ${Object.keys(SECRETS).length}`, SECRETS[id], "personal")
}

/* ---------- what the wheel offers for each thing ---------- */
export interface Verb {
  label: string
  icon: string
  run: () => void
}

const counts: Record<string, number> = {}
const count = (k: string) => (counts[k] = (counts[k] ?? 0) + 1)
let pokes: number[] = []
let drawing: (() => void) | null = null
export const setDrawing = (fn: (() => void) | null) => void (drawing = fn)
const open = (href: string) => window.open(href, "_blank", "noopener,noreferrer")

export function perform(a: Act, secs?: number) {
  world?.act(a, secs)
  blip("pop")
}

export function sleep() {
  world?.act("sleep", 10, () => {
    if (world && getMode() === "personal") {
      secret("dream")
      notify("Dream", "Something about a library with no last page.", "personal")
    }
  })
  blip("pop")
}

let mode: Mode = "pro"
export const getMode = () => mode
export const setGameMode = (m: Mode) => void (mode = m)

export function poke() {
  const now = Date.now()
  pokes = [...pokes.filter((t) => now - t < 5000), now]
  if (pokes.length < 5) return false
  pokes = []
  world?.act("dizzy", 2.5)
  world?.burst("#ff5a63")
  if (mode === "personal") secret("poke")
  notify("Daniel", "Okay. Okay! I'm awake.", mode)
  return true
}

export function verbs(id: string, links: { official: string; denial: string }): { title: string; list: Verb[] } | null {
  const w = world
  if (!w) return null
  const v = (label: string, icon: string, run: () => void): Verb => ({ label, icon, run })
  const personal = mode === "personal"
  switch (id) {
    case "daniel":
      return {
        title: "Daniel",
        list: [
          v("Wave", "wave", () => perform("wave", 2.5)),
          v("Dance", "note", () => perform("dance", 6)),
          v("Jump", "up", () => perform("jump", 2.5)),
          v("Stretch", "sun", () => perform("stretch", 3)),
          v("Think", "idea", () => perform("think", 4)),
          v("Sleep", "moon", sleep),
          v("Back to work", "chair", () => perform("sit")),
          ...(personal && drawing ? [v("Show a drawing", "art", () => { drawing?.(); secret("drawing") })] : []),
        ],
      }
    case "laptop":
      return {
        title: "Laptop",
        list: [
          v("Get typing", "code", () => perform("sit")),
          v("Stretch first", "sun", () => perform("stretch", 3)),
          v("Ship it", "up", () => {
            perform("jump", 1.6)
            w.burst("#3df28b")
            notify("Build passed", "0 errors. Suspicious.", mode)
          }),
        ],
      }
    case "lamp":
      return { title: "Desk lamp", list: [v("Switch on or off", "bulb", () => { w.lamp(); blip("select") })] }
    case "mug":
      return { title: "Mug", list: [v("Take a sip", "cup", () => { perform("drink", 4) })] }
    case "plant":
      return {
        title: "Plant",
        list: [
          v("Water it", "drop", () => {
            w.use("plant", "think", 2.5, () => w.burst("#6fb8ff", w.headPoint(), 18))
            if (count("water") === 3) notify("Plant", "It is mostly water now.")
          }),
          v("Admire", "eye", () => w.use("plant", "look", 3)),
        ],
      }
    case "window":
      return {
        title: "Window",
        list: [
          v("Look outside", "eye", () => w.use("window", "think", 4)),
          v(w.isDay ? "Make it night" : "Make it day", "sun", () => { w.day(); blip("select") }),
          ...(personal
            ? [v("Watch the moon", "moon", () => {
                w.use("window", "look", 3)
                if (count("moon") % 3 === 0) {
                  w.day(false)
                  w.moon(true)
                  secret("moon")
                  window.setTimeout(() => w.moon(false), 12000)
                } else notify("Window", "The moon looks back. Look again.")
              })]
            : []),
        ],
      }
    case "bookshelf":
      return {
        title: "Bookshelf",
        list: [
          v("Read a book", "book", () => {
            w.use("bookshelf", "read", 6)
            if (personal && count("read") === 3) secret("chapter")
          }),
          v("Browse the spines", "eye", () => {
            w.use("bookshelf", "think", 3)
            notify("Shelf", personal ? "Manhwa, manga, manhua, webnovels." : "Mostly things I meant to finish.")
          }),
        ],
      }
    case "board":
      return { title: "Whiteboard", list: [v("Work it out", "idea", () => w.use("board", "think", 5, () => w.burst("#ffd166"))), v("Present it", "wave", () => w.use("board", "wave", 4))] }
    case "poster":
      return { title: "Blank poster", list: [v("Stare at it", "eye", () => { w.use("poster", "look", 4); notify("Poster", "Still blank. Very corporate.") })] }
    case "bed":
      return {
        title: "Bed",
        list: [
          v("Sleep", "moon", sleep),
          v("Look under it", "cat", () => {
            w.use("bed", "look", 3, () => {
              w.cat(true)
              blip("meow")
              secret("cat")
            })
          }),
          v("Jump by it", "up", () => w.use("bed", "jump", 2.5)),
        ],
      }
    case "alarm":
      return {
        title: "Alarm clock",
        list: [
          v("Ring it", "bell", () => {
            blip("alarm")
            w.burst("#ff4a50", undefined, 12)
            if (count("alarm") >= 3) {
              counts.alarm = 0
              secret("alarm")
              w.use("alarm", "dizzy", 2)
            } else notify("03:33", "Ring ring. He ignores it.")
          }),
          v("Snooze", "moon", sleep),
        ],
      }
    case "monitor":
      return {
        title: "Monitor",
        list: [
          v("Power", "bulb", () => {
            if (w.screen()) secret("monitor")
            blip("select")
          }),
          v("Stand and look", "eye", () => w.use("monitor", "think", 3)),
        ],
      }
    case "cat":
      return { title: "Cat", list: [v("Pet", "heart", () => { blip("meow"); w.cat(true) }), v("Send home", "moon", () => w.cat(false))] }
    case "exact":
      return { title: "Poster", list: [v("Step through", "eye", () => { secret("door"); open(links.official) })] }
    case "dead":
      return { title: "Poster", list: [v("Step through", "eye", () => { secret("door"); open(links.denial) })] }
  }
  return null
}
