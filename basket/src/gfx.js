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
    this.q = LEVELS[level] || LEVELS.media; this.level = level; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.q.bloom, powerPreference: 'high-performance', stencil: false }); r.shadowMap.enabled = !!this.q.shadow; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.debug.checkShaderErrors = /[?&]q=/.test(location.search); // chiedere gli errori a ogni shader ferma la pagina: si fa solo nelle prove
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(44, 1, .08, 140); this.scale = 1; this.expo = 1.0;
    if (this.q.bloom) { r.toneMapping = THREE.NoToneMapping; const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q.msaa }); const c = this.comp = new EffectComposer(r, rt); this.rp = new RenderPass(this.scene, this.cam); c.addPass(this.rp); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .62, 1.0); c.addPass(this.bloom); this.fin = new ShaderPass(Final); c.addPass(this.fin); }
    else { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; }
    this.size();
  }
  /** Vera se la scheda grafica di questa scena risponde ancora. */
  vivo() { return !!this.level && !this.r.getContext().isContextLost(); }
  size() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, this.q.px, Math.sqrt(this.q.max / (w * h))) * this.scale; // sugli schermi 4K non serve disegnare otto milioni di pixel
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.comp) { this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.bloom.resolution?.set(w * pr / 2, h * pr / 2); } this.W = w * pr; this.H = h * pr; }
  /** Prepara gli shader in parallelo, senza fermare la pagina: la prima volta su un computer possono volerci diversi secondi. */
  async prepara() { const r = this.r, o = r.getRenderTarget(); r.setRenderTarget(this.comp ? this.comp.renderTarget1 : null); let p; try { p = r.compileAsync(this.scene, this.cam); } finally { r.setRenderTarget(o); } await Promise.race([p, new Promise(k => setTimeout(k, 15000))]); }
  render(arena, hide) { this.r.info.reset(); this.r.shadowMap.autoUpdate = true; if (arena) arena.reflect(this.cam, this.W, this.H, hide); if (this.comp) { this.rp.camera = this.cam; this.fin.uniforms.uT.value = (performance.now() % 1000) / 1000; this.comp.render(); } else this.r.render(this.scene, this.cam); }
  /** Il battito dello schermo. Torna true se questo giro si salta: sugli schermi da 120 o 144 Hz, quando la scheda non ce la fa a tenerli, un passo regolare a meta' e' piu' fluido di uno che balla, e scalda meno. */
  battito(t, mano) {
    const b = this.bt ||= { P: 16.7, L: [], n: 1, k: 0, mano }, d = t - b.t; b.t = t; if (d > 2 && d < 60) { b.L.push(d); if (b.L.length > 60) { const p = b.L.sort((x, y) => x - y)[15]; b.L = []; if (p < b.P - .4) { b.P = b.lo && Math.abs(b.lo - p) < .6 ? p : b.P; b.lo = p; } if (b.P < 11.5 && b.n === 1 && (b.mano || b.P < 5.5)) this.dimezza(); } }
    return b.n > 1 && ++b.k % b.n > 0;
  }
  dimezza() { const b = this.bt; b.n = Math.max(2, Math.round(16.7 / b.P)); this.ad = null; }
  /** Tiene il passo dello schermo. Guarda la media e i fotogrammi in ritardo: se il dispositivo fatica, anche a partita inoltrata perche' si scalda, abbassa un po' la risoluzione; la rialza solo dopo un bel pezzo di calma, sempre piu' di rado se non regge. */
  adapt(ms, dt) {
    const b = this.bt, base = b && b.P < 11.5 ? b.P * b.n : 16.7, a = this.ad ||= { n: 0, t: 0, wait: 1, calm: 0, top: 1, pausa: 14, T: base, male: 0, no: 0 }; if ((a.wait -= dt) > 0) return; const alto = b && b.P < 11.5 && b.n === 1; if (alto) a.T = base; a.n++; a.t += ms; if (a.t < 1200 && !(a.t > 450 && a.t / a.n > a.T * 1.45)) return; // se va molto piano reagisce subito
    const m = a.t / a.n, S = this.scale, k = m / a.T; a.n = a.t = 0; const set = (v) => { this.scale = v; this.size(); a.wait = .4; a.calm = 0; a.male = 0; };
    if (k < .9) { a.T = Math.max(base, m); a.m0 = 0; return; } // lo schermo e' tornato piu' veloce
    if (k > 1.022) {
      a.calm = 0; if (++a.male < (k > 1.10 ? alto ? 2 : 1 : 3)) return; if (alto) return this.dimezza();
      if (a.up) { a.top = Math.min(a.top, S - .05); a.pausa = Math.min(240, a.pausa * 2); a.up = false; }
      if (a.m0 && m - a.T > (a.m0 - a.T) * .7 && ++a.no >= 2) { a.no = 0; a.m0 = 0; a.T = m; set(Math.max(S, a.s0)); return; } // abbassare non serve (schermo a 30 Hz, risparmio energetico): torna com'era e tiene questo passo
      if (!a.m0) { a.s0 = S; a.no = 0; } a.m0 = m; if (S > .5) set(Math.max(.5, S * Math.min(.94, Math.max(.76, Math.sqrt(a.T * .94 / m)))));
    } else { a.male = 0; a.m0 = 0; a.calm += 1.2; if (a.up && a.calm > 6) a.up = false; if (S < a.top - .01 && a.calm > a.pausa) { set(Math.min(a.top, S + .06)); a.up = true; } }
  }
}
