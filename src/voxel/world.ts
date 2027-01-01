/* The engine: draws the current room, moves Daniel, and follows the camera. */
import * as THREE from "three"
import { Character, STAND_Y, type Pose } from "./character"
import { box, glow, group } from "./kit"
import { Pipeline, type Quality } from "./pipeline"
import { buildPersonal, buildPro, type Room, type Thing } from "./rooms"

export type Mode = "pro" | "personal"
export type Act = "type" | "wave" | "dance" | "jump" | "stretch" | "think" | "drink" | "read" | "sleep" | "desk-nap" | "stand" | "sit" | "look" | "dizzy" | "present" | "write" | "water" | "admire" | "browse" | "gaze" | "cover" | "point" | "stare" | "kneel"
export type View = "desk" | "close" | "left" | "right" | "above" | "behind"
export type { Quality }
export interface Rect { left: number; top: number; width: number; height: number }

const VW = 1440
const VH = 1080
/** How the old video was placed on screen; the 3D view keeps the same framing. */
const FRAMING: Record<Mode, { wide: [number, number]; tall: [number, number] }> = {
  pro: { wide: [0.5, 0.3], tall: [0.5, 0.5] },
  personal: { wide: [0.45, 0.25], tall: [0.36, 0.5] },
}
const VIEWS: Record<View, [yaw: number, pitch: number, zoom: number]> = {
  desk: [0, 0, 1], close: [0, -0.02, 0.66], left: [-0.95, 0.12, 1.05], right: [0.95, 0.12, 1.05], above: [0, 1.2, 1.55], behind: [Math.PI, 0.66, 1.2],
}
const TURN = Math.PI * 2
const chosenQuality = (): Quality | null => {
  try {
    const q = localStorage.getItem("portfolio-shaders")
    return q === "fancy" || q === "fast" || q === "off" ? q : null
  } catch {
    return null
  }
}

/** Where the skin is bare, so light can soak into it. */
function skinMask(image: CanvasImageSource) {
  const c = document.createElement("canvas")
  c.width = c.height = 64
  const g = c.getContext("2d", { willReadFrequently: true })!
  g.drawImage(image, 0, 0)
  const data = g.getImageData(0, 0, 64, 64)
  for (let i = 0; i < data.data.length; i += 4) {
    const [r, gr, b] = [data.data[i], data.data[i + 1], data.data[i + 2]]
    const v = r > 120 && gr > 70 && r - b > 40 ? 255 : 0
    data.data.set([v, v, v, 255], i)
  }
  g.putImageData(data, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.magFilter = t.minFilter = THREE.NearestFilter
  return t
}

/** Visible itself and all the way up: a hidden wall takes its pictures with it. */
const shown = (o: THREE.Object3D | null) => {
  for (; o; o = o.parent) if (!o.visible) return false
  return true
}

/** Sized to sit like the figure in the footage; a touch taller once on his feet. */
const UP = 0.93

const stand: Pose = { y: STAND_Y, lean: 0, head: [0, 0, 0], armL: [0, -0.06], armR: [0, 0.06], legL: 0, legR: 0, twist: 0 }

interface Step {
  walk?: THREE.Vector3
  look?: string
  face?: number
  act?: Act
  secs?: number
  then?: () => void
}

interface Stage {
  room: Room
  him: Character
  act: Act
  queue: Step[]
  age: number
  seated: boolean
  idleAct: Act
  mug?: THREE.Object3D
  mugHome?: { parent: THREE.Object3D; pos: THREE.Vector3 }
  book: THREE.Group
  zed: THREE.Sprite[]
}

function makeBook() {
  const g = new THREE.Group()
  box(g, "wine", 0.2, 0.26, 0.02, -0.1, 0, 0).rotation.y = 0.35
  box(g, "wine", 0.2, 0.26, 0.02, 0.1, 0, 0).rotation.y = -0.35
  box(g, "paper", 0.17, 0.23, 0.012, -0.095, 0, -0.018).rotation.y = 0.35
  box(g, "paper", 0.17, 0.23, 0.012, 0.095, 0, -0.018).rotation.y = -0.35
  g.visible = false
  return g
}

function zSprite() {
  const c = document.createElement("canvas")
  c.width = c.height = 16
  const g = c.getContext("2d")!
  g.fillStyle = "#e9e1d3"
  for (const [x, y, w, h] of [[3, 3, 10, 2], [9, 5, 2, 2], [7, 7, 2, 2], [5, 9, 2, 2], [3, 11, 10, 2]]) g.fillRect(x, y, w, h)
  const t = new THREE.CanvasTexture(c)
  t.magFilter = THREE.NearestFilter
  t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }))
  s.visible = false
  return s
}

