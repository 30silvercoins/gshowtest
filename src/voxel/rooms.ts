/* The two rooms, block by block, in the same places as the original videos. */
import * as THREE from "three"
import type { Reflector } from "three/examples/jsm/objects/Reflector.js"
import { at, bake, box, canvasTexture, glow, group, mat, onLevel, seeded, slab, Wall, type Lens } from "./kit"
import { gloss, type Haze, type Shaft } from "./pipeline"
import type { Pose } from "./character"

export interface Thing {
  id: string
  name: string
  parts: THREE.Object3D[]
  /** Where Daniel stands to use it, and which way he turns. */
  stand?: THREE.Vector3
  face?: number
}

/** A wall that lifts out of the way when the camera goes behind it. */
export interface Cut {
  group: THREE.Object3D
  point: THREE.Vector3
  normal: THREE.Vector3
}

export interface Room {
  marks?: THREE.Object3D[]
  write?: { at: THREE.Vector3; face: number }
  lens: Lens
  root: THREE.Group
  pivot: THREE.Vector3
  seat: { pos: THREE.Vector3; ry: number; pose: Pose; size: number }
  aisle: THREE.Vector3
  /** Walkable patch of floor: x min, x max, z min, z max. */
  floor: [number, number, number, number]
  things: Thing[]
  bed?: { feet: THREE.Vector3; ry: number }
  cuts: Cut[]
  ceiling: THREE.Object3D
  height: number
  haze: Haze[]
  shaft: Shaft
  /** Mirrors and glass, which the ambient-occlusion pass has to skip. */
  seeThrough: THREE.Object3D[]
  rim: THREE.Color
  set: {
    lamp(on: boolean): void
    day(on: boolean): void
    moon(red: boolean): void
    screen(on: boolean): void
  }
  update(t: number): void
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const turnTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z)
const sitting = (y: number): Pose => ({ y, lean: 0.04, head: [0.12, 0, 0], armL: [-1.02, -0.14], armR: [-1.02, 0.14], legL: -1.5, legR: -1.5, twist: 0 })

/* ---------- walls, floor, windows ---------- */
interface Hole { x0: number; x1: number; y0: number; y1: number }

function panel(g: THREE.Object3D, plaster: string, x0: number, x1: number, h: number, hole?: Hole) {
  const piece = (a: number, b: number, c: number, d: number) => {
    if (b - a < 0.01 || d - c < 0.01) return
    box(g, plaster, b - a, d - c, 0.1, (a + b) / 2, (c + d) / 2, -0.05).castShadow = false
  }
  if (!hole) return piece(x0, x1, 0, h)
  piece(x0, hole.x0, 0, h)
  piece(hole.x1, x1, 0, h)
  piece(hole.x0, hole.x1, 0, hole.y0)
  piece(hole.x0, hole.x1, hole.y1, h)
}

/** Four walls around the corner the camera looks into; the footage only ever showed two. */
function shell(root: THREE.Group, lens: Lens, corner: THREE.Vector3, leftTurn: number, rightTurn: number, lenL: number, lenR: number, height: number) {
  const left = new Wall(lens, root, corner, leftTurn)
  const right = new Wall(lens, root, corner, rightTurn)
  const a = v3(-Math.cos(leftTurn), 0, Math.sin(leftTurn)) // along the left wall, towards us
  const b = v3(Math.cos(rightTurn), 0, -Math.sin(rightTurn)) // along the right wall, towards us
  const p0 = corner.clone().setY(0)
  const p1 = p0.clone().addScaledVector(a, lenL)
  const p3 = p0.clone().addScaledVector(b, lenR)
  const p2 = p1.clone().addScaledVector(b, lenR)
  const middle = p0.clone().add(p2).multiplyScalar(0.5)
  const corners = [p0, p1, p2, p3]

  const cut = (g: THREE.Object3D): Cut => ({ group: g, point: g.position.clone(), normal: v3(0, 0, 1).applyQuaternion(g.quaternion) })
  /** One of the two walls behind the camera. */
  const far = (from: THREE.Vector3, to: THREE.Vector3) => {
    const mid = from.clone().add(to).multiplyScalar(0.5)
    const d = to.clone().sub(from).normalize()
    const n = v3(-d.z, 0, d.x)
    if (n.dot(middle.clone().sub(mid)) < 0) n.negate()
    const g = group(root, mid.x, 0, mid.z, Math.atan2(n.x, n.z))
    const len = from.distanceTo(to)
    panel(g, "plaster~", -len / 2 - 0.1, len / 2 + 0.1, height)
    return g
  }
  const farL = far(p3, p2)
  const farR = far(p1, p2)

  const shape = (flip: number) => new THREE.Shape(corners.map((p) => new THREE.Vector2(p.x, p.z * flip)))
  const scaled = (g: THREE.BufferGeometry, r: number) => {
    const c = Math.cos(r), n = Math.sin(r)
    const uv = g.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) {
      const x = uv.getX(i), y = uv.getY(i)
      uv.setXY(i, (x * c + y * n) / 0.4, (y * c - x * n) / 0.4)
    }
    return g
  }
  const floor = new THREE.Mesh(scaled(new THREE.ShapeGeometry(shape(-1)), rightTurn), mat("floor~"))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  const plinth = new THREE.Mesh(new THREE.ExtrudeGeometry(shape(-1), { depth: 0.16, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: "#1a1210", roughness: 1 }))
  plinth.rotation.x = -Math.PI / 2
  plinth.position.y = -0.165
  const ceiling = new THREE.Mesh(scaled(new THREE.ShapeGeometry(shape(1)), -rightTurn), mat("ceiling~"))
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.y = height
  root.add(floor, plinth, ceiling)
  return { left, right, farL, farR, ceiling, corners: corners.map((p): [number, number] => [p.x, p.z]), cuts: [left.group, right.group, farL, farR].map(cut) }
}

