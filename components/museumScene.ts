// The hero's rotating 3D model of a domed museum on a holographic pedestal, modelled entirely in code with
// three.js (no model file to download). HeroMuseum loads this module lazily, so three.js never delays
// the first paint. Neon follows the site: teal on dark, deeper teal on light, teal + violet in the game's arena.
// When a run starts the game fires `cs:pair` and the museum plays its opening sequence (spin-up, blinks, flare).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type MuseumScene = { dispose(): void };

const PALETTES = {
  dark: { neon: '#3ee6d3', soft: '#9af7ec' },
  light: { neon: '#0fb5a5', soft: '#5ee8d8' },
  arena: { neon: '#3ee6d3', soft: '#a78bfa' },
};
const AUTO_SPIN = .62; // rad/s: one full turn every ~10 s
const TAU = Math.PI * 2;

function roundRect(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
// Extruded and centred on z, with the bevel smoothed (merged vertices) so each part reads as one moulded piece.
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

export function mountMuseum(host: HTMLElement): MuseumScene | null {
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

  // ---------- the museum model ----------
  // A neoclassical museum as an architect's maquette: a two-storey hall with lit windows, a six-column
  // portico under a pediment pierced by an oculus, glass barrel vaults over both wings, a glass dome
  // over the centre, every edge traced in neon. Two holographic panels float beside it.
  const aim = new THREE.Group(), spin = new THREE.Group(), model = new THREE.Group();
  scene.add(aim); aim.add(spin); spin.add(model);
  model.rotation.x = .1; // roof tipped a little toward the viewer
  model.scale.setScalar(.9); model.position.set(0, -.93, -.25); // footprint centred on the spin axis
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  // A straight neon tube between two points.
  const rod = (parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r = .014) => {
    const m = add(parent, new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8), mat);
    m.position.copy(a).add(b).multiplyScalar(.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return m;
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const loop = (mat: THREE.Material, pts: THREE.Vector3[], r?: number) => pts.forEach((p, i) => rod(model, mat, p, pts[(i + 1) % pts.length], r));
  // Many copies of one small part (windows, balusters) drawn in a single call.
  const many = (geo: THREE.BufferGeometry, mat: THREE.Material, spots: [number, number, number, number][]) => {
    const m = new THREE.InstancedMesh(geo, mat, spots.length), o = new THREE.Object3D();
    spots.forEach(([x, y, z, ry], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    model.add(m); return m;
  };
  const arch = (w: number, h: number) => { // a window or door with a round head, standing on its sill
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2);
    s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
    return new THREE.ShapeGeometry(s, 12);
  };
  const lit = new THREE.MeshStandardMaterial({ color: '#06090c', emissiveIntensity: 1.25, roughness: .55 }); // lit windows
  softColors.push(lit.emissive);
  const pane = new THREE.MeshPhysicalMaterial({ color: '#15434b', roughness: .06, metalness: .3, clearcoat: 1, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false });
  const haze = additive(false, { opacity: .1 }); // the light caught inside the glass

  const CW = 1.3, CD = 1.5, CH = 1.15; // central hall
  const WW = 1.05, WD = 1.3, WH = 1.0, WX = CW / 2 + WW / 2; // wings
  const BAND = .5, F = CD / 2; // storey line, hall front
  // Plinth, edged in light.
  add(model, box(3.85, .12, 2.55), metal, 0, -.06, .275);
  loop(neon, [v(-1.925, 0, -1), v(1.925, 0, -1), v(1.925, 0, 1.55), v(-1.925, 0, 1.55)]);
  // The hall and its wings, with a cornice at each storey.
  add(model, box(CW, CH, CD), body, 0, CH / 2, 0);
  add(model, box(CW + .04, .04, CD + .04), shell, 0, BAND, 0);
  add(model, box(CW + .08, .06, CD + .08), shell, 0, CH + .03, 0);
  const archWin: [number, number, number, number][] = [], rectWin: [number, number, number, number][] = [];
  const pil: [number, number, number, number][] = [], post: [number, number, number, number][] = [];
  const railY = WH + .06 + .075;
  for (const s of [-1, 1]) {
    const cx = s * WX, out = s * (WX + WW / 2);
    add(model, box(WW, WH, WD), body, cx, WH / 2, 0);
    add(model, box(WW + .04, .04, WD + .04), shell, cx, BAND, 0);
    add(model, box(WW + .08, .06, WD + .08), shell, cx, WH + .03, 0);
    for (const z of [WD / 2 + .045, -WD / 2 - .045]) {
      rod(model, neon, v(cx - WW / 2 - .04, WH + .06, z), v(cx + WW / 2 + .04, WH + .06, z), .012);
      rod(model, neonSoft, v(cx - WW / 2 - .02, BAND, z - Math.sign(z) * .02), v(cx + WW / 2 + .02, BAND, z - Math.sign(z) * .02), .008);
    }
    rod(model, neon, v(out + s * .045, WH + .06, -WD / 2 - .04), v(out + s * .045, WH + .06, WD / 2 + .04), .012);
    // Windows: round-headed below, square above, on the front, back and outer side.
    for (const dx of [-.36, -.12, .12, .36]) for (const [z, ry] of [[WD / 2 + .003, 0], [-WD / 2 - .003, Math.PI]]) {
      archWin.push([cx + dx, .1, z, ry]); rectWin.push([cx + dx, .72, z, ry]);
    }
    for (const dz of [-.36, 0, .36]) { archWin.push([out + s * .003, .1, dz, s * Math.PI / 2]); rectWin.push([out + s * .003, .72, dz, s * Math.PI / 2]); }
    for (const dx of [-.48, -.24, 0, .24, .48]) for (const z of [WD / 2 + .015, -WD / 2 - .015]) pil.push([cx + dx, WH / 2, z, 0]);
    // A balustrade around the roof.
    for (const z of [WD / 2 - .02, -WD / 2 + .02]) {
      add(model, box(WW, .025, .035), shell, cx, railY + .04, z);
      for (let x = -WW / 2 + .04; x <= WW / 2 - .03; x += .075) post.push([cx + x, railY, z, 0]);
    }
    add(model, box(.035, .025, WD - .04), shell, out - s * .02, railY + .04, 0);
    for (let z = -WD / 2 + .1; z <= WD / 2 - .09; z += .075) post.push([out - s * .02, railY, z, 0]);
    // A glass barrel vault along the wing, ribbed, with a neon ridge.
    const R = .34, L = WW - .2, vy = WH + .06;
    add(model, new THREE.CylinderGeometry(R, R, L, 32, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), pane, cx, vy, 0);
    add(model, new THREE.CylinderGeometry(R - .02, R - .02, L, 24, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), haze, cx, vy, 0);
    for (const e of [-1, 1]) add(model, new THREE.CircleGeometry(R, 24, 0, Math.PI).rotateY(Math.PI / 2), pane, cx + e * L / 2, vy, 0);
    for (let k = 0; k < 5; k++) add(model, new THREE.TorusGeometry(R + .004, k % 4 ? .008 : .013, 6, 28, Math.PI).rotateY(Math.PI / 2), k % 4 ? metal : neon, cx - L / 2 + k * L / 4, vy, 0);
    rod(model, neon, v(cx - L / 2, vy + R + .006, 0), v(cx + L / 2, vy + R + .006, 0), .01);
    for (const z of [-R, R]) rod(model, neonSoft, v(cx - L / 2, vy + .004, z), v(cx + L / 2, vy + .004, z), .009);
  }
  for (const dx of [-.42, -.14, .14, .42]) { archWin.push([dx, .1, -F - .003, Math.PI]); rectWin.push([dx, .72, -F - .003, Math.PI]); }
  many(arch(.12, .25), lit, archWin);
  many(new THREE.PlaneGeometry(.12, .15), lit, rectWin);
  many(box(.045, WH - .08, .03), shell, pil);
  many(new THREE.CylinderGeometry(.012, .016, .075, 8), shell, post);
  // The lit door at the back of the portico.
  add(model, arch(.3, .52), neonSoft, 0, .1, F + .004);
  add(model, box(.38, .05, .04), metal, 0, .64, F + .02);

  // The portico: a raised floor, a step, six columns, the entablature and the pediment with its oculus.
  const PZ = 1.03, PD = .56, colH = .92;
  add(model, box(1.46, .1, PD), shell, 0, .05, PZ);
  add(model, box(1.56, .05, .12), metal, 0, .025, PZ + PD / 2 + .06);
  rod(model, neonSoft, v(-.73, .1, PZ + PD / 2 + .005), v(.73, .1, PZ + PD / 2 + .005), .009);
  const col = new THREE.CylinderGeometry(.044, .052, colH, 20), cap = box(.12, .05, .12), foot = new THREE.CylinderGeometry(.07, .07, .04, 20), ring = new THREE.TorusGeometry(.054, .01, 8, 24).rotateX(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const x = -.6 + i * .24, z = PZ + .18;
    add(model, foot, metal, x, .12, z); add(model, col, shell, x, .1 + colH / 2, z);
    add(model, ring, neon, x, .1 + colH - .05, z); add(model, cap, metal, x, .1 + colH + .025, z);
  }
  const ent = .1 + colH + .05;
  add(model, box(1.46, .12, PD), body, 0, ent + .06, PZ);
  const front = PZ + PD / 2 + .02;
  rod(model, neonSoft, v(-.73, ent, front), v(.73, ent, front), .01);
  const pedY = ent + .12, half = .76, ridge = .34;
  const gable = new THREE.Shape(); gable.moveTo(-half, 0); gable.lineTo(half, 0); gable.lineTo(0, ridge); gable.closePath();
  add(model, smoothExtrude(gable, PD, .015, .015, 1), shell, 0, pedY, PZ);
  loop(neon, [v(-half, pedY, front), v(half, pedY, front), v(0, pedY + ridge, front)]);
  const ocY = pedY + .14;
  add(model, new THREE.TorusGeometry(.075, .015, 10, 40), neon, 0, ocY, front);
  add(model, new THREE.CircleGeometry(.062, 32), neonSoft, 0, ocY, front - .006);

  // The dome: a drum ringed with windows, a ribbed glass shell, a lantern with a light on top.
  const dy = CH + .06, drumH = .24, DR = .48;
  add(model, new THREE.CylinderGeometry(DR + .02, DR + .04, drumH, 48), body, 0, dy + drumH / 2, 0);
  const drumWin: [number, number, number, number][] = [];
  for (let k = 0; k < 16; k++) { const a = k * TAU / 16; drumWin.push([Math.sin(a) * (DR + .045), dy + .06, Math.cos(a) * (DR + .045), a]); }
  many(arch(.06, .13), lit, drumWin);
  const top = dy + drumH;
  add(model, new THREE.TorusGeometry(DR + .03, .016, 8, 72).rotateX(Math.PI / 2), neon, 0, top, 0);
  add(model, new THREE.SphereGeometry(DR, 48, 24, 0, TAU, 0, Math.PI / 2), pane, 0, top, 0);
  add(model, new THREE.SphereGeometry(DR - .03, 32, 16, 0, TAU, 0, Math.PI / 2), haze, 0, top, 0);
  for (let k = 0; k < 12; k++) add(model, new THREE.TorusGeometry(DR + .004, .009, 6, 20, Math.PI / 2), k % 3 ? metal : neonSoft, 0, top, 0).rotation.y = k * TAU / 12;
  add(model, new THREE.TorusGeometry(DR * Math.cos(.7) + .004, .008, 6, 48).rotateX(Math.PI / 2), neonSoft, 0, top + DR * Math.sin(.7), 0);
  const lan = top + DR - .02;
  add(model, new THREE.CylinderGeometry(.07, .08, .12, 20), shell, 0, lan + .06, 0);
  add(model, new THREE.TorusGeometry(.08, .01, 8, 28).rotateX(Math.PI / 2), neon, 0, lan + .12, 0);
  add(model, new THREE.SphereGeometry(.075, 20, 10, 0, TAU, 0, Math.PI / 2), metal, 0, lan + .12, 0);
  add(model, new THREE.SphereGeometry(.024, 12, 8), neon, 0, lan + .22, 0);

  // Glows on the lit parts: the door, the dome, the oculus, the lantern, both vaults.
  const modelGlows = [
    glow(model, true, 0, .34, F + .12, 1, .34), glow(model, false, 0, top + .18, 0, 1.6, .32),
    glow(model, false, 0, ocY, front + .06, .45, .4), glow(model, false, 0, lan + .22, 0, .4, .45),
    glow(model, true, -WX, WH + .2, 0, 1.1, .16), glow(model, true, WX, WH + .2, 0, 1.1, .16),
  ];
  const modelGlowBase = modelGlows.map(g => g.material.opacity);
  const aura = glow(scene, false, 0, -.25, -1.6, 5.4, .14); // soft halo behind the whole thing

  // Two holographic panels floating beside the museum, facing the visitor (they do not turn with it).
  const panelTex = canvasTexture(256, 192, x => {
    x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 1;
    for (let i = 16; i < 256; i += 16) { x.beginPath(); x.moveTo(i, 6); x.lineTo(i, 186); x.stroke(); }
    for (let j = 16; j < 192; j += 16) { x.beginPath(); x.moveTo(6, j); x.lineTo(250, j); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3; x.strokeRect(4, 4, 248, 184);
    x.fillStyle = 'rgba(255,255,255,.85)';
    [.8, .55, .7, .4].forEach((w, i) => x.fillRect(20, 24 + i * 16, 110 * w, 6));
    x.lineWidth = 3; x.beginPath();
    [150, 128, 136, 104, 112, 84, 92, 60].forEach((y, i) => (i ? x.lineTo(20 + i * 31, y) : x.moveTo(20, y))); x.stroke();
    x.beginPath(); x.arc(206, 46, 22, -Math.PI / 2, Math.PI * .9); x.stroke();
  });
  const panels = [
    { pos: v(-1.95, .45, .35), ry: .4, size: .72, phase: 0 },
    { pos: v(1.98, -.15, .3), ry: -.4, size: .58, phase: 1.7 },
  ].map(p => {
    const m = add(aim, new THREE.PlaneGeometry(p.size, p.size * .75), additive(false, { map: panelTex, opacity: .7, side: THREE.DoubleSide }), p.pos.x, p.pos.y, p.pos.z);
    m.rotation.y = p.ry; m.renderOrder = 5;
    return { ...p, mesh: m };
  });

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
  // During a run the museum is one brick among many and the game needs the GPU:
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
  // Opening: the game starts a run. Timeline (s): searching 0-.82 (spins up, three blinks), connected at .82 (flare).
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
    model.rotation.z = reduced ? 0 : .04 * Math.sin(t * .9);
    aim.rotation.x += (py * .16 - aim.rotation.x) * k; aim.rotation.z += (-px * .1 - aim.rotation.z) * k;
    shadow.scale.setScalar(1 - bob * 1.2); (shadow.material as THREE.MeshBasicMaterial).opacity = .55 - bob * .8;
    arcs.rotation.y = t * .45;
    // Pairing light show: three blinks in time with the blips, a short dim, then the "connected" flare.
    const blink = !pairing ? 1 : p < .6 ? (Math.floor(p / .1) % 2 ? .12 : 1.15) : searching ? .4 : 1;
    const flare = pairing && !searching ? 3 * Math.exp(-(p - .82) * 3.4) : 0;
    neon.emissiveIntensity = (2.3 + (reduced ? 0 : .35 * Math.sin(t * 2.2))) * blink + flare * 2;
    neonSoft.emissiveIntensity = 1.7 * blink + flare * 1.5;
    modelGlows.forEach((g, i) => { g.material.opacity = modelGlowBase[i] * blink * (1 + flare * .7); });
    lit.emissiveIntensity = 1.25 * blink + flare * 1.2;
    haze.opacity = .1 * blink + flare * .08;
    for (const p of panels) {
      p.mesh.position.y = p.pos.y + (reduced ? 0 : .06 * Math.sin(t * 1.2 + p.phase));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (.62 + (reduced ? 0 : .08 * Math.sin(t * 3 + p.phase))) * blink + flare * .3;
    }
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
      glowTex.dispose(); fadeTex.dispose(); panelTex.dispose(); env.dispose(); pmrem.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
