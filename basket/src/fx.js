// Effetti visivi leggeri: polvere, scintille, gocce, coriandoli di luce e anelli a terra.
// Numero fisso di elementi, due sole chiamate di disegno: il movimento lo calcola la scheda grafica.
import * as THREE from 'three';
const N = 420, M = 10, rnd = (a, b) => a + Math.random() * (b - a), col = (c) => c && c.isColor ? c : new THREE.Color(c);

export class Effects {
  constructor(parent, k = 1) {
    this.k = k; this.t = 0; this.i = 0; this.j = 0; this.end = 0; this.rend = 0; const u = this.u = { uT: { value: 0 } };
    const mk = (n, names, vs, fs, extra) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; const A = {}; for (const m of names) { A[m] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(m === names[0] ? -99 : 0), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(m, A[m]); }
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: vs, fragmentShader: fs, ...extra })); m.frustumCulled = false; m.visible = false; parent.add(m); m.A = A; return m; };
    // a: punto di partenza e istante di nascita · b: velocita' e durata · c: colore e opacita' (negativa = luce che si somma) · d: misura, gravita', attrito, allungamento
    this.p = mk(N, ['a', 'b', 'c', 'd'], `attribute vec4 a,b,c,d; uniform float uT; varying vec2 vP; varying vec4 vC; varying float vA;
      void main(){ float t = uT-a.w, q = t/max(b.w,.001); vP = position.xy; vC = c; if(q<0.||q>=1.){ gl_Position = vec4(2.,2.,2.,1.); return; }
        float e = exp(-d.z*t); vec3 p = a.xyz + b.xyz*(d.z>.01?(1.-e)/d.z:t); p.y -= .5*d.y*t*t; vec3 v = b.xyz*e - vec3(0.,d.y*t,0.); p.y = max(p.y,.015);
        bool lit = c.w<0.; float s = d.x*(lit||d.w>0.?1.-q*.6:1.+q*2.2); vA = lit?(1.-q)*(1.-q*.3):(1.-q)*min(1.,q*8.+.35); vec4 m = viewMatrix*vec4(p,1.);
        if(d.w>0.){ vec2 w = (viewMatrix*vec4(v,0.)).xy; float l = length(w); w = l>.01?w/l:vec2(0.,1.); m.xy += w*position.y*(s+d.w*length(v)) + vec2(w.y,-w.x)*position.x*s; } else m.xy += position.xy*s;
        gl_Position = projectionMatrix*m; }`, `varying vec2 vP; varying vec4 vC; varying float vA; void main(){ float r = 1.-length(vP); if(r<=0.) discard; float al = smoothstep(0.,.85,r)*vA*abs(vC.w); gl_FragColor = vec4(vC.rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb*al, vC.w<0.?0.:al); }`, {}); this.p.renderOrder = 6;
    // a: centro (x,z), nascita, durata · b: raggio iniziale, finale, spessore, opacita' · c: colore
    this.r = mk(M, ['a', 'b', 'c'], `attribute vec4 a,b,c; uniform float uT; varying vec2 vP; varying vec4 vC; varying vec3 vR;
      void main(){ float q = (uT-a.z)/max(a.w,.001); vC = c; vP = position.xy; if(a.z<-90.||q<0.||q>=1.){ gl_Position = vec4(2.,2.,2.,1.); return; } float e = 1.-pow(1.-q,3.), R = mix(b.x,b.y,e); vR = vec3(R, b.z*(1.-q*.6), (1.-q)*b.w); float s = b.y+b.z; vP *= s;
        gl_Position = projectionMatrix*viewMatrix*vec4(a.x+position.x*s,.012,a.y-position.y*s,1.); }`, `varying vec2 vP; varying vec4 vC; varying vec3 vR; void main(){ float d = abs(length(vP)-vR.x)/vR.y; if(d>=1.) discard; float al = (1.-d)*(1.-d)*vR.z; gl_FragColor = vec4(vC.rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb*al, al*.35); }`, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); this.r.renderOrder = 2;
  }
  update(dt) { this.t += dt; this.u.uT.value = this.t; this.p.visible = this.t < this.end; this.r.visible = this.t < this.rend; }
  add(x, y, z, vx, vy, vz, life, c, al, size, g = 0, drag = 0, st = 0) {
    const i = this.i; this.i = (i + 1) % N; const { a, b, c: C, d } = this.p.A; a.setXYZW(i, x, y, z, this.t); b.setXYZW(i, vx, vy, vz, life); C.setXYZW(i, c.r, c.g, c.b, al); d.setXYZW(i, size, g, drag, st); for (const n of [a, b, C, d]) n.needsUpdate = true; this.end = Math.max(this.end, this.t + life);
  }
  n(k) { return Math.max(1, Math.round(k * this.k)); }

  // ---------------------------------------------------------------- effetti pronti
  /** Sbuffo di polvere sotto le scarpe. (dx, dz): verso in cui scivola il piede. */
  dust(x, z, k = 1, dx = 0, dz = 0) { const c = this.cD ||= col('#fff4e2'); for (let i = this.n(3 + 6 * k); i--;) { const a = rnd(0, 6.283), v = rnd(.25, .95) * (.6 + k * .7); this.add(x + Math.cos(a) * .06, .03, z + Math.sin(a) * .06, Math.cos(a) * v + dx * .5, rnd(.08, .40), Math.sin(a) * v + dz * .5, rnd(.32, .62), c, .20 + .14 * k, rnd(.045, .085) * (.8 + k * .5), -.15, 4.2); } }
  /** Scintille o schegge di luce che partono da un punto. */
  spark(x, y, z, k = 1, c = '#ffb45a', up = .4) { const C = col(c); for (let i = this.n(4 + 11 * k); i--;) { const a = rnd(0, 6.283), e = rnd(-.7, 1), v = rnd(1.1, 3.6) * (.55 + k * .5), h = Math.sqrt(1 - e * e * .8); this.add(x, y, z, Math.cos(a) * h * v, e * v + up, Math.sin(a) * h * v, rnd(.24, .55), C, -rnd(.9, 1.5), rnd(.014, .026), 9.8, 1.4, .020); } }
  /** Gocce di sudore dopo un contatto. */
  sweat(x, y, z, dx, dz, k = 1) { const c = this.cW ||= col('#e8f2ff'); for (let i = this.n(3 + 6 * k); i--;) { const v = rnd(.5, 2.2); this.add(x + rnd(-.06, .06), y + rnd(-.1, .12), z + rnd(-.06, .06), dx * v + rnd(-1, 1), rnd(.6, 2.2), dz * v + rnd(-1, 1), rnd(.28, .5), c, .85, rnd(.011, .018), 9.8, .8, .012); } }
  /** Festa di luci con i colori della squadra. */
  burst(x, y, z, c1, c2, k = 1) { const A = col(c1), B = col(c2); for (let i = this.n(10 + 34 * k); i--;) { const a = rnd(0, 6.283), v = rnd(.7, 2.6) * (.6 + k * .55); this.add(x + Math.cos(a) * .12, y + rnd(-.15, .1), z + Math.sin(a) * .12, Math.cos(a) * v, rnd(-.6, 2.2) * (.6 + k * .4), Math.sin(a) * v, rnd(.50, 1.1), i & 1 ? A : B, -rnd(.9, 1.6), rnd(.022, .044), 3.4, 1.9, .016); } }
  /** Scia della palla: da chiamare a ogni fotogramma. */
  trail(x, y, z, c, k = 1) { this.add(x + rnd(-.03, .03), y + rnd(-.03, .03), z + rnd(-.03, .03), rnd(-.1, .1), rnd(-.1, .1), rnd(-.1, .1), .30, col(c), -.20 * k, .085, 0, 1); }
  /** Anello che si allarga sul parquet. */
  ring(x, z, c, r0 = .3, r1 = 1.3, life = .45, w = .07, al = .9) { const j = this.j; this.j = (j + 1) % M; const { a, b, c: C } = this.r.A, q = col(c); a.setXYZW(j, x, z, this.t, life); b.setXYZW(j, r0, r1, w, al); C.setXYZW(j, q.r, q.g, q.b, 1); for (const n of [a, b, C]) n.needsUpdate = true; this.rend = Math.max(this.rend, this.t + life); }
  dispose() { for (const m of [this.p, this.r]) { m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); } }
}
