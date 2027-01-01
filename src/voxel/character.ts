/* Daniel as a block character: six jointed boxes wrapped in a 64×64 skin. */
import * as THREE from "three"
import { patch } from "./shading"

/** How the figure is lit: where light soaks into skin, and the colour of the rim. */
export interface Look { mask: THREE.Texture; rim: THREE.Color }

const P = 0.0525 // metres per skin pixel

function part(material: THREE.Material, u: number, v: number, w: number, h: number, d: number, grow = 0, clear = false) {
  const g = new THREE.BoxGeometry(w * P + grow, h * P + grow, d * P + grow)
  const uv = g.attributes.uv as THREE.BufferAttribute
  // Face order of a box: +x, -x, +y, -y, +z, -z. The character faces +z, so +x is his left.
  const rects = [
    [u + d + w, v + d, d, h], [u, v + d, d, h], [u + d, v, w, d],
    [u + d + w, v, w, d], [u + d, v + d, w, h], [u + 2 * d + w, v + d, w, h],
  ]
  rects.forEach(([x, y, rw, rh], face) => {
    const i = face * 4
    const l = x / 64, r = (x + rw) / 64, t = 1 - y / 64, b = 1 - (y + rh) / 64
    uv.setXY(i, l, t)
    uv.setXY(i + 1, r, t)
    uv.setXY(i + 2, l, b)
    uv.setXY(i + 3, r, b)
  })
  const m = new THREE.Mesh(g, material)
  m.castShadow = m.receiveShadow = !clear
  return m
}

const joint = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

export interface Pose {
  y: number // hip height
  lean: number // torso, forward is positive
  head: [number, number, number]
  armL: [number, number]
  armR: [number, number] // swing (negative is forward/up), spread
  legL: number
  legR: number
  twist: number
}

export const STAND_Y = 12 * P

export class Character {
  root = new THREE.Group()
  private hips: THREE.Group
  private chest: THREE.Group
  head: THREE.Group
  private armL: THREE.Group
  private armR: THREE.Group
  private legL: THREE.Group
  private legR: THREE.Group
  hand: THREE.Group
  private skins: THREE.Mesh[] = []
  pose: Pose

  constructor(skin: THREE.Texture, sit: Pose, look: Look) {
    const wear = patch(new THREE.MeshStandardMaterial({ map: skin, roughness: 0.72, emissive: "#ffffff", emissiveMap: skin, emissiveIntensity: 0.06, alphaTest: 0.5 }), { sss: "#b9766c", mask: look.mask, rim: look.rim })
    this.pose = structuredClone(sit)
    this.hips = joint(this.root, 0, sit.y)
    this.chest = joint(this.hips, 0, 0)
    const add = (parent: THREE.Object3D, mesh: THREE.Mesh, y: number) => {
      mesh.position.y = y
      mesh.userData.character = true
      parent.add(mesh)
      this.skins.push(mesh)
      return mesh
    }
    add(this.chest, part(wear, 16, 16, 8, 12, 4), 6 * P)
    this.head = joint(this.chest, 0, 12 * P)
    add(this.head, part(wear, 0, 0, 8, 8, 8), 4 * P)
    add(this.head, part(wear, 32, 0, 8, 8, 8, P * 0.9, true), 4 * P)
    // A few raised tufts so the hair reads from a distance.
    const hair = patch(new THREE.MeshStandardMaterial({ color: "#19151a", roughness: 0.5 }), { rim: look.rim })
    for (const [x, y, z, w, h, d] of [[-2, 8.7, 2.2, 3, 1.4, 3], [1.4, 9, 1.4, 4, 2, 4], [-1.2, 8.8, -1.8, 4, 1.6, 3], [2.8, 8.4, -2, 2.6, 1.2, 3], [0.2, 8.2, 4.2, 5, 1.6, 1]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * P, h * P, d * P), hair)
      m.position.set(x * P, y * P, z * P)
      m.userData.character = true
      m.castShadow = true
      this.head.add(m)
    }
    this.armR = joint(this.chest, -6 * P, 10 * P)
    add(this.armR, part(wear, 40, 16, 4, 12, 4), -4 * P)
    this.armL = joint(this.chest, 6 * P, 10 * P)
    add(this.armL, part(wear, 32, 48, 4, 12, 4), -4 * P)
    this.hand = joint(this.armR, 0, -10.5 * P, 2.4 * P)
    this.legR = joint(this.hips, -2 * P, 0)
    add(this.legR, part(wear, 0, 16, 4, 12, 4), -6 * P)
    this.legL = joint(this.hips, 2 * P, 0)
    add(this.legL, part(wear, 16, 48, 4, 12, 4), -6 * P)
    this.apply()
  }

  /** Ease every joint towards a target pose. */
  blend(to: Pose, k: number) {
    const p = this.pose
    const mix = (a: number, b: number) => a + (b - a) * k
    p.y = mix(p.y, to.y)
    p.lean = mix(p.lean, to.lean)
    p.twist = mix(p.twist, to.twist)
    p.head = p.head.map((n, i) => mix(n, to.head[i])) as Pose["head"]
    p.armL = p.armL.map((n, i) => mix(n, to.armL[i])) as Pose["armL"]
    p.armR = p.armR.map((n, i) => mix(n, to.armR[i])) as Pose["armR"]
    p.legL = mix(p.legL, to.legL)
    p.legR = mix(p.legR, to.legR)
    this.apply()
  }

  private apply() {
    const p = this.pose
    this.hips.position.y = p.y
    this.chest.rotation.set(p.lean, p.twist, 0)
    this.head.rotation.set(...p.head)
    this.armL.rotation.set(p.armL[0], 0, p.armL[1])
    this.armR.rotation.set(p.armR[0], 0, p.armR[1])
    this.legL.rotation.x = p.legL
    this.legR.rotation.x = p.legR
  }
}
