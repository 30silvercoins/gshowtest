/* Small building kit for the block rooms. Every texture is drawn here, 16 px to a block. */
import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { fbm, patch } from "./shading"

export const TEXEL = 0.4 / 16 // metres covered by one texture pixel

type Draw = (g: CanvasRenderingContext2D, rnd: () => number) => void

export function seeded(seed: number) {
  let s = seed % 2147483647 || 1
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

export function canvasTexture(w: number, h: number, draw: Draw, seed = 1) {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  draw(c.getContext("2d")!, seeded(seed))
  const t = new THREE.CanvasTexture(c)
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.NearestMipmapLinearFilter
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const shade = (hex: string, k: number) => {
  const c = new THREE.Color(hex).convertLinearToSRGB()
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255 * k)))
  return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`
}

/** Procedural noise (clumps plus grain): the base of most surfaces. */
const noise = (base: string, amount: number): Draw => (g, rnd) => {
  const seed = Math.floor(rnd() * 900)
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const clump = fbm(x / 4 + seed, y / 4, 4) - 0.5
      g.fillStyle = shade(base, 1 + clump * amount * 1.4 + (rnd() - 0.5) * amount * 0.6)
      g.fillRect(x, y, 1, 1)
    }
}

/** Block-bed quilt: my own stitched square pattern. */
const quilt = (base: string): Draw => (g, rnd) => {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const seam = x % 8 === 0 || y % 8 === 0
      const stitch = (x % 8 === 4 && y % 8 > 1 && y % 8 < 7) || (y % 8 === 4 && x % 8 > 1 && x % 8 < 7)
      g.fillStyle = shade(base, (seam ? 0.72 : stitch ? 1.2 : 1) * (1 + (rnd() - 0.5) * 0.14))
      g.fillRect(x, y, 1, 1)
    }
}

const planks = (base: string): Draw => (g, rnd) => {
  for (let y = 0; y < 16; y++) {
    const board = Math.floor(y / 4)
    for (let x = 0; x < 16; x++) {
      const seam = y % 4 === 3 || x === (board * 7 + 3) % 16
      g.fillStyle = shade(base, seam ? 0.66 : 1 + (rnd() - 0.5) * 0.16 + (board % 2) * 0.05)
      g.fillRect(x, y, 1, 1)
    }
  }
}

const weave = (base: string): Draw => (g, rnd) => {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      g.fillStyle = shade(base, 1 + (((x + y) % 2) - 0.5) * 0.08 + (rnd() - 0.5) * 0.14)
      g.fillRect(x, y, 1, 1)
    }
}

const leaves = (base: string): Draw => (g, rnd) => {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      if (rnd() < 0.22) continue
      g.fillStyle = shade(base, 0.6 + rnd() * 0.8)
      g.fillRect(x, y, 1, 1)
    }
}

const bricks = (base: string): Draw => (g, rnd) => {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const row = y >> 3, sx = (x + row * 8) % 16
      const k = y % 8 === 7 || sx === 15 ? 0.58 : y % 8 === 0 || sx === 0 ? 1.2 : 1
      g.fillStyle = shade(base, k * (1 + (rnd() - 0.5) * 0.18))
      g.fillRect(x, y, 1, 1)
    }
}

const px = (g: CanvasRenderingContext2D, rnd: () => number, c: string, x: number, y: number, w: number, h: number) => {
  for (let i = x; i < x + w; i++)
    for (let j = y; j < y + h; j++) {
      g.fillStyle = shade(c, 1 + (rnd() - 0.5) * 0.14)
      g.fillRect(i, j, 1, 1)
    }
}
const RED = "#9e2b27", DEEP = "#7a1f1d", WHITE = "#e4e4e4", GREY = "#b9bcc0", WOOD = "#9c7f4e"
/* The long side of the bed, head end on the right (or left when mirrored). */
const bedSide = (mirror: boolean): Draw => (g, rnd) => {
  const at_ = (c: string, x: number, y: number, w: number, h: number) => px(g, rnd, c, mirror ? 32 - x - w : x, y, w, h)
  at_(RED, 0, 0, 23, 4)
  at_(DEEP, 0, 4, 23, 2)
  at_(WHITE, 23, 0, 9, 4)
  at_(GREY, 23, 4, 9, 2)
}

const PAINT: Record<string, Draw> = {
  bedTop: (g, rnd) => {
    px(g, rnd, RED, 0, 0, 16, 32)
    px(g, rnd, DEEP, 0, 9, 1, 23)
    px(g, rnd, DEEP, 15, 9, 1, 23)
    px(g, rnd, GREY, 0, 0, 16, 9)
    px(g, rnd, WHITE, 1, 1, 14, 7)
  },
  bedSideR: bedSide(false),
  bedSideL: bedSide(true),
  bedHead: (g, rnd) => { px(g, rnd, WHITE, 0, 0, 16, 4); px(g, rnd, GREY, 0, 4, 16, 2) },
  bedFoot: (g, rnd) => { px(g, rnd, RED, 0, 0, 16, 4); px(g, rnd, DEEP, 0, 4, 16, 2) },
  bedWood: planks(WOOD),
  quilt: quilt("#8e2433"),
  linen: weave("#dcd8cf"),
  shelfWood: planks("#a9774a"),
  door: planks("#6b4328"),
  skin: noise("#ba825c", 0.06),
  plaster: planks("#73502f"),
  plasterPro: bricks("#7d7d7d"),
  ceiling: planks("#3f2a16"),
  floor: planks("#5b4025"),
  oak: planks("#8a5a30"),
  oakDark: planks("#573620"),
  desk: planks("#5a3720"),
  spruce: planks("#6d4526"),
  cloth: weave("#77736a"),
  sheet: weave("#b7b2a6"),
  pillow: weave("#cfcabd"),
  curtain: (g, rnd) => {
    for (let x = 0; x < 16; x++) {
      const k = [1.16, 1.05, 0.9, 0.74][x % 4]
      for (let y = 0; y < 16; y++) {
        g.fillStyle = shade("#9b8c72", k * (1 + (rnd() - 0.5) * 0.1))
        g.fillRect(x, y, 1, 1)
      }
    }
  },
  leather: noise("#1d1c21", 0.3),
  black: noise("#17161a", 0.22),
  metal: noise("#2a2a31", 0.12),
  pot: noise("#c9c3b4", 0.14),
  soil: noise("#3a281b", 0.4),
  leaves: leaves("#4d7a32"),
  cardboard: noise("#8a6a45", 0.2),
  paper: noise("#cfc8b6", 0.1),
  catFur: noise("#c7772f", 0.3),
  blue: weave("#34425e"),
  grey: weave("#6d7078"),
  olive: weave("#56603f"),
  wine: weave("#5c2a30"),
  tan: weave("#8a7458"),
  slate: weave("#3d4a50"),
}

/* Roughness: 1 is chalk, 0 is a mirror. */
const ROUGH: Record<string, number> = {
  desk: 0.38, floor: 0.62, oak: 0.6, oakDark: 0.55, spruce: 0.6, shelfWood: 0.6, door: 0.55,
  metal: 0.32, black: 0.45, leather: 0.5, pot: 0.4, catFur: 0.9, plaster: 0.95, plasterPro: 0.95,
}
const METAL: Record<string, number> = { metal: 0.28, black: 0.06 }
/* Light passes a little way through these. */
const SOFT: Record<string, string> = { leaves: "#9dff6a", curtain: "#ffb877", linen: "#ffd9c0", catFur: "#ff9a55", quilt: "#ff5a4a" }

interface Maps {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}
const cache = new Map<string, Maps>()
const SIZE: Record<string, [number, number]> = { bedTop: [16, 32], bedSideR: [32, 6], bedSideL: [32, 6], bedHead: [16, 6], bedFoot: [16, 6] }

/** Colour, normal and roughness maps for one 16 px material, all generated here. */
export function maps(name: string): Maps {
  let m = cache.get(name)
  if (m) return m
  const draw = PAINT[name]
  if (!draw) throw new Error(`no texture called ${name}`)
  const seed = [...name].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7) >>> 0
  const [W, H] = SIZE[name] ?? [16, 16]
  const map = canvasTexture(W, H, draw, seed)
  const src = (map.image as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, W, H).data
  const height = (x: number, y: number) => {
    const i = (((y + H) % H) * W + ((x + W) % W)) * 4
    return src[i + 3] ? (src[i] * 0.3 + src[i + 1] * 0.6 + src[i + 2] * 0.1) / 255 : 0
  }
  const data = (fn: (x: number, y: number, rnd: () => number) => [number, number, number]) => {
    const t = canvasTexture(W, H, (g, rnd) => {
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const [r, gr, bl] = fn(x, y, rnd)
          g.fillStyle = `rgb(${r},${gr},${bl})`
          g.fillRect(x, y, 1, 1)
        }
    }, seed + 5)
    t.colorSpace = THREE.NoColorSpace
    return t
  }
  const normalMap = data((x, y) => {
    const n = new THREE.Vector3((height(x - 1, y) - height(x + 1, y)) * 2.6, (height(x, y + 1) - height(x, y - 1)) * 2.6, 1).normalize()
    return [Math.round(n.x * 127 + 128), Math.round(n.y * 127 + 128), Math.round(n.z * 127 + 128)]
  })
  const base = ROUGH[name] ?? 0.85
  const roughnessMap = data((x, y, rnd) => {
    const v = Math.round(255 * Math.min(1, Math.max(0.08, base + (fbm(x / 3, y / 3, 11) - 0.5) * 0.35 + (rnd() - 0.5) * 0.08)))
    return [v, v, v]
  })
  m = { map, normalMap, roughnessMap }
  for (const t of Object.values(m) as THREE.Texture[]) t.wrapS = t.wrapT = THREE.RepeatWrapping
  cache.set(name, m)
  return m
}

const mats = new Map<string, THREE.Material>()
/** `name~` adds slow world-space noise, so big walls and floors don't look tiled. */
export function mat(name: string) {
  let m = mats.get(name)
  if (!m) {
    const id = name.replace("~", "")
    const made = new THREE.MeshStandardMaterial({
      ...maps(id),
      roughness: 1,
      metalness: METAL[id] ?? 0,
      alphaTest: id === "leaves" ? 0.5 : 0,
      side: id === "leaves" ? THREE.DoubleSide : THREE.FrontSide,
    })
    patch(made, { noise: name.endsWith("~") ? 0.22 : 0, sss: SOFT[id] })
    m = made
    mats.set(name, m)
  }
  return m
}

/** Unlit and brighter than white when `power` is above 1, which is what bloom picks up. */
export const glow = (color: string, power = 2.2) => {
  const m = new THREE.MeshBasicMaterial()
  m.color.set(color).multiplyScalar(power)
  return m
}

/** A box whose texture repeats by size, so every face keeps the same pixel scale. */
export function boxGeo(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const block = TEXEL * 16
  const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  sizes.forEach(([a, b], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * (a / block), uv.getY(i) * (b / block))
  })
  return g
}

export function box(parent: THREE.Object3D, material: THREE.Material | string, w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(boxGeo(w, h, d), typeof material === "string" ? mat(material) : material)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}

export function group(parent: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}

/* ---------- matching the old footage ----------
   The rooms are laid out in the 1440×1080 pixels of the original videos. A level
   camera with a shifted centre point turns those pixels into positions in the room. */

export interface Lens {
  f: number // focal length in footage pixels
  cx: number
  cy: number // horizon
  eye: number // camera height in metres
}

/** The point that appears at footage pixel (u, v) at distance z. */
export function at(l: Lens, u: number, v: number, z: number) {
  return new THREE.Vector3(((u - l.cx) * z) / l.f, l.eye - ((v - l.cy) * z) / l.f, -z)
}

/** The point on a horizontal surface of height y that appears at (u, v). */
export function onLevel(l: Lens, u: number, v: number, y: number) {
  const z = (l.f * (l.eye - y)) / (v - l.cy)
  return at(l, u, v, z)
}

/** A wall standing on the floor through `corner`, facing into the room. */
export class Wall {
  group: THREE.Group
  constructor(private lens: Lens, parent: THREE.Object3D, corner: THREE.Vector3, ry: number) {
    this.group = group(parent, corner.x, 0, corner.z, ry)
    this.group.updateMatrixWorld(true)
  }
  /** Where footage pixel (u, v) lands, `out` metres in front of the wall (wall coordinates). */
  local(u: number, v: number, out = 0) {
    const eye = this.group.worldToLocal(new THREE.Vector3(0, this.lens.eye, 0))
    const far = this.group.worldToLocal(at(this.lens, u, v, 1))
    const k = (out - eye.z) / (far.z - eye.z)
    return eye.lerp(far, k)
  }
  /** Flat shape drawn from four footage corners: top left, top right, bottom right, bottom left. */
  quad(material: THREE.Material, corners: [number, number][], out = 0.01) {
    const p = corners.map(([u, v]) => this.local(u, v, out))
    const m = new THREE.Mesh(quadGeo(p[0], p[1], p[2], p[3]), material)
    m.receiveShadow = true
    this.group.add(m)
    return m
  }
  /** A block whose front face covers the footage rectangle and sticks out `depth` from the wall. */
  block(material: string | THREE.Material, u0: number, v0: number, u1: number, v1: number, depth: number, back = 0) {
    const vm = (v0 + v1) / 2
    const l = this.local(u0, vm, back + depth)
    const r = this.local(u1, vm, back + depth)
    const um = (u0 + u1) / 2
    const t = this.local(um, v0, back + depth)
    const b = this.local(um, v1, back + depth)
    return box(this.group, material, Math.abs(r.x - l.x), Math.abs(t.y - b.y), depth, (l.x + r.x) / 2, (t.y + b.y) / 2, back + depth / 2)
  }
}

export function quadGeo(tl: THREE.Vector3, tr: THREE.Vector3, br: THREE.Vector3, bl: THREE.Vector3) {
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute([tl, bl, tr, tr, bl, br].flatMap((v) => v.toArray()), 3))
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 0], 2))
  g.computeVertexNormals()
  return g
}

/** A thin solid slab from four corners, used for laptop parts and the desk tops. */
export function slab(parent: THREE.Object3D, material: THREE.Material | string, pts: THREE.Vector3[], thick: THREE.Vector3) {
  const low = pts.map((p) => p.clone().add(thick))
  const pos: number[] = []
  const uv: number[] = []
  const block = TEXEL * 16
  const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const x = a.distanceTo(b) / block
    const y = a.distanceTo(d) / block
    for (const [p, s, t] of [[a, 0, y], [d, 0, 0], [b, x, y], [b, x, y], [d, 0, 0], [c, x, 0]] as const) {
      pos.push(p.x, p.y, p.z)
      uv.push(s, t)
    }
  }
  const [a, b, c, d] = pts
  const [e, f, g, h] = low
  face(a, b, c, d)
  face(f, e, h, g)
  face(d, c, g, h)
  face(b, a, e, f)
  face(a, d, h, e)
  face(c, b, f, g)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, typeof material === "string" ? mat(material) : material)
  ;(m.material as THREE.Material).side = THREE.DoubleSide
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}

/** Joins a group's still meshes into one per material, to keep the frame rate up. */
export function bake(g: THREE.Group) {
  g.updateMatrixWorld(true)
  const inverse = g.matrixWorld.clone().invert()
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const old: THREE.Mesh[] = []
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const geo = o.geometry.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld))
    const m = o.material as THREE.Material
    by.set(m, [...(by.get(m) ?? []), geo])
    old.push(o)
  })
  g.clear()
  for (const o of old) o.geometry.dispose()
  for (const [m, geos] of by) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), m)
    mesh.castShadow = !(m instanceof THREE.MeshBasicMaterial)
    mesh.receiveShadow = true
    g.add(mesh)
  }
  return g
}
