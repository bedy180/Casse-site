'use client';
// The 3D arena: one level per year, built as a web page about the year's inventions where everything is a
// brick: the nav bar, the category tags, the headline word by word, the paragraph, the button, and the
// invention's 3D model, cut into pieces in its image card. Bricks tear apart and fall when hit.
// Physics run in 2D on the z = 0 plane (world units: the screen is 20 units tall), everything is drawn in 3D.
// Every change of scene (home to a year, year to year, back home) is the same forward dive: the old scene
// rushes past the camera while the new one arrives from far ahead.
// Between runs the scene plays as the home page's backdrop (attract mode): the relics turn in a ring.
import * as THREE from 'three';
import gsap from 'gsap';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RGBShiftShader } from 'three/examples/jsm/shaders/RGBShiftShader.js';
import { categoryColor, type Category } from '@/lib/museum';
import { POWERS, type GameMode, type PowerId } from '@/lib/powers';
import { tone } from './sound';

export type Phase = 'attract' | 'intro' | 'serve' | 'live' | 'warp' | 'done';
/** `tag`: the category's name; `cta`: the label of the page's button. */
export type LevelExhibit = { id: string; cat: Category; tag: string; title: string; text: string; who: string; cta: string };
export type LevelSpec = { year: number; fiction: boolean; exhibits: LevelExhibit[] };
/** `clock`: seconds left in rush mode, -1 otherwise. `lap`: laps done in endless mode. */
export type Hud = { score: number; lives: number; combo: number; level: number; progress: number; gate: boolean; clock: number; lap: number };
export type ActivePower = { id: PowerId; left: number; total: number };
export type RunResult = { won: boolean; score: number; time: number; bestCombo: number; reached: number; mode: GameMode };
export type ArenaEvents = {
  hud(h: Hud): void;
  phase(p: Phase): void;
  /** A level is arriving on screen. */
  level(index: number): void;
  /** An invention's model was broken to its last piece. */
  exhibit(id: string): void;
  /** Floating score text, in CSS pixels. */
  pop(x: number, y: number, text: string, hot: boolean): void;
  /** The timed power-ups running now (sent when the list changes). */
  powers(list: ActivePower[]): void;
  /** A power-up capsule started falling. */
  drop(id: PowerId): void;
  /** Enough of the year is broken: the next one can be reached. */
  gate(): void;
  finish(r: RunResult): void;
};
export type RunOptions = {
  mode: GameMode; difficulty: number; lives: number; powerFreq: number; shake: boolean;
  startLevel: number; rtl: boolean; powerNames: string[]; perfect: string;
};
export type Arena = {
  /** The home page backdrop: no level, the relics turning in a ring. */
  attract(): void;
  start(o: RunOptions, levels: LevelSpec[]): void;
  aim(clientX: number, clientY?: number, snap?: boolean): void;
  keys(left: boolean, right: boolean): void;
  launch(): void;
  /** Goes to the next year, once the gate is open. */
  next(): void;
  /** Presenter shortcut: the current year blows up in a chain reaction. */
  skip(): void;
  setPaused(paused: boolean): void;
  setTop(px: number): void;
  /** Re-reads the screen size and the page direction. */
  relayout(): void;
  dispose(): void;
};

const FOV = 40, HALF_H = 10, DIST = HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const PADDLE_Y = -8.3, PADDLE_R = .24, BALL_R = .3, BASE_SPEED = 12.5, PADDLE_W = 3.4;
// Empty space kept above the paddle (world units out of 20): the player always has room to react.
const MIN_GAP = 7.2;
/** Share of a year to break before the next one unlocks. */
export const GATE = .7;
const RUSH_START = 90, RUSH_BONUS = 20, RUSH_MISS = 5;
/** Per difficulty: ball speed, paddle size, and how far the bricks drift sideways (Chaos only). */
const DIFF = [{ speed: .8, paddle: 1.35, drift: 0 }, { speed: 1, paddle: 1, drift: 0 }, { speed: 1.22, paddle: .78, drift: .6 }];
const DROP_CHANCE = [0, .12, .25];
/** How far ahead a scene starts when it arrives (world units), and the length of the dive. */
const FAR = 110;
/** The dive out of the home's ring, and how long the year's title holds the screen (GameEngine YearCard lasts as long). */
export const DIVE = 1.3, YEAR_CARD = 2.1;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const multiplier = (combo: number) => combo >= 8 ? 5 : combo >= 5 ? 3 : combo >= 3 ? 2 : 1;

// Brick kinds: a piece of an invention's model, then the page's text elements.
const PART = 0, NAV = 1, TAG = 2, TITLE = 3, STORY = 4, WHO = 5, CTA = 6;
const POINTS = [120, 30, 40, 80, 40, 40, 60];
/** Text bricks, in world units at scale 1: height, font size, inner padding, weight, font. */
const TILE = [null,
  { h: .5, size: .24, pad: .16, weight: 500, mono: false },
  { h: .46, size: .2, pad: .2, weight: 500, mono: true },
  { h: 1, size: .58, pad: .06, weight: 700, mono: false },
  { h: .56, size: .3, pad: .08, weight: 400, mono: false },
  { h: .46, size: .22, pad: .08, weight: 400, mono: true },
  { h: .64, size: .26, pad: .34, weight: 600, mono: false },
] as const;
const SANS = 'Epilogue, "Segoe UI", system-ui, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace';
const PPU = 120; // texture pixels per world unit
// The level's web page.
const LINE = '#283038';

type Brick = {
  obj: THREE.Object3D; x: number; y: number; hx: number; w: number; h: number; alive: boolean;
  color: THREE.Color; kind: number; ex: number; phase: number; face: THREE.MeshBasicMaterial | null;
};
type Ball = { x: number; y: number; vx: number; vy: number; trail: THREE.Vector3[] };
/** A torn fragment (or a model piece) falling away. */
type Debris = { obj: THREE.Object3D; vx: number; vy: number; vr: number; life: number; max: number; mat: THREE.MeshBasicMaterial | null };
type Drop = { obj: THREE.Group; body: THREE.Mesh; x: number; y: number; kind: number };
type Slot = { kind: number; text: string; ex: number; x: number; y: number; w: number; h: number };
type Model = { id: string; x: number; y: number; left: number; color: THREE.Color };

