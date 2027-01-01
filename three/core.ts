import * as THREE from 'three'

/**
 * The atrium's AI core: a mind made of light, held in three titanium gimbal rings and projected from
 * the plinth. Particles form its shell, a lattice inside carries travelling signals, and a brighter
 * "iris" follows the visitor. A shield of hexagonal plates, orbiting light trails and a projected dial
 * surround it, arcs of energy jump to its rings, and the room's own lights answer it (see `light`). One ring carries tick marks that light up as its facts are found.
 *
 * Everything animates in shaders from a handful of uniforms, so the CPU cost per frame is tiny.
 */
const CYAN = new THREE.Color(0.42, 0.86, 0.9)
const WARM = new THREE.Color(1.0, 0.86, 0.7)
/** pressed, it heats up: cyan, then white-hot, then gold */
const WHITE = new THREE.Color(1.3, 1.25, 1.1)
const GOLD = new THREE.Color(1.45, 0.56, 0.07)
const TICKS = 72
/** top of the plinth's basalt boss, where the projection starts */
const BOSS_Y = 0.57
const OPEN_SECONDS = 1.3
const STAY_OPEN = 4

const SHELL_VERT = /* glsl */`
  attribute vec4 aSeed;
  uniform float uTime, uAssemble, uOpen, uPulse, uPx;
  uniform vec3 uGaze;
  varying float vGlow; varying float vWarm;
  void main() {
    vec3 dir = position;
    // most particles sit on the shell, the rest fill the volume sparsely
    float depth = aSeed.x < 0.8 ? 1.0 : 0.3 + 0.65 * fract(aSeed.x * 37.0);
    float n = (sin(dir.x * 4.0 + uTime * 0.7) + sin(dir.y * 5.0 - uTime * 0.55) + sin(dir.z * 4.5 + uTime * 0.45)) / 3.0;
    float r = depth * (1.0 + 0.055 * n + 0.018 * sin(uTime * 1.1));
    float facing = dot(dir, uGaze);
    // a tap sends a wave round the shell from the point facing the visitor
    float off = (acos(clamp(facing, -1.0, 1.0)) - uPulse * 2.6) * 3.2;   // squared by hand: pow() of a negative is NaN
    float band = exp(-off * off) * exp(-uPulse * 0.9);
    r += 0.15 * band;
    vec3 p = dir * r;
    // opening: the shell parts into five counter-turning bands
    float b = floor((dir.y * 0.5 + 0.5) * 4.999);
    float a = uOpen * 1.5 * (mod(b, 2.0) < 0.5 ? 1.0 : -1.0) + uTime * 0.06;
    p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz * (1.0 + 0.42 * uOpen);
    p.y += (b - 2.0) * 0.24 * uOpen;
    // power-up: particles rise out of the projector in a spiral and settle into place
    float k = smoothstep(0.0, 1.0, clamp(uAssemble * 1.7 - aSeed.y * 0.7, 0.0, 1.0));
    float ang = aSeed.z * 6.283 + (1.0 - k) * 5.0;
    vec3 from = vec3(cos(ang) * (0.15 + 0.5 * aSeed.w), -1.5 + aSeed.w * 1.1, sin(ang) * (0.15 + 0.5 * aSeed.w));
    p = mix(from, p, k);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float iris = smoothstep(0.8, 1.0, facing) * (1.0 - uOpen);
    float front = 0.45 + 0.55 * smoothstep(-0.6, 0.8, normalize((modelViewMatrix * vec4(dir, 0.0)).xyz).z);
    vGlow = (0.36 + 0.62 * aSeed.w) * front + 1.1 * iris + 2.2 * band + 0.5 * uOpen;
    vGlow *= smoothstep(0.0, 0.15, uAssemble);
    vWarm = clamp(iris * 0.9 + uOpen * 0.5 + (aSeed.z > 0.9 ? 0.8 : 0.0), 0.0, 1.0);
    gl_PointSize = uPx * (0.55 + 0.75 * aSeed.w + 0.8 * iris + 0.9 * band) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`
const SHELL_FRAG = /* glsl */`
  uniform vec3 uCool, uWarm;
  varying float vGlow; varying float vWarm;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.15, d);
    gl_FragColor = vec4(mix(uCool, uWarm, vWarm) * vGlow * a, 1.0);
  }`

