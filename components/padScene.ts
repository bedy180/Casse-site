// The hero's rotating 3D game controller on a holographic pedestal, modelled entirely in code with
// three.js (no model file to download). HeroPad loads this module lazily, so three.js never delays
// the first paint. Neon follows the site: teal on dark, deeper teal on light, teal + violet in the game's arena.
// When a run starts the game fires `cs:pair` and the controller plays a pairing sequence (spin-up, blinks, flare).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type PadScene = { dispose(): void };

const PALETTES = {
  dark: { neon: '#3ee6d3', soft: '#9af7ec' },
  light: { neon: '#0fb5a5', soft: '#5ee8d8' },
  arena: { neon: '#3ee6d3', soft: '#a78bfa' },
};
const AUTO_SPIN = .62; // rad/s: one full turn every ~10 s
const TAU = Math.PI * 2;

// Controller silhouette seen from the front. Right half as cubic segments, mirrored for the left.
function padShape() {
  const start = [0, .66];
  const right = [
    [.3, .66, .45, .66, .62, .66],
    [.85, .66, .95, .8, 1.22, .8],         // shoulder
    [1.52, .8, 1.66, .62, 1.7, .3],
    [1.76, -.1, 1.86, -.62, 1.7, -.92],    // outer grip
    [1.58, -1.14, 1.26, -1.14, 1.12, -.9], // grip tip
    [1, -.7, .9, -.42, .62, -.36],         // inner grip
    [.4, -.31, .2, -.34, 0, -.34],
  ];
  const s = new THREE.Shape(); s.moveTo(start[0], start[1]);
  for (const [a, b, c, d, x, y] of right) s.bezierCurveTo(a, b, c, d, x, y);
  const ends = [start, ...right.map(r => [r[4], r[5]])];
  for (let i = right.length - 1; i >= 0; i--) { const [a, b, c, d] = right[i]; s.bezierCurveTo(-c, d, -a, b, -ends[i][0], ends[i][1]); }
  return s;
}
function roundRect(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function crossShape(a: number, l: number) {
  const s = new THREE.Shape(), p = [[-a, l], [a, l], [a, a], [l, a], [l, -a], [a, -a], [a, -l], [-a, -l], [-a, -a], [-l, -a], [-l, a], [-a, a]];
  s.moveTo(p[0][0], p[0][1]); for (const [x, y] of p.slice(1)) s.lineTo(x, y); s.closePath();
  return s;
}
// Extruded and centred on z, with the bevel smoothed (merged vertices) so the plastic reads as one moulded piece.
function smoothExtrude(shape: THREE.Shape, depth: number, bevel: number, bevelSize = bevel, curveSegments = 24) {
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize, bevelSegments: 6, curveSegments });
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4); g.computeVertexNormals(); g.translate(0, 0, -depth / 2);
  return g;
}
function canvasTexture(w: number, h: number, paint: (x: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function mountPad(host: HTMLElement): PadScene | null {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement; host.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  const env = pmrem.fromScene(room, .04); room.dispose();
  scene.environment = env.texture; scene.environmentIntensity = .42;
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 60), look = new THREE.Vector3(0, -.72, 0);

  const glowTex = canvasTexture(128, 128, x => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(.6, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  });
  const fadeTex = canvasTexture(4, 128, x => { // light beam: solid at the bottom, gone at the top
    const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#000'); g.addColorStop(.55, '#3a3a3a'); g.addColorStop(1, '#fff');
    x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  }, false);

  // Every colour that follows the palette, so a theme switch (or the arena) can glide them all at once.
  const neonColors: THREE.Color[] = [], softColors: THREE.Color[] = [];
  const body = new THREE.MeshPhysicalMaterial({ color: '#181e27', metalness: .2, roughness: .45, clearcoat: .55, clearcoatRoughness: .32 }); // satin, stays dark at grazing angles
  const shell = new THREE.MeshPhysicalMaterial({ color: '#262f3c', metalness: .25, roughness: .4, clearcoat: .6 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#10151c', roughness: .85 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0b0f15', roughness: .12, metalness: .1, clearcoat: 1 });
  const metal = new THREE.MeshStandardMaterial({ color: '#141a23', roughness: .36, metalness: .75 });
  const neon = new THREE.MeshStandardMaterial({ color: '#05080b', emissiveIntensity: 2.4, roughness: .5 });
  const neonSoft = new THREE.MeshStandardMaterial({ color: '#05080b', emissiveIntensity: 1.7, roughness: .5 });
  neonColors.push(neon.emissive); softColors.push(neonSoft.emissive);

  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  const disc = (r: number, h: number, seg = 40) => new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2); // faces the viewer
  const glow = (parent: THREE.Object3D, soft: boolean, x: number, y: number, z: number, size: number, opacity: number) => {
    const m = new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    (soft ? softColors : neonColors).push(m.color);
    const s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.setScalar(size); parent.add(s); return s;
  };
  const additive = (soft: boolean, opts: THREE.MeshBasicMaterialParameters) => {
    const m = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...opts });
    (soft ? softColors : neonColors).push(m.color); return m;
  };

  // ---------- the controller ----------
  const aim = new THREE.Group(), spin = new THREE.Group(), pad = new THREE.Group();
  scene.add(aim); aim.add(spin); spin.add(pad);
  pad.rotation.x = -.32; // face tilted up toward the viewer
  const outline = padShape();
  add(pad, smoothExtrude(outline, .36, .16, .13, 40), body);
  const F = .34; // front face
  const L = -1, R = 1, Y = .18;
  // D-pad on a rubber well
  add(pad, disc(.33, .04, 48), rubber, L, Y, F);
  add(pad, smoothExtrude(crossShape(.075, .23), .05, .02, .02, 4), neonSoft, L, Y, F + .04);
  // Face buttons
  add(pad, disc(.33, .04, 48), rubber, R, Y, F);
  for (const [dx, dy] of [[0, .17], [.17, 0], [0, -.17], [-.17, 0]]) add(pad, disc(.078, .08, 28), neon, R + dx, Y + dy, F + .04);
  // Thumbsticks
  for (const sx of [-.5, .5]) {
    add(pad, disc(.23, .05, 40), metal, sx, -.22, F);
    add(pad, disc(.1, .12, 20), rubber, sx, -.22, F + .07);
    add(pad, new THREE.CylinderGeometry(.165, .15, .07, 40).rotateX(Math.PI / 2), rubber, sx, -.22, F + .15);
    add(pad, new THREE.TorusGeometry(.15, .016, 10, 48), neon, sx, -.22, F + .19);
    glow(pad, false, sx, -.22, F + .22, .55, .3);
  }
  // Touchpad, light bar, home and option buttons
  add(pad, smoothExtrude(roundRect(.7, .36, .07), .02, .015), glass, 0, .36, F + .01);
  add(pad, new THREE.BoxGeometry(.46, .018, .02), neon, 0, .13, F + .01);
  add(pad, disc(.055, .05, 24), neonSoft, 0, -.04, F + .02);
  for (const sx of [-.48, .48]) add(pad, new THREE.CapsuleGeometry(.024, .07, 4, 10), neonSoft, sx, .45, F + .01).rotation.z = Math.PI / 2;
  // Neon slashes on the grips
  for (const s of [-1, 1]) add(pad, new THREE.CapsuleGeometry(.018, .3, 4, 8), neon, s * 1.4, -.56, F - .01).rotation.z = s * .35;
  // Shoulder bumpers with a lit edge
  const bumper = smoothExtrude(roundRect(.6, .16, .07), .42, .03);
  for (const s of [-1, 1]) {
    add(pad, bumper, shell, s * 1.15, .86, 0).rotation.z = -s * .08;
    add(pad, new THREE.BoxGeometry(.4, .02, .02), neon, s * 1.15, .86, .25).rotation.z = -s * .08;
  }
  // Rear triggers (L2/R2) curling down behind the bumpers, and back paddles with a lit strip
  const trigger = smoothExtrude(roundRect(.46, .34, .13), .16, .05);
  for (const s of [-1, 1]) {
    const tr = add(pad, trigger, shell, s * 1.13, .74, -.36); tr.rotation.set(-.55, 0, -s * .08);
    add(pad, new THREE.CapsuleGeometry(.016, .34, 4, 8), neon, s * 1.36, -.5, -F + .01).rotation.z = -s * .35;
  }
  // A glowing seam all around the waist (the outline pushed out to where the bevel bulges)
  const pts = outline.getSpacedPoints(240); pts.pop();
  const seam = pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
    return new THREE.Vector3(p.x - ty / l * .135, p.y + tx / l * .135, 0);
  });
  add(pad, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam, true), 360, .016, 6, true), neon);
  // The site's mark on the back, for when it turns around
  add(pad, new THREE.TorusGeometry(.17, .015, 10, 48), neon, 0, .12, -F - .01);
  add(pad, smoothExtrude(roundRect(.13, .13, .03), .02, .01), neonSoft, 0, .12, -F - .01).rotation.z = Math.PI / 4;
  // Glows on the lit parts
  const padGlows = [glow(pad, true, L, Y, F + .12, .95, .3), glow(pad, false, R, Y, F + .12, .95, .38), glow(pad, false, 0, .13, F + .06, .7, .28)];
  const padGlowBase = padGlows.map(g => g.material.opacity);
  const aura = glow(scene, false, 0, -.25, -1.6, 5.4, .14); // soft halo behind the whole thing

  // ---------- holographic pedestal ----------
  const base = new THREE.Group(); base.position.y = -2; scene.add(base);
  add(base, new THREE.CylinderGeometry(1.72, 1.9, .3, 72), metal, 0, -.32, 0);
  add(base, new THREE.CylinderGeometry(1.38, 1.5, .14, 72), body, 0, -.1, 0);
  add(base, new THREE.CylinderGeometry(1.05, 1.1, .07, 72), glass, 0, 0, 0);
  add(base, new THREE.TorusGeometry(1.74, .018, 8, 120).rotateX(Math.PI / 2), neon, 0, -.17, 0);
  add(base, new THREE.TorusGeometry(.96, .014, 8, 96).rotateX(Math.PI / 2), neon, 0, .04, 0);
  const arcs = new THREE.Group(); arcs.position.y = -.025; base.add(arcs);
  for (let k = 0; k < 3; k++) { const a = add(arcs, new THREE.TorusGeometry(1.25, .02, 8, 60, 1.6), neonSoft); a.rotation.set(Math.PI / 2, 0, k * TAU / 3); }
  for (let k = 0; k < 4; k++) { // clamps around the base, each with a lit tip
    const a = Math.PI / 4 + k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    add(base, new THREE.BoxGeometry(.22, .16, .34), metal, c * 1.86, -.36, s * 1.86).rotation.y = Math.PI / 2 - a;
    add(base, new THREE.BoxGeometry(.05, .05, .2), neon, c * 2.0, -.3, s * 2.0).rotation.y = Math.PI / 2 - a;
  }
  const pool = add(base, new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), additive(false, { map: glowTex, opacity: .5 }), 0, .045, 0);
  pool.renderOrder = 1;
  const shadow = add(base, new THREE.PlaneGeometry(2.3, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: '#000', transparent: true, opacity: .55, depthWrite: false }), 0, .05, 0);
  shadow.renderOrder = 2;
  const beam = add(base, new THREE.CylinderGeometry(.82, 1.02, 1.6, 48, 1, true), additive(false, { alphaMap: fadeTex, opacity: .2, side: THREE.DoubleSide }), 0, .8, 0);
  beam.renderOrder = 3;
  // Particles drifting up the beam
  const N = 46, motes = new Float32Array(N * 3), speeds = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * .8; motes.set([Math.cos(a) * r, Math.random() * 1.6, Math.sin(a) * r], i * 3); speeds[i] = .15 + Math.random() * .35; }
  const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(motes, 3));
  const moteMat = new THREE.PointsMaterial({ map: glowTex, size: .08, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
  neonColors.push(moteMat.color);
  const moteCloud = new THREE.Points(moteGeo, moteMat); moteCloud.renderOrder = 4; base.add(moteCloud);

  // Wireframe shapes orbiting the scene, tethered to the pedestal by thin lines
  const lineMat = new THREE.LineBasicMaterial({ transparent: true, opacity: .85 }), tetherMat = new THREE.LineBasicMaterial({ transparent: true, opacity: .22 });
  neonColors.push(lineMat.color, tetherMat.color);
  const orbiters = [
    { obj: new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.26, .26, .26)), lineMat), r: 2.15, y: .55, speed: .35, phase: 0 },
    { obj: new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(.17)), lineMat), r: 1.95, y: -1.05, speed: -.28, phase: 2 },
  ].map(o => {
    const tether = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), tetherMat);
    scene.add(o.obj, tether); return { ...o, tether };
  });

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight('#c4dcff', '#0a0d12', .6));
  const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight('#ffffff', 3.2); rim.position.set(2.5, 1.5, -5); scene.add(rim);
  const under = new THREE.PointLight('#ffffff', 7, 6, 2); under.position.set(0, -1.55, .7); scene.add(under);
  neonColors.push(rim.color, under.color);

  // ---------- palette (dark / light / arena) ----------
  const main = host.closest('main');
  const goal = { neon: new THREE.Color(), soft: new THREE.Color() }, now = { neon: new THREE.Color(), soft: new THREE.Color() };
  const retarget = () => {
    const p = document.documentElement.classList.contains('cs-arena') ? PALETTES.arena : main?.getAttribute('data-theme') === 'light' ? PALETTES.light : PALETTES.dark;
    goal.neon.set(p.neon); goal.soft.set(p.soft); dirty = true;
  };
  const gap = () => Math.abs(now.neon.r - goal.neon.r) + Math.abs(now.neon.g - goal.neon.g) + Math.abs(now.neon.b - goal.neon.b);
  const paint = () => { for (const c of neonColors) c.copy(now.neon); for (const c of softColors) c.copy(now.soft); };
  let dirty = true;
  retarget(); now.neon.copy(goal.neon); now.soft.copy(goal.soft); paint();
  const mo = new MutationObserver(() => { retarget(); setLean(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (main) mo.observe(main, { attributes: true, attributeFilter: ['data-theme'] });

  // ---------- size ----------
  const fit = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const T = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), d = Math.max(2.1 / T, 2.55 / (T * camera.aspect)); // fit height and orbit width
    camera.position.set(0, look.y + d * .16, d); camera.lookAt(look); camera.updateProjectionMatrix(); dirty = true;
  };
  const ro = new ResizeObserver(fit); ro.observe(host); fit();
  // During a run the controller is one brick among many and the game needs the GPU:
  // drop to 1x resolution and 30 fps there (except while it pairs), full quality on the normal site.
  let lean = false;
  const setLean = () => {
    const playing = document.documentElement.classList.contains('game-active');
    if (playing === lean) return;
    lean = playing; renderer.setPixelRatio(lean ? 1 : Math.min(window.devicePixelRatio || 1, 1.75)); fit();
  };
  setLean();
  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(host);

  // ---------- interaction: drag (or flick) to spin, hover to lean ----------
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let angle = -.4, vel = reduced ? 0 : AUTO_SPIN, dragging = false, lastX = 0, lastT = 0, px = 0, py = 0;
  const inGame = () => document.documentElement.classList.contains('game-active');
  const onDown = (e: PointerEvent) => { if (inGame()) return; dragging = true; lastX = e.clientX; lastT = performance.now(); canvas.setPointerCapture(e.pointerId); };
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(); px = (e.clientX - r.left) / r.width * 2 - 1; py = (e.clientY - r.top) / r.height * 2 - 1;
    if (!dragging) return;
    const t = performance.now(), turn = (e.clientX - lastX) * .011;
    angle += turn; vel = THREE.MathUtils.clamp(turn / Math.max((t - lastT) / 1000, 1 / 240), -14, 14);
    lastX = e.clientX; lastT = t; dirty = true;
  };
  const onUp = () => { dragging = false; };
  const onLeave = () => { if (!dragging) { px = 0; py = 0; } };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('pointerleave', onLeave);
  // Pairing: the game starts a run. Timeline (s): searching 0-.82 (spins up, three blinks), connected at .82 (flare).
  let pairAt = -1;
  const onPair = () => { if (!reduced) { pairAt = performance.now(); dirty = true; } };
  window.addEventListener('cs:pair', onPair);

  // ---------- loop ----------
  const brick = host.closest<HTMLElement>('[data-breakable]');
  let raf = 0, last = performance.now(), t = 0, skip = false;
  const frame = (stamp: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, Math.max(0, (stamp - last) / 1000)); last = stamp;
    if (!visible || document.hidden || brick?.dataset.destroyed === 'true') return;
    const p = pairAt < 0 ? -1 : (stamp - pairAt) / 1000;
    if (p > 2.4) pairAt = -1;
    const pairing = p >= 0, searching = pairing && p < .82;
    if (lean && !pairing && (skip = !skip)) { last -= dt * 1000; return; } // every other frame; dt then spans both
    const k = 1 - Math.exp(-dt * 4);
    const fading = gap() > 1e-3;
    if (fading) { // glide to the new palette (theme switch, or the arena opening)
      now.neon.lerp(goal.neon, k); now.soft.lerp(goal.soft, k);
      if (gap() <= 1e-3) { now.neon.copy(goal.neon); now.soft.copy(goal.soft); }
      paint();
    }
    const moving = !reduced || dragging || Math.abs(vel) > .01;
    if (!moving && !dirty && !fading) return; // reduced motion: only redraw when something changed
    dirty = false;
    if (!reduced) t += dt;
    // A flick (or the pairing spin-up) slows back to the idle spin.
    if (!dragging) vel += ((searching ? 13 : reduced ? 0 : AUTO_SPIN) - vel) * Math.min(1, dt * (searching ? 3.5 : 1.4));
    angle += vel * dt;
    spin.rotation.y = angle;
    const bob = reduced ? 0 : .08 * Math.sin(t * 1.5);
    spin.position.y = bob;
    pad.rotation.z = reduced ? 0 : .05 * Math.sin(t * .9);
    aim.rotation.x += (py * .16 - aim.rotation.x) * k; aim.rotation.z += (-px * .1 - aim.rotation.z) * k;
    shadow.scale.setScalar(1 - bob * 1.2); (shadow.material as THREE.MeshBasicMaterial).opacity = .55 - bob * .8;
    arcs.rotation.y = t * .45;
    // Pairing light show: three blinks in time with the blips, a short dim, then the "connected" flare.
    const blink = !pairing ? 1 : p < .6 ? (Math.floor(p / .1) % 2 ? .12 : 1.15) : searching ? .4 : 1;
    const flare = pairing && !searching ? 3 * Math.exp(-(p - .82) * 3.4) : 0;
    neon.emissiveIntensity = (2.3 + (reduced ? 0 : .35 * Math.sin(t * 2.2))) * blink + flare * 2;
    neonSoft.emissiveIntensity = 1.7 * blink + flare * 1.5;
    padGlows.forEach((g, i) => { g.material.opacity = padGlowBase[i] * blink * (1 + flare * .7); });
    under.intensity = 7 * blink + flare * 6;
    (aura.material as THREE.SpriteMaterial).opacity = (.14 + (reduced ? 0 : .04 * Math.sin(t * 1.3))) * blink + flare * .12;
    aura.scale.setScalar(5.4 * (1 + flare * .1));
    for (let i = 0; i < N; i++) { let y = motes[i * 3 + 1] + speeds[i] * dt; if (y > 1.6) y -= 1.6; motes[i * 3 + 1] = y; }
    moteGeo.attributes.position.needsUpdate = true;
    for (const o of orbiters) {
      const a = o.phase + t * o.speed, x = Math.cos(a) * o.r, z = Math.sin(a) * o.r, y = o.y + .12 * Math.sin(t * 1.1 + o.phase);
      o.obj.position.set(x, y, z); o.obj.rotation.set(t * .7, t * .9, 0);
      const p = o.tether.geometry.attributes.position as THREE.BufferAttribute;
      p.setXYZ(0, x, y, z); p.setXYZ(1, x * .82, -2.17, z * .82); p.needsUpdate = true;
    }
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  return {
    dispose() {
      cancelAnimationFrame(raf); mo.disconnect(); ro.disconnect(); io.disconnect(); window.removeEventListener('cs:pair', onPair);
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); canvas.removeEventListener('pointerleave', onLeave);
      scene.traverse(o => {
        const r = o as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
        r.geometry?.dispose();
        for (const m of Array.isArray(r.material) ? r.material : r.material ? [r.material] : []) m.dispose();
      });
      glowTex.dispose(); fadeTex.dispose(); env.dispose(); pmrem.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