// ---------- the relics: one procedural 3D symbol per category, about 2 units across ----------
function relic(cat: Category, color: THREE.Color) {
  const g = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: color.clone().multiplyScalar(.22), emissive: color, emissiveIntensity: .18, metalness: .55, roughness: .22, clearcoat: 1, clearcoatRoughness: .1 });
  const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5, roughness: .4 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  let spinner: THREE.Object3D | null = null;
  switch (cat) {
    case 'astronomy': {
      add(new THREE.SphereGeometry(.62, 40, 24), body);
      add(new THREE.TorusGeometry(1, .06, 12, 80), glow).rotation.set(1.2, .3, 0);
      add(new THREE.SphereGeometry(.13, 16, 12), glow, 1.05, .45, .2);
      break;
    }
    case 'physics': {
      [[.14, .1, 0], [-.14, .1, 0], [0, -.14, .1], [0, 0, -.16]].forEach(([x, y, z], i) => add(new THREE.SphereGeometry(.2, 20, 14), i % 2 ? glow : body, x, y, z));
      for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(.95, .035, 8, 80), glow).rotation.set(Math.PI / 2, i * Math.PI / 3, i * .6);
      break;
    }
    case 'space': {
      const rocket = new THREE.Group(); g.add(rocket); rocket.rotation.z = -.55;
      add(new THREE.CylinderGeometry(.3, .34, 1.15, 28), body, 0, 0, 0, rocket);
      add(new THREE.ConeGeometry(.3, .55, 28), glow, 0, .85, 0, rocket);
      add(new THREE.SphereGeometry(.12, 16, 12), glow, 0, .2, .27, rocket);
      for (let i = 0; i < 3; i++) {
        const fin = add(new THREE.BoxGeometry(.06, .42, .36), glow, 0, -.45, 0, rocket);
        fin.rotation.y = i * Math.PI * 2 / 3; fin.translateZ(.33);
      }
      add(new THREE.ConeGeometry(.2, .55, 20), new THREE.MeshBasicMaterial({ color: '#ffd166', toneMapped: false }), 0, -.88, 0, rocket).rotation.x = Math.PI;
      break;
    }
    case 'biotech': {
      const helix = new THREE.Group(); g.add(helix); helix.rotation.z = .35; spinner = helix;
      const dot = new THREE.SphereGeometry(.11, 14, 10), rung = new THREE.CylinderGeometry(.025, .025, 1, 8);
      for (let i = 0; i < 14; i++) {
        const t = i / 13 * Math.PI * 2.5, y = -1 + i * 2 / 13;
        add(dot, glow, Math.cos(t) * .5, y, Math.sin(t) * .5, helix);
        add(dot, body, -Math.cos(t) * .5, y, -Math.sin(t) * .5, helix);
        if (i % 2 === 0) { const r = add(rung, body, 0, y, 0, helix); r.rotation.set(0, -t, Math.PI / 2); }
      }
      break;
    }
    case 'ai': {
      const ico = new THREE.IcosahedronGeometry(.95, 0);
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(ico), new THREE.LineBasicMaterial({ color, toneMapped: false })));
      const core = add(new THREE.IcosahedronGeometry(.5, 0), body); (core.material as THREE.MeshPhysicalMaterial).flatShading = true; spinner = core;
      const pos = ico.getAttribute('position'), seen = new Set<string>(), node = new THREE.SphereGeometry(.07, 10, 8);
      for (let i = 0; i < pos.count; i++) {
        const k = `${pos.getX(i).toFixed(2)},${pos.getY(i).toFixed(2)},${pos.getZ(i).toFixed(2)}`;
        if (!seen.has(k)) { seen.add(k); add(node, glow, pos.getX(i), pos.getY(i), pos.getZ(i)); }
      }
      break;
    }
    case 'medicine': {
      const pill = new THREE.Group(); g.add(pill); pill.rotation.z = Math.PI / 4;
      add(new THREE.CapsuleGeometry(.36, .5, 10, 28), body, 0, .2, 0, pill);
      add(new THREE.CapsuleGeometry(.355, .5, 10, 28), glow, 0, -.2, 0, pill).scale.set(.99, 1, .99);
      add(new THREE.TorusGeometry(.37, .045, 10, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 0, 0, 0, pill).rotation.x = Math.PI / 2;
      break;
    }
    case 'energy': {
      const s = new THREE.Shape();
      [[.18, 1], [-.5, -.08], [-.06, -.08], [-.28, -1], [.5, .16], [.06, .16], [.34, 1]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
      const geo = new THREE.ExtrudeGeometry(s, { depth: .26, bevelEnabled: true, bevelThickness: .06, bevelSize: .05, bevelSegments: 3 }); geo.center();
      add(geo, glow);
      break;
    }
    case 'climate': {
      add(new THREE.CylinderGeometry(.05, .1, 1.5, 12), body, 0, -.3, 0);
      const hub = new THREE.Group(); hub.position.set(0, .48, .1); g.add(hub); spinner = hub;
      add(new THREE.SphereGeometry(.12, 16, 12), body, 0, 0, 0, hub);
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Group(); blade.rotation.z = i * Math.PI * 2 / 3; hub.add(blade);
        add(new THREE.BoxGeometry(.1, .85, .03), glow, 0, .48, 0, blade);
      }
      break;
    }
    case 'nature': {
      add(new THREE.CylinderGeometry(.08, .13, .7, 10), body, 0, -.7, 0);
      [[.58, 0, -.15, 0], [.46, -.3, .3, .1], [.4, .3, .4, -.1], [.34, 0, .78, .05]].forEach(([r, x, y, z], i) => {
        const m = add(new THREE.IcosahedronGeometry(r, 0), i % 2 ? body : glow, x, y, z); m.rotation.set(i, i * 2, 0);
      });
      break;
    }
    case 'society': {
      add(new THREE.SphereGeometry(.6, 32, 20), body);
      add(new THREE.SphereGeometry(.66, 14, 9), new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: .55, toneMapped: false }));
      const orbit = new THREE.Group(); orbit.rotation.set(1.15, 0, .4); g.add(orbit); spinner = orbit;
      add(new THREE.TorusGeometry(1, .025, 8, 80), glow, 0, 0, 0, orbit);
      for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(.1, 14, 10), glow, Math.cos(i * 2.1), Math.sin(i * 2.1), 0, orbit);
      break;
    }
  }
  g.userData.spinner = spinner;
  return { group: g, glow };
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!, gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.22, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A power-up's icon (the same SVG path as in the UI), white on a dark disc. */
function iconTexture(d: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(0,0,0,.62)'; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
  x.translate(64, 64); x.scale(3.4, 3.4); x.translate(-12, -12);
  x.strokeStyle = '#ffffff'; x.lineWidth = 2.1; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(new Path2D(d));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

let measurer: CanvasRenderingContext2D | null = null;
const fontOf = (kind: number, px: number) => { const t = TILE[kind]!; return `${t.weight} ${px}px ${t.mono ? MONO : SANS}`; };
/** World width of a text brick. */
function tileWidth(text: string, kind: number, k: number) {
  measurer ??= document.createElement('canvas').getContext('2d')!;
  const t = TILE[kind]!; measurer.font = fontOf(kind, 100);
  return measurer.measureText(text).width / 100 * t.size * k + t.pad * 2 * k;
}
/** Groups words into chunks of at most `max` characters (a long word stays whole). */
function chunks(text: string, max: number) {
  const out: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const lastChunk = out[out.length - 1];
    if (lastChunk && lastChunk.length + 1 + word.length <= max) out[out.length - 1] = `${lastChunk} ${word}`; else out.push(word);
  }
  return out;
}
/** Cuts a w × h rectangle (centred on 0) into n fragments along jagged vertical tears. */
function tornShapes(w: number, h: number, n: number) {
  const steps = 4, jag = Math.min(.14, w / n * .18);
  const tears = Array.from({ length: n + 1 }, (_, j) => {
    const edge = j === 0 || j === n, x0 = -w / 2 + w * j / n + (edge ? 0 : rand(-.12, .12) * w / n);
    return Array.from({ length: steps + 1 }, (_, i) => new THREE.Vector2(edge ? x0 : x0 + rand(-jag, jag), h / 2 - h * i / steps));
  });
  return tears.slice(0, n).map((left, j) => new THREE.Shape([...left, ...[...tears[j + 1]].reverse()]));
}