/** A door and a lantern for the walls the videos never showed. */
function backWalls(farL: THREE.Group, farR: THREE.Group) {
  const door = group(farL, 0.4, 0, 0.04)
  box(door, "oakDark", 1.04, 2.06, 0.05, 0, 1.03, 0)
  box(door, "door", 0.9, 1.96, 0.07, 0, 0.98, 0.01)
  for (const x of [-0.2, 0.2]) for (const y of [1.45, 1.72]) box(door, "black", 0.28, 0.2, 0.08, x, y, 0.01)
  box(door, "metal", 0.07, 0.07, 0.1, 0.32, 0.95, 0.05)
  const lantern = group(farR, 0, 1.7, 0.14)
  box(lantern, glow("#ffb347"), 0.14, 0.17, 0.14)
  for (const y of [-0.105, 0.105]) box(lantern, "black", 0.19, 0.04, 0.19, 0, y, 0)
  box(lantern, "black", 0.04, 0.05, 0.2, 0, 0.14, -0.06)
}

const skyTexture = (top: string, bottom: string) => {
  const t = canvasTexture(8, 64, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 64)
    grad.addColorStop(0, top)
    grad.addColorStop(1, bottom)
    g.fillStyle = grad
    g.fillRect(0, 0, 8, 64)
  })
  t.magFilter = THREE.LinearFilter
  return t
}

/** Sky, moon and stars behind a window opening, all as real blocks. */
function outside(wall: THREE.Group, hole: Hole, seed: number) {
  const g = group(wall)
  const w = hole.x1 - hole.x0, h = hole.y1 - hole.y0
  const cx = (hole.x0 + hole.x1) / 2, cy = (hole.y0 + hole.y1) / 2
  const night = skyTexture("#0d1228", "#2a3558")
  const day = skyTexture("#5c9be0", "#cfe6fa")
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(w + 2.4, h + 2), new THREE.MeshBasicMaterial({ map: night }))
  sky.position.set(cx, cy, -1.1)
  g.add(sky)
  const moonMat = glow("#dfe6f8", 2.6)
  const moon = box(g, moonMat, 0.14, 0.14, 0.14, hole.x0 + w * 0.78, hole.y1 - h * 0.17, -0.9)
  moon.castShadow = false
  const stars = group(g)
  const rnd = seeded(seed)
  const star = glow("#cfd8ff", 2)
  for (let i = 0; i < 34; i++) box(stars, star, 0.014, 0.014, 0.014, hole.x0 - 0.5 + rnd() * (w + 1), cy + rnd() * h * 0.75, -1.0)
  bake(stars).children.forEach((m) => (m.castShadow = false))
  const clouds = group(g)
  const white = new THREE.MeshBasicMaterial({ color: "#f4f8ff" })
  for (const [x, y, cw] of [[0.12, 0.7, 0.34], [0.5, 0.82, 0.24], [0.8, 0.45, 0.3]]) {
    box(clouds, white, w * cw, 0.07, 0.05, hole.x0 + w * x, hole.y0 + h * y, -0.95).castShadow = false
    box(clouds, white, w * cw * 0.55, 0.07, 0.05, hole.x0 + w * x, hole.y0 + h * y + 0.07, -0.95).castShadow = false
  }
  clouds.visible = false
  let isDay = false, isRed = false
  const paint = () => {
    ;(sky.material as THREE.MeshBasicMaterial).map = isDay ? day : night
    moonMat.color.set(isRed ? "#ff3b2e" : isDay ? "#fff1a0" : "#dfe6f8").multiplyScalar(2.6)
    stars.visible = !isDay
    clouds.visible = isDay
  }
  return {
    g,
    setDay(on: boolean) { isDay = on; paint() },
    setRed(on: boolean) { isRed = on; paint() },
  }
}

/** Moonlight (or daylight) through a window: soft shadows plus a beam in the fog. */
function daylight(root: THREE.Group, wall: THREE.Group, hole: Hole, beam = 0.16) {
  wall.updateMatrixWorld(true)
  const mid = wall.localToWorld(v3((hole.x0 + hole.x1) / 2, (hole.y0 + hole.y1) / 2, 0))
  const inward = v3(0, 0, 1).applyQuaternion(wall.quaternion)
  const dir = inward.clone().add(v3(0, -0.72, 0)).normalize()
  const right = v3(1, 0, 0).applyQuaternion(wall.quaternion)
  const up = new THREE.Vector3().crossVectors(right, dir).normalize()
  const sun = new THREE.DirectionalLight("#9db2ff", 1.5)
  sun.position.copy(mid).addScaledVector(dir, -4)
  sun.target.position.copy(mid).addScaledVector(dir, 2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 0.5, far: 12 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.025
  root.add(sun, sun.target)
  const shaft: Shaft = { from: mid, dir, right, up, half: new THREE.Vector2(((hole.x1 - hole.x0) / 2) * 0.95, ((hole.y1 - hole.y0) / 2) * 0.8), length: 3.2, color: new THREE.Color("#6f86d8").multiplyScalar(beam) }
  return {
    sun,
    shaft,
    set(day: boolean, red: boolean) {
      sun.color.set(red ? "#ff3a30" : day ? "#fff0d0" : "#9db2ff")
      sun.intensity = day ? 3.4 : red ? 2.6 : 1.5
      shaft.color.set(red ? "#ff2a20" : day ? "#ffe6b0" : "#6f86d8").multiplyScalar(day ? beam * 2 : beam)
    },
  }
}

const pane = (g: THREE.Object3D, hole: Hole) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(hole.x1 - hole.x0, hole.y1 - hole.y0), new THREE.MeshStandardMaterial({ color: "#9fc4ff", roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.07, depthWrite: false }))
  m.position.set((hole.x0 + hole.x1) / 2, (hole.y0 + hole.y1) / 2, -0.03)
  g.add(m)
  return m
}

/** A Minecraft painting: a thin plank frame, bevelled, around a pixel canvas. */
function framed(wall: THREE.Group, x0: number, x1: number, y0: number, y1: number, face: THREE.Material, frame = "oak") {
  const g = group(wall, (x0 + x1) / 2, (y0 + y1) / 2, 0)
  const w = x1 - x0, h = y1 - y0, t = 0.05
  for (const s of [-1, 1]) {
    box(g, frame, w, t, 0.06, 0, (s * (h - t)) / 2, 0.03)
    box(g, frame, t, h - 2 * t, 0.06, (s * (w - t)) / 2, 0, 0.03)
  }
  box(g, "oakDark", w - 2 * t, h - 2 * t, 0.02, 0, 0, 0.01)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * t, h - 2 * t), face)
  m.position.z = 0.024
  m.receiveShadow = true
  g.add(m)
  return g
}