export class World {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera()
  private stages = new Map<Mode, Stage>()
  private skins: Record<string, THREE.Texture> = {}
  private masks: Record<string, THREE.Texture> = {}
  private pipeline: Pipeline
  private slowFor = 0
  private picked = chosenQuality()
  private ray = new THREE.Raycaster()
  private mode: Mode = "pro"
  private size = { w: 1, h: 1 }
  private cam = { yaw: 0, pitch: 0, zoom: 1, pan: new THREE.Vector3() }
  private want = { yaw: 0, pitch: 0, zoom: 1, pan: new THREE.Vector3() }
  private touring = 0
  private auto = false
  private hold = 0
  private framed?: Step
  private cine: { eye: THREE.Vector3; look: THREE.Vector3; half: number } | null = null
  private film = { eye: new THREE.Vector3(), look: new THREE.Vector3(), half: 0.4, k: 0 }
  private clock = new THREE.Clock()
  private time = 0
  private frame = 0
  private listeners = new Set<() => void>()
  private particles: { m: THREE.Mesh; v: THREE.Vector3; life: number; fall: number }[] = []
  private rain: THREE.LineSegments | null = null
  private lamps: Record<Mode, boolean> = { pro: true, personal: true }
  private tvOn = false

  playing = true
  private bodySize = 1
  party = false
  lowGravity = false
  isDay = false
  onArrive: (id: string, act: Act) => void = () => {}
  onSlow: () => void = () => {}

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.25
    this.scene.background = new THREE.Color("#070506")
    this.pipeline = new Pipeline(this.renderer, this.scene, this.camera)
    // Phones start on the lighter setting.
    this.pipeline.setQuality(this.picked ?? (matchMedia("(pointer: coarse)").matches ? "fast" : "fancy"))
  }

  async load() {
    const loader = new THREE.TextureLoader()
    const skin = async (name: string) => {
      const t = await loader.loadAsync(`/skins/daniel-${name}.png`)
      t.magFilter = t.minFilter = THREE.NearestFilter
      t.colorSpace = THREE.SRGBColorSpace
      this.skins[name] = t
      this.masks[name] = skinMask(t.image as CanvasImageSource)
    }
    await Promise.all([skin("work"), skin("home")])
    // Posters and signs are painted with the site's own fonts.
    await Promise.all([
      document.fonts.load("64px 'Jersey 10'"),
      document.fonts.load("700 46px 'Heading Fraktur'"),
    ]).catch(() => {})
  }

  private stage(mode: Mode): Stage {
    let s = this.stages.get(mode)
    if (s) return s
    const room = mode === "pro" ? buildPro() : buildPersonal()
    const who = mode === "pro" ? "work" : "home"
    const him = new Character(this.skins[who], room.seat.pose, { mask: this.masks[who], rim: room.rim })
    him.root.position.copy(room.seat.pos)
    him.root.rotation.y = room.seat.ry
    him.root.rotation.order = "YXZ"
    him.root.scale.setScalar(room.seat.size * this.bodySize)
    room.root.add(him.root)
    const book = makeBook()
    book.position.set(0, 0.42, 0.42)
    book.rotation.x = -0.5
    him.root.add(book)
    const zed = [0, 1, 2].map(() => {
      const z = zSprite()
      room.root.add(z)
      return z
    })
    room.things.push({ id: "daniel", name: "Daniel", parts: [him.root] })
    s = { room, him, act: "type", idleAct: "type", queue: [], age: 0, seated: true, book, zed }
    if (mode === "pro") {
      s.mug = room.things.find((t) => t.id === "mug")!.parts[0]
      s.mugHome = { parent: s.mug.parent!, pos: s.mug.position.clone() }
    }
    this.scene.add(room.root)
    this.stages.set(mode, s)
    room.set.day(this.isDay)
    room.set.lamp(this.lamps[mode])
    room.set.screen(this.tvOn)
    return s
  }

  setMode(mode: Mode) {
    this.mode = mode
    this.stage(mode)
    for (const [m, s] of this.stages) s.room.root.visible = m === mode
    const s = this.stages.get(mode)!
    this.pipeline.hidden = [...s.room.seeThrough, ...s.zed]
    this.applyQuality()
    this.view("desk", true)
    this.resize(this.size.w, this.size.h)
  }

  get quality() {
    return this.pipeline.quality
  }
  /** Fancy: everything. Fast: no ambient occlusion, fog or reflections. Off: plain blocks. */
  setQuality(q: Quality, remember = true) {
    this.pipeline.setQuality(q)
    if (remember) {
      this.picked = q
      try {
        localStorage.setItem("portfolio-shaders", q)
      } catch {
        /* optional */
      }
    }
    this.applyQuality()
    this.resize(this.size.w, this.size.h)
    return q
  }
  private applyQuality() {
    for (const s of this.stages.values()) for (const o of s.room.seeThrough) if (o.type === "Mesh" && "getRenderTarget" in o) o.visible = this.quality === "fancy"
  }

  resize(w: number, h: number) {
    this.size = { w, h }
    const ratio = Math.min(window.devicePixelRatio || 1, { fancy: 1.35, fast: 1.25, off: 1 }[this.quality])
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.pipeline.setSize(w, h, ratio)
    this.project()
  }

  /*
   * The camera. At rest it frames the room exactly like the old footage. Turn it and it
   * becomes a free camera circling the room, easing over to look straight at the desk.
   */
  private project() {
    const s = this.stages.get(this.mode)
    if (!s) return
    const { lens, pivot, cuts, ceiling, height } = s.room
    const { w, h } = this.size
    const tall = w / h < 1
    const [ax, ay] = FRAMING[this.mode][tall ? "tall" : "wide"]
    const k = Math.max(w / VW, h / VH)
    const f = lens.f * k
    let x = (w - VW * k) * ax + lens.cx * k
    let y = (h - VH * k) * ay + lens.cy * k - (tall && this.mode === "pro" ? h * 0.14 : 0)

    const { yaw, pitch, zoom, pan } = this.cam
    const home = new THREE.Vector3(0, lens.eye, 0).sub(pivot)
    const radius = home.length()
    const level = Math.asin(home.y / radius)
    const elevation = THREE.MathUtils.clamp(level + pitch, -0.04, 1.45)
    const turned = Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw)))
    const free = THREE.MathUtils.smoothstep(turned + Math.abs(pitch) + Math.abs(zoom - 1) * 0.8 + pan.length(), 0, 0.7)
    x += ((tall ? 0.5 : 0.46) * w - x) * free
    y += ((tall ? 0.38 : 0.5) * h - y) * free

    const out = new THREE.Vector3(Math.cos(elevation) * Math.sin(yaw), Math.sin(elevation), Math.cos(elevation) * Math.cos(yaw))
    // Never leave the room: pull the camera in along its line of sight at the four walls, floor and ceiling.
    const walls = cuts.slice(0, 4)
    const gap = (p: THREE.Vector3, c: (typeof walls)[number]) => (p.x - c.point.x) * c.normal.x + (p.z - c.point.z) * c.normal.z - 0.22
    const anchor = pivot.clone().add(pan)
    anchor.y = THREE.MathUtils.clamp(anchor.y, 0.4, height - 0.4)
    for (const c of walls) {
      const d = gap(anchor, c)
      if (d < 0.1) anchor.addScaledVector(c.normal, 0.1 - d)
    }
    const eye = anchor.clone().addScaledVector(out, radius * zoom)
    let keep = 1
    for (const c of walls) {
      const a = gap(anchor, c), b = gap(eye, c)
      if (b < 0) keep = Math.min(keep, a / (a - b))
    }
    if (eye.y > height - 0.15) keep = Math.min(keep, (height - 0.15 - anchor.y) / (eye.y - anchor.y))
    keep = 1 - (1 - keep) * free // the resting view keeps its framing; the wall behind it hides itself
    this.camera.position.lerpVectors(anchor, eye, keep)
    this.camera.position.y = Math.max(0.95, this.camera.position.y)
    this.camera.quaternion.setFromEuler(new THREE.Euler(-(elevation - level * (1 - free)), yaw, 0, "YXZ"))
    this.camera.updateMatrixWorld(true)

    const near = 0.1
    const lensF = f * Math.max(0.6, keep)
    this.camera.projectionMatrix.makePerspective((-x * near) / lensF, ((w - x) * near) / lensF, (y * near) / lensF, (-(h - y) * near) / lensF, near, 60)
    const film = this.film
    if (film.k > 0.001) {
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(film.eye, film.look, this.camera.up))
      this.camera.position.lerp(film.eye, film.k)
      this.camera.quaternion.slerp(q, film.k)
      this.camera.updateMatrixWorld(true)
      const wide = w > h
      const focal = (0.5 * Math.min(w, h)) / Math.tan(film.half)
      const mx = w * (wide ? 0.44 : 0.5), my = h * (wide ? 0.5 : 0.4)
      const m = new THREE.Matrix4().makePerspective((-mx * near) / focal, ((w - mx) * near) / focal, (my * near) / focal, (-(h - my) * near) / focal, near, 60)
      this.camera.projectionMatrix.elements.forEach((v, i, e) => (e[i] = v + (m.elements[i] - v) * film.k))
    }
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()

    // Every wall stays put now that the camera is always inside.
    for (const c of cuts) c.group.visible = (this.camera.position.x - c.point.x) * c.normal.x + (this.camera.position.z - c.point.z) * c.normal.z > 0.05
    ceiling.visible = true
  }

  /** Pick the angle that shows Daniel and what he is using, with nothing in the way. */
  private direct(s: Stage, act: Act | null, id?: string, spot?: THREE.Vector3, face = 0) {
    const { room } = s
    const target = room.things.find((t) => t.id === id)
    const points: THREE.Vector3[] = []
    if (act === "sleep" && room.bed) {
      const bed = new THREE.Box3().setFromObject(room.things.find((t) => t.id === "bed")!.parts[0])
      points.push(bed.min.clone().setY(0.6), bed.max.clone().setY(0.8), bed.getCenter(new THREE.Vector3()))
    } else if (spot) for (const y of [act === "kneel" ? 0.2 : 0.7, 1.15, act === "kneel" ? 0.8 : 1.65]) points.push(spot.clone().setY(y))
    if (target && act !== "sleep") points.push(new THREE.Box3().setFromObject(target.parts[0]).getCenter(new THREE.Vector3()))
    const bounds = new THREE.Box3().setFromPoints(points)
    const centre = bounds.getCenter(new THREE.Vector3())
    const r = Math.max(0.6, bounds.getSize(new THREE.Vector3()).length() / 2 + 0.2)
    const side = !act ? 0 : ["write", "browse", "gaze", "stare"].includes(act) ? 2.2 : ["water", "admire", "point", "kneel"].includes(act) ? 1.4 : 0.45
    const from = act ? face + side : Math.atan2(room.pivot.x - centre.x, room.pivot.z - centre.z)
    room.root.updateMatrixWorld(true)
    this.ray.camera = this.camera
    let best = -Infinity
    for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, -4.4, 1.6, -1.6]) for (const pitch of [0.2, 0.5, 0.8]) {
      const dir = new THREE.Vector3(Math.sin(from + turn) * Math.cos(pitch), Math.sin(pitch), Math.cos(from + turn) * Math.cos(pitch))
      let far = r / Math.sin(0.36)
      for (const c of room.cuts.slice(0, 4)) {
        const toward = dir.dot(c.normal)
        if (toward < 0) far = Math.min(far, Math.max(0, centre.clone().sub(c.point).dot(c.normal) - 0.15) / -toward)
      }
      far = Math.min(far, (room.height - 0.15 - centre.y) / dir.y)
      const eye = centre.clone().addScaledVector(dir, far)
      const seen = points.filter((p) => {
        this.ray.set(eye, p.clone().sub(eye).normalize())
        const length = eye.distanceTo(p) - 0.3
        return !this.ray.intersectObject(room.root, true).some((h) => {
          if (h.distance > length || !(h.object instanceof THREE.Mesh) || room.seeThrough.includes(h.object)) return false
          for (let o: THREE.Object3D | null = h.object; o; o = o.parent) if (o === s.him.root || target?.parts.includes(o)) return false
          return true
        })
      }).length
      const half = THREE.MathUtils.clamp(Math.asin(Math.min(0.95, r / far)), 0.32, 0.7)
      const score = (seen / points.length) * 10 - Math.abs(turn) * 0.5 - (half - 0.36) * 8 - pitch * 0.4
      if (score > best) {
        best = score
        this.cine = { eye, look: centre, half }
      }
    }
    if (this.film.k < 0.01 && this.cine) Object.assign(this.film, { half: this.cine.half }), this.film.eye.copy(this.cine.eye), this.film.look.copy(this.cine.look)
    this.auto = true
  }
  peek(id: string, secs = 3) {
    const s = this.stages.get(this.mode)!
    this.direct(s, null, id)
    this.hold = secs
  }

  orbit(dx: number, dy: number) {
    this.auto = false
    this.cine = null
    this.touring = 0
    this.want.yaw -= dx
    this.want.pitch = THREE.MathUtils.clamp(this.want.pitch + dy, -0.3, 1.4)
  }
  /** Slide the view sideways and up or down, in screen pixels. */
  pan(dx: number, dy: number) {
    this.auto = false
    this.cine = null
    this.touring = 0
    const reach = (this.camera.position.distanceTo(this.stages.get(this.mode)!.room.pivot) / this.size.h) * 0.8
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion)
    this.want.pan.addScaledVector(right, -dx * reach).addScaledVector(up, dy * reach).clampLength(0, 1.8)
  }
  zoom(by: number) {
    this.auto = false
    this.cine = null
    this.touring = 0
    this.want.zoom = THREE.MathUtils.clamp(this.want.zoom * by, 0.35, 1.9)
  }
  view(v: View, now = false) {
    const [yaw, pitch, zoom] = VIEWS[v]
    this.cine = null
    if (now) this.film.k = 0
    this.touring = 0
    // The short way round, however many laps have been made.
    const base = now ? 0 : Math.round((this.cam.yaw - yaw) / TURN) * TURN
    this.want = { yaw: base + yaw, pitch, zoom, pan: new THREE.Vector3() }
    if (now) this.cam = { ...this.want, pan: new THREE.Vector3() }
  }
  /** One slow lap of the room, then back to the desk. */
  tour() {
    this.view("desk")
    this.want.pitch = 0.32
    this.want.zoom = 1.2
    this.touring = TURN
  }
  get moved() {
    return Math.abs(this.want.yaw) + Math.abs(this.want.pitch) + Math.abs(this.want.zoom - 1) + this.want.pan.length() > 0.02
  }

  /* ---------- where things are on screen ---------- */
  private toScreen(v: THREE.Vector3) {
    const p = v.clone().project(this.camera)
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h, behind: p.z > 1 }
  }
  private rectOf(parts: THREE.Object3D[]): Rect | null {
    const b = new THREE.Box3()
    for (const p of parts) {
      p.updateWorldMatrix(true, true)
      if (shown(p)) p.traverseVisible((o) => {
        if (o instanceof THREE.Mesh) b.expandByObject(o)
      })
    }
    if (b.isEmpty()) return null
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i < 8; i++) {
      const p = this.toScreen(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z))
      if (p.behind) continue
      x0 = Math.min(x0, p.x)
      y0 = Math.min(y0, p.y)
      x1 = Math.max(x1, p.x)
      y1 = Math.max(y1, p.y)
    }
    return x1 > x0 ? { left: x0, top: y0, width: x1 - x0, height: y1 - y0 } : null
  }
  rect(id: string) {
    const t = this.stages.get(this.mode)?.room.things.find((x) => x.id === id)
    return t ? this.rectOf(t.parts) : null
  }
  /** A square around his face, steady however he turns it. */
  headRect(): Rect | null {
    const s = this.stages.get(this.mode)
    if (!s) return null
    const head = s.him.head
    head.updateWorldMatrix(true, false)
    const mid = head.localToWorld(new THREE.Vector3(0, 0.22, 0))
    const edge = mid.clone().add(new THREE.Vector3(0.27 * s.him.root.scale.x * head.scale.x, 0, 0).applyQuaternion(this.camera.quaternion))
    const c = this.toScreen(mid)
    const r = Math.abs(this.toScreen(edge).x - c.x)
    return { left: c.x - r, top: c.y - r, width: r * 2, height: r * 2 }
  }
  /** A point just above his head, for sparkles. */
  headPoint() {
    const s = this.stages.get(this.mode)!
    return s.him.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.25, 0))
  }
  things() {
    return this.stages.get(this.mode)?.room.things ?? []
  }

  /** What is under the pointer: a thing, a spot on the floor, or nothing. */
  pick(x: number, y: number): { thing?: Thing; floor?: THREE.Vector3 } {
    const s = this.stages.get(this.mode)
    if (!s) return {}
    this.ray.setFromCamera(new THREE.Vector2((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2), this.camera)
    const hit = this.ray.intersectObject(s.room.root, true).find((h) => h.object instanceof THREE.Mesh && shown(h.object) && !s.room.seeThrough.includes(h.object))
    if (!hit) return {}
    let o: THREE.Object3D | null = hit.object
    while (o) {
      const thing = s.room.things.find((t) => t.parts.includes(o!))
      if (thing) return { thing }
      o = o.parent
    }
    return hit.point.y < 0.02 ? { floor: hit.point } : {}
  }

  /* ---------- Daniel ---------- */
  private run(steps: Step[]) {
    const s = this.stages.get(this.mode)!
    if (s.him.root.rotation.x !== 0) {
      // Woken up mid-nap: put him back on his feet first.
      s.him.root.rotation.set(0, s.room.seat.ry, 0)
      s.him.root.position.copy(s.room.aisle)
    }
    s.queue = steps
    s.age = 0
  }
  private leaveChair(s: Stage): Step[] {
    return s.seated || s.him.root.rotation.x !== 0 ? [{ act: "stand", secs: 0.5 }, { walk: s.room.aisle }] : []
  }
  private home(s: Stage): Step[] {
    if (s.seated && s.him.root.rotation.x === 0) return []
    return [{ walk: s.room.aisle }, { walk: s.room.seat.pos, face: s.room.seat.ry }]
  }

  /** Do something on the spot (at the desk if he is sitting there). */
  act(a: Act, secs = 3, then?: () => void) {
    const s = this.stages.get(this.mode)!
    if (a === "drink") return this.run([...this.home(s), { act: a, secs, then }])
    if (a === "sit") return this.run([...this.home(s), { act: "type", secs: 0.1, then }])
    if (a === "sleep" && !s.room.bed) return this.run([...this.home(s), { act: "desk-nap", secs: 8, then }])
    if (a === "sleep") return this.run([...this.leaveChair(s), { walk: s.room.things.find((t) => t.id === "bed")!.stand }, { act: "sleep", secs: 10, then }, { walk: s.room.aisle }, ...[{ walk: s.room.seat.pos, face: s.room.seat.ry }]])
    if (a === "dance" || a === "jump") return this.run([...this.leaveChair(s), { act: a, secs, then }])
    this.run([{ act: a, secs, then }])
  }

  /** Walk over to a thing and use it. */
  use(id: string, a: Act, secs = 3, then?: () => void) {
    const s = this.stages.get(this.mode)!
    const t = s.room.things.find((x) => x.id === id)
    if (!t?.stand) return this.act(a, secs, then)
    const spot = a === "write" && s.room.write ? s.room.write : { at: t.stand, face: t.face }
    this.run([...this.leaveChair(s), { walk: spot.at, face: spot.face }, { act: a, secs, look: id, then: () => { then?.(); this.onArrive(id, a) } }])
  }

  walkTo(p: THREE.Vector3) {
    const s = this.stages.get(this.mode)!
    const [x0, x1, z0, z1] = s.room.floor
    const to = new THREE.Vector3(THREE.MathUtils.clamp(p.x, x0, x1), 0, THREE.MathUtils.clamp(p.z, z0, z1))
    this.run([...this.leaveChair(s), { walk: to }, { act: "look", secs: 6 }])
  }

  get busy() {
    return (this.stages.get(this.mode)?.queue.length ?? 0) > 0
  }

  /* ---------- extras ---------- */
  lamp(on = !this.lamps[this.mode]) {
    this.lamps[this.mode] = on
    this.stages.get(this.mode)?.room.set.lamp(on)
    return on
  }
  day(on = !this.isDay) {
    this.isDay = on
    for (const s of this.stages.values()) s.room.set.day(on)
    return on
  }
  moon(red: boolean) {
    this.stages.get(this.mode)?.room.set.moon(red)
  }
  screen(on = !this.tvOn) {
    this.tvOn = on
    this.stages.get(this.mode)?.room.set.screen(on)
    return on
  }
  weather(rain: boolean) {
    if (this.rain) {
      this.scene.remove(this.rain)
      this.rain.geometry.dispose()
      this.rain = null
    }
    if (!rain) return
    const pos = new Float32Array(420 * 6)
    for (let i = 0; i < 420; i++) {
      const { from, right, dir } = this.stages.get(this.mode)!.room.shaft
      const p = from.clone().addScaledVector(right, (Math.random() - 0.5) * 1.6).addScaledVector(dir.clone().setY(0).normalize(), -0.2 - Math.random() * 0.7)
      const x = p.x, y = Math.random() * 3, z = p.z
      pos.set([x, y, z, x, y - 0.12, z], i * 6)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3))
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#8fb4ff", transparent: true, opacity: 0.55 }))
    this.scene.add(this.rain)
  }
  setScale(head: number, body = 1) {
    this.bodySize = body
    for (const s of this.stages.values()) s.him.head.scale.setScalar(head)
  }
  /** Little square particles. */
  burst(color: string, at?: THREE.Vector3, n = 26, fall = 2.4) {
    const s = this.stages.get(this.mode)
    if (!s) return
    const from = at ?? s.him.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.25, 0))
    const material = glow(color)
    const geo = new THREE.BoxGeometry(0.028, 0.028, 0.028)
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, material)
      m.position.copy(from)
      this.scene.add(m)
      this.particles.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 1.1, Math.random() * 1.2 + 0.2, (Math.random() - 0.5) * 0.8), life: 0.8 + Math.random() * 0.7, fall })
    }
  }

  /* ---------- the loop ---------- */
  onFrame(fn: () => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  start() {
    if (this.frame) return
    const tick = () => {
      this.frame = requestAnimationFrame(tick)
      const real = this.clock.getDelta()
      this.watchSpeed(real)
      this.step(Math.min(real, 0.05))
    }
    this.clock.start()
    tick()
  }
  /** If the full effects make it stutter, quietly step down (unless they were asked for). */
  private watchSpeed(dt: number) {
    if (this.picked || this.quality !== "fancy" || document.hidden || dt > 1) return
    this.slowFor = dt > 0.042 ? this.slowFor + dt : Math.max(0, this.slowFor - dt)
    if (this.slowFor < 4) return
    this.setQuality("fast", false)
    this.onSlow()
  }
  dispose() {
    cancelAnimationFrame(this.frame)
    this.pipeline.dispose()
    this.renderer.dispose()
  }

  private pose(s: Stage, a: Act, t: number): Pose {
    const base: Pose = s.seated ? s.room.seat.pose : stand
    const p: Pose = structuredClone(base)
    const sin = Math.sin
    if (a === "stand") return structuredClone(stand)
    if (a === "type" && s.seated) {
      p.armL[0] += sin(t * 11) * 0.05 * (sin(t * 1.3) > -0.4 ? 1 : 0)
      p.armR[0] += sin(t * 13 + 2) * 0.05 * (sin(t * 1.7) > -0.5 ? 1 : 0)
      p.head = [0.12 + sin(t * 0.7) * 0.03, sin(t * 0.35) * 0.07, 0]
    }
    if (a === "look" || (a === "type" && !s.seated)) p.head = [0, sin(t * 1.1) * 0.5, 0]
    if (a === "wave") {
      p.armR = [-0.1, -2.6 + sin(t * 10) * 0.32]
      p.head = [0, 0, 0.08]
    }
    if (a === "dance") {
      const beat = t * 7
      p.y += Math.abs(sin(beat)) * 0.07
      p.armL = [-1.4 + sin(beat) * 1.4, -0.5]
      p.armR = [-1.4 - sin(beat) * 1.4, 0.5]
      p.head = [sin(beat * 2) * 0.12, 0, sin(beat) * 0.18]
      p.twist = sin(beat * 0.5) * 0.4
      p.legL = sin(beat) * 0.35
      p.legR = -sin(beat) * 0.35
    }
    if (a === "jump") {
      p.y += Math.max(0, sin(t * (this.lowGravity ? 2.4 : 6.2))) * (this.lowGravity ? 0.75 : 0.32)
      p.armL = [-2.6, -0.3]
      p.armR = [-2.6, 0.3]
    }
    if (a === "stretch") {
      p.armL = [-2.95, 0.45 + sin(t * 2) * 0.06]
      p.armR = [-2.95, -0.45 - sin(t * 2) * 0.06]
      p.lean = -0.18
      p.head = [-0.3, 0, 0]
    }
    if (a === "think") {
      p.armR = [-1.9, 0.55]
      p.head = [-0.14, 0.28, 0.1]
    }
    if (a === "drink") {
      p.armR = [-2.0 - sin(t * 2.4) * 0.12, 0.42]
      p.head = [-0.2 - Math.max(0, sin(t * 2.4)) * 0.12, 0, 0]
    }
    if (a === "read") {
      p.armL = [-1.15, -0.28]
      p.armR = [-1.15, 0.28]
      p.head = [0.34, sin(t * 1.6) * 0.08, 0]
    }
    const set = (l: [number, number], r: [number, number], head: Pose["head"], lean = 0) => Object.assign(p, { armL: l, armR: r, head, lean })
    if (a === "present") set([-0.9 + sin(t * 3) * 0.3, 0.2], [0.35, -1.75 + sin(t * 1.4) * 0.25], [0.05, sin(t * 0.9) > 0.2 ? -0.9 : 0.15, 0])
    if (a === "kneel") { set([-1.5, -0.1], [-1.5, 0.1], [-0.5, sin(t * 2) * 0.4, 0], 1.15); p.y = 0.34; p.legL = p.legR = 1.5 }
    if (a === "write") set([0, -0.1], [-1.85 + sin(t * 9) * 0.12, sin(t * 2.3) * 0.35], [-0.1, sin(t * 2.3) * -0.15, 0])
    if (a === "water") set([0.1, -0.1], [-1.05 + sin(t * 2) * 0.1, 0], [0.35, 0, 0], 0.15)
    if (a === "admire") set([0.45, -0.1], [0.45, 0.1], [0.25, 0, sin(t) * 0.15], 0.28)
    if (a === "browse") set([0, -0.1], [-2.0 + sin(t * 1.5) * 0.45, sin(t * 2.2) * 0.3], [-0.1, sin(t * 2.2) * -0.3, 0])
    if (a === "gaze") set([0.4, -0.15], [0.4, 0.15], [-0.22, sin(t * 0.6) * 0.35, 0])
    if (a === "cover") set([-2.7, 0.5], [-2.7, -0.5], [0.15, sin(t * 14) * 0.12, 0])
    if (a === "point") set([0, -0.1], [-1.45, sin(t * 2) * 0.08], [0.08, 0, 0])
    if (a === "stare") set([-0.85, -0.5], [-0.75, 0.5], [-0.25, 0, sin(t * 0.8) * 0.2])
    if (a === "dizzy") {
      p.head = [sin(t * 9) * 0.2, sin(t * 7) * 0.9, sin(t * 8) * 0.25]
      p.armL = [0, -0.5]
      p.armR = [0, 0.5]
    }
    if (a === "desk-nap") {
      p.lean = 0.62
      p.head = [0.45, 0.2, 0.45]
      p.armL = [-1.7, -0.3]
      p.armR = [-1.7, 0.3]
    }
    if (a === "sleep") return { ...structuredClone(stand), head: [0.06, sin(t * 0.6) * 0.1, 0] }
    return p
  }

  private step(dt: number) {
    const s = this.stages.get(this.mode)
    if (!s) return
    // Paused footage holds still, but anything you ask him to do still happens.
    const running = this.playing || s.queue.length > 0
    const slow = running ? dt : 0
    this.time += slow
    const t = this.time

    if (this.touring > 0) {
      const turn = Math.min(this.touring, dt * 0.55)
      this.want.yaw += turn
      this.touring -= turn
      if (this.touring <= 0) this.view("desk")
    }
    // Frame whatever he is doing, then return to the desk.
    const doing = s.queue.find((q) => q.act && q.act !== "stand" && !(q.act === "look" && q.secs === 6))
    this.hold = Math.max(0, this.hold - dt)
    if (doing && doing.act !== "type") {
      if (doing !== this.framed) {
        this.framed = doing
        const move = s.queue.find((q) => q.walk && q.face !== undefined)
        this.direct(s, doing.act!, doing.look, move?.walk ?? (s.seated ? s.room.seat.pos : s.him.root.position), move?.face ?? s.him.root.rotation.y)
      }
    } else if (this.auto && !this.hold && !s.queue.length) {
      this.auto = false
      this.cine = null
    }
    const ease = 1 - Math.pow(0.002, dt)
    this.film.k += ((this.cine ? 1 : 0) - this.film.k) * ease
    if (this.cine) {
      this.film.eye.lerp(this.cine.eye, ease)
      this.film.look.lerp(this.cine.look, ease)
      this.film.half += (this.cine.half - this.film.half) * ease
    }
    // Camera eases towards where it was asked to go.
    const k = 1 - Math.pow(0.001, dt)
    this.cam.pan.lerp(this.want.pan, k)
    this.cam.yaw += (this.want.yaw - this.cam.yaw) * k
    this.cam.pitch += (this.want.pitch - this.cam.pitch) * k
    this.cam.zoom += (this.want.zoom - this.cam.zoom) * k
    this.project()

    const him = s.him
    const root = him.root
    const now = s.queue[0]
    let act: Act = "type"
    let done = false
    if (now) {
      s.age += slow
      if (now.walk) {
        s.seated = false
        root.rotation.x = 0
        root.position.y = 0
        const to = now.walk.clone().sub(root.position).setY(0)
        const left = to.length()
        const go = slow * 1.35
        if (left <= go) {
          root.position.set(now.walk.x, 0, now.walk.z)
          if (now.face !== undefined) root.rotation.y = now.face
          if (now.walk === s.room.seat.pos) s.seated = true
          done = true
        } else {
          root.position.addScaledVector(to.normalize(), go)
          root.rotation.y = angle(root.rotation.y, Math.atan2(to.x, to.z), slow * 9)
          const w = Math.sin(t * 9)
          him.blend({ ...stand, armL: [w * 0.7, -0.06], armR: [-w * 0.7, 0.06], legL: -w * 0.7, legR: w * 0.7 }, 1 - Math.pow(0.0001, slow))
        }
      } else {
        act = now.act ?? "look"
        if (act === "stand") s.seated = false
        if (act === "sleep" && s.room.bed) {
          s.seated = false
          root.position.copy(s.room.bed.feet)
          root.rotation.set(-Math.PI / 2, s.room.bed.ry, 0)
        }
        done = s.age >= (now.secs ?? 2)
      }
    }
    // Up on his feet and performing: turn to face whoever is watching.
    if (!s.seated && ["dance", "jump", "wave", "stretch", "read", "dizzy", "drink"].includes(act) && root.rotation.x === 0) {
      const to = this.camera.position.clone().sub(root.position)
      root.rotation.y = angle(root.rotation.y, Math.atan2(to.x, to.z), slow * 8)
    }
    if (!now?.walk) him.blend(this.pose(s, act, t), 1 - Math.pow(0.0002, slow))
    if (done) {
      s.queue.shift()
      s.age = 0
      if (now!.act === "sleep") {
        root.rotation.set(0, s.room.seat.ry, 0)
        root.position.copy(s.room.aisle)
      }
      now!.then?.()
      if (!s.queue.length && !s.seated && now!.act !== "stand" && now!.act !== "look") s.queue = [{ act: "look", secs: 3 }]
      else if (!s.queue.length && !s.seated && now!.act === "look") s.queue = this.home(s)
    }
    s.act = act
    const size = (s.seated ? s.room.seat.size : UP) * this.bodySize
    root.scale.setScalar(root.scale.x + (size - root.scale.x) * (1 - Math.pow(0.002, dt)))

    s.room.marks?.forEach((m, i) => (m.visible = act === "write" ? i <= s.age * 1.5 : act === "present" && i === Math.floor(s.age) % 5))
    const prop = act === "present" || act === "write" ? "stick" : act === "water" ? "can" : ""
    if (!him.hand.getObjectByName("stick")) {
      const stick = group(him.hand); stick.name = "stick"
      box(stick, "paper", 0.03, 0.5, 0.03, 0, -0.22, 0)
      const can = group(him.hand); can.name = "can"
      box(can, "metal", 0.17, 0.15, 0.14, 0, -0.08, 0.04)
      box(can, "metal", 0.04, 0.04, 0.18, 0, -0.06, 0.18)
    }
    for (const n of ["stick", "can"]) him.hand.getObjectByName(n)!.visible = n === prop
    if (act === "water" && running && Math.random() < 0.3) this.burst("#6fb8ff", him.hand.localToWorld(new THREE.Vector3(0, -0.06, 0.28)), 1)
    s.book.visible = act === "read"
    s.book.position.y = s.seated ? 0.9 : 1.0
    if (s.mug && s.mugHome) {
      const holding = act === "drink"
      if (holding && s.mug.parent !== him.hand) him.hand.add(s.mug)
      if (holding) s.mug.position.set(0, -0.03, 0.08)
      else if (s.mug.parent !== s.mugHome.parent) {
        s.mugHome.parent.add(s.mug)
        s.mug.position.copy(s.mugHome.pos)
      }
    }
    const asleep = act === "sleep" || act === "desk-nap"
    const head = him.head.getWorldPosition(new THREE.Vector3())
    s.zed.forEach((z, i) => {
      z.visible = asleep
      const f = (t * 0.45 + i / 3) % 1
      z.position.set(head.x + 0.1 + f * 0.25, head.y + 0.25 + f * 0.55, head.z)
      z.scale.setScalar(0.07 + f * 0.09)
      z.material.opacity = 1 - f
    })

    if (this.party && this.playing && Math.random() < 0.5) {
      const colors = ["#ff4d6d", "#ffd166", "#3df28b", "#4cc9f0", "#c77dff"]
      this.burst(colors[Math.floor(Math.random() * 5)], new THREE.Vector3((Math.random() - 0.5) * 2.4, 2.3, -2.4 - Math.random() * 1.5), 2, 1.6)
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= slow
      p.v.y -= slow * p.fall * (this.lowGravity ? 0.25 : 1)
      p.m.position.addScaledVector(p.v, slow)
      if (p.life <= 0) {
        this.scene.remove(p.m)
        this.particles.splice(i, 1)
      }
    }
    if (this.rain && this.playing) {
      const a = this.rain.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < a.count; i += 2) {
        let y = a.getY(i) - slow * 3.6
        if (y < 0) y += 3
        a.setY(i, y)
        a.setY(i + 1, y - 0.12)
      }
      a.needsUpdate = true
    }
    if (this.playing) s.room.update(t)
    this.pipeline.render(t, s.room.haze, s.room.shaft)
    this.listeners.forEach((fn) => fn())
  }
}

function angle(from: number, to: number, k: number) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + d * Math.min(1, k)
}