const disposeTree = (o: THREE.Object3D) => o.traverse(n => {
  const m = n as THREE.Mesh;
  m.geometry?.dispose();
  (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach(mt => { (mt as THREE.MeshBasicMaterial).map?.dispose(); mt.dispose(); });
});

export function createArena(host: HTMLElement, ev: ArenaEvents): Arena | null {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch { return null; }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.localClippingEnabled = true; // model pieces (splitModel)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#020306');
  scene.fog = new THREE.Fog('#020306', 70, 300);
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .04).texture; scene.environmentIntensity = .28;
  room.dispose(); pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(FOV, 1, .1, 700); camera.position.z = DIST;
  const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
  scene.add(new THREE.HemisphereLight('#a8e8ff', '#101820', .7));
  const key = new THREE.DirectionalLight('#ffffff', 1.6); key.position.set(-6, 10, 14); scene.add(key);
  const ballLight = new THREE.PointLight('#93f1f7', 0, 9, 2); scene.add(ballLight);

  // ---------- post: bloom + a chromatic split that spikes on dives and big hits ----------
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .6, .5, .84); composer.addPass(bloom);
  const rgb = new ShaderPass(RGBShiftShader); rgb.uniforms.amount.value = 0; composer.addPass(rgb);
  composer.addPass(new OutputPass());

  // ---------- backdrop: a star field that streaks on dives; on the home page only, two nebulae and a ring tunnel ----------
  const glowTex = glowTexture();
  const sprite = (color: string, opacity: number) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const nebA = sprite('#93f1f7', .16); nebA.scale.set(110, 70, 1); nebA.position.set(-14, 8, -80); scene.add(nebA);
  const nebB = sprite('#9ae187', .1); nebB.scale.set(120, 80, 1); nebB.position.set(18, -10, -95); scene.add(nebB);

  const RINGS = 12, RING_GAP = 24;
  const ringGeo = new THREE.TorusGeometry(19, .05, 6, 120);
  const rings = Array.from({ length: RINGS }, (_, i) => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? '#9ae187' : '#93f1f7', transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.z = -30 - i * RING_GAP; scene.add(m); return m;
  });

  const STARS = 900, starPos = new Float32Array(STARS * 6), starCol = new Float32Array(STARS * 6), starZ = new Float32Array(STARS);
  const starBase = new Float32Array(STARS * 3), starTw = Float32Array.from({ length: STARS }, () => rand(.4, 1.2));
  const starGeo = new THREE.BufferGeometry();
  for (let i = 0; i < STARS; i++) {
    const x = rand(-90, 90), y = rand(-60, 60), b = rand(.35, 1), tint = Math.random();
    starZ[i] = rand(-300, -25);
    starPos.set([x, y, starZ[i], x, y, starZ[i]], i * 6);
    const c = tint < .5 ? [.6, .95, .97] : tint < .75 ? [.7, .9, .6] : [1, 1, 1];
    starBase.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3).setUsage(THREE.DynamicDrawUsage));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3).setUsage(THREE.DynamicDrawUsage));
  const stars = new THREE.LineSegments(starGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  stars.frustumCulled = false; scene.add(stars);

  // The ceiling under the HUD, drawn as a thin neon line.
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(1, .035), new THREE.MeshBasicMaterial({ color: '#93f1f7', transparent: true, opacity: .4, toneMapped: false }));
  scene.add(ceiling);

  // ---------- paddle: a glossy capsule with a neon strip ----------
  const padMat = new THREE.MeshPhysicalMaterial({ color: '#0e1622', metalness: .75, roughness: .2, clearcoat: 1, clearcoatRoughness: .08 });
  const paddle = new THREE.Group(); paddle.position.y = PADDLE_Y; scene.add(paddle);
  const padCore = new THREE.Mesh(new THREE.CylinderGeometry(PADDLE_R, PADDLE_R, 1, 28, 1, true), padMat); padCore.rotation.z = Math.PI / 2; paddle.add(padCore);
  const capGeo = new THREE.SphereGeometry(PADDLE_R, 28, 16), capL = new THREE.Mesh(capGeo, padMat), capR = new THREE.Mesh(capGeo, padMat); paddle.add(capL, capR);
  const padNeon = new THREE.Mesh(new THREE.BoxGeometry(1, .07, .07), new THREE.MeshBasicMaterial({ color: '#93f1f7', toneMapped: false })); padNeon.position.z = PADDLE_R - .02; paddle.add(padNeon);
  const padHalo = sprite('#93f1f7', .14); padHalo.position.z = -.4; paddle.add(padHalo);
  const sizePaddle = (w: number) => {
    padCore.scale.y = Math.max(.01, w - PADDLE_R * 2); capL.position.x = -(w / 2 - PADDLE_R); capR.position.x = w / 2 - PADDLE_R;
    padNeon.scale.x = Math.max(.01, w - .5); padHalo.scale.set(w * 1.7, 1.6, 1);
  };

  // ---------- balls + their light trails (kept soft: the ball reads as a solid object, not a lamp) ----------
  const BALL_TINT = new THREE.Color('#bdf7f5'), FIRE_TINT = new THREE.Color('#ff8a3d'), GUIDE_TINT = new THREE.Color('#ffd166');
  const ballGeo = new THREE.SphereGeometry(BALL_R, 32, 16);
  const ballMat = new THREE.MeshStandardMaterial({ color: '#b9c4c6', emissive: BALL_TINT, emissiveIntensity: .35, roughness: .35, metalness: .2 });
  const ballMeshes = Array.from({ length: 8 }, () => {
    const m = new THREE.Mesh(ballGeo, ballMat), h = sprite('#93f1f7', .1); h.scale.setScalar(1.4); m.add(h); m.visible = false; scene.add(m); return m;
  });
  const TRAIL = 14, trailPos = new Float32Array(8 * TRAIL * 3), trailCol = new Float32Array(8 * TRAIL * 3), trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3).setUsage(THREE.DynamicDrawUsage));
  const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({ size: .5, map: glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  trail.frustumCulled = false; scene.add(trail);

  // ---------- shockwave rings (paddle hits, catches, a finished model) ----------
  const white = new THREE.Color('#ffffff');
  const waveGeo = new THREE.RingGeometry(.88, 1, 72);
  const waves = Array.from({ length: 10 }, () => {
    const m = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.visible = false; scene.add(m); return { m, life: 0, max: 1, r: 1 };
  });
  let waveHead = 0;

  // ---------- power-up capsules: the power's colour, its icon on a disc in front ----------
  const capsuleGeo = new THREE.CapsuleGeometry(.34, .9, 8, 20).rotateZ(Math.PI / 2), iconGeo = new THREE.PlaneGeometry(.66, .66);
  const kit = POWERS.map(p => ({
    body: new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: .28, roughness: .35, metalness: .3 }),
    icon: new THREE.MeshBasicMaterial({ map: iconTexture(p.d), transparent: true, depthWrite: false }),
  }));

  // ---------- the home backdrop: one relic per category, turning in a ring (homeRig carries it on dives) ----------
  const homeRig = new THREE.Group(); scene.add(homeRig);
  const showcase = new THREE.Group(); showcase.visible = false; homeRig.add(showcase);
  const ring = new THREE.Group(); ring.rotation.x = .32; showcase.add(ring);
  const cats = Object.keys(categoryColor) as Category[];
  cats.forEach((cat, i) => {
    const { group } = relic(cat, new THREE.Color(categoryColor[cat])), a = i / cats.length * Math.PI * 2;
    const halo = sprite(categoryColor[cat], .22); halo.scale.setScalar(3.2); halo.position.z = -.5; group.add(halo);
    group.position.set(Math.cos(a) * 6.4, 0, Math.sin(a) * 6.4); group.userData.seed = i;
    ring.add(group);
  });

  // ---------- level content ----------
  const levelGroup = new THREE.Group(); scene.add(levelGroup);
  let retired: (() => void)[] = [];

  // ---------- state ----------
  /** `dir`: which way the stars stream on a warp, 1 towards the camera (zooming in), -1 away (zooming out). */
  const fx = { warp: 0, flash: 0, scenery: 1, dir: 1 };
  let levels: LevelSpec[] = [];
  let w = 1, h = 1, hw = HALF_H, top = HALF_H - 1.4, topPx = 56, padY = PADDLE_Y, builtAspect = 1;
  let bricks: Brick[] = [], balls: Ball[] = [], drops: Drop[] = [], debris: Debris[] = [], models: Model[] = [], chain: { b: Brick; at: number }[] = [];
  /** Each model piece's clipping planes: in its own space, and in the world (updated every frame). */
  let clips: { obj: THREE.Object3D; local: THREE.Plane[]; world: THREE.Plane[] }[] = [];
  let bag: number[] = [];
  let phase: Phase = 'done', level = 0, score = 0, lives = 3, combo = 0, bestCombo = 0, time = 0, clock = 0, levelTotal = 1, levelBroken = 0;
  let gateOpen = false, lap = 0, crossed = 0, rushLeft = 0, rushShown = -1;
  let opts: RunOptions = { mode: 'story', difficulty: 1, lives: 3, powerFreq: 1, shake: true, startLevel: 0, rtl: false, powerNames: [], perfect: '' };
  const pad = { x: 0, target: 0, w: PADDLE_W, left: false, right: false };
  /** Seconds left on each timed power-up. */
  const pw: Record<'wide' | 'slow' | 'fire' | 'guide', number> = { wide: 0, slow: 0, fire: 0, guide: 0 };
  const look = { x: 0, y: 0 };
  let camX = 0, shake = 0, paused = false, running = false, raf = 0, last = 0;
  let active: gsap.core.Timeline | null = null;

  const speed = () => BASE_SPEED * DIFF[opts.difficulty].speed * (1 + Math.min(level, 14) * .02 + lap * .12) * (pw.slow > 0 ? .62 : 1);
  const padBase = () => Math.min(PADDLE_W * DIFF[opts.difficulty].paddle, hw * 1.05);
  const emitHud = () => ev.hud({ score, lives, combo, level, progress: levelBroken / levelTotal, gate: gateOpen, clock: opts.mode === 'rush' ? Math.max(0, Math.ceil(rushLeft)) : -1, lap });
  const emitPowers = () => ev.powers((Object.keys(pw) as (keyof typeof pw)[]).filter(k => pw[k] > 0).map(id => ({ id, left: pw[id], total: POWERS.find(p => p.id === id)!.seconds })));
  const setPhase = (p: Phase) => { phase = p; ev.phase(p); };
  // A function, not `phase === 'live'` inline: TS would keep a stale narrowing across the calls that change it.
  const live = () => phase === 'live';
  const v3 = new THREE.Vector3();
  const pop = (x: number, y: number, text: string, hot = false) => {
    v3.set(x, y, 0).project(camera);
    const px = clamp((v3.x + 1) / 2 * w, Math.min(54, w * .16), Math.max(w - 54, w * .84));
    const py = clamp((1 - v3.y) / 2 * h, topPx + 24, h - 56);
    ev.pop(px, py, text, hot);
  };

  // Beside the home page's text: on the right, or on the left when the page reads right to left.
  function placeShowcase() {
    const wide = camera.aspect > 1.1, side = getComputedStyle(host).direction === 'rtl' ? -1 : 1;
    showcase.position.set(wide ? hw * .4 * side : 0, wide ? -.3 : -3.5, wide ? -5 : -15);
  }

  function fit() {
    w = Math.max(1, host.clientWidth || innerWidth); h = Math.max(1, host.clientHeight || innerHeight);
    renderer.setSize(w, h); composer.setSize(w, h); bloom.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    hw = HALF_H * camera.aspect;
    // Leave thumb-drag room under the paddle on portrait phones so fingers never cover the ball.
    padY = camera.aspect < .85 ? -7.35 : PADDLE_Y;
    paddle.position.y = padY;
    top = HALF_H - (topPx + 10) * (2 * HALF_H / h);
    ceiling.scale.x = hw * 2; ceiling.position.y = top + .05;
    placeShowcase();
    if (bricks.length && Math.abs(camera.aspect - builtAspect) > .12) {
      if (levelBroken === 0 && (phase === 'serve' || phase === 'intro' || phase === 'warp') && levels[level]) {
        const vis = levelGroup.visible, cur = level;
        clearLevel(); buildLevel(cur); levelGroup.visible = vis;
        if (!vis) setAlpha(levelGroup, 0);
        if (phase === 'serve') serve();
      } else {
        // Keep every remaining brick reachable inside the walls after an orientation change.
        for (const b of bricks) if (b.alive) {
          if (b.w > hw * 1.8) { const s = hw * 1.8 / b.w; b.obj.scale.x *= s; b.w *= s; }
          const lim = Math.max(0, hw - b.w / 2 - .15);
          b.hx = clamp(b.hx, -lim, lim); b.x = clamp(b.x, -lim, lim); b.obj.position.x = b.x;
        }
      }
    }
  }

  function flushRetired() { retired.forEach(f => f()); retired = []; }
  function clearLevel() {
    flushRetired();
    for (const child of [...levelGroup.children]) { disposeTree(child); levelGroup.remove(child); }
    levelGroup.visible = true;
    bricks = []; chain = []; debris = []; models = []; clips = [];
  }
  // The year being left keeps travelling, and is disposed once it is out of sight.
  function retire() {
    const group = new THREE.Group(); group.position.copy(levelGroup.position);
    if (levelGroup.children.length) group.add(...levelGroup.children);
    scene.add(group);
    bricks = []; chain = []; debris = []; models = []; clips = [];
    const done = () => { disposeTree(group); scene.remove(group); };
    retired.push(done);
    return { group, done: () => { retired = retired.filter(f => f !== done); done(); } };
  }

  // One text brick, printed flush on the page so it reads as part of the website.
  function tile(slot: Slot, k: number, color: THREE.Color) {
    const t = TILE[slot.kind]!;
    const cw = Math.min(2048, Math.ceil(slot.w * PPU)), ch = Math.ceil(slot.h * PPU), sx = cw / slot.w, lw = Math.max(2, ch * .05);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const x = c.getContext('2d')!, hex = `#${color.getHexString()}`;
    if (slot.kind === TAG || slot.kind === CTA) {
      x.beginPath(); x.roundRect(lw, lw, cw - lw * 2, ch - lw * 2, ch / 2);
      if (slot.kind === CTA) { x.fillStyle = hex; x.fill(); } else { x.strokeStyle = hex; x.lineWidth = lw; x.stroke(); }
    }
    // Text kept just under the bloom threshold: it stays crisp instead of glowing.
    x.fillStyle = slot.kind === CTA ? '#000000' : slot.kind === TAG ? `#${color.clone().lerp(white, .3).getHexString()}`
      : slot.kind === TITLE ? '#e6e6e6' : slot.kind === STORY ? '#aab3b5' : slot.kind === WHO ? '#7f8a8d' : '#c9d1d4';
    const basePx = t.size * k * sx;
    x.font = fontOf(slot.kind, basePx);
    const maxTextW = Math.max(8, cw - t.pad * 2 * k * sx), measured = x.measureText(slot.text).width;
    if (measured > maxTextW) x.font = fontOf(slot.kind, basePx * (maxTextW / measured));
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = opts.rtl ? 'rtl' : 'ltr';
    x.fillText(slot.text, cw / 2, ch / 2 + ch * .04);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
    // No box behind the text: the words float in space like a page's content, without the page.
    return new THREE.Mesh(new THREE.PlaneGeometry(slot.w, slot.h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  }

  // The web page of a year at text scale k: a nav bar, then one section per invention (its model in an image
  // card, a category tag, the headline word by word, the paragraph, a button, who did it). Two inventions sit
  // in two columns, or stacked on narrow screens; a lone one gets a hero layout with the image beside the text,
  // and with `beside` every section that is wide enough does (shorter sections, so the page can be larger).
  // y is measured down from the page's top edge; text runs from the start edge (the right one in Arabic).
  function plan(L: LevelSpec, k: number, stacked: boolean, beside: boolean) {
    const narrow = camera.aspect < .9;
    const pageW = Math.min(hw * 2 * (narrow ? .92 : .9), 40), pad = .2 * k, innerW = pageW - pad * 2, gap = .14 * k;
    const dir = opts.rtl ? -1 : 1, start = -dir * innerW / 2;
    const slots: Slot[] = [];
    let y = -pad;
    const rows = (texts: string[], kind: number, ex: number, x0: number, width: number) => {
      const th = TILE[kind]!.h * k;
      let x = x0;
      for (const text of texts) {
        const tw = Math.min(width, tileWidth(text, kind, k));
        if (x !== x0 && Math.abs(x - x0) + tw > width) { x = x0; y -= th + gap; }
        slots.push({ kind, text, ex, x: x + dir * tw / 2, y: y - th / 2, w: tw, h: th });
        x += dir * (tw + gap);
      }
      if (texts.length) y -= th + gap;
    };

    const navH = TILE[NAV]!.h * k, navY = y - navH / 2, logo = 'MuséArcade', logoW = Math.min(innerW * .48, tileWidth(logo, NAV, k));
    slots.push({ kind: NAV, text: logo, ex: 0, x: start + dir * logoW / 2, y: navY, w: logoW, h: navH });
    let end = -start;
    for (const text of [String(L.year), ...Array.from(new Set(L.exhibits.map(e => e.tag)))]) {
      const tw = tileWidth(text, NAV, k);
      if (Math.abs(end - start) - tw < logoW + gap * 3) break;
      slots.push({ kind: NAV, text, ex: 0, x: end - dir * tw / 2, y: navY, w: tw, h: navH });
      end -= dir * (tw + gap * 2);
    }
    y -= navH + .25 * k;
    const rule = y;
    y -= (narrow ? .36 : .5) * k;

    const n = L.exhibits.length, colGap = (narrow ? .55 : 1.2) * k;
    const groups = stacked || n === 1 ? [L.exhibits.map((_, i) => i)] : L.exhibits.map((_, i) => [i]);
    const colW = (innerW - colGap * (groups.length - 1)) / groups.length;
    const top0 = y;
    let bottom = y;
    groups.forEach((group, gi) => {
      const x0 = start + dir * gi * (colW + colGap);
      y = top0;
      group.forEach((ex, j) => {
        const e = L.exhibits[ex];
        const compactSide = narrow && beside && colW > 8.2 * k;
        const wideSide = (beside || groups.length === 1 && group.length === 1) && colW > (beside ? 12.5 : 15) * k;
        const side = compactSide || wideSide;
        const R = (compactSide ? 2.45 : wideSide ? 4.6 : narrow ? 2.75 : 3.2) * k;
        if (j) y -= (narrow ? .44 : .6) * k;
        const cx = side ? x0 + dir * (colW - R / 2) : x0 + dir * R / 2, imageBottom = y - R;
        slots.push({ kind: PART, text: '', ex, x: cx, y: y - R / 2, w: R, h: R });
        const tw = side ? colW - R - colGap : colW;
        const storyMax = Math.max(16, Math.min(30, Math.floor(tw / k * 4.5)));
        const whoMax = Math.max(20, Math.min(36, Math.floor(tw / k * 6.2)));
        if (!side) y -= R + .26 * k;
        rows([e.tag], TAG, ex, x0, tw); y -= .06 * k;
        rows(e.title.split(/\s+/).filter(Boolean), TITLE, ex, x0, tw); y -= .1 * k;
        rows(chunks(e.text, storyMax), STORY, ex, x0, tw); y -= .14 * k;
        rows([e.cta], CTA, ex, x0, tw); y -= .06 * k;
        rows(chunks(e.who, whoMax), WHO, ex, x0, tw);
        if (side) y = Math.min(y, imageBottom);
      });
      bottom = Math.min(bottom, y);
    });
    return { slots, pageW, rule, pad, height: -bottom + pad };
  }

  // An invention's model, cut by a 3 × 3 grid over its image card: each cell is one brick showing exactly
  // its part of the model (a copy of the whole model, clipped to the cell by four planes that move with it).
  function splitModel(e: LevelExhibit, ex: number, cx: number, cy: number, R: number) {
    const color = new THREE.Color(categoryColor[e.cat]), src = relic(e.cat, color).group, cell = R / 3, half = cell / 2;
    src.scale.setScalar(R * .46); src.rotation.set(.25, .55, 0); src.updateMatrixWorld(true);
    const boxes: THREE.Box3[] = [];
    src.traverse(o => { if ((o as THREE.Mesh).isMesh || (o as THREE.LineSegments).isLineSegments) boxes.push(new THREE.Box3().setFromObject(o)); });
    let count = 0;
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
      const px = (col - 1) * cell, py = (1 - row) * cell;
      if (!boxes.some(b => b.max.x > px - half && b.min.x < px + half && b.max.y > py - half && b.min.y < py + half)) continue; // an empty cell
      const piece = new THREE.Group(), model = src.clone(), local = [
        new THREE.Plane(new THREE.Vector3(1, 0, 0), half), new THREE.Plane(new THREE.Vector3(-1, 0, 0), half),
        new THREE.Plane(new THREE.Vector3(0, 1, 0), half), new THREE.Plane(new THREE.Vector3(0, -1, 0), half),
      ], world = local.map(p => p.clone()), own = new Map<THREE.Material, THREE.Material>();
      model.position.set(-px, -py, .4);
      model.traverse(o => {
        const m = o as THREE.Mesh; if (!m.material) return;
        const mat = m.material as THREE.Material;
        if (!own.has(mat)) { const c = mat.clone(); c.clippingPlanes = world; c.side = THREE.DoubleSide; own.set(mat, c); }
        m.material = own.get(mat)!;
      });
      piece.add(model); piece.position.set(cx + px, cy + py, 0); levelGroup.add(piece);
      clips.push({ obj: piece, local, world });
      bricks.push({ obj: piece, x: cx + px, y: cy + py, hx: cx + px, w: cell, h: cell, alive: true, color, kind: PART, ex, phase: ex * 2.1, face: null });
      count++;
    }
    src.traverse(o => { const m = o as THREE.Mesh; if (m.material) (m.material as THREE.Material).dispose(); });
    models[ex] = { id: e.id, x: cx, y: cy, left: count, color };
  }

  function buildLevel(i: number) {
    const L = levels[i], narrow = camera.aspect < .9;
    builtAspect = camera.aspect;
    const yLow = padY + (narrow ? 6.4 : MIN_GAP), yTop = top - .3, avail = yTop - yLow;
    let best: (ReturnType<typeof plan> & { k: number }) | null = null;
    const stackChoices = L.exhibits.length > 1 ? (narrow ? [true] : [false, true]) : [false];
    const besideChoices = narrow || L.exhibits.length > 1 ? [false, true] : [false];
    // Every layout is tried at its largest scale that fits; the largest wins.
    for (const stacked of stackChoices) for (const beside of besideChoices) {
      for (let k = 2.2; k >= .4; k -= .04) {
        const p = plan(L, k, stacked, beside);
        const fitsX = p.slots.every(s => Math.abs(s.x) + s.w / 2 <= hw - .08);
        if ((p.height - p.pad <= avail && fitsX) || k - .04 < .4) { if (!best || k > best.k) best = { k, ...p }; break; }
      }
    }
    const { k, slots, pageW, rule, height } = best!;
    const dy = yTop - Math.max(0, (avail - height) * .3);
    // The nav bar's underline: not a brick, it stays as the content breaks away.
    const navLine = new THREE.Mesh(new THREE.PlaneGeometry(pageW, .03), new THREE.MeshBasicMaterial({ color: LINE }));
    navLine.position.set(0, dy + rule, -.18); levelGroup.add(navLine);
    for (const s of slots) {
      const e = L.exhibits[s.ex], color = new THREE.Color(categoryColor[e.cat]), y = s.y + dy;
      if (s.kind === PART) { splitModel(e, s.ex, s.x, y, s.w); continue; }
      const mesh = tile(s, k, color); mesh.position.set(s.x, y, 0); levelGroup.add(mesh);
      bricks.push({ obj: mesh, x: s.x, y, hx: s.x, w: s.w, h: s.h, alive: true, color, kind: s.kind, ex: s.ex, phase: Math.round(y * 2) * .7, face: mesh.material as THREE.MeshBasicMaterial });
    }
    levelTotal = bricks.length; levelBroken = 0; gateOpen = false;
  }

  function serve() {
    active = null;
    balls = [{ x: pad.x, y: padY + PADDLE_R + BALL_R + .02, vx: 0, vy: 0, trail: [] }];
    setPhase('serve');
  }

  function hideBalls() { balls = []; drops.forEach(d => scene.remove(d.obj)); drops = []; }
  function clearPowers() { pw.wide = pw.slow = pw.fire = pw.guide = 0; emitPowers(); }

  // The one transition, in three beats that never overlap: whatever is on screen (the home's ring or a year)
  // zooms past the camera, the year's title plays on the empty sky (GameEngine YearCard), then the year
  // arrives from far ahead. `to`: a level index, or the home (no title: the ring comes back from behind).
  function travel(to: number | 'home') {
    active?.kill(); gsap.killTweensOf(fx); gsap.killTweensOf(showcase.scale); gsap.killTweensOf(stars.material);
    stars.material.opacity = 1; showcase.scale.setScalar(1);
    hideBalls(); flushRetired();
    const fromHome = phase === 'attract', old = fromHome ? null : retire(), home = to === 'home';
    if (!fromHome) { showcase.visible = false; homeRig.position.z = 0; } // a dive from the home may have been cut short
    const tl = gsap.timeline(); active = tl;
    if (home) {
      // Behind the camera before it shows, so the ring is never seen in place before the zoom out brings it.
      homeRig.position.z = reduced ? 0 : DIST + 30;
      setPhase('attract'); paddle.visible = ceiling.visible = false; placeShowcase(); showcase.visible = true;
    }
    else {
      level = to; levelGroup.position.z = 0; buildLevel(to); levelGroup.visible = false; setAlpha(levelGroup, 0);
      setPhase(fromHome ? 'intro' : 'warp'); tl.eventCallback('onComplete', serve);
    }
    const title = () => { if (!home) { ev.level(to); emitHud(); } };
    if (reduced) {
      old?.done(); if (fromHome) showcase.visible = false;
      homeRig.position.z = 0; fx.scenery = home ? 1 : 0;
      if (home) { tl.to({}, { duration: .8 }); return; }
      title(); tl.call(() => { levelGroup.visible = true; setAlpha(levelGroup, 1); }, [], YEAR_CARD).to({}, { duration: .4 }, YEAR_CARD);
      return;
    }
    tone('wave');
    // The year fades in where it stands: the dive before the title was the zoom, no second one.
    const arrive = (at: number) => {
      const inn = { a: 0 };
      tl.call(() => { levelGroup.visible = true; }, [], at)
        .to(inn, { a: 1, duration: .6, ease: 'power1.out', onUpdate: () => setAlpha(levelGroup, inn.a) }, at);
    };
    if (fromHome) {
      // Into the first year: the camera flies into the home's ring at an even pace, so the relics are seen
      // growing and sliding out of the frame instead of popping out at the end; the backdrop fades meanwhile.
      fx.dir = 1;
      tl.to(fx, { warp: 1, duration: DIVE * .75, ease: 'power2.in' }, 0).to(fx, { warp: 0, duration: .8, ease: 'power2.out' }, DIVE * .75)
        .to(fx, { scenery: 0, duration: DIVE, ease: 'power1.inOut' }, 0)
        .to(homeRig.position, { z: DIST + 30, duration: DIVE, ease: 'power1.in' }, 0)
        .call(() => { showcase.visible = false; homeRig.position.z = 0; title(); }, [], DIVE);
      arrive(DIVE + YEAR_CARD);
      return;
    }
    if (home) {
      // Back home: the year falls away into the distance, fading, while the ring comes from behind the camera
      // and slows into place, the relics entering the frame from its edges as the camera pulls back.
      fx.dir = -1;
      const out = { a: 1 };
      setAlpha(homeRig, 1);
      tl.to(fx, { warp: 1, duration: .5, ease: 'power2.in' }, 0).to(fx, { warp: 0, duration: 1.2, ease: 'power2.out' }, .5)
        .to(fx, { scenery: 1, duration: 1.4, ease: 'power1.inOut' }, 0)
        .to(old!.group.position, { z: -FAR, duration: 1, ease: 'power2.in' }, 0)
        .to(out, { a: 0, duration: .9, ease: 'power1.in', onUpdate: () => setAlpha(old!.group, out.a) }, 0)
        .call(() => old!.done(), [], 1.02)
        .fromTo(homeRig.position, { z: DIST + 30 }, { z: 0, duration: DIVE + .5, ease: 'power2.out' }, .15);
      return;
    }
    fx.dir = 1;
    // Between two years: the old year rushes past the camera, the next year's title, then the year.
    tl.to(fx, { warp: 1, duration: .55, ease: 'power2.in' }, 0).to(fx, { warp: 0, duration: .8, ease: 'power2.out' }, .55)
      .to(old!.group.position, { z: DIST + 14, duration: .7, ease: 'power2.in' }, 0)
      .call(() => { old!.done(); title(); }, [], .72);
    arrive(.72 + YEAR_CARD);
  }

  /** Fades a whole scene (its materials keep their own opacity, scaled by `a`). */
  function setAlpha(root: THREE.Object3D, a: number) {
    root.traverse(o => {
      const m = (o as THREE.Mesh).material; if (!m) return;
      for (const mt of Array.isArray(m) ? m : [m]) {
        const u = mt.userData;
        if (u.baseOpacity === undefined) { u.baseOpacity = mt.opacity; u.baseTransparent = mt.transparent; }
        mt.opacity = u.baseOpacity * a; mt.transparent = a < 1 || u.baseTransparent;
      }
    });
  }

  function wave(x: number, y: number, r: number, color: THREE.Color, max = .5) {
    const wv = waves[waveHead]; waveHead = (waveHead + 1) % waves.length;
    wv.m.position.set(x, y, .1); wv.life = 0; wv.max = max; wv.r = r; wv.m.visible = true;
    (wv.m.material as THREE.MeshBasicMaterial).color.copy(color);
  }

  // The break, as in old arcade games: a text brick tears into jagged fragments that drop and fade,
  // a model piece falls away and shrinks.
  function tear(b: Brick) {
    if (b.kind === PART) { debris.push({ obj: b.obj, vx: rand(-1.5, 1.5), vy: rand(.5, 2.5), vr: rand(-4, 4), life: 0, max: 1.1, mat: null }); return; }
    b.obj.visible = false;
    if (reduced || !b.face) return;
    const n = b.w > b.h * 2.6 ? 3 : 2;
    tornShapes(b.w, b.h, n).forEach((shape, i) => {
      const geo = new THREE.ShapeGeometry(shape), pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let j = 0; j < pos.count; j++) uv.setXY(j, pos.getX(j) / b.w + .5, pos.getY(j) / b.h + .5);
      const mat = new THREE.MeshBasicMaterial({ map: b.face!.map, transparent: true, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat); m.position.set(b.x, b.y, .06); levelGroup.add(m);
      const out = i - (n - 1) / 2;
      debris.push({ obj: m, vx: out * rand(1, 2) + rand(-.4, .4), vy: rand(1, 3), vr: (out || rand(-1, 1)) * rand(1.5, 3), life: 0, max: rand(.9, 1.2), mat });
    });
  }

  // Power-ups come out of a shuffled bag: every kind shows up before any repeats.
  function spawnDrop(x: number, y: number) {
    if (!bag.length) bag = gsap.utils.shuffle(POWERS.map((_, i) => i).filter(i => !(opts.mode === 'zen' && POWERS[i].id === 'life')));
    const kind = bag.pop()!;
    const obj = new THREE.Group(), body = new THREE.Mesh(capsuleGeo, kit[kind].body), icon = new THREE.Mesh(iconGeo, kit[kind].icon);
    icon.position.z = .36; obj.add(body, icon); obj.position.set(x, y, 0); scene.add(obj);
    drops.push({ obj, body, x, y, kind });
    ev.drop(POWERS[kind].id);
  }

  function catchPower(d: Drop) {
    const p = POWERS[d.kind];
    tone('power'); pop(d.x, padY + 1.3, opts.powerNames[d.kind] ?? p.id, true);
    wave(d.x, padY + .2, 2.4, new THREE.Color(p.color), .5);
    switch (p.id) {
      case 'multi': {
        const base = balls[0]; if (!base) break;
        const sp = speed(), a0 = Math.atan2(base.vx, base.vy);
        for (const o of [-.45, .45]) if (balls.length < 8) balls.push({ x: base.x, y: base.y, vx: Math.sin(a0 + o) * sp, vy: Math.abs(Math.cos(a0 + o) * sp), trail: [] });
        break;
      }
      case 'life':
        if (opts.mode === 'rush') { rushLeft += 10; pop(d.x, padY + 2.2, '+10 s', true); } else lives++;
        emitHud(); break;
      default: pw[p.id] = p.seconds; emitPowers();
    }
  }

  function kill(b: Brick, mult: number, chained: boolean) {
    b.alive = false; levelBroken++;
    const pts = POINTS[b.kind] * mult; score += pts;
    tear(b);
    if (!chained) { tone('break', combo); shake = Math.max(shake, .12); pop(b.x, b.y + .6, mult > 1 ? `+${pts} ×${mult}` : `+${pts}`, mult > 1); }
    const model = b.kind === PART ? models[b.ex] : null;
    if (model && !--model.left) {
      // The last piece of a model: the invention is broken.
      fx.flash = .01; tone('power'); shake = Math.max(shake, .45); ev.exhibit(model.id);
      wave(model.x, model.y, 3.5, model.color, .5);
      if (opts.powerFreq) spawnDrop(model.x, model.y);
    } else if (!chained && Math.random() < DROP_CHANCE[opts.powerFreq]) spawnDrop(b.x, b.y);
    if (!gateOpen && levelBroken / levelTotal >= GATE && bricks.some(o => o.alive)) { gateOpen = true; ev.gate(); }
    emitHud();
    if (!bricks.some(o => o.alive)) advance(true);
  }

  function impact(b: Brick) {
    combo++; bestCombo = Math.max(bestCombo, combo);
    kill(b, multiplier(combo), false);
  }

  /** Leaves the year: all of it broken (`perfect`) or past the gate. */
  function advance(perfect: boolean) {
    chain = []; crossed++;
    const bonus = (perfect ? 600 : 250) * (level + 1); score += bonus;
    pop(0, 2, perfect ? `${opts.perfect} +${bonus}` : `+${bonus}`, true);
    if (perfect) wave(0, 1, 14, new THREE.Color("#e6fffb"), .7);
    if (opts.mode === 'rush') { rushLeft += RUSH_BONUS; pop(0, .6, `+${RUSH_BONUS} s`, true); }
    emitHud();
    const lastLevel = level >= levels.length - 1;
    if (lastLevel && opts.mode !== 'endless') { hideBalls(); clearPowers(); setPhase('done'); gsap.delayedCall(1.1, () => finish(true)); return; }
    if (lastLevel) lap++;
    travel(lastLevel ? 0 : level + 1);
  }

  function finish(won: boolean) {
    hideBalls(); clearPowers(); setPhase('done');
    ev.finish({ won, score, time: time * 1000, bestCombo, reached: crossed, mode: opts.mode });
  }

  function loseLife() {
    combo = 0; clearPowers(); tone('boss'); shake = .7; fx.flash = .008;
    if (opts.mode === 'rush') { rushLeft -= RUSH_MISS; pop(pad.x, padY + 1.5, `−${RUSH_MISS} s`, true); }
    else if (opts.mode !== 'zen') lives--;
    emitHud();
    if (lives <= 0 || (opts.mode === 'rush' && rushLeft <= 0)) { finish(false); return; }
    serve();
  }

  function update(dt: number) {
    clock += dt;
    if (phase === 'live') time += dt;
    const warp = fx.warp;
    // Backdrop: stars stream towards the camera (streaks at dive speed); the home's tunnel rings rush past.
    const sv = (fx.scenery * 2.5 + warp * 330 * fx.dir) * dt, tail = (.15 + warp * 9) * (sv < 0 ? -1 : 1), limit = warp > .03 ? 40 : -25;
    for (let i = 0; i < STARS; i++) {
      let z = starZ[i] + sv; if (z > limit) z -= 330; else if (z < -305) z += 330; starZ[i] = z;
      starPos[i * 6 + 2] = z; starPos[i * 6 + 5] = z - tail;
    }
    starGeo.attributes.position.needsUpdate = true;
    for (let i = 0; i < STARS; i++) {
      const tw = 1 - .22 * (.5 + .5 * Math.sin(clock * starTw[i] + i * 2.4));
      starCol[i * 6] = starBase[i * 3] * tw; starCol[i * 6 + 1] = starBase[i * 3 + 1] * tw; starCol[i * 6 + 2] = starBase[i * 3 + 2] * tw;
    }
    starGeo.attributes.color.needsUpdate = true;
    const sc = fx.scenery;
    for (const r of rings) {
      r.visible = sc > .01; (r.material as THREE.MeshBasicMaterial).opacity = .2 * sc;
      r.position.z += (3 + warp * 260 * fx.dir) * dt; r.rotation.z += dt * .05;
      if (r.position.z > 30) r.position.z -= RINGS * RING_GAP; else if (r.position.z < 30 - RINGS * RING_GAP) r.position.z += RINGS * RING_GAP;
    }
    nebA.material.opacity = .16 * sc; nebB.material.opacity = .1 * sc;
    camera.fov = FOV + warp * 24; camera.updateProjectionMatrix();
    fx.flash *= Math.exp(-dt * 7);
    rgb.uniforms.amount.value = reduced ? 0 : warp * .004 + fx.flash;
    bloom.strength = .6 + warp * .5;

    // Home backdrop: the ring of relics turns (still turning as the camera dives into it).
    if (showcase.visible) {
      ring.rotation.y += dt * (reduced ? .04 : .16);
      for (const r of ring.children) {
        r.rotation.y += dt * .7; r.position.y = Math.sin(clock * 1.2 + r.userData.seed) * .25;
        const sp = r.userData.spinner as THREE.Object3D | null; if (sp) sp.rotation.z += dt * 2;
      }
    }
    if (phase === 'attract') {
      // The camera leans gently towards the pointer.
      if (!reduced) {
        rig.rotation.y += (-look.x * .05 - rig.rotation.y) * (1 - Math.exp(-dt * 3));
        rig.rotation.x += (-look.y * .035 - rig.rotation.x) * (1 - Math.exp(-dt * 3));
      }
    } else { rig.rotation.x *= Math.exp(-dt * 4); rig.rotation.y *= Math.exp(-dt * 4); }

    // Timed power-ups run out (only while the ball is in play).
    if (phase === 'live') {
      let changed = false;
      for (const k of Object.keys(pw) as (keyof typeof pw)[]) if (pw[k] > 0) { pw[k] = Math.max(0, pw[k] - dt); if (!pw[k]) changed = true; }
      if (changed) emitPowers();
    }
    if (opts.mode === 'rush' && (phase === 'live' || phase === 'serve')) {
      rushLeft -= dt;
      const shown = Math.max(0, Math.ceil(rushLeft));
      if (shown !== rushShown) { rushShown = shown; emitHud(); }
      if (rushLeft <= 0) { finish(false); return; }
    }

    // Paddle: eased towards the pointer (or keys), leaning into the motion.
    const pwid = pw.wide > 0 ? Math.min(padBase() * 1.5, hw * 1.38) : padBase();
    pad.w += (pwid - pad.w) * (1 - Math.exp(-dt * 10));
    if (pad.left) pad.target -= 24 * dt; if (pad.right) pad.target += 24 * dt;
    pad.target = clamp(pad.target, -hw + pad.w / 2 + .15, hw - pad.w / 2 - .15);
    const prev = pad.x;
    pad.x += (pad.target - pad.x) * (1 - Math.exp(-dt * 22));
    paddle.position.x = pad.x; sizePaddle(pad.w);
    paddle.rotation.z += (clamp((pad.x - prev) / Math.max(dt, .001) * -.006, -.12, .12) - paddle.rotation.z) * (1 - Math.exp(-dt * 12));

    // Bricks: on Chaos every row of the page drifts from side to side; model pieces bob together.
    const drift = DIFF[opts.difficulty].drift;
    for (const b of bricks) {
      if (!b.alive) continue;
      if (drift) {
        const maxDrift = Math.min(drift, Math.max(0, hw - Math.abs(b.hx) - b.w / 2 - .12));
        b.x = b.hx + Math.sin(clock * .8 + b.phase) * maxDrift; b.obj.position.x = b.x;
      }
      if (b.kind === PART && !reduced) b.obj.position.y = b.y + Math.sin(clock * 1.5 + b.ex) * .07;
    }

    // Balls.
    const sp = speed(), py = padY + PADDLE_R;
    for (const ball of balls) {
      if (phase === 'serve') { ball.x = pad.x; ball.y = py + BALL_R + .02; continue; }
      if (phase !== 'live') continue;
      const steps = Math.max(1, Math.ceil(sp * dt / (BALL_R * .6)));
      for (let i = 0; i < steps; i++) {
        ball.x += ball.vx * dt / steps; ball.y += ball.vy * dt / steps;
        if (ball.x < -hw + BALL_R) { ball.x = -hw + BALL_R; ball.vx = Math.abs(ball.vx); }
        if (ball.x > hw - BALL_R) { ball.x = hw - BALL_R; ball.vx = -Math.abs(ball.vx); }
        if (ball.y > top - BALL_R) { ball.y = top - BALL_R; ball.vy = -Math.abs(ball.vy); }
        if (ball.vy < 0 && ball.y - BALL_R <= py && ball.y + BALL_R >= padY - PADDLE_R && Math.abs(ball.x - pad.x) <= pad.w / 2 + BALL_R) {
          const a = clamp((ball.x - pad.x) / (pad.w / 2), -1, 1) * 1.05 + rand(-.06, .06);
          ball.vx = Math.sin(a) * sp; ball.vy = Math.cos(a) * sp; ball.y = py + BALL_R;
          tone('paddle'); if (combo) { combo = 0; emitHud(); }
          wave(ball.x, padY + .2, 1.4, BALL_TINT, .35);
          if (!reduced) gsap.fromTo(paddle.scale, { y: .6, x: 1.06 }, { y: 1, x: 1, duration: .45, ease: 'elastic.out(1,.35)' });
        }
        let hit = false;
        for (const b of bricks) {
          if (!b.alive) continue;
          const cx = clamp(ball.x, b.x - b.w / 2, b.x + b.w / 2), cy = clamp(ball.y, b.y - b.h / 2, b.y + b.h / 2), dx = ball.x - cx, dy = ball.y - cy;
          if (dx * dx + dy * dy >= BALL_R * BALL_R) continue;
          // Fireball: burns straight through without bouncing.
          if (pw.fire > 0) { impact(b); if (!live()) break; continue; }
          // Push the ball out along the shallow axis so it never sits inside a brick.
          if (dx === 0 && dy === 0) { ball.vy = -ball.vy; ball.y += Math.sign(ball.vy) * BALL_R; }
          else if (Math.abs(dx) > Math.abs(dy)) { ball.vx = Math.sign(dx) * Math.abs(ball.vx); ball.x = cx + Math.sign(dx) * BALL_R; }
          else { ball.vy = Math.sign(dy) * Math.abs(ball.vy); ball.y = cy + Math.sign(dy) * BALL_R; }
          impact(b); hit = true; break;
        }
        if ((hit || pw.fire > 0) && !live()) break;
      }
      if (!live()) break;
      // Guided ball (a power-up): curves towards the nearest brick on the way up.
      if (pw.guide > 0 && ball.vy > 0) {
        let t: Brick | null = null, best = Infinity;
        for (const b of bricks) if (b.alive) { const d = Math.hypot(b.x - ball.x, b.y - ball.y); if (d < best) { best = d; t = b; } }
        if (t) {
          const ang = Math.atan2(t.y - ball.y, t.x - ball.x), cur = Math.atan2(ball.vy, ball.vx);
          let d = ang - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
          const na = cur + clamp(d, -2.4 * dt, 2.4 * dt); ball.vx = Math.cos(na) * sp; ball.vy = Math.sin(na) * sp;
        }
      }
      // Keep a steady speed and never let the ball crawl sideways.
      const l = Math.hypot(ball.vx, ball.vy) || 1; ball.vx *= sp / l; ball.vy *= sp / l;
      if (Math.abs(ball.vy) < sp * .3) { ball.vy = Math.sign(ball.vy || 1) * sp * .3; ball.vx = Math.sign(ball.vx || 1) * Math.sqrt(sp * sp - ball.vy * ball.vy); }
    }
    if (phase === 'live') { balls = balls.filter(b => b.y > -HALF_H - 1); if (!balls.length) loseLife(); }

    // The presenter shortcut's chain reaction.
    if (chain.length) {
      const due = chain.filter(c => c.at <= clock); chain = chain.filter(c => c.at > clock);
      due.forEach((c, i) => { if (c.b.alive && (phase === 'live' || phase === 'serve')) { if (i % 3 === 0) tone('break', 6); kill(c.b, 1, true); } });
    }

    // Model pieces' cuts follow them as they drift, bob and fall.
    for (const c of clips) { c.obj.updateMatrixWorld(); c.local.forEach((p, i) => c.world[i].copy(p).applyMatrix4(c.obj.matrixWorld)); }

    // Torn fragments and model pieces fall, spin, and fade.
    debris = debris.filter(d => {
      d.life += dt; d.vy -= 20 * dt;
      d.obj.position.x += d.vx * dt; d.obj.position.y += d.vy * dt; d.obj.rotation.z += d.vr * dt;
      const k = Math.min(1, d.life / d.max);
      if (d.mat) d.mat.opacity = 1 - k * k; else d.obj.scale.setScalar(1 - k * k);
      if (k < 1) return true;
      if (d.mat) { d.obj.removeFromParent(); (d.obj as THREE.Mesh).geometry.dispose(); d.mat.dispose(); } else d.obj.visible = false;
      return false;
    });

    // Power-ups fall, spinning.
    drops = drops.filter(d => {
      d.y -= 4.6 * dt; d.obj.position.set(d.x, d.y, 0); d.body.rotation.x += dt * 5; d.obj.rotation.z = Math.sin(clock * 4 + d.x) * .12;
      if (Math.abs(d.y - padY) < .65 && Math.abs(d.x - pad.x) < pad.w / 2 + .55 && live()) { scene.remove(d.obj); catchPower(d); return false; }
      if (d.y < -HALF_H - 1) { scene.remove(d.obj); return false; }
      return true;
    });

    for (const wv of waves) {
      if (!wv.m.visible) continue;
      wv.life += dt; const k = wv.life / wv.max;
      if (k >= 1) { wv.m.visible = false; continue; }
      wv.m.scale.setScalar(.2 + (1 - (1 - k) ** 3) * wv.r);
      (wv.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * .85;
    }

    // Ball meshes, trails and the light that follows the first ball; fire and guide tint the ball.
    const tint = pw.fire > 0 ? FIRE_TINT : pw.guide > 0 ? GUIDE_TINT : BALL_TINT;
    ballMat.emissive.copy(tint); ballMat.emissiveIntensity = tint === BALL_TINT ? .35 : .9; ballLight.color.copy(tint);
    let n = 0;
    ballMeshes.forEach((m, i) => {
      const b = balls[i]; m.visible = !!b; if (!b) return;
      m.position.set(b.x, b.y, 0); ((m.children[0] as THREE.Sprite).material as THREE.SpriteMaterial).color.copy(tint);
      b.trail.push(new THREE.Vector3(b.x, b.y, 0)); if (b.trail.length > TRAIL) b.trail.shift();
      b.trail.forEach((p, j) => {
        const k = ((j + 1) / b.trail.length) ** 1.8 * .55;
        trailPos.set([p.x, p.y, p.z], n * 3); trailCol.set([tint.r * k, tint.g * k, tint.b * k], n * 3); n++;
      });
    });
    trailGeo.setDrawRange(0, n); trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
    ballLight.intensity = balls[0] ? 4 : 0;
    if (balls[0]) ballLight.position.set(balls[0].x, balls[0].y, 2.4);

    // Camera: shake on impacts, a whisper of parallax with the paddle.
    shake *= Math.exp(-dt * 9);
    const sk = reduced || !opts.shake ? 0 : shake;
    // The paddle's parallax eases out on the home page instead of jumping back to the centre.
    camX += ((phase === 'attract' ? 0 : pad.x * .03) - camX) * (1 - Math.exp(-dt * 3));
    camera.position.set(rand(-1, 1) * sk + camX, rand(-1, 1) * sk, DIST);
  }

  function frame(now: number) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (paused) return;
    update(dt);
    composer.render();
  }
  function run() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } }

  const onResize = () => fit();
  addEventListener('resize', onResize);
  fit();

  return {
    attract() {
      gsap.globalTimeline.resume(); paused = false; clearPowers(); run();
      if (levelGroup.children.length) { travel('home'); return; } // back from a run: dive home
      // First appearance on page load: the camera arrives, the stars streaming past and settling as they
      // fade in, the tunnel and the glow fading up behind them, while the ring grows in.
      setPhase('attract'); paddle.visible = ceiling.visible = false; placeShowcase(); showcase.visible = true;
      if (reduced) { showcase.scale.setScalar(1); return; }
      fx.dir = 1;
      gsap.fromTo(showcase.scale, { x: .01, y: .01, z: .01 }, { x: 1, y: 1, z: 1, duration: 1.6, ease: 'expo.out' });
      gsap.fromTo(stars.material, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: 'power1.out' });
      fx.scenery = 0;
      gsap.fromTo(fx, { warp: .8 }, { warp: 0, duration: 1.8, ease: 'power3.out' });
      gsap.to(fx, { scenery: 1, duration: 2, ease: 'power1.inOut' });
    },
    start(o, lv) {
      opts = o; levels = lv; gsap.globalTimeline.resume();
      fx.flash = 0;
      score = 0; lives = o.lives; combo = 0; bestCombo = 0; time = 0; paused = false;
      lap = 0; crossed = 0; rushLeft = RUSH_START; rushShown = -1; bag = [];
      Object.assign(pad, { x: 0, target: 0, w: padBase(), left: false, right: false });
      clearPowers();
      paddle.visible = ceiling.visible = true;
      emitHud(); run();
      const at = clamp(o.startLevel, 0, levels.length - 1);
      // Restarting the year on screen: rebuilt in place, no dive and no year title.
      if (phase !== 'attract' && at === level && levelGroup.children.length) {
        active?.kill(); active = null; gsap.killTweensOf(fx); gsap.killTweensOf(showcase.scale); gsap.killTweensOf(stars.material);
        stars.material.opacity = 1;
        hideBalls(); clearLevel(); fx.warp = 0; fx.scenery = 0;
        showcase.visible = false; homeRig.position.z = 0; // in case the dive from the home was cut short
        levelGroup.position.z = 0; buildLevel(at); emitHud(); serve();
        return;
      }
      if (phase === 'attract') tone('pair');
      travel(at);
    },
    aim(clientX, clientY, snap) {
      pad.target = (clientX / w * 2 - 1) * hw;
      if (snap) {
        const clamped = clamp(pad.target, -hw + pad.w / 2 + .15, hw - pad.w / 2 - .15);
        pad.x += (clamped - pad.x) * .65;
        paddle.position.x = pad.x;
        if (phase === 'serve' && balls[0]) balls[0].x = pad.x;
      }
      look.x = clientX / w * 2 - 1; if (clientY !== undefined) look.y = clientY / h * 2 - 1;
    },
    keys(left, right) { pad.left = left; pad.right = right; },
    launch() {
      if (phase !== 'serve' || paused) return;
      const a = rand(-.3, .3), sp = speed();
      for (const b of balls) { b.vx = Math.sin(a) * sp; b.vy = Math.cos(a) * sp; }
      setPhase('live');
    },
    next() {
      if (!gateOpen || paused || (phase !== 'serve' && phase !== 'live')) return;
      advance(false);
    },
    skip() {
      if (phase !== 'serve' && phase !== 'live') return;
      bricks.filter(b => b.alive).forEach((b, i) => chain.push({ b, at: clock + .05 + i * .025 }));
    },
    setPaused(p) {
      paused = p;
      // Freezes every GSAP tween (dives, the year title) along with the simulation.
      if (p) gsap.globalTimeline.pause(); else { gsap.globalTimeline.resume(); last = performance.now(); }
    },
    setTop(px) { topPx = px; fit(); },
    relayout() { fit(); },
    dispose() {
      running = false; cancelAnimationFrame(raf); active?.kill(); gsap.globalTimeline.resume();
      clearLevel(); hideBalls(); removeEventListener('resize', onResize);
      disposeTree(scene); glowTex.dispose(); capsuleGeo.dispose(); iconGeo.dispose();
      kit.forEach(k => { k.body.dispose(); k.icon.map?.dispose(); k.icon.dispose(); });
      composer.dispose(); rt.dispose(); renderer.dispose(); renderer.domElement.remove();
    },
  };
}