/** Jagged noise for discharges: straight segments between random points, so lines kink instead of curving. */
const JAG = /* glsl */`
  float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float jag(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y) * 2.0 - 1.0;
  }
  float kink(vec2 p) { return 0.55 * jag(p) + 0.3 * jag(p * 2.7 + 7.0) + 0.16 * jag(p * 6.1 + 3.0); }`

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false } as const

export class AiCore {
  readonly group = new THREE.Group()
  /** pick target, in place of the large invisible volume authored in the world file */
  readonly hit: THREE.Mesh
  /** fired once each time the core has fully opened */
  onOpened: (() => void) | null = null

  /** what the room does in answer: how far its own lights are up (0..1), and how strongly the core lights it */
  readonly light = { room: 1, glow: 0, tint: new THREE.Color() }
  get position() { return this.orb.position }

  private orb = new THREE.Group()
  private rings: THREE.Group[] = []
  private ticks: THREE.InstancedMesh
  private beam: THREE.Mesh
  private dial: THREE.Mesh
  private arcs: THREE.Mesh
  private metal: THREE.MeshStandardMaterial
  private u = {
    uTime: { value: 0 }, uAssemble: { value: 0 }, uOpen: { value: 0 }, uPulse: { value: 9 }, uPx: { value: 20 }, uBase: { value: -2.1 },
    uGaze: { value: new THREE.Vector3(0, 0, 1) }, uCool: { value: CYAN.clone() }, uWarm: { value: WARM },
  }
  private gazeT = new THREE.Vector3(0, 0, 1)
  private still = false
  private charging = false
  private openLeft = 0
  private disposables: { dispose: () => void }[] = []

