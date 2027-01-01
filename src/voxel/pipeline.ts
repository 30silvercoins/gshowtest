/* The "with shaders" part: ambient occlusion, volumetric fog, bloom and ACES tone mapping. */
import * as THREE from "three"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js"
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js"
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import { Reflector } from "three/examples/jsm/objects/Reflector.js"
import { NOISE_GLSL } from "./shading"

export type Quality = "fancy" | "fast" | "off"

/** A light as the fog sees it. */
export interface Haze {
  light: THREE.PointLight | THREE.SpotLight
  strength: number
  range: number
}
/** A beam of daylight or moonlight coming in through a window. */
export interface Shaft {
  from: THREE.Vector3
  dir: THREE.Vector3
  right: THREE.Vector3
  up: THREE.Vector3
  half: THREE.Vector2
  length: number
  color: THREE.Color
}

const fogShader = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null },
    uProjInv: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
    uPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uCol: { value: [0, 1, 2, 3].map(() => new THREE.Color(0)) }, uRange: { value: [1, 1, 1, 1] },
    uFrom: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, -1, 0) }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) },
    uHalf: { value: new THREE.Vector2(0.5, 0.5) }, uLen: { value: 3 }, uShaft: { value: new THREE.Color(0) }, uTime: { value: 0 },
  },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tDepth;
    uniform mat4 uProjInv, uWorld;
    uniform vec3 uEye, uPos[4], uCol[4], uFrom, uDir, uRight, uUp, uShaft;
    uniform float uRange[4], uLen, uTime;
    uniform vec2 uHalf;
    varying vec2 vUv;
    ${NOISE_GLSL}
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      float depth = texture2D(tDepth, vUv).x;
      vec4 view = uProjInv * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
      vec3 hit = (uWorld * vec4(view.xyz / view.w, 1.0)).xyz;
      vec3 ray = hit - uEye;
      float len = min(length(ray), 9.0);
      ray = normalize(ray);
      const int STEPS = 20;
      float stride = len / float(STEPS);
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 glow = vec3(0.0);
      for (int i = 0; i < STEPS; i++) {
        vec3 p = uEye + ray * stride * (float(i) + jitter);
        float dust = 0.35 + 1.3 * vFbm(p * 1.6 + vec3(uTime * 0.07, -uTime * 0.04, 0.0));
        for (int k = 0; k < 4; k++) {
          float d = distance(p, uPos[k]);
          float a = clamp(1.0 - d / uRange[k], 0.0, 1.0);
          glow += uCol[k] * a * a * a * dust * stride;
        }
        vec3 q = p - uFrom;
        float t = dot(q, uDir);
        if (t > 0.0 && t < uLen) {
          q -= uDir * t;
          float inside = smoothstep(uHalf.x, uHalf.x * 0.6, abs(dot(q, uRight))) * smoothstep(uHalf.y, uHalf.y * 0.6, abs(dot(q, uUp)));
          glow += uShaft * inside * (1.0 - t / uLen) * dust * dust * stride;
        }
      }
      gl_FragColor = vec4(base.rgb + glow, base.a);
    }`,
}

const glossShader = {
  name: "Gloss",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: 0.3 } },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
    void main() { vUv = textureMatrix * vec4(position, 1.0); vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float strength; varying vec4 vUv; varying vec3 vWorld;
    ${NOISE_GLSL}
    void main() {
      vec2 uv = vUv.xy / vUv.w + (vec2(vNoise(vWorld * 38.0), vNoise(vWorld * 38.0 + 7.0)) - 0.5) * 0.008;
      vec3 c = texture2D(tDiffuse, uv).rgb * 0.4;
      c += (texture2D(tDiffuse, uv + vec2(0.004, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(0.004, 0.0)).rgb
          + texture2D(tDiffuse, uv + vec2(0.0, 0.006)).rgb + texture2D(tDiffuse, uv - vec2(0.0, 0.006)).rgb) * 0.15;
      float fresnel = pow(1.0 - clamp(abs(normalize(cameraPosition - vWorld).y), 0.0, 1.0), 3.0);
      gl_FragColor = vec4(c, strength * (0.45 + 0.55 * fresnel));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}

/** A planar mirror laid faintly over a polished surface. Points are world (x, z) corners. */
export function gloss(points: [number, number][], y: number, strength: number) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))
  const m = new Reflector(new THREE.ShapeGeometry(shape), { textureWidth: 768, textureHeight: 768, shader: glossShader, clipBias: 0.003 })
  m.rotation.x = -Math.PI / 2
  m.position.y = y
  const material = m.material as THREE.ShaderMaterial
  material.transparent = true
  material.depthWrite = false
  material.uniforms.strength.value = strength
  return m
}

export class Pipeline {
  private composer: EffectComposer
  private scenePass: RenderPass
  private ao: GTAOPass
  private fog: ShaderPass
  private bloom: UnrealBloomPass
  quality: Quality = "fancy"
  /** Things the ambient-occlusion pre-pass must not see (mirrors, sprites). */
  hidden: THREE.Object3D[] = []

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
    this.scenePass = new RenderPass(scene, camera)
    this.ao = new GTAOPass(scene, camera, 1, 1)
    this.ao.updateGtaoMaterial({ radius: 0.28, distanceExponent: 1.2, thickness: 0.6, scale: 1.3, samples: 12 })
    this.ao.blendIntensity = 0.95
    const drawAo = this.ao.render.bind(this.ao)
    this.ao.render = (...args: Parameters<GTAOPass["render"]>) => {
      const shown = this.hidden.filter((o) => o.visible)
      shown.forEach((o) => (o.visible = false))
      drawAo(...args)
      shown.forEach((o) => (o.visible = true))
    }
    this.fog = new ShaderPass(fogShader)
    this.fog.uniforms.tDepth.value = this.ao.depthTexture
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.44, 0.5, 0.94)
    for (const p of [this.scenePass, this.ao, this.fog, this.bloom, new OutputPass()]) this.composer.addPass(p)
  }

  setQuality(q: Quality) {
    this.quality = q
    this.ao.enabled = this.fog.enabled = q === "fancy"
  }

  setSize(w: number, h: number, ratio: number) {
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(w, h)
  }

  render(time: number, haze: Haze[], shaft: Shaft | null) {
    if (this.quality === "off") return this.renderer.render(this.scene, this.camera)
    if (this.fog.enabled) {
      const u = this.fog.uniforms
      u.uProjInv.value.copy(this.camera.projectionMatrixInverse)
      u.uWorld.value.copy(this.camera.matrixWorld)
      u.uEye.value.copy(this.camera.position)
      u.uTime.value = time
      for (let i = 0; i < 4; i++) {
        const h = haze[i]
        const col = u.uCol.value[i] as THREE.Color
        if (!h) {
          col.setScalar(0)
          continue
        }
        h.light.getWorldPosition(u.uPos.value[i])
        col.copy(h.light.color).multiplyScalar(h.light.intensity > 0 ? h.strength : 0)
        u.uRange.value[i] = h.range
      }
      if (shaft) {
        u.uFrom.value.copy(shaft.from)
        u.uDir.value.copy(shaft.dir)
        u.uRight.value.copy(shaft.right)
        u.uUp.value.copy(shaft.up)
        u.uHalf.value.copy(shaft.half)
        u.uLen.value = shaft.length
        u.uShaft.value.copy(shaft.color)
      } else u.uShaft.value.setScalar(0)
    }
    this.composer.render()
  }

  dispose() {
    this.composer.dispose()
  }
}