/* ---------- laptop ---------- */
const pixels = (w: number, h: number, bg: string, fg: string, power: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void) => {
  const m = new THREE.MeshBasicMaterial({ map: canvasTexture(w, h, (g, r) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; draw(g, r) }, 5) })
  m.color.setScalar(power)
  return m
}

/** Block laptop standing flat on a desk; `ry` turns its keyboard towards the sitter. */
function blockLaptop(root: THREE.Group, at_: THREE.Vector3, ry: number, keys: string, code: string) {
  const g = group(root, at_.x, at_.y, at_.z, ry)
  box(g, "metal", 0.44, 0.03, 0.3, 0, 0.015, 0)
  const flat = (w: number, d: number, z: number, m: THREE.Material) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m)
    p.rotation.x = -Math.PI / 2
    p.position.set(0, 0.031, z)
    g.add(p)
  }
  flat(0.39, 0.15, -0.035, pixels(27, 10, "#15161c", keys, 1.5, (c) => { for (let y = 1; y < 9; y += 2) for (let x = 1; x < 26; x += 2) c.fillRect(x, y, 1, 1) }))
  flat(0.12, 0.07, 0.095, mat("black"))
  const lid = group(g, 0, 0.035, -0.142)
  lid.rotation.x = -0.24
  box(lid, "metal", 0.44, 0.29, 0.022, 0, 0.145, 0)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), pixels(32, 20, "#0a1020", code, 1.3, (c, r) => { for (let y = 2; y < 18; y += 3) c.fillRect(2 + (y % 2) * 3, y, 6 + Math.floor(r() * 20), 1) }))
  screen.position.set(0, 0.145, 0.012)
  lid.add(screen)
  const mark = glow(code, 2.4)
  for (let i = -1; i <= 1; i++) box(lid, mark, 0.028, 0.028, 0.004, i * 0.028, 0.145 + i * 0.028, -0.013)
  return g
}

/* ---------- block furniture ---------- */
/**
 * Bookshelf blocks: planks top, middle and bottom with two rows of books between.
 * Back against z = 0, front at z = depth.
 */
function blockShelf(parent: THREE.Object3D, x0: number, x1: number, height: number, depth: number, cols: number, rows: number, seed: number) {
  const g = group(parent)
  const rnd = seeded(seed)
  const cw = (x1 - x0) / cols, rh = height / rows
  const u = rh / 16, uw = cw / 16
  const spines = ["wine", "blue", "olive", "tan", "slate", "grey", "curtain"]
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      const x = x0 + c * cw, y = r * rh
      box(g, "oakDark", cw, rh, 0.04, x + cw / 2, y + rh / 2, 0.02)
      for (const [at_, thick] of [[1, 2], [8, 2], [15, 2]]) box(g, "shelfWood", cw, thick * u, depth, x + cw / 2, y + at_ * u, depth / 2)
      for (const sx of [0.5, 15.5]) box(g, "shelfWood", uw, rh, depth + 0.004, x + sx * uw, y + rh / 2, depth / 2)
      for (const base of [2, 9]) {
        let at_ = 1
        while (at_ < 14.6) {
          const w = Math.min(15 - at_, 1.4 + Math.floor(rnd() * 3) * 0.6)
          if (rnd() < 0.08) {
            at_ += 1
            continue
          }
          const h = (rnd() < 0.3 ? 4 : 5) * u
          const colour = spines[Math.floor(rnd() * spines.length)]
          const bx = x + (at_ + w / 2) * uw
          box(g, colour, w * uw * 0.9, h, depth * 0.7, bx, y + base * u + h / 2, depth - depth * 0.35 - uw * 0.7)
          box(g, "paper", w * uw * 0.9, u * 0.55, 0.006, bx, y + base * u + h - u * 1.3, depth - uw * 0.7 + 0.002)
          at_ += w
        }
      }
    }
  return bake(g)
}

function plant(parent: THREE.Object3D, center: THREE.Vector3, sx: number, sy: number, n: number, seed: number) {
  const g = group(parent, center.x, center.y, center.z)
  const rnd = seeded(seed)
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(rnd())
    const s = 0.055 + rnd() * 0.06
    box(g, "leaves", s, s, s, Math.cos(a) * r * sx, (rnd() - 0.5) * 2 * sy * (1 - r * 0.45), Math.sin(a) * r * sx * 0.7)
  }
  return bake(g)
}

/* Rectangular block furniture, legs flush with the corners. */
function table(root: THREE.Object3D, x: number, z: number, ry: number, w: number, d: number, h: number) {
  const g = group(root, x, 0, z, ry)
  box(g, "desk", w, 0.08, d, 0, h - 0.04, 0)
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, "oakDark", 0.08, h - 0.08, 0.08, a * (w / 2 - 0.04), (h - 0.08) / 2, b * (d / 2 - 0.04))
  return g
}
function chairAt(root: THREE.Object3D, pos: THREE.Vector3, ry: number) {
  const g = group(root, pos.x, 0, pos.z, ry)
  box(g, "leather", 0.5, 0.08, 0.46, 0, 0.51, 0)
  box(g, "leather", 0.5, 0.64, 0.08, 0, 0.87, -0.19)
  for (const a of [-0.215, 0.215]) for (const b of [-0.195, 0.195]) box(g, "oakDark", 0.07, 0.47, 0.07, a, 0.235, b)
}
/** Rest objects on a surface: centred on (x, z), lowest point exactly at y. */
function settle(objs: THREE.Object3D[], to: THREE.Vector3) {
  const b = new THREE.Box3()
  objs.forEach((o) => { o.updateWorldMatrix(true, true); b.expandByObject(o) })
  const c = b.getCenter(new THREE.Vector3())
  const d = v3(to.x - c.x, to.y - b.min.y, to.z - c.z)
  objs.forEach((o) => o.position.add(d))
  return d
}

