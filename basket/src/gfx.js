// Renderer, livelli di qualita', bagliori e uscita a schermo.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/addons/postprocessing/ShaderPass.js';

export const LEVELS = {
  alta: { name: 'Alta', px: 1.75, max: 4.2e6, msaa: 4, shadow: 2048, reflect: .5, bloom: true, floor: 2048, crowd: 1, fx: 1, beams: true, aniso: 12, char: 'high', skin: 1024, kit: 1024 },
  media: { name: 'Media', px: 1.25, max: 2.6e6, msaa: 4, shadow: 1024, reflect: .3, bloom: true, floor: 1536, crowd: 1.05, fx: .7, beams: true, aniso: 8, char: 'high', skin: 512, kit: 768 },
  bassa: { name: 'Bassa', px: 1, max: 1.6e6, msaa: 0, shadow: 1024, reflect: 0, bloom: false, floor: 1024, crowd: 1.3, fx: .45, beams: false, aniso: 4, char: 'low', skin: 512, kit: 512 },
};
const Final = { uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uV: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  // tono cinematografico (ACES), contrasto leggero, vignettatura e grana
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT,uV; varying vec2 vUv;
    vec3 RRT(vec3 v){ vec3 a = v*(v+.0245786)-.000090537; vec3 b = v*(.983729*v+.4329510)+.238081; return a/b; }
    vec3 aces(vec3 c){ const mat3 I = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), O = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c *= 1./.6; return clamp(O*RRT(I*c),0.,1.); }
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uT)*43758.5453); }
    void main(){ vec3 c = max(texture2D(tDiffuse,vUv).rgb,0.); vec2 q = vUv-.5; c *= mix(1.,smoothstep(.95,.25,length(q*vec2(1.,.92))),.42*uV); c = aces(c); c = mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); c += (h(gl_FragCoord.xy)-.5)*.014*uV; gl_FragColor = vec4(c,1.); }` };

export class Gfx {
  constructor(canvas, level) {
    this.q = LEVELS[level] || LEVELS.media; this.level = level; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.q.bloom, powerPreference: 'high-performance', stencil: false }); r.shadowMap.enabled = !!this.q.shadow; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(44, 1, .08, 140); this.scale = 1; this.expo = 1.0;
    if (this.q.bloom) { r.toneMapping = THREE.NoToneMapping; const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q.msaa }); const c = this.comp = new EffectComposer(r, rt); this.rp = new RenderPass(this.scene, this.cam); c.addPass(this.rp); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .62, 1.0); c.addPass(this.bloom); this.fin = new ShaderPass(Final); c.addPass(this.fin); }
    else { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; }
    this.size();
  }
  size() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, this.q.px, Math.sqrt(this.q.max / (w * h))) * this.scale; // sugli schermi 4K non serve disegnare otto milioni di pixel
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.comp) { this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.bloom.resolution?.set(w * pr / 2, h * pr / 2); } this.W = w * pr; this.H = h * pr; }
  render(arena, hide) { this.r.info.reset(); this.r.shadowMap.autoUpdate = true; if (arena) arena.reflect(this.cam, this.W, this.H, hide); if (this.comp) { this.rp.camera = this.cam; this.fin.uniforms.uT.value = (performance.now() % 1000) / 1000; this.comp.render(); } else this.r.render(this.scene, this.cam); }
  /** Tiene i 60 fotogrammi al secondo: se il dispositivo fatica abbassa la risoluzione, poi riprova a rialzarla con prudenza. */
  adapt(ms, dt) {
    const a = this.ad ||= { n: 0, t: 0, wait: 1, calm: 0, top: 1, tries: 0 }; if ((a.wait -= dt) > 0) return; a.n++; a.t += ms; if (a.t < 1400 && !(a.t > 450 && a.t / a.n > 24)) return; // se va molto piano reagisce subito
    const m = a.t / a.n, S = this.scale; a.n = a.t = 0;
    const set = (v) => { this.scale = v; this.size(); a.wait = .4; a.calm = 0; };
    if (m > 18.4 && S > .5) { if (a.up) { a.top = Math.min(a.top, S - .05); a.up = false; } if (a.m0 && m > a.m0 * .96 && ++a.tries >= 2) { a.tries = -99; a.wait = 1e9; set(Math.max(S, a.s0)); a.wait = 1e9; return; } if (!a.m0) a.s0 = S; a.m0 = m; set(Math.max(.5, S * Math.min(.93, Math.max(.76, Math.sqrt(16 / m))))); } // se abbassare non serve (schermo a 30 Hz, risparmio energetico) torna com'era
    else if (m <= 18.4) { a.m0 = 0; a.tries = 0; a.calm += 1.4; a.up = false; if (S < a.top - .01 && a.calm > 11) { set(Math.min(a.top, S + .07)); a.up = true; } }
  }
}
