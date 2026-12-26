import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
// World-space fBM grain (albedo and roughness) plus a Fresnel rim.
export function grain(m, scale = [8, 8, 8], tone = .12, rim = .06) {
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = `varying vec3 vW;
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1)),f.x),f.y),f.z);}
float fbm(vec3 p){return .57*vn(p)+.29*vn(p*2.03)+.14*vn(p*4.01);}
` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat n=fbm(vW*vec3(${scale.map(v => v.toFixed(1))}));diffuseColor.rgb*=1.+(n-.5)*${(tone * 2).toFixed(3)};`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(n-.5)*.3,.04,1.);')
      .replace('#include <opaque_fragment>', `outgoingLight+=vec3(.55,.65,1.)*pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.)*${rim.toFixed(3)};\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => [scale, tone, rim].join();
  return m;
}
export function normalMap(rx, ry) {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), d = x.createImageData(n, n), h = Float32Array.from({ length: n * n }, Math.random), H = (i, j) => h[((j + n) % n) * n + (i + n) % n];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d.data.set([128 + (H(i - 1, j) - H(i + 1, j)) * 60, 128 + (H(i, j - 1) - H(i, j + 1)) * 60, 255, 255], (j * n + i) * 4);
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t;
}
// GTAO + high-threshold bloom + ACES. Drops passes on slow GPUs; ?q=high or ?q=low forces a tier.
export function pipeline(renderer, scene, cam, mirror) {
  const q = new URLSearchParams(location.search).get('q');
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const ao = new GTAOPass(scene, cam, innerWidth, innerHeight), bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .25, .3, 1.15);
  ao.updateGtaoMaterial({ radius: .4, distanceExponent: 1.3, thickness: .8, scale: 1.3, samples: 16 }); ao.blendIntensity = 1;
  const ov = ao.overrideVisibility.bind(ao); ao.overrideVisibility = () => { ov(); scene.traverse(o => { if ((o.isMesh || o.isSprite) && o.material.transparent) o.visible = false; }); };
  [new RenderPass(scene, cam), ao, bloom, new OutputPass(), new ShaderPass({ uniforms: { tDiffuse: { value: null }, retro: { value: /[?&]clean/.test(location.search) ? 0 : 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;uniform float retro;varying vec2 u;float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}void main(){vec2 p=vec2(dFdx(u.x),dFdy(u.y))*2.;vec3 c=texture2D(tDiffuse,mix(u,(floor(u/p)+.5)*p,retro)).rgb;float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.08);c+=mix(vec3(-.006,.004,.022),vec3(.022,.006,-.014),smoothstep(.1,.7,l));c=mix(c,c*c*(3.-2.*c),.16);c*=1.-.36*smoothstep(.36,.92,length((u-.5)*vec2(1.1,1.)));c+=(fract(sin(dot(u,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;vec2 g=gl_FragCoord.xy/2.;float d=b2(.5*g)*.25+b2(g);c=mix(c,floor(c*36.+d)/36.,retro);gl_FragColor=vec4(c,1.);}' })].forEach(p => c.addPass(p));
  if (q === 'low' || (!q && innerWidth < 700)) ao.enabled = mirror.visible = false;
  if (q === 'ao') ao.output = GTAOPass.OUTPUT.Denoise;
  let n = 0, t0 = 0;
  return {
    size(w, h) { c.setPixelRatio(Math.min(devicePixelRatio, 1.5)); c.setSize(w, h); },
    render() {
      c.render(); if (q || document.hidden) return; const now = performance.now(); if (!t0) t0 = now;
      if (++n === 90) { if ((now - t0) / n > 28) { if (mirror.visible) mirror.visible = false; else if (ao.enabled) ao.enabled = false; else bloom.enabled = false; } n = 0; t0 = 0; }
    }
  };
}

// 02 normal map derived from a height canvas
export function heightNormal(src, k) {
  const w = src.width, h = src.height, s = src.getContext('2d').getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), d = x.createImageData(w, h), H = (i, j) => s[(((j + h) % h) * w + (i + w) % w) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const nx = (H(i - 1, j) - H(i + 1, j)) * k, ny = (H(i, j + 1) - H(i, j - 1)) * k, l = Math.hypot(nx, ny, 1); d.data.set([128 + 127 * nx / l, 128 + 127 * ny / l, 128 + 127 / l, 255], (j * w + i) * 4); }
  x.putImageData(d, 0, 0); return new THREE.CanvasTexture(c);
}
// Planked wood: albedo, plank-gap and grain normals, and a roughness map with worn polish and a dried mug ring
export function wood() {
  const make = fill => { const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const x = c.getContext('2d'); x.fillStyle = fill; x.fillRect(0, 0, 1024, 400); return [c, x]; };
  const [a, A] = make('#ddd'), [h, H] = make('#bbb'), [r, R] = make('#c8c8c8');
  for (let i = 0; i < 6; i++) {
    const y = i * 400 / 6, v = 228 + Math.random() * 22 | 0; A.fillStyle = `rgb(${v},${v},${v})`; A.fillRect(0, y, 1024, 67);
    for (let j = 0; j < 60; j++) { const gy = y + Math.random() * 67, b = Math.random() * 10 - 5, o = .03 + Math.random() * .1, lw = .5 + Math.random() * 1.3; for (const [x, rgb] of [[A, '60,45,30'], [H, '0,0,0']]) { x.strokeStyle = `rgba(${rgb},${o})`; x.lineWidth = lw; x.beginPath(); x.moveTo(0, gy); x.bezierCurveTo(300, gy + b, 650, gy - b, 1024, gy + b / 2); x.stroke(); } }
    const s = Math.random() * 1024; for (const [x, c] of [[A, '#24170e'], [H, '#000'], [R, '#eee']]) { x.fillStyle = c; x.fillRect(0, y, 1024, 3); x.fillRect(s, y, 2, 67); }
  }
  for (const [x, y, s] of [[512, 340, 210], [760, 280, 130], [250, 300, 150], [160, 150, 110], [860, 90, 100]]) { const g = R.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(30,30,30,.95)'); g.addColorStop(.6, 'rgba(40,40,40,.7)'); g.addColorStop(1, 'rgba(40,40,40,0)'); R.fillStyle = g; R.fillRect(x - s, y - s, s * 2, s * 2); }
  R.strokeStyle = '#111'; R.lineWidth = 4; R.beginPath(); R.arc(330, 325, 26, .3, 5.9); R.stroke();
  const map = new THREE.CanvasTexture(a); map.colorSpace = THREE.SRGBColorSpace;
  const out = { map, normal: heightNormal(h, 1.4), rough: new THREE.CanvasTexture(r) };
  Object.values(out).forEach(t => t.anisotropy = 16); return out;
}
// 07 planar reflection: only the polished parts of the desk mirror, blurred, stronger at grazing angles
export function deskMirror(mask) {
  const m = new Reflector(new THREE.PlaneGeometry(9.5, 3.6), { textureWidth: 768, textureHeight: 768, color: 0xffffff, shader: {
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, mask: { value: null } },
    vertexShader: 'uniform mat4 textureMatrix;varying vec4 vP;varying vec2 vM;varying vec3 vW;void main(){vP=textureMatrix*vec4(position,1.);vM=uv;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse,mask;uniform vec3 color;varying vec4 vP;varying vec2 vM;varying vec3 vW;void main(){float g=1.-texture2D(mask,vM).g;vec3 c=vec3(0.);for(int i=0;i<12;i++){float a=float(i)*2.4,r=sqrt(float(i)+.5)*.0022;c+=texture2DProj(tDiffuse,vP+vec4(cos(a)*r,sin(a)*r,0.,0.)*vP.w).rgb;}float f=.35+.65*pow(1.-abs(normalize(cameraPosition-vW).y),3.);gl_FragColor=vec4(c/12.*color,g*g*f*.4);}'
  } });
  m.material.uniforms.mask.value = mask; m.material.transparent = true; m.material.depthWrite = false; m.renderOrder = -1; m.raycast = () => {};
  m.rotation.x = -Math.PI / 2; m.position.set(0, .0008, .15); return m;
}
// 10 soft light cone with drifting dust
export function lightCone() {
  const m = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(0xffe14d) }, t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 n,v,w;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform vec3 c;uniform float t;varying vec3 n,v,w;void main(){float s=pow(abs(dot(normalize(n),normalize(v))),2.5);float d=.8+.2*sin(w.x*23.+t)*sin(w.y*17.-t*.7)*sin(w.z*29.);gl_FragColor=vec4(c,.13*s*smoothstep(0.,2.3,w.y)*d);}' });
  m.color = m.uniforms.c.value; return m;
}