/* ---------- professional: the study at night ---------- */
export function buildPro(): Room {
  const lens: Lens = { f: 1800, cx: 720, cy: 500, eye: 1.4 }
  const root = new THREE.Group()
  const P = (u: number, v: number, z: number) => at(lens, u, v, z)
  const G = (u: number, v: number, y: number) => onLevel(lens, u, v, y)
  const px = (n: number, z: number) => (n * z) / lens.f
  const corner = v3(0.336, 0, -5.5)
  const H = 2.61
  const s = shell(root, lens, corner, 0.749, 0.749 - Math.PI / 2, 3.6, 3.3, H)
  const { left, right } = s
  backWalls(s.farL, s.farR)

  // Window onto the city, on the left wall.
  const hole: Hole = { x0: left.local(-190, 360).x, x1: left.local(452, 400).x, y0: left.local(452, 648).y, y1: left.local(452, 150).y }
  panel(left.group, "plasterPro~", -3.7, 0.1, H, hole)
  panel(right.group, "plasterPro~", -0.1, 3.4, H)
  const out = outside(left.group, hole, 5)
  const city = group(out.g)
  const dark = new THREE.MeshBasicMaterial({ color: "#0b0f1e" })
  const lit = glow("#f6c263", 2)
  const unlit = new THREE.MeshBasicMaterial({ color: "#1b2136" })
  const rnd = seeded(12)
  const W = hole.x1 - hole.x0, Hh = hole.y1 - hole.y0
  ;[[0, 17, 48], [19, 15, 38], [36, 13, 62], [50, 24, 26], [76, 11, 70], [89, 20, 40], [111, 17, 55]].forEach(([x, w, top], i) => {
    const bw = (w / 128) * W, bh = ((112 - top) / 112) * Hh + 0.4
    const bx = hole.x0 + ((x + w / 2) / 128) * W, by = hole.y0 - 0.4
    const bz = i % 2 ? -0.45 : -0.62
    box(city, dark, bw, bh, 0.16, bx, by + bh / 2, bz)
    for (let wy = by + bh - 0.08; wy > hole.y0; wy -= 0.11)
      for (let wx = bx - bw / 2 + 0.05; wx < bx + bw / 2 - 0.03; wx += 0.085) box(city, rnd() < 0.5 ? lit : unlit, 0.038, 0.05, 0.012, wx, wy, bz + 0.085)
  })
  bake(city).children.forEach((m) => (m.castShadow = false))
  const frames = group(left.group)
  const mull = left.local(94, 380).x
  for (const [w, h, x, y] of [
    [W + 0.12, 0.07, hole.x0 + W / 2, hole.y1 + 0.02],
    [W + 0.16, 0.05, hole.x0 + W / 2, hole.y0 - 0.01],
    [0.07, Hh, hole.x0, hole.y0 + Hh / 2],
    [0.07, Hh, hole.x1, hole.y0 + Hh / 2],
    [0.045, Hh, mull, hole.y0 + Hh / 2],
  ]) box(frames, "black", w, h, 0.14, x, y, -0.01)
  const glass = pane(left.group, hole)
  const light = daylight(root, left.group, hole, 0.05)

  // The dark poster beside it.
  const blank = framed(left.group, left.local(556, 330).x, left.local(700, 330).x, left.local(628, 455).y, left.local(628, 208).y, new THREE.MeshStandardMaterial({ roughness: 0.7, map: canvasTexture(16, 24, (g, r) => {
    for (let y = 0; y < 24; y++) for (let x = 0; x < 16; x++) { g.fillStyle = `hsl(230 22% ${4 + r() * 5}%)`; g.fillRect(x, y, 1, 1) }
  }, 4) }))

  // Whiteboard on the right wall.
  const board = canvasTexture(128, 116, (g, r) => {
    g.fillStyle = "#c9c6bc"
    g.fillRect(0, 0, 128, 116)
    g.fillStyle = "#4a4d57"
    for (let row = 0; row < 14; row++) {
      let x = 8 + (row % 3 === 2 ? 8 : 0)
      const end = 36 + r() * 30
      while (x < end) {
        const w = 2 + Math.floor(r() * 8)
        g.fillRect(x, 10 + row * 7, Math.min(w, end - x), 2)
        x += w + 2
      }
    }
    for (const [x, y] of [[94, 10], [104, 44], [84, 72]]) {
      g.fillRect(x, y, 24, 1)
      g.fillRect(x, y + 18, 24, 1)
      g.fillRect(x, y, 1, 19)
      g.fillRect(x + 23, y, 1, 19)
      g.fillRect(x + 6, y + 6, 12, 2)
      g.fillRect(x + 6, y + 11, 9, 2)
    }
    g.fillRect(116, 29, 1, 15)
    g.fillRect(96, 63, 1, 9)
    g.fillRect(96, 63, 16, 1)
  }, 9)
  const whiteboard = framed(right.group, right.local(1080, 400).x, right.local(1470, 400).x, right.local(1270, 590).y, right.local(1270, 210).y, new THREE.MeshStandardMaterial({ map: board, roughness: 0.5 }), "oakDark")

  const wx = (right.local(1080, 400).x + right.local(1470, 400).x) / 2, wy = right.local(1270, 330).y
  const marks = [0, 1, 2, 3, 4].map((i) => {
    const m = box(right.group, glow("#ff5a36", 1.4), 0.3 - (i % 2) * 0.08, 0.02, 0.006, wx - 0.05, wy + 0.16 - i * 0.08, 0.066)
    m.visible = false
    return m
  })
  const onWall = (x: number, z: number) => right.group.localToWorld(v3(x, 0, z)).setY(0)

  // Low shelf under the board: symmetrical, standing on the floor.
  const bx0 = right.local(1080, 400).x, bx1 = right.local(1470, 400).x, mx = (bx0 + bx1) / 2, bw = bx1 - bx0
  for (const y of [0.04, 0.3, 0.56]) box(right.group, "oakDark", bw, 0.05, 0.3, mx, y, 0.15)
  for (const x of [bx0 + 0.025, mx, bx1 - 0.025]) box(right.group, "oakDark", 0.05, 0.56, 0.3, x, 0.28, 0.15)
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(right.group, ["tan", "slate", "blue", "wine"][i], 0.06, 0.2, 0.2, mx + s * (0.12 + i * 0.07), 0.425, 0.14)

  // Bookshelf blocks in the corner, with a trailing plant on top.
  const z = 4.6
  const bookcase = group(root)
  const shelfAt = group(bookcase, 0, 0, -z - 0.32)
  const top = P(760, 246, z).y
  const shelf = blockShelf(shelfAt, P(760, 500, z).x, P(1048, 500, z).x, top, 0.32, 2, 5, 31)
  const potTop = box(bookcase, "pot", px(36, 4.65), px(42, 4.65), px(36, 4.65), P(858, 228, 4.65).x, P(858, 228, 4.65).y, -4.7)
  const vine = plant(bookcase, P(895, 190, 4.55), 0.14, 0.13, 45, 3)
  const trail = plant(bookcase, P(930, 290, 4.5), 0.045, 0.16, 20, 4)

  const th = 0.749 - Math.PI / 2
  const seatPos = v3(P(735, 478, 3.3).x, 0, -3.3)
  const fwd = v3(Math.sin(th), 0, Math.cos(th)), side = v3(Math.cos(th), 0, -Math.sin(th))
  const mid = seatPos.clone().addScaledVector(fwd, 0.72)
  const on = (x: number, z: number) => mid.clone().addScaledVector(side, x).addScaledVector(fwd, z).setY(0.75)
  table(root, mid.x, mid.z, th, 1.7, 0.78, 0.75)
  const mirror = gloss(([[-0.85, -0.39], [0.85, -0.39], [0.85, 0.39], [-0.85, 0.39]] as const).map(([x, z]): [number, number] => [on(x, z).x, on(x, z).z]), 0.752, 0.18)
  root.add(mirror)

  // Desk lamp.
  const lampG = group(root)
  const lz = 3.08
  const rod = (a: THREE.Vector3, b: THREE.Vector3, t = 0.035) => {
    const m = box(lampG, "black", t, a.distanceTo(b), t)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize())
    return m
  }
  rod(P(44, 850, lz), P(48, 516, lz), 0.05)
  rod(P(48, 516, lz), P(206, 432, lz), 0.045)
  box(lampG, "black", px(176, lz), px(46, lz), 0.2, P(264, 442, lz).x, P(264, 442, lz).y, -lz)
  box(lampG, "black", px(90, lz), px(22, lz), 0.2, P(50, 848, lz).x, P(50, 848, lz).y, -lz)
  const bulbMat = glow("#ffd592", 3.2)
  const bulb = box(lampG, bulbMat, px(130, lz), px(9, lz), 0.16, P(264, 469, lz).x, P(264, 469, lz).y, -lz)

  // Dark tower, potted plant, stack of books.
  const tower = box(root, "black", px(118, 3.25), px(315, 3.25), 0.2, P(92, 684, 3.25).x, P(92, 684, 3.25).y, -3.25)
  const pz = 3.2
  const pot = box(root, "pot", px(108, pz), px(100, pz), px(100, pz), P(224, 774, pz).x, P(224, 774, pz).y, -pz)
  const soil = box(root, "soil", px(94, pz), 0.02, px(86, pz), P(224, 724, pz).x, P(224, 724, pz).y, -pz)
  const bush = plant(root, P(232, 662, pz), 0.13, 0.11, 70, 8)
  const books = group(root)
  ;[["paper", 962, 30], ["black", 928, 34], ["tan", 893, 32]].forEach(([m, v, h], i) => {
    const sz = 2.5
    box(books, m as string, px(270 - i * 18, sz), px(h as number, sz), 0.22, P(122 - i * 6, v as number, sz).x, P(122 - i * 6, v as number, sz).y, -sz).rotation.y = 0.12 - i * 0.07
  })

  for (let i = 0; i < 3; i++) box(tower, "metal", px(80, 3.25), 0.012, 0.005, 0, -0.04 - i * 0.035, 0.102)
  box(tower, glow("#3df28b"), 0.022, 0.022, 0.006, 0, 0.1, 0.102)

  // Laptop, with the slash of light on its lid.
  const laptop = blockLaptop(root, on(0, -0.2), th + Math.PI, "#4f7ad8", "#9fc4ff")

  // Mug and pens.
  const mug = group(root, P(936, 1012, 2.0).x, P(936, 1012, 2.0).y, -2.0)
  box(mug, "pot", px(78, 2), px(112, 2), px(78, 2))
  for (const [u, v, w, h] of [[52, -28, 26, 14], [66, 0, 14, 60], [52, 30, 26, 14]]) box(mug, "pot", px(w, 2), px(h, 2), 0.02, px(u, 2), -px(v, 2), 0)
  box(mug, "soil", px(62, 2), 0.01, px(62, 2), 0, px(58, 2), 0)
  const pens = group(root, P(1140, 1052, 1.95).x, P(1140, 1052, 1.95).y, -1.95)
  box(pens, "black", px(118, 1.95), px(100, 1.95), px(90, 1.95))
  ;[[-30, "blue", 0.12], [-4, "metal", -0.05], [22, "wine", 0.18], [40, "black", -0.16]].forEach(([u, m, r]) => {
    box(pens, m as string, 0.012, 0.13, 0.012, px(u as number, 1.95), px(84, 1.95), 0).rotation.z = r as number
  })

  chairAt(root, seatPos, th)

  // Lights.
  const sky = new THREE.HemisphereLight("#9aa6d0", "#33241a", 1.0)
  const lamp = new THREE.SpotLight("#ffae55", 8, 5, 1.15, 0.7, 1.4)
  lamp.position.copy(P(264, 478, lz))
  lamp.target.position.copy(P(330, 900, lz - 0.2))
  lamp.castShadow = true
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.bias = -0.002
  const halo = new THREE.PointLight("#ffa84a", 0.9, 2.6)
  halo.position.copy(P(330, 520, lz - 0.35))
  const screenLight = new THREE.PointLight("#8fb0ff", 0.55, 1.5)
  screenLight.position.set(-0.12, 0.98, -2.55)
  const fill = new THREE.DirectionalLight("#e6e2ea", 0.65)
  fill.position.set(1.5, 2, 1)
  const aisleLight = new THREE.PointLight("#c9b8ff", 1.1, 2.6)
  aisleLight.position.set(-0.1, 2.0, -3.6)
  root.add(sky, lamp, lamp.target, halo, screenLight, fill, aisleLight)
  const moved = settle([lampG], on(-0.66, 0.12))
  for (const o of [lamp, lamp.target, halo]) o.position.add(moved)
  settle([tower], on(-0.62, -0.24))
  settle([pot, soil, bush], on(-0.36, 0.22))
  settle([books], on(0.06, 0.22))
  settle([mug], on(0.44, -0.1))
  settle([pens], on(0.66, 0.16))
  screenLight.position.copy(on(0, -0.1)).setY(0.98)

  let day = false, red = false
  const apply = () => {
    out.setDay(day)
    out.setRed(red)
    light.set(day, red)
    sky.intensity = day ? 2.2 : 1.0
    sky.color.set(day ? "#dbe8ff" : "#9aa6d0")
  }

  const stand = (x: number, z: number) => v3(x, 0, z)
  const thing = (id: string, name: string, parts: THREE.Object3D[], at_?: THREE.Vector3, look?: THREE.Vector3): Thing => ({ id, name, parts, stand: at_, face: at_ && look ? turnTo(at_, look) : 0 })

  return {
    marks,
    write: { at: onWall(wx + 0.22, 0.52), face: turnTo(onWall(wx + 0.22, 0.52), onWall(wx + 0.22, 0)) },
    lens,
    root,
    pivot: v3(0, 1.05, -3.2),
    seat: { pos: seatPos, ry: th, size: 0.86, pose: sitting(0.75) },
    aisle: v3(-0.3, 0, -3.95),
    floor: [-0.85, 1.25, -4.4, -3.6],
    cuts: [...s.cuts, { group: bookcase, point: v3(0, 0, -z - 0.32), normal: v3(0, 0, 1) }],
    ceiling: s.ceiling,
    height: H,
    haze: [
      { light: halo, strength: 0.09, range: 1.0 },
      { light: screenLight, strength: 0.1, range: 0.8 },
      { light: lamp, strength: 0.045, range: 0.8 },
      { light: aisleLight, strength: 0.04, range: 1.6 },
    ],
    shaft: light.shaft,
    seeThrough: [mirror, glass],
    rim: new THREE.Color("#3b57b8"),
    things: [
      thing("laptop", "Laptop", [laptop]),
      thing("lamp", "Desk lamp", [bulb, lampG]),
      thing("mug", "Mug", [mug]),
      thing("plant", "Plant", [bush, pot, soil], on(-0.38, -0.54).setY(0), on(-0.36, 0.22)),
      thing("window", "Window", [glass, frames, out.g], stand(-0.6, -4.15), v3(-1.4, 0, -4.3)),
      thing("bookshelf", "Bookshelf", [shelf, potTop, vine, trail], stand(0.3, -4.15), v3(0, 0, 0)),
      thing("board", "Whiteboard", [whiteboard], onWall(bx1 + 0.16, 0.44), onWall(bx1 + 0.16, 2)),
      thing("poster", "Blank poster", [blank], stand(-0.2, -4.35), v3(-0.6, 0, -5.2)),
    ],
    set: {
      lamp(on) {
        lamp.intensity = on ? 8 : 0
        halo.intensity = on ? 0.9 : 0
        bulbMat.color.set(on ? "#ffd592" : "#2c2a28").multiplyScalar(on ? 3.2 : 1)
      },
      day(on) { day = on; apply() },
      moon(isRed) { red = isRed; apply() },
      screen() {},
    },
    update(t) {
      screenLight.intensity = 0.55 + Math.sin(t * 7) * 0.03
      vine.rotation.z = Math.sin(t * 0.8) * 0.015
      bush.rotation.z = Math.sin(t * 0.9 + 1) * 0.012
    },
  }
}