  constructor(lowQuality: boolean) {
    const keep = <T extends { dispose: () => void }>(o: T) => { this.disposables.push(o); return o }

    // --- shell ---
    const n = lowQuality ? 2600 : 5200
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n
      const r = Math.sqrt(1 - y * y)
      const a = i * 2.399963
      pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3)
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1
    }
    const sg = keep(new THREE.BufferGeometry())
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    sg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    sg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2)
    this.orb.add(new THREE.Points(sg, keep(new THREE.ShaderMaterial({ ...additive, uniforms: this.u, vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG }))))

    // --- lattice: a small network with signals running along its links ---
    const ico = new THREE.IcosahedronGeometry(0.66, 2)
    const lg = keep(new THREE.WireframeGeometry(ico))
    ico.dispose()
    const lattice = new THREE.LineSegments(lg, keep(new THREE.ShaderMaterial({
      ...additive, uniforms: this.u,
      vertexShader: /* glsl */`
        uniform float uTime, uAssemble, uOpen; varying float vS;
        void main() {
          vec3 d = normalize(position);
          float w = sin(d.x * 7.0 + uTime * 1.3) * sin(d.y * 6.0 - uTime * 1.0) * sin(d.z * 8.0 + uTime * 0.8);
          vS = (0.05 + 0.9 * pow(max(w, 0.0), 2.0)) * smoothstep(0.55, 1.0, uAssemble) * (1.0 + 1.5 * uOpen);
          float a = -uTime * 0.12;
          vec3 p = position * (0.9 + 0.1 * uAssemble - 0.25 * uOpen);
          p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'uniform vec3 uCool; varying float vS; void main() { gl_FragColor = vec4(uCool * vS, 1.0); }',
    })))

    // --- heart: a soft light that always faces the camera ---
    const pg = keep(new THREE.PlaneGeometry(2, 2))
    const heart = new THREE.Mesh(pg, keep(new THREE.ShaderMaterial({
      ...additive, uniforms: this.u,
      vertexShader: /* glsl */`
        uniform float uOpen; varying vec2 vP;
        void main() {
          vP = position.xy;
          float s = length(modelMatrix[0].xyz) * (0.62 + 0.5 * uOpen);
          gl_Position = projectionMatrix * (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(position.xy * s, 0.0, 0.0));
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uCool, uWarm; uniform float uTime, uAssemble, uOpen, uPulse; varying vec2 vP;
        void main() {
          float d = length(vP);
          float core = exp(-d * d * 42.0), halo = exp(-d * d * 7.0) * smoothstep(1.0, 0.6, d);
          float e = smoothstep(0.3, 1.0, uAssemble) * (0.75 + 0.12 * sin(uTime * 1.1) + 1.2 * exp(-uPulse * 2.5) + 2.0 * uOpen);
          gl_FragColor = vec4((uWarm * core * 1.8 + mix(uCool, uWarm, 0.45) * halo * 0.5) * e, 1.0);
        }`,
    })))
    heart.frustumCulled = false
    this.orb.add(lattice, heart)

    // --- gimbal: three real titanium rings, rectangular in section so their edges catch the light ---
    this.metal = keep(new THREE.MeshStandardMaterial({ color: new THREE.Color('#c3c9cc'), metalness: 1, roughness: 0.26, envMapIntensity: 1.3 }))
    const segs = lowQuality ? 96 : 160
    for (const [r, h, t] of [[1.24, 0.035, 0.016], [1.42, 0.06, 0.02], [1.62, 0.026, 0.014]] as const) {
      const g = keep(new THREE.LatheGeometry([[r - t, -h], [r + t, -h], [r + t, h], [r - t, h], [r - t, -h]].map(([x, y]) => new THREE.Vector2(x, y)), segs).toNonIndexed())
      g.computeVertexNormals()
      const ring = new THREE.Group()
      ring.add(new THREE.Mesh(g, this.metal))
      this.rings.push(ring)
      this.orb.add(ring)
    }
    // progress marks on the widest band
    const tg = keep(new THREE.BoxGeometry(0.012, 0.075, 0.03))
    this.ticks = new THREE.InstancedMesh(tg, keep(new THREE.MeshBasicMaterial({ fog: false })), TICKS)
    const d = new THREE.Object3D()
    for (let i = 0; i < TICKS; i++) {
      const a = i / TICKS * Math.PI * 2
      d.position.set(Math.cos(a) * 1.446, 0, Math.sin(a) * 1.446)
      d.rotation.y = -a
      d.updateMatrix()
      this.ticks.setMatrixAt(i, d.matrix)
    }
    this.ticks.frustumCulled = false
    this.rings[1].add(this.ticks)
    this.setProgress(0, 1)

    // --- shield: hexagonal plates that light up near the iris, in drifting patches, and as a tap passes ---
    const plates = lowQuality ? 150 : 240
    const shield = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(lowQuality ? 0.118 : 0.094, 6)), keep(new THREE.ShaderMaterial({
      ...additive, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: /* glsl */`
        uniform float uTime, uAssemble, uOpen, uPulse; uniform vec3 uGaze; varying vec2 vQ; varying float vL;
        void main() {
          vec3 c = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, d = normalize(c);
          float facing = dot(d, uGaze);
          float off = (acos(clamp(facing, -1.0, 1.0)) - uPulse * 2.6) * 3.0;
          float wave = exp(-off * off) * exp(-uPulse * 0.9);
          float drift = max(0.0, sin(d.x * 3.1 + uTime * 0.5) * sin(d.y * 3.7 - uTime * 0.37) * sin(d.z * 2.9 + uTime * 0.43));
          float near = smoothstep(-0.2, 0.7, (viewMatrix * modelMatrix * vec4(d, 0.0)).z);
          vL = (0.035 + 0.9 * drift * drift + 0.16 * smoothstep(0.75, 1.0, facing) + 1.1 * wave) * (0.3 + 0.7 * near);
          vL *= smoothstep(0.75, 1.0, uAssemble + 0.1 * sin(d.y * 9.0)) * (1.0 - 0.5 * uOpen);
          vQ = position.xy / POSITION_R;
          vec3 p = (instanceMatrix * vec4(position, 1.0)).xyz + d * (0.1 * wave + 0.75 * uOpen + 0.5 * (1.0 - uAssemble));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`.replace('POSITION_R', lowQuality ? '0.118' : '0.094'),
      fragmentShader: /* glsl */`
        uniform vec3 uCool; varying vec2 vQ; varying float vL;
        void main() {
          vec2 q = abs(vQ);
          float h = max(q.y, q.x * 0.866 + q.y * 0.5) / 0.866;   // 1 on the hexagon's edge
          float line = smoothstep(0.74, 0.84, h) * (1.0 - smoothstep(0.9, 0.98, h));
          gl_FragColor = vec4(uCool * vL * (line + 0.16), 1.0);
        }`,
    })), plates)
    const at = new THREE.Object3D()
    for (let i = 0; i < plates; i++) {
      const y = 1 - 2 * (i + 0.5) / plates
      const r = Math.sqrt(1 - y * y)
      at.position.set(Math.cos(i * 2.399963) * r, y, Math.sin(i * 2.399963) * r).multiplyScalar(1.13)
      at.lookAt(0, 0, 0)
      at.updateMatrix()
      shield.setMatrixAt(i, at.matrix)
    }
    shield.frustumCulled = false
    this.disposables.push(shield)
    this.orb.add(shield)

    // --- light trails: bright heads racing round the core, each pulling a long fading tail ---
    for (const [r, x, z, speed, offset] of [[1.3, 1.15, 0.4, 0.23, 0], [1.34, -0.7, -0.9, -0.17, 0.4], [1.52, 0.35, 1.0, 0.13, 0.7]] as const) {
      const g = keep(new THREE.TorusGeometry(r, 0.007, 5, lowQuality ? 120 : 200))
      const m = new THREE.Mesh(g, keep(new THREE.ShaderMaterial({
        ...additive, uniforms: { ...this.u, uSpeed: { value: speed }, uOffset: { value: offset } },
        vertexShader: 'varying float vT; void main() { vT = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */`
          uniform vec3 uCool, uWarm; uniform float uTime, uAssemble, uOpen, uPulse, uSpeed, uOffset; varying float vT;
          void main() {
            float k = fract((uSpeed > 0.0 ? vT : 1.0 - vT) - uTime * abs(uSpeed) - uOffset);
            float tail = k * k * k;
            float head = smoothstep(0.975, 0.995, k);
            float e = smoothstep(0.6, 1.0, uAssemble) * (1.0 + 1.2 * exp(-uPulse * 1.6) + 1.5 * uOpen);
            gl_FragColor = vec4((uCool * (0.04 + 0.75 * tail) + uWarm * head * 2.2) * e, 1.0);
          }`,
      })))
      m.rotation.set(x, 0, z)
      this.orb.add(m)
    }

    // --- energy arcs: short-lived discharges from the core to its rings, and down to the projector ---
    const bolts = lowQuality ? 8 : 12, SEG = lowQuality ? 20 : 32
    const ap: number[] = [], ai: number[] = []
    for (let i = 0; i < bolts; i++) {
      for (let j = 0; j <= SEG; j++) {
        ap.push(j / SEG, -1, i, j / SEG, 1, i)
        if (j < SEG) { const o = (i * (SEG + 1) + j) * 2; ai.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
      }
    }
    const ag = keep(new THREE.BufferGeometry())
    ag.setAttribute('position', new THREE.Float32BufferAttribute(ap, 3))   // (along, side, which arc)
    ag.setIndex(ai)
    this.arcs = new THREE.Mesh(ag, keep(new THREE.ShaderMaterial({
      ...additive, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: /* glsl */`
        uniform float uTime, uAssemble, uOpen, uPulse, uBase; varying float vSide, vS, vE;
        float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f) * 2.0 - 1.0; }
        vec3 dirOf(float n) { return normalize(vec3(hash(n), hash(n + 1.7), hash(n + 3.1)) * 2.0 - 1.0 + 0.001); }
        vec3 A, B, U, V; float id;
        vec3 path(float s) {
          float amp = 0.17 * sin(3.14159 * clamp(s, 0.0, 1.0));
          float t = uTime * 5.0;
          float a = noise(s * 5.0 + id + t) + 0.55 * noise(s * 13.0 - id - t * 1.6);
          float b = noise(s * 5.0 - id * 1.3 - t) + 0.55 * noise(s * 13.0 + id * 1.3 + t * 1.4);
          return mix(A, B, s) + (U * a + V * b) * amp;
        }
        void main() {
          float i = position.z, s = position.x;
          float clock = uTime * (0.55 + 0.25 * hash(i + 5.0)) + hash(i + 9.0);
          float life = fract(clock);
          id = floor(clock) * 7.31 + i * 31.7;
          vec3 d = dirOf(id);
          bool down = i < 3.0;
          A = down ? vec3(d.x * 0.5, -0.92, d.z * 0.5) : d * mix(1.0, 0.16, uOpen);
          B = down ? vec3(d.z * 0.28, uBase, d.x * 0.28) : normalize(d + 0.6 * dirOf(id + 11.0)) * 1.5;
          vec3 w = normalize(B - A);
          U = normalize(cross(w, abs(w.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          V = cross(w, U);
          vec4 p = modelViewMatrix * vec4(path(s), 1.0), q = modelViewMatrix * vec4(path(s + 0.02), 1.0);
          vec3 side = cross(q.xyz - p.xyz, p.xyz);
          side /= max(length(side), 1e-5);
          // a few at rest; every one of them while charging or just after a tap
          float drive = clamp(uOpen * 1.6 + 1.3 * exp(-uPulse * 1.5), 0.0, 1.0);
          float on = max(step(hash(id + 2.0), 0.42), step(0.15, drive));
          float span = mix(0.5, 0.95, drive);
          vE = on * smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(span * 0.5, span, life)) * step(s, life * 9.0);
          vE *= smoothstep(0.9, 1.0, uAssemble) * (0.75 + 0.9 * drive);
          vS = s; vSide = position.y;
          p.xyz += side * position.y * 0.055 * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uCool; varying float vSide, vS, vE;
        void main() {
          float d = abs(vSide);
          float wire = exp(-d * d * 90.0), glow = exp(-d * d * 7.0) * (1.0 - d);
          gl_FragColor = vec4((mix(uCool, vec3(1.0), 0.6) * wire * 2.4 + uCool * glow * 0.55) * vE, 1.0);
        }`,
    })))
    this.arcs.frustumCulled = false
    this.orb.add(this.arcs)

    // --- dial: arcs projected around the core, always facing the visitor; the outer one fills as it is held ---
    this.dial = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.5, 4.5)), keep(new THREE.ShaderMaterial({
      ...additive, uniforms: this.u,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 uCool, uWarm; uniform float uTime, uAssemble, uOpen, uPulse; varying vec2 vP;
        ${JAG}
        float band(float d, float w) { return 1.0 - smoothstep(w, w + fwidth(d) * 1.3, abs(d)); }
        void main() {
          float r = length(vP), t = atan(vP.x, vP.y + 1e-5) / 6.283185 + 0.5;   // 0..1 clockwise from the bottom
          float a1 = fract(t + uTime * 0.018), a2 = fract(t - uTime * 0.031), a3 = fract(t * 90.0 + uTime * 0.2);
          float c = band(r - 1.82, 0.006) * step(fract(a1 * 3.0), 0.72) * 0.5;
          c += band(r - 1.9, 0.022) * step(fract(a2 * 4.0), 0.16) * 0.7;
          c += band(r - 1.99, 0.022) * step(a3, 0.22) * 0.32 * step(0.12, abs(fract(a1 * 2.0) - 0.5));
          float held = step(abs(t - 0.5), 0.5 * uOpen) * smoothstep(0.02, 0.06, uOpen);
          float charge = band(r - 2.12, 0.02) * held;
          float rx = r - 1.2 - uPulse * 1.6 + 0.16 * kink(vP * 3.2 + floor(uTime * 11.0) * 1.37);
          float ring = (exp(-abs(rx) * 60.0) * 1.6 + 0.25 * exp(-abs(rx) * 10.0)) * smoothstep(-0.4, 0.2, jag(vP * 1.7 + 9.0)) * exp(-uPulse * 2.6) * (1.0 - smoothstep(1.9, 2.2, r));
          float build = smoothstep(0.7, 1.0, uAssemble);
          float aura = 0.2 * exp(-r * r * 0.9) * (1.0 - smoothstep(1.4, 2.2, r)) * (1.0 + 1.6 * exp(-uPulse * 1.8) + 1.4 * uOpen);
          gl_FragColor = vec4((uCool * (aura + c * (0.8 + uOpen) + ring * 1.4) + uWarm * charge * 1.5) * build, 1.0);
        }`,
    })))
    this.orb.add(this.dial)

    // --- floor pulse: a tap (and the power-up) sends lightning racing out across the dark stone ---
    const floor = keep(new THREE.CircleGeometry(11, 64))
    floor.rotateX(-Math.PI / 2)
    const sweep = new THREE.Mesh(floor, keep(new THREE.ShaderMaterial({
      ...additive, uniforms: this.u, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 uCool; uniform float uTime, uPulse; varying vec2 vP;
        ${JAG}
        // forks running outwards: one per slice of the circle, kinked, each reaching back a different length
        float forks(float turn, float r, float d, float n, float seed) {
          float a = turn * n, cell = floor(a), k = h21(vec2(cell, seed));
          float x = (fract(a) - 0.5 + 0.3 * kink(vec2(r * 1.5 + k * 40.0, seed + cell))) * 6.283185 / n * r;
          float reach = 0.7 + 2.6 * k;
          float on = smoothstep(-reach, -reach * 0.25, d) * (1.0 - smoothstep(0.0, 0.25, d)) * step(0.3, k);
          return (exp(-abs(x) * 42.0) + 0.16 * exp(-abs(x) * 7.0)) * on;
        }
        void main() {
          if (uPulse > 4.0) discard;   // nothing to draw at rest
          float r = length(vP), turn = atan(vP.x, vP.y + 1e-5) / 6.283185 + 0.5;
          float d = r - 1.9 - uPulse * 5.0;
          float flick = floor(uTime * 11.0);   // the bolts re-strike along new paths as they travel
          float e = 0.0;
          for (int i = 0; i < 3; i++) {
            float f = float(i), seed = f * 17.0 + flick * 1.37;
            float x = d + 0.3 * f + (0.5 + 0.12 * f) * kink(vP * 1.15 + seed);
            float gaps = smoothstep(-0.35, 0.25, jag(vP * 0.55 + seed + 5.0));
            e += (exp(-abs(x) * 34.0) * 1.5 + 0.2 * exp(-abs(x) * 5.0)) * gaps * (1.0 - 0.28 * f);
          }
          e += forks(turn, r, d, 19.0, 3.0 + flick) + 0.7 * forks(turn, r, d, 31.0, 11.0 + flick);
          float fade = exp(-uPulse * 1.0) * (1.0 - smoothstep(6.0, 10.5, r)) * smoothstep(0.0, 0.05, uPulse);
          e *= fade;
          gl_FragColor = vec4(uCool * e * 1.25 + mix(uCool, vec3(1.0), 0.55) * max(e - 0.45, 0.0) * 1.6, 1.0);
        }`,
    })))
    sweep.position.y = 0.015

    // --- projection: a faint cone from the boss, and its light on the polished plinth ---
    const cone = keep(new THREE.CylinderGeometry(1, 0.42, 1, 48, 1, true))
    cone.translate(0, 0.5, 0)
    this.beam = new THREE.Mesh(cone, keep(new THREE.ShaderMaterial({
      ...additive, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: /* glsl */`
        varying float vH; varying vec3 vN, vV;
        void main() {
          vH = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * vec3(normal.x, 0.0, normal.z)); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uCool; uniform float uTime, uAssemble, uOpen, uPulse; varying float vH; varying vec3 vN, vV;
        void main() {
          float body = smoothstep(0.0, 0.7, abs(dot(normalize(vN), normalize(vV))));
          float scan = 0.82 + 0.18 * sin(vH * 46.0 - uTime * 2.2);
          float a = 0.085 * body * scan * pow(clamp(1.0 - vH, 0.0, 1.0), 1.4) * smoothstep(0.0, 0.25, uAssemble);
          gl_FragColor = vec4(uCool * a * (1.0 + 2.0 * (1.0 - uAssemble) + uOpen + exp(-uPulse * 2.5)), 1.0);
        }`,
    })))
    this.beam.position.y = BOSS_Y
    const disc = keep(new THREE.CircleGeometry(2.1, 64))
    disc.rotateX(-Math.PI / 2)
    const pool = new THREE.Mesh(disc, keep(new THREE.ShaderMaterial({
      ...additive, uniforms: this.u, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz / 2.1; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 uCool; uniform float uTime, uAssemble, uOpen, uPulse; varying vec2 vP;
        ${JAG}
        void main() {
          float d = length(vP);
          float off = abs(d - uPulse * 2.4 + 0.13 * kink(vP * 4.5 + floor(uTime * 11.0) * 1.37));
          float wave = (2.2 * exp(-off * 55.0) + 0.5 * exp(-off * 9.0)) * exp(-uPulse * 1.6);
          // a slow instrument face on the plinth: ticks, a broken ring, and a rotating sweep
          float t = atan(vP.x, vP.y + 1e-5) / 6.283185 + 0.5, w = fwidth(d) * 1.3;
          float ticks = step(fract(t * 120.0), 0.2) * (1.0 - smoothstep(0.02, 0.02 + w, abs(d - 0.78)));
          float arcs = step(fract((t + uTime * 0.02) * 3.0), 0.7) * (1.0 - smoothstep(0.004, 0.004 + w, abs(d - 0.66)));
          float turn = fract(t - uTime * 0.07);
          float lit = 0.3 * ticks + 0.4 * arcs + 0.16 * turn * turn * turn * turn * smoothstep(0.3, 0.4, d) * step(d, 0.66);
          float a = (0.16 * exp(-d * d * 5.0) * (1.0 + uOpen) + 0.4 * wave + lit * smoothstep(0.6, 1.0, uAssemble)) * smoothstep(1.0, 0.8, d) * smoothstep(0.0, 0.3, uAssemble);
          gl_FragColor = vec4(uCool * a, 1.0);
        }`,
    })))
    pool.position.y = 0.512

    this.hit = new THREE.Mesh(keep(new THREE.SphereGeometry(1.5, 16, 12)))
    this.hit.name = 'hit_hero'
    this.hit.visible = false
    this.orb.add(this.hit)
    this.group.add(this.orb, this.beam, pool, sweep)
    this.setLayout(false, 800, 1)
    this.update(0)
  }

  /** Portrait screens frame the plinth from closer in, so the core sits lower and smaller there. */
  setLayout(portrait: boolean, heightPx: number, dpr: number) {
    const y = portrait ? 2.3 : 3.5
    const s = portrait ? 0.98 : 1.38
    this.orb.position.y = y
    this.orb.scale.setScalar(s)
    this.beam.scale.set(s * 0.8, y - BOSS_Y, s * 0.8)
    this.u.uBase.value = (BOSS_Y - y) / s
    this.u.uPx.value = heightPx * dpr * 0.028 * s
  }

  /** Where the core and its dial appear on screen (px), so labels can keep clear of it. */
  screenCircle(camera: THREE.PerspectiveCamera, w: number, h: number) {
    const c = this.orb.position.clone()
    const dist = c.distanceTo(camera.position)
    c.project(camera)
    return { x: (c.x * 0.5 + 0.5) * w, y: (-c.y * 0.5 + 0.5) * h, r: c.z > 1 ? 0 : this.orb.scale.x * 2.05 * camera.projectionMatrix.elements[5] / dist * h / 2 }
  }

  setEnvMap(env: THREE.Texture) {
    this.metal.envMap = env
    this.metal.needsUpdate = true
  }

  /** Reduced motion: fully formed and motionless, though it still answers taps with light. */
  setStill(still: boolean) {
    this.still = still
    this.arcs.visible = !still   // frozen lightning would only look broken
    if (still) this.u.uAssemble.value = 1
  }

  /** Light one arc of tick marks per fact found. */
  setProgress(found: number, total: number) {
    const on = new THREE.Color(0.9, 1.7, 1.75)
    const off = new THREE.Color(0.1, 0.12, 0.13)
    const per = TICKS / total
    for (let i = 0; i < TICKS; i++) {
      const gap = total > 1 && i % per === 0
      this.ticks.setColorAt(i, !gap && Math.floor(i / per) < found ? on : off)
    }
    this.ticks.instanceColor!.needsUpdate = true
  }

  pulse() { this.u.uPulse.value = 0 }

  /** Press and hold: the shell parts while held, and closes again if let go early. */
  setCharging(on: boolean) { this.charging = on }
  open() { if (!this.openLeft) this.charging = true }

  /** Turn the iris towards the camera, nudged by where the pointer is. */
  lookAt(camera: THREE.Camera, nx: number, ny: number) {
    const e = camera.matrixWorld.elements
    this.dial.quaternion.setFromRotationMatrix(camera.matrixWorld)
    this.gazeT.setFromMatrixPosition(camera.matrixWorld).sub(this.orb.position).normalize()
    this.gazeT.x += e[0] * nx * 0.75 + e[4] * ny * 0.5
    this.gazeT.y += e[1] * nx * 0.75 + e[5] * ny * 0.5
    this.gazeT.z += e[2] * nx * 0.75 + e[6] * ny * 0.5
    this.gazeT.normalize()
  }

  update(dt: number) {
    const u = this.u
    u.uPulse.value = Math.min(9, u.uPulse.value + dt)
    if (!this.still) {
      u.uTime.value += dt
      const before = u.uAssemble.value
      u.uAssemble.value = Math.min(1, before + dt / 2.6)
      if (before < 1 && u.uAssemble.value === 1) this.pulse()   // power-up ends with a pulse through the room
    }
    u.uGaze.value.lerp(this.gazeT, this.still ? 1 : 1 - Math.exp(-dt * 3)).normalize()

    if (this.openLeft > 0) {
      this.openLeft = Math.max(0, this.openLeft - dt)
      u.uOpen.value += (1 - u.uOpen.value) * (1 - Math.exp(-dt * 4))
    } else if (this.charging) {
      u.uOpen.value = this.still ? 1 : Math.min(1, u.uOpen.value + dt / OPEN_SECONDS)
      if (u.uOpen.value >= 1) {
        this.charging = false
        this.openLeft = STAY_OPEN
        this.pulse()
        this.onOpened?.()
      }
    } else {
      u.uOpen.value = this.still ? 0 : u.uOpen.value * Math.exp(-dt * 2.6)
    }

    // the room: lights sink while it charges; its glow breathes, swells on a tap, and peaks when open
    const p0 = u.uPulse.value, op = u.uOpen.value
    const swell = (1 - Math.exp(-p0 * 9)) * Math.exp(-p0 * 1.5)
    this.light.room = 1 - 0.62 * op * op * (3 - 2 * op)
    this.light.glow = Math.min(1, u.uAssemble.value * u.uAssemble.value) * (0.9 + 0.12 * Math.sin(u.uTime.value * 1.1) + 7 * swell + 8 * op * op)

    // colour: a tap flares to gold and cools as the wave travels; a hold heats it for as long as it is open
    // (white is only a flash on the way: lingering there reads as grey)
    const flare = (1 - Math.exp(-p0 * 14)) * Math.exp(-((p0 / 1.05) ** 4))
    const heat = Math.max(op, flare)
    const tint = u.uCool.value
    const mix = (from: THREE.Color, to: THREE.Color, a: number, z: number) => tint.lerpColors(from, to, THREE.MathUtils.smoothstep(heat, a, z))
    if (heat < 0.4) mix(CYAN, WHITE, 0.2, 0.4)
    else mix(WHITE, GOLD, 0.4, 0.7)
    this.light.tint.copy(tint)
    ;(this.ticks.material as THREE.MeshBasicMaterial).color.setRGB(tint.r / CYAN.r, tint.g / CYAN.g, tint.b / CYAN.b).multiplyScalar(0.8 + 0.2 * (1 - heat))

    // rings spin up with the core, then idle at different rates; opening swings them wide
    const t = u.uTime.value
    const a = u.uAssemble.value
    const wind = (1 - a) * (1 - a) * 5
    const o = u.uOpen.value
    const g = u.uGaze.value
    this.rings[0].rotation.set(1.25 + 0.25 * Math.sin(t * 0.21) + wind, t * 0.16, 0.35 + o * 1.1)
    this.rings[1].rotation.set(0.32 - g.y * 0.35 - o * 0.3, t * 0.07 + wind, -0.2 + g.x * 0.12)
    this.rings[2].rotation.set(-0.75 - 0.18 * Math.sin(t * 0.17) - wind, -t * 0.11, 0.9 - o * 0.8)
    this.rings.forEach((r, i) => r.scale.setScalar((0.55 + 0.45 * Math.min(1, a * 1.4)) * (1 + o * (0.08 + i * 0.05))))
  }

  dispose() {
    this.ticks.dispose()
    for (const d of this.disposables) d.dispose()
  }
}
