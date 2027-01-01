/* Shader extras bolted onto three.js materials: procedural noise, a cheap
   subsurface scattering and a Fresnel rim light. */
import * as THREE from "three"

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const value = (x: number, y: number) => {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
/** Fractal value noise, 0 to 1. */
export const fbm = (x: number, y: number, seed = 0) => value(x + seed, y) * 0.6 + value(x * 2.1 + seed, y * 2.1) * 0.3 + value(x * 4.3, y * 4.3 + seed) * 0.1

export const NOISE_GLSL = /* glsl */ `
float vHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vHash(i), vHash(i + vec3(1,0,0)), f.x), mix(vHash(i + vec3(0,1,0)), vHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(vHash(i + vec3(0,0,1)), vHash(i + vec3(1,0,1)), f.x), mix(vHash(i + vec3(0,1,1)), vHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float vFbm(vec3 p) { return vNoise(p) * 0.6 + vNoise(p * 2.13) * 0.3 + vNoise(p * 4.41) * 0.1; }
`

export interface Extras {
  noise?: number
  /** Subsurface tint: light bleeds through and wraps round the edges. */
  sss?: string
  /** Limits the subsurface effect to the white parts of this mask. */
  mask?: THREE.Texture
  rim?: THREE.Color
}

export function patch(material: THREE.MeshStandardMaterial, extra: Extras) {
  const { noise = 0, sss, mask, rim } = extra
  if (!noise && !sss && !rim) return material
  material.onBeforeCompile = (shader) => {
    if (noise) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWorldP;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;")
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWorldP;\n" + NOISE_GLSL)
        .replace("#include <map_fragment>", `#include <map_fragment>\ndiffuseColor.rgb *= 1.0 + (vFbm(vWorldP * 1.7) - 0.5) * ${noise.toFixed(3)} * 2.0;`)
    }
    if (rim) {
      shader.uniforms.uRim = { value: rim }
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uRim;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.5) * (0.25 + diffuseColor.rgb);")
    }
    if (sss) {
      shader.uniforms.uSss = { value: new THREE.Color(sss) }
      if (mask) shader.uniforms.uMask = { value: mask }
      const amount = mask ? "uSss * texture2D(uMask, vMapUv).r" : "uSss"
      const loop = (kind: "point" | "spot" | "directional") => {
        const NUM = { point: "NUM_POINT_LIGHTS", spot: "NUM_SPOT_LIGHTS", directional: "NUM_DIR_LIGHTS" }[kind]
        const Fn = { point: "getPointLightInfo", spot: "getSpotLightInfo", directional: "getDirectionalLightInfo" }[kind]
        const args = kind === "directional" ? "directionalLights[ i ], directLight" : `${kind}Lights[ i ], geometryPosition, directLight`
        return `
#if ${NUM} > 0
#pragma unroll_loop_start
for ( int i = 0; i < ${NUM}; i ++ ) {
  ${Fn}( ${args} );
  reflectedLight.directDiffuse += through( directLight, geometryNormal, geometryViewDir ) * diffuseColor.rgb * sssTint;
}
#pragma unroll_loop_end
#endif`
      }
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform vec3 uSss;${mask ? "\nuniform sampler2D uMask;" : ""}`)
        .replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>
vec3 through( const in IncidentLight l, const in vec3 n, const in vec3 v ) {
  float back = pow( clamp( dot( v, -normalize( l.direction + n * 0.4 ) ), 0.0, 1.0 ), 2.0 );
  float ndl = dot( n, l.direction );
  float wrap = clamp( ( ndl + 0.6 ) / 1.6, 0.0, 1.0 ) - clamp( ndl, 0.0, 1.0 );
  return l.color * ( back * 0.25 + wrap * 0.26 );
}`)
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n{ vec3 sssTint = ${amount};${loop("point")}${loop("spot")}${loop("directional")}\n}`)
    }
  }
  material.customProgramCacheKey = () => `${noise}|${sss ? 1 : 0}|${mask ? 1 : 0}|${rim ? 1 : 0}`
  return material
}