/* ---------- personal: the bedroom ---------- */
export function buildPersonal(): Room {
  const lens: Lens = { f: 900, cx: 720, cy: 293, eye: 1.8 }
  const root = new THREE.Group()
  const P = (u: number, v: number, z: number) => at(lens, u, v, z)
  const G = (u: number, v: number, y: number) => onLevel(lens, u, v, y)
  const corner = v3(0.715, 0, -4.95)
  const H = 2.72
  const s = shell(root, lens, corner, 0.8186, 0.8186 - Math.PI / 2, 3.7, 2.85, H)
  const { left, right } = s
  backWalls(s.farL, s.farR)

  const hole: Hole = { x0: right.local(1052, 290).x, x1: right.local(1186, 290).x, y0: right.local(1119, 410).y, y1: right.local(1119, 178).y }
  panel(left.group, "plaster~", -3.8, 0.1, H)
  panel(right.group, "plaster~", -0.1, 2.95, H, hole)

  // Posters on the left wall.
  const poster = (draw: (g: CanvasRenderingContext2D) => void) => {
    const t = canvasTexture(256, 208, (g) => {
      g.fillStyle = "#0b0809"
      g.fillRect(0, 0, 256, 208)
      g.textAlign = "center"
      g.textBaseline = "middle"
      draw(g)
    })
    const small = canvasTexture(112, 91, (g) => g.drawImage(t.image as HTMLCanvasElement, 0, 0, 112, 91))
    return new THREE.MeshBasicMaterial({ map: small })
  }
  const exactFace = poster((g) => {
    g.fillStyle = "#ff8a1f"
    g.font = "64px 'Jersey 10', monospace"
    g.fillText("GOD EXISTS IN", 128, 68, 232)
    g.fillText("EXACT TIME", 128, 138, 232)
    g.fillStyle = "rgba(11,8,9,.35)"
    for (let y = 0; y < 208; y += 4) g.fillRect(0, y, 256, 1)
  })
  exactFace.color.setScalar(1.15)
  const deadFace = poster((g) => {
    g.fillStyle = "#e0252f"
    g.font = "700 46px 'Heading Fraktur', serif"
    g.fillText("Gott ist tot.", 128, 108, 232)
  })
  const onLeft = (u0: number, u1: number, vTop: number, vBottom: number, face: THREE.Material) => {
    const um = (u0 + u1) / 2
    return framed(left.group, left.local(u0, (vTop + vBottom) / 2).x, left.local(u1, (vTop + vBottom) / 2).x, left.local(um, vBottom).y, left.local(um, vTop).y, face)
  }
  const exact = onLeft(427, 632, 172, 355, exactFace)
  const dead = onLeft(670, 822, 203, 345, deadFace)

  // Bookshelf blocks against the left wall.
  const D = 0.36
  const a = left.local(95, 190, D).x
  const b = left.local(398, 208, D).x
  const top = left.local(250, 197, D).y
  const shelf = blockShelf(left.group, a, b, top, D, 2, 4, 62)
  const extras = group(left.group)
  box(extras, "cardboard", (b - a) * 0.36, 0.2, D * 0.8, a + (b - a) * 0.22, top + 0.1, D / 2)
  box(extras, "paper", (b - a) * 0.28, 0.035, D * 0.6, b - (b - a) * 0.24, top + 0.018, D / 2)
  box(extras, "tan", (b - a) * 0.22, 0.03, D * 0.55, b - (b - a) * 0.26, top + 0.05, D / 2)

  // Curtained window on the right wall.
  const view = outside(right.group, hole, 21)
  const sill = group(right.group)
  const W = hole.x1 - hole.x0, Hh = hole.y1 - hole.y0
  for (const [w, h, x, y] of [
    [W + 0.12, 0.07, hole.x0 + W / 2, hole.y1 + 0.02],
    [W + 0.16, 0.06, hole.x0 + W / 2, hole.y0 - 0.02],
    [0.06, Hh, hole.x0, hole.y0 + Hh / 2],
    [0.06, Hh, hole.x1, hole.y0 + Hh / 2],
    [0.035, Hh, hole.x0 + W / 2, hole.y0 + Hh / 2],
    [W, 0.035, hole.x0 + W / 2, hole.y0 + Hh * 0.52],
  ]) box(sill, "pot", w, h, 0.13, x, y, -0.01)
  const glass = pane(right.group, hole)
  const light = daylight(root, right.group, hole)
  const drapes = group(right.group)
  const pleats = (u0: number, u1: number, vTop: number, vBottom: number) => {
    const um = (u0 + u1) / 2
    const x0 = right.local(u0, 300, 0.1).x, x1 = right.local(u1, 300, 0.1).x
    const y1 = right.local(um, vTop, 0.1).y, y0 = right.local(um, vBottom, 0.1).y
    const n = 6, w = (x1 - x0) / n
    for (let i = 0; i < n; i++) box(drapes, "curtain", w * 1.04, y1 - y0, 0.04, x0 + w * (i + 0.5), (y0 + y1) / 2, i % 2 ? 0.075 : 0.115)
  }
  pleats(966, 1060, 154, 430)
  pleats(1172, 1276, 140, 462)
  const r0 = right.local(952, 160, 0.14)
  const r1 = right.local(1300, 135, 0.14)
  const rail = box(right.group, "oakDark", r0.distanceTo(r1), 0.045, 0.045)
  rail.position.copy(r0).add(r1).multiplyScalar(0.5)
  rail.quaternion.setFromUnitVectors(v3(1, 0, 0), r1.clone().sub(r0).normalize())

  // The bed, with Minecraft's own proportions: 16 x 32 pixels, 9 high, on four 3-pixel legs.
  const bedAt = group(root, corner.x, 0, corner.z, 0.8186 - Math.PI / 2)
  bedAt.updateMatrixWorld(true)
  const onBed = (u: number, v: number) => bedAt.worldToLocal(G(u, v, 0.56))
  const [hl, hr, fr, fl] = [onBed(842, 516), onBed(1064, 547), onBed(880, 646), onBed(636, 566)]
  const bx0 = Math.max(0.1, (hl.x + fl.x) / 2), bx1 = (hr.x + fr.x) / 2
  const bw = Math.min(1, bx1 - bx0), bm = bx1 - bw / 2, bz0 = 0.06, u = bw / 16
  const bedG = group(bedAt)
  for (const x of [bm - bw / 2 + 1.5 * u, bm + bw / 2 - 1.5 * u]) for (const z of [bz0 + 1.5 * u, bz0 + 30.5 * u]) box(bedG, "bedWood", 3 * u, 3 * u, 3 * u, x, 1.5 * u, z)
  box(bedG, "bedWood", bw - 0.004, 0.004, 32 * u - 0.004, bm, 3 * u + 0.002, bz0 + 16 * u)
  const side = (name: string, w: number, h: number, x: number, y: number, z: number, rx: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(name))
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, 0)
    m.castShadow = m.receiveShadow = true
    bedG.add(m)
  }
  side("bedTop", bw, 32 * u, bm, 9 * u, bz0 + 16 * u, -Math.PI / 2, 0)
  side("bedSideR", 32 * u, 6 * u, bm + bw / 2, 6 * u, bz0 + 16 * u, 0, Math.PI / 2)
  side("bedSideL", 32 * u, 6 * u, bm - bw / 2, 6 * u, bz0 + 16 * u, 0, -Math.PI / 2)
  side("bedHead", bw, 6 * u, bm, 6 * u, bz0, 0, Math.PI)
  side("bedFoot", bw, 6 * u, bm, 6 * u, bz0 + 32 * u, 0, 0)

  // Nightstand and alarm clock.
  const stand = group(root, corner.x, 0, corner.z, 0.8186 - Math.PI / 2)
  const n0 = right.local(1090, 560, 0.46).x
  const n1 = right.local(1204, 560, 0.46).x
  const nh = right.local(1140, 514, 0.46).y
  const nm = (n0 + n1) / 2
  const nw = n1 - n0
  box(stand, "oak", nw + 0.05, 0.05, 0.42, nm, nh, 0.25)
  box(stand, "oak", nw, 0.2, 0.38, nm, nh - 0.125, 0.24)
  box(stand, "metal", 0.1, 0.03, 0.02, nm, nh - 0.12, 0.44)
  box(stand, "oak", nw, 0.04, 0.38, nm, 0.14, 0.24)
  for (const sx of [n0 + 0.03, n1 - 0.03]) for (const sz of [0.08, 0.4]) box(stand, "oak", 0.05, nh, 0.05, sx, nh / 2, sz)
  box(stand, "paper", nw * 0.45, 0.07, 0.22, nm, 0.195, 0.28)
  const alarm = group(stand, nm, nh + 0.085, 0.3)
  box(alarm, "black", 0.17, 0.11, 0.09)
  const digits = canvasTexture(32, 12, (g) => {
    g.fillStyle = "#14070a"
    g.fillRect(0, 0, 32, 12)
    g.fillStyle = "#ff4a50"
    g.font = "12px 'Jersey 10', monospace"
    g.textAlign = "center"
    g.fillText("3:33", 16, 10)
  })
  const digitMat = new THREE.MeshBasicMaterial({ map: digits })
  digitMat.color.setScalar(2.2)
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.07), digitMat)
  face.position.z = 0.047
  alarm.add(face)

  const th = 0.8186 - Math.PI / 2
  const seatPos = v3(P(540, 505, 1.83).x, 0, -1.83)
  const fwd = v3(Math.sin(th), 0, Math.cos(th))
  const dm = seatPos.clone().addScaledVector(fwd, 0.62)
  table(root, dm.x, dm.z, th, 1.4, 0.62, 0.74)
  const lp = seatPos.clone().addScaledVector(fwd, 0.47).setY(0.74)
  const laptop = blockLaptop(root, lp, th + Math.PI, "#ff4b2e", "#ff8a6a")

  // Dresser with a monitor, square to the walls.
  const tv = group(root, 1.25, 0, -1.9, th)
  box(tv, "oak", 0.72, 0.7, 0.46, 0, 0.35, 0)
  box(tv, "oakDark", 0.76, 0.04, 0.5, 0, 0.72, 0)
  box(tv, "black", 0.18, 0.04, 0.16, 0, 0.76, 0)
  box(tv, "black", 0.06, 0.1, 0.06, 0, 0.83, 0)
  box(tv, "black", 0.56, 0.42, 0.06, 0, 1.08, 0)
  const hello = canvasTexture(40, 40, (g) => {
    g.fillStyle = "#06120c"
    g.fillRect(0, 0, 40, 40)
    g.fillStyle = "#3df28b"
    g.font = "14px 'Jersey 10', monospace"
    g.textAlign = "center"
    g.fillText("HELLO", 20, 17)
    g.fillText("DANIEL", 20, 30)
  })
  const offMat = new THREE.MeshStandardMaterial({ color: "#07070a", roughness: 0.1, metalness: 0.5 })
  const onMat = new THREE.MeshBasicMaterial({ map: hello })
  onMat.color.setScalar(1.8)
  const tvFace = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), offMat as THREE.Material)
  tvFace.position.set(0, 1.08, 0.032)
  tv.add(tvFace)
  chairAt(root, seatPos, th)

  const mirror = gloss(s.corners, 0.003, 0.22)
  root.add(mirror)

  // Lights.
  const sky = new THREE.HemisphereLight("#a09aa8", "#33201a", 1.0)
  const red = new THREE.PointLight("#ff5a36", 0.65, 2.6, 1.6)
  red.position.set(-0.68, 1.0, -1.42)
  const warm = new THREE.SpotLight("#ffc890", 12, 9, 0.9, 0.8, 1.2)
  warm.position.set(0.4, 2.6, -1.2)
  warm.target.position.set(0, 0, -3.3)
  warm.castShadow = true
  warm.shadow.mapSize.set(1024, 1024)
  warm.shadow.bias = -0.002
  const moonlight = new THREE.PointLight("#6c80d8", 1.3, 3.2)
  moonlight.position.set(1.4, 1.8, -3.5)
  const fill = new THREE.DirectionalLight("#cfc8e0", 0.6)
  fill.position.set(0.8, 1.6, 1)
  root.add(sky, red, warm, warm.target, moonlight, fill)

  let day = false, blood = false
  const apply = () => {
    view.setDay(day)
    view.setRed(blood)
    light.set(day, blood)
    sky.intensity = day ? 2.1 : 1.0
    sky.color.set(day ? "#e6eeff" : "#a09aa8")
    moonlight.color.set(blood ? "#ff2a22" : "#6c80d8")
    moonlight.intensity = blood ? 6 : 1.3
  }

  const stand_ = (x: number, z: number) => v3(x, 0, z)
  const thing = (id: string, name: string, parts: THREE.Object3D[], at_?: THREE.Vector3, look?: THREE.Vector3): Thing => ({ id, name, parts, stand: at_, face: at_ && look ? turnTo(at_, look) : 0 })
  // Lying down: head on the pillow against the wall, feet towards the foot of the bed.
  const feet = bedAt.localToWorld(v3(bm, 0, bz0 + Math.min(1.66, 32 * u - 0.1)))
  const headward = v3(0, 0, -1).applyQuaternion(bedAt.quaternion)

  return {
    lens,
    root,
    pivot: v3(0, 0.95, -2.7),
    seat: { pos: seatPos, ry: th, size: 0.8, pose: sitting(0.8) },
    aisle: v3(0.2, 0, -2.3),
    floor: [-0.75, 1.55, -3.0, -1.95],
    bed: { feet: v3(feet.x, 9 * u + 0.1, feet.z), ry: Math.atan2(-headward.x, -headward.z) },
    cuts: s.cuts,
    ceiling: s.ceiling,
    height: H,
    haze: [
      { light: red, strength: 0.26, range: 0.95 },
      { light: moonlight, strength: 0.2, range: 1.5 },
      { light: warm, strength: 0.03, range: 2.2 },
    ],
    shaft: light.shaft,
    seeThrough: [mirror, glass],
    rim: new THREE.Color("#7a2c22"),
    things: [
      thing("laptop", "Laptop", [laptop]),
      thing("bookshelf", "Bookshelf", [shelf, extras], stand_(-0.5, -2.7), v3(0.2, 0, -0.5)),
      thing("bed", "Bed", [bedG], stand_(0.15, -2.8), v3(0.8, 0, -3.8)),
      thing("window", "Window", [glass, view.g, sill, drapes], stand_(1.45, -2.95), v3(2.2, 0, -3.6)),
      thing("alarm", "Alarm clock", [stand], stand_(1.4, -3.0), v3(2.1, 0, -3.7)),
      thing("monitor", "Monitor", [tv], stand_(0.62, -1.95), v3(1.3, 0, -1.7)),
      thing("exact", "The God exists in exact time poster", [exact]),
      thing("dead", "A red poster on the wall", [dead]),
    ],
    set: {
      lamp(on) {
        warm.intensity = on ? 12 : 0
        red.intensity = on ? 0.65 : 0.35
      },
      day(on) { day = on; apply() },
      moon(isRed) { blood = isRed; apply() },
      screen(on) { tvFace.material = on ? onMat : offMat },
    },
    update(t) {
      red.position.x = -0.68 + Math.sin(t * 9) * 0.004
      drapes.position.z = Math.sin(t * 0.7) * 0.004
    },
  }
}
