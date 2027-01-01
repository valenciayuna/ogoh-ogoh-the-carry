// OGOH-OGOH: The Carry — casual party-physics parade game.
// Carry a giant effigy on a bamboo platform down a Balinese street at dusk:
// shift carrier weight to steer and counter the pendulum sway, duck under
// cables, centre the split gates, and spin at each intersection.
import * as THREE from 'three';
import { createSway, stepSway, impulse, PHYS } from './physics.js';
import { loadLayout } from './layout.js';
import {
  TEX, MAT, registerSlot, applyPropManifest,
  buildEffigy, buildCarrier, buildPlatform, buildPenjor, buildGate,
  buildCableSpan, buildTorch, buildDrum,
  buildCompoundWall, buildBale, buildMeru, buildBanjarHall, buildHouse, buildStall,
  buildScooter, buildPhotoArch,
} from './props.js';
import { ParadeAudio } from './audio.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
// Deterministic RNG so the street is identical every run.
let seed = 20261228;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (arr) => arr[(rand() * arr.length) | 0];

const params = new URLSearchParams(location.search);
const SPEED_MULT = clamp(parseFloat(params.get('fast') || '1') || 1, 1, 12); // QA/debug only

// ---------------- renderer / scene ----------------
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(params.get('qa') === '1' ? 0.5 : Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = params.get('qa') !== '1';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x40264f, 40, 138);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);

const hemi = new THREE.HemisphereLight(0x9a7bc0, 0x3a2430, 1.12);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xffd9a0, 1.5);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.left = -16; moon.shadow.camera.right = 16;
moon.shadow.camera.top = 18; moon.shadow.camera.bottom = -18;
moon.shadow.camera.far = 90;
moon.shadow.bias = -0.0006;
scene.add(moon, moon.target);
// Pooled torch point lights (2 ride the platform, 2 snap to nearest torches).
const torchLights = [];
for (let i = 0; i < 4; i++) {
  const pl = new THREE.PointLight(0xff8c3a, 26, 19, 1.9);
  scene.add(pl); torchLights.push(pl);
}

// Dusk sky dome + stars + moon disc + mountain silhouette.
{
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(430, 24, 14),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP;
        void main(){
          float h = normalize(vP).y;
          vec3 horizon = vec3(0.96, 0.52, 0.30);
          vec3 mid = vec3(0.48, 0.20, 0.38);
          vec3 top = vec3(0.09, 0.08, 0.26);
          vec3 c = h < 0.16 ? mix(horizon, mid, smoothstep(-0.02, 0.16, h))
                            : mix(mid, top, smoothstep(0.16, 0.62, h));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
  sky.position.z = -170;
  sky.renderOrder = -1;
  scene.add(sky);
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const a = rand() * Math.PI * 2, e = 0.25 + rand() * 1.2, r = 410;
    starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, -170 + Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xfff3d6, size: 2.1, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8,
  })));
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(26, 32),
    new THREE.MeshBasicMaterial({ color: 0xffeec4, fog: false }));
  moonDisc.position.set(150, 190, -700);
  scene.add(moonDisc);
  // (horizon stays clean: dusk gradient, moon and stars carry the sky)
}

// ---------------- game state ----------------
const G = {
  mode: 'title', // title | carry | spin | pause | win | lose
  prevMode: 'carry',
  distance: 0, speed: 0, cheer: 72,
  sway: createSway(),
  duckAmount: 0, walkPhase: 0, time: 0, runTime: 0,
  stumbleTimer: 0, stumbleCooldown: 0, shake: 0, jolt: 0,
  crowdSurge: 0, crowdGasp: 0, crowdClock: 0, // crowd reaction state
  windTorque: 0, windUntil: -1,
  stats: { stumbles: 0, perfects: 0, goods: 0, cleans: 0, scrapes: 0, chants: 0, photos: 0, scooters: 0 },
  chant: null, chantHop: 0, prevSpin: false, spinTapQueued: false, best: +(localStorage.getItem('ogohBest') || 0), newBest: false,
  combo: 0, bestCombo: 0, slowmo: 0, fovKick: 0, flash: 0, surgeUntil: -1,
  cheerMark: 72, // last cheer milestone band announced
  spin: null, tutorialUntil: 0, bannerUntil: 0, subUntil: 0,
  layout: null, layoutSource: '', propSummary: {},
  events: [],
};
const audio = new ParadeAudio();
const input = { keys: new Set(), dragU: 0, dragging: false, btnLeft: false, btnRight: false, btnDuck: false, btnSpin: false };

function inputU() {
  let u = input.dragU;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft') || input.btnLeft) u -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight') || input.btnRight) u += 1;
  return clamp(u, -1, 1);
}
const inputDuck = () => input.keys.has('KeyS') || input.keys.has('ArrowDown') || input.btnDuck;
const inputSpin = () => input.keys.has('Space') || input.btnSpin;

// ---------------- world building ----------------
const world = new THREE.Group();
scene.add(world);
const torchFlames = [];   // {pos: Vector3, flame, core, phase}
const cullables = [];     // {obj, z} distance-culled street dressing
function addCullable(obj, z) { cullables.push({ obj, z }); world.add(obj); }
const crowdData = [];
const scooters = []; // {group, at, side, honked}     // {x,z,phase,scale,shirt,front,side,yaw,fx,fz,arm}
let crowdBodies, crowdHeads, crowdArms, crowdUdeng, crowdPhones, crowdOfferings, crowdKids;
const dummy = new THREE.Object3D();
const SHIRTS = [0xf3ead8, 0xe4572e, 0xf7c948, 0x4c9a52, 0x3e7cb1, 0xb8312a, 0xe8a2c0, 0x7a2e5e];

function buildWorld(layout) {
  const L = layout.street.length, HW = layout.street.halfWidth;
  const spins = layout.events.filter((e) => e.type === 'spin' || e.type === 'finale').map((e) => e.at);
  const gates = layout.events.filter((e) => e.type === 'gate').map((e) => e.at);
  const nearAny = (d, list, r) => list.some((v) => Math.abs(v - d) < r);

  // street + sidewalks + cross streets
  const groundTex = TEX.stone; groundTex.repeat.set(3, 95);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 + 26, L + 220),
    new THREE.MeshLambertMaterial({ map: groundTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -(L / 2) + 30);
  ground.receiveShadow = true;
  world.add(ground);
  for (const side of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, L + 160),
      new THREE.MeshLambertMaterial({ color: 0x84705f }));
    walk.position.set(side * (HW + 1.05), 0.08, -(L / 2) + 20);
    walk.receiveShadow = true;
    world.add(walk);
  }
  for (const at of spins) {
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(90, 13),
      new THREE.MeshLambertMaterial({ color: 0x544a5c }));
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(0, 0.015, -at);
    cross.receiveShadow = true;
    world.add(cross);
    // intersection centre marker ring (where the spin happens)
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.45, 40),
      new THREE.MeshBasicMaterial({ color: 0xf7c948, transparent: true, opacity: 0.75 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.03, -at);
    world.add(ring);
  }
  // marigold petals scattered on the street
  {
    const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.16),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 850);
    const col = new THREE.Color();
    for (let i = 0; i < 850; i++) {
      dummy.position.set((rand() * 2 - 1) * HW, 0.02, 8 - rand() * (L + 20));
      dummy.rotation.set(-Math.PI / 2, 0, rand() * Math.PI);
      dummy.scale.setScalar(0.7 + rand());
      dummy.updateMatrix();
      petals.setMatrixAt(i, dummy.matrix);
      petals.setColorAt(i, col.setHex(pick([0xf59a23, 0xf7c948, 0xe4572e, 0xf3ead8])));
    }
    world.add(petals);
  }

  // ---- street enclosure: no empty sky at street level on either side ----
  // Layered backdrop the whole route: continuous carved-stone compound
  // walls (gaps only at cross streets) -> houses/bale/meru/halls behind ->
  // tree canopies + roof skyline above the wall -> distant meru + mountain
  // silhouettes. Instanced where repeated so draw calls stay phone-friendly.
  {
    const wallSpots = [], pillarSpots = [], treeSpots = [], roofSpots = [];
    for (let d = -16; d < L + 44; d += 12.5) {
      for (const side of [-1, 1]) {
        if (!nearAny(d + 6, spins, 8.5)) {
          wallSpots.push([side * (HW + 3.7), -d - 6.25]);
          pillarSpots.push([side * (HW + 3.7), -d]);
        }
        treeSpots.push([side * (HW + 5.2 + rand() * 2.4), -d - rand() * 9, 0.85 + rand() * 0.7]);
        if (rand() < 0.85) roofSpots.push([side * (HW + 6.4 + rand() * 1.6), -d - rand() * 8, 0.9 + rand() * 0.8]);
      }
    }
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 3.05, 12.65),
      MAT.carvedStone(2.2, 0.85), wallSpots.length);
    const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.34, 12.75),
      new THREE.MeshLambertMaterial({ color: 0x4a3626 }), wallSpots.length);
    wallSpots.forEach(([x, z], i) => {
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
      dummy.position.set(x, 1.52, z); dummy.updateMatrix();
      walls.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 3.2, z); dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    });
    const pillarGeo = mergeGeometries([
      new THREE.BoxGeometry(0.95, 3.5, 0.95).translate(0, 1.75, 0).toNonIndexed(),
      new THREE.ConeGeometry(0.85, 0.9, 4).rotateY(Math.PI / 4).translate(0, 3.95, 0).toNonIndexed(),
    ]);
    const pillars = new THREE.InstancedMesh(pillarGeo,
      new THREE.MeshLambertMaterial({ color: 0x5a4a52 }), pillarSpots.length);
    pillarSpots.forEach(([x, z], i) => {
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
      dummy.position.set(x, 0, z); dummy.updateMatrix();
      pillars.setMatrixAt(i, dummy.matrix);
    });
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 4.6, 5),
      new THREE.MeshLambertMaterial({ color: 0x3d2c20 }), treeSpots.length);
    const canopies = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.9, 0),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), treeSpots.length);
    const tcol = new THREE.Color();
    treeSpots.forEach(([x, z, sc], i) => {
      dummy.rotation.set(0, rand() * 3, 0); dummy.scale.setScalar(sc);
      dummy.position.set(x, 2.3 * sc, z); dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, (4.6 + 1.1) * sc, z);
      dummy.scale.set(sc * 1.25, sc * 0.82, sc * 1.25); dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
      canopies.setColorAt(i, tcol.setHex(pick([0x2c4a34, 0x35573a, 0x27402e, 0x3f6b3a])));
    });
    const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(3.4, 2.0, 4),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), roofSpots.length);
    roofSpots.forEach(([x, z, sc], i) => {
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.set(sc, sc, sc * 1.5);
      dummy.position.set(x, 4.35 * sc, z); dummy.updateMatrix();
      roofs.setMatrixAt(i, dummy.matrix);
      roofs.setColorAt(i, tcol.setHex(pick([0x6e352c, 0x4a3626, 0x7c4436, 0x3a2c33])));
    });
    for (const m of [walls, caps, pillars, trunks, canopies, roofs]) {
      m.frustumCulled = false; world.add(m);
    }
    // distant layer: big meru silhouettes + mountain cones in the fog
    for (let d = 30; d < L + 80; d += 88) {
      for (const side of [-1, 1]) {
        const meru = buildMeru(6 + ((rand() * 3) | 0));
        meru.scale.setScalar(2.1);
        meru.position.set(side * (HW + 19 + rand() * 6), 0, -d - rand() * 30);
        addCullable(meru, meru.position.z);
        const mount = new THREE.Mesh(new THREE.ConeGeometry(34, 30, 7),
          new THREE.MeshLambertMaterial({ color: 0x33244a }));
        mount.position.set(side * (HW + 52), 11, -d - 40);
        addCullable(mount, mount.position.z);
      }
    }
  }

  // buildings behind the walls along both sides (roofs/facades above wall)
  for (let d = -14; d < L + 40; d += 12.5) {
    for (const side of [-1, 1]) {
      if (nearAny(d, spins, 10) && rand() < 0.6) continue; // open corners at intersections
      const r = rand();
      let b, xOff = HW + 6.6;
      if (Math.abs(d - 150) < 7 && side === -1 || Math.abs(d - 468) < 7 && side === 1) {
        b = buildBanjarHall(); xOff = HW + 7.4;
      } else if (r < 0.44) { b = buildHouse(); }
      else if (r < 0.68) { b = buildBale(); }
      else if (r < 0.86) { b = buildMeru(3 + ((rand() * 4) | 0)); xOff = HW + 7.2; }
      else { b = buildHouse(); }
      b.position.set(side * xOff, 0, -d - rand() * 2);
      b.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      addCullable(b, b.position.z);
    }
  }

  // decorative penjor + torches + string lights
  const bulbPositions = [];
  const wirePoints = [];
  for (let d = 6; d < L + 30; d += 11) {
    const side = ((d / 11) | 0) % 2 ? 1 : -1;
    const anchor = new THREE.Group();
    anchor.position.set(side * (HW + 0.55), 0, -d);
    const prim = buildTorch();
    registerSlot('torch', anchor, prim, 3.2);
    addCullable(anchor, -d);
    torchFlames.push({ pos: new THREE.Vector3(side * (HW + 0.55), 2.9, -d), flame: prim.userData.flame, core: prim.userData.core, phase: rand() * 9 });
  }
  for (let d = 20; d < L + 20; d += 21) {
    const side = ((d / 21) | 0) % 2 ? -1 : 1;
    if (nearAny(d, gates, 6)) continue;
    const anchor = new THREE.Group();
    anchor.position.set(side * (HW + 0.6), 0, -d);
    if (side > 0) anchor.rotation.y = Math.PI; // arc toward street centre
    registerSlot('penjor', anchor, buildPenjor(0.95), 7.3);
    addCullable(anchor, -d);
  }
  for (let d = 13; d < L + 20; d += 14.5) {
    if (nearAny(d, gates, 5)) continue;
    const y = 6.1, sag = 0.85;
    let prev = null;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, x = lerp(-HW - 0.8, HW + 0.8, t);
      const yy = y - Math.sin(t * Math.PI) * sag;
      const p = new THREE.Vector3(x, yy, -d);
      if (prev) wirePoints.push(prev, p);
      prev = p;
      if (i > 0 && i < 10) bulbPositions.push(p.clone().setY(yy - 0.16));
    }
  }
  {
    const wireGeo = new THREE.BufferGeometry().setFromPoints(wirePoints);
    world.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x1a1626 })));
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbPositions.length);
    const col = new THREE.Color();
    bulbPositions.forEach((p, i) => {
      dummy.position.copy(p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
      dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix);
      bulbs.setColorAt(i, col.setHex(pick([0xffc46b, 0xff9a3c, 0xffe6a3, 0xf7c948])));
    });
    world.add(bulbs);
  }

  // umbul-umbul festival flags (from the Pascal key art): tall curved
  // pennants in red/gold/teal/purple lining the street, instanced.
  {
    const flagSpots = [];
    for (let d = 10; d < L + 24; d += 16) {
      for (const side of [-1, 1]) {
        if (nearAny(d, gates, 7) || nearAny(d, spins, 8)) continue;
        flagSpots.push([side * (HW + 1.15), -d - (side > 0 ? 4 : 0), side]);
      }
    }
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.06, 7.6, 6),
      new THREE.MeshLambertMaterial({ color: 0x9a7a3e }), flagSpots.length);
    const flagGeo = new THREE.PlaneGeometry(0.85, 4.6, 1, 6);
    { // taper + gentle curve baked into the geometry
      const p = flagGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), t = (y + 2.3) / 4.6;
        p.setX(i, p.getX(i) * (1 - t * 0.82) + Math.sin(t * 2.4) * 0.34);
        p.setZ(i, Math.sin(t * 3.1) * 0.16);
      }
      flagGeo.computeVertexNormals();
    }
    const flags = new THREE.InstancedMesh(flagGeo,
      new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), flagSpots.length);
    const fcol = new THREE.Color();
    flagSpots.forEach(([x, z, side], i) => {
      dummy.rotation.set(0, side > 0 ? Math.PI : 0, side * -0.06);
      dummy.scale.setScalar(1);
      dummy.position.set(x, 3.8, z); dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x - side * 0.42, 5.05, z); dummy.updateMatrix();
      flags.setMatrixAt(i, dummy.matrix);
      flags.setColorAt(i, fcol.setHex(pick([0xb8312a, 0xf7c948, 0x1f7a6d, 0x7a2e5e, 0xe4572e])));
    });
    poles.frustumCulled = flags.frustumCulled = false;
    world.add(poles, flags);
  }

  // warung stalls tucked behind the crowd, alternating sides, lamps lit
  for (let d = 18; d < L + 16; d += 19) {
    const side = ((d / 19) | 0) % 2 ? 1 : -1;
    if (nearAny(d, gates, 7) || nearAny(d, spins, 9)) continue;
    const stall = buildStall(pick([0xb8312a, 0x1f7a6d, 0x7a2e5e, 0xe4572e, 0x3e7cb1]));
    stall.position.set(side * (HW + 2.75), 0, -d);
    stall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    addCullable(stall, -d);
  }

  // event props
  for (const e of layout.events) {
    if (e.type === 'gate') {
      const gate = buildGate(2.05);
      gate.position.set(0, 0, -e.at);
      addCullable(gate, -e.at);
      const ornamentAnchor = new THREE.Group();
      ornamentAnchor.position.set(0, 6.75, -e.at);
      const ornament = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.75 - Math.abs(i - 2) * 0.13, 6),
          i % 2 ? MAT.red : MAT.gold);
        flame.position.set((i - 2) * 0.34, 0.36, 0);
        ornament.add(flame);
      }
      registerSlot('gateOrnament', ornamentAnchor, ornament, 1.1);
      addCullable(ornamentAnchor, -e.at);
    } else if (e.type === 'cable') {
      const span = buildCableSpan(HW);
      span.position.set(0, 0, -e.at);
      addCullable(span, -e.at);
    } else if (e.type === 'penjor') {
      const anchor = new THREE.Group();
      anchor.position.set(e.side * (HW + 0.35), 0, -e.at);
      if (e.side > 0) anchor.rotation.y = Math.PI;
      registerSlot('penjor', anchor, buildPenjor(2.25), 7.3);
      addCullable(anchor, -e.at);
    } else if (e.type === 'bump') {
      const bump = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, 0.16, 0.85),
        new THREE.MeshLambertMaterial({ color: 0x7a6a58 }));
      bump.position.set(0, 0.08, -e.at);
      bump.receiveShadow = true;
      addCullable(bump, -e.at);
      for (let i = 0; i < 7; i++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.9),
          new THREE.MeshBasicMaterial({ color: i % 2 ? 0xf7c948 : 0x2a2438 }));
        stripe.position.set(-HW + 0.7 + i * ((HW * 2 - 1.4) / 6), 0.175, -e.at);
        addCullable(stripe, -e.at);
      }
    } else if (e.type === 'scooter') {
      const group = buildScooter(pick([0x3e7cb1, 0xb8312a, 0x1f7a6d, 0xe4572e]));
      group.position.set(e.side * 8.5, 0, -e.at);
      group.rotation.y = e.side > 0 ? Math.PI : 0; // face crossing direction
      world.add(group);
      scooters.push({ group, at: e.at, side: e.side, honked: false });
    } else if (e.type === 'photo') {
      const arch = buildPhotoArch(HW);
      arch.position.set(0, 0, -e.at);
      addCullable(arch, -e.at);
    } else if (e.type === 'spin' || e.type === 'finale') {
      // gamelan corner: drum slot + metallophone + seated player silhouette
      for (const side of [-1, 1]) {
        const anchor = new THREE.Group();
        anchor.position.set(side * (HW + 2.6), 0, -e.at + 4.2);
        anchor.rotation.y = side > 0 ? -0.7 : 0.7;
        registerSlot('gamelanDrum', anchor, buildDrum(), 1.05);
        addCullable(anchor, -e.at);
        const keys = new THREE.Group();
        const trough = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.32, 0.55), MAT.red);
        trough.position.y = 0.3; keys.add(trough);
        for (let i = 0; i < 7; i++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.05, 0.42), MAT.gold);
          bar.position.set(-0.72 + i * 0.24, 0.5, 0); keys.add(bar);
        }
        keys.position.set(side * (HW + 2.4), 0, -e.at - 3.6);
        keys.rotation.y = side > 0 ? 0.5 : -0.5;
        addCullable(keys, -e.at);
        // seated gamelan players behind drum + keys, facing the street
        for (const [px, pz] of [[HW + 3.5, -e.at + 4.2], [HW + 3.3, -e.at - 3.6]]) {
          const playerFig = buildCarrier(pick(SHIRTS), side);
          playerFig.scale.setScalar(0.82);
          playerFig.position.set(side * px, -0.42, pz);
          playerFig.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          addCullable(playerFig, -e.at);
        }
      }
    }
  }

  // crowd: front row on the sidewalk edge (faces the road, most with arms
  // raised in a V), a back row, obstacle clusters, and extra arcs of
  // spectators around each spin intersection. Everyone wears an udeng.
  // Instanced throughout: bodies + heads + udeng for all, arms front only.
  const addCrowd = (x, z, front, side, yaw, arms) => {
    const y = yaw !== undefined ? yaw : -side * Math.PI / 2; // face the road
    crowdData.push({
      x, z, front, side, yaw: y, fx: Math.sin(y), fz: Math.cos(y),
      phase: rand() * 9, scale: 0.92 + rand() * 0.18, shirt: pick(SHIRTS),
      arms: !!arms, arm: -1, phone: -1, offering: -1, kid: -1,
      role: front ? (rand() < 0.20 ? 'phone' : rand() < 0.13 ? 'kid' : rand() < 0.15 ? 'offering' : 'wave') : 'wave',
    });
  };
  for (let d = 4; d < L + 16; d += 1.8) {
    for (const side of [-1, 1]) {
      if (rand() < 0.10) continue;
      if (nearAny(d, gates, 3.4)) continue;
      // front row at the sidewalk edge: HW+0.95..1.85 (sidewalk is 2.1 m
      // wide, compound walls at HW+2.35); platform edge peaks ~4.2, so the
      // innermost spectator at 5.35 can never clip the parade.
      addCrowd(side * (HW + 0.95 + rand() * 0.9), -d + (rand() - 0.5) * 1.4,
        true, side, undefined, rand() < 0.9);
      if (rand() < 0.62) addCrowd(side * (HW + 2.3 + rand() * 0.75),
        -d + (rand() - 0.5) * 1.3, rand() < 0.5, side, undefined, rand() < 0.55);
      if (rand() < 0.42) addCrowd(side * (HW + 3.15 + rand() * 0.35),
        -d + (rand() - 0.5) * 1.8, false, side);
    }
  }
  for (const e of layout.events) {
    if (e.type !== 'crowd') continue;
    for (let i = 0; i < 42; i++) {
      const x = e.side * (HW - e.depth + 0.35 + rand() * (e.depth + 1.1));
      addCrowd(x, -e.at + (rand() - 0.5) * 7.5, false, e.side);
    }
  }
  // spin / finale arcs: spectators ring the intersection corners, facing
  // the centre. Arc half-angle 0.85 keeps |x| >= ~4.95, clear of the lane.
  for (const e of layout.events) {
    if (e.type !== 'spin' && e.type !== 'finale') continue;
    const per = e.type === 'finale' ? 24 : 16;
    for (const side of [-1, 1]) {
      for (let i = 0; i < per; i++) {
        const a = lerp(-0.85, 0.85, per === 1 ? 0.5 : i / (per - 1)) + (rand() - 0.5) * 0.09;
        const R = 7.9 + rand() * 1.4;
        const x = side * R * Math.cos(a), z = -e.at + R * Math.sin(a);
        addCrowd(x, z, true, side, Math.atan2(-x, -e.at - z), true);
      }
    }
  }
  // raised V arms: two thin boxes merged (24 tris), origin at the feet so
  // the instance matrix shares the body's bob/lean. Front row only.
  const armGeo = (() => {
    const mk = (s) => {
      const g = new THREE.BoxGeometry(0.10, 0.64, 0.10);
      g.translate(0, 0.32, 0); g.rotateZ(-s * 0.60); g.translate(s * 0.20, 0.90, 0);
      return g;
    };
    return mergeGeometries([mk(-1), mk(1)]);
  })();
  // udeng: hand-built 6-segment open cone (6 tris; ConeGeometry would emit
  // 12 with degenerate halves and blow the triangle budget).
  const udengGeo = (() => {
    const pos = [], R = 0.235, H = 0.15;
    for (let i = 0; i < 6; i++) {
      const a1 = i / 6 * Math.PI * 2, a2 = (i + 1) / 6 * Math.PI * 2;
      pos.push(0, H, 0,
        Math.cos(a2) * R, -H, Math.sin(a2) * R,
        Math.cos(a1) * R, -H, Math.sin(a1) * R);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  })();
  let armCount = 0;
  crowdData.forEach((c) => { if (c.arms) c.arm = armCount++; });
  crowdBodies = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.21, 0.26, 1.02, 5),
    new THREE.MeshLambertMaterial({}), crowdData.length);
  crowdHeads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.205, 0),
    new THREE.MeshLambertMaterial({ color: 0xa06a42 }), crowdData.length);
  crowdArms = new THREE.InstancedMesh(armGeo,
    new THREE.MeshLambertMaterial({ color: 0xa06a42 }), armCount);
  crowdUdeng = new THREE.InstancedMesh(udengGeo,
    new THREE.MeshLambertMaterial({}), crowdData.length);
  const col = new THREE.Color();
  const UDENG = [0xf3ead8, 0xe8d5ae, 0xffffff, 0xd9c08a];
  crowdData.forEach((c, i) => {
    crowdBodies.setColorAt(i, col.setHex(c.shirt));
    crowdUdeng.setColorAt(i, col.setHex(pick(UDENG)));
    setCrowdMatrix(i);
  });
  // role props, instanced: glowing phones held high, banten offering stacks
  // balanced on heads, kids riding on shoulders (body+head merged, vertex
  // colours so one draw call each).
  const roleGeo = (parts) => mergeGeometries(parts.map(([geo, c]) => {
    const g = geo.index ? geo.toNonIndexed() : geo; // icosahedron is non-indexed
    const col = new THREE.Color(c), n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  }));
  const phoneGeo = roleGeo([
    [new THREE.BoxGeometry(0.17, 0.30, 0.03), 0x14121c],
    [new THREE.BoxGeometry(0.145, 0.26, 0.012).translate(0, 0, -0.018), 0xcfe6ff],
  ]);
  const offeringGeo = roleGeo([
    [new THREE.CylinderGeometry(0.20, 0.13, 0.16, 8), 0xc9a55c],
    [new THREE.CylinderGeometry(0.16, 0.11, 0.14, 8).translate(0, 0.15, 0), 0xe4572e],
    [new THREE.ConeGeometry(0.11, 0.24, 7).translate(0, 0.34, 0), 0xf7c948],
  ]);
  const kidGeo = roleGeo([
    [new THREE.CylinderGeometry(0.15, 0.19, 0.52, 7).translate(0, 0.26, 0), 0xe4572e],
    [new THREE.IcosahedronGeometry(0.155, 0).translate(0, 0.66, 0), 0xa06a42],
    [new THREE.BoxGeometry(0.07, 0.42, 0.07).rotateZ(0.55).translate(-0.26, 0.55, 0), 0xa06a42],
    [new THREE.BoxGeometry(0.07, 0.42, 0.07).rotateZ(-0.55).translate(0.26, 0.55, 0), 0xa06a42],
  ]);
  let phoneCount = 0, offeringCount = 0, kidCount = 0;
  crowdData.forEach((c) => {
    if (c.role === 'phone') c.phone = phoneCount++;
    else if (c.role === 'offering') c.offering = offeringCount++;
    else if (c.role === 'kid') c.kid = kidCount++;
  });
  crowdPhones = new THREE.InstancedMesh(phoneGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true }), Math.max(phoneCount, 1));
  crowdOfferings = new THREE.InstancedMesh(offeringGeo,
    new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(offeringCount, 1));
  crowdKids = new THREE.InstancedMesh(kidGeo,
    new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(kidCount, 1));
  crowdData.forEach((c, i) => setCrowdMatrix(i));
  for (const m of [crowdBodies, crowdHeads, crowdArms, crowdUdeng,
    crowdPhones, crowdOfferings, crowdKids]) m.frustumCulled = false;
  world.add(crowdBodies, crowdHeads, crowdArms, crowdUdeng,
    crowdPhones, crowdOfferings, crowdKids);
}

function setCrowdMatrix(i) {
  const c = crowdData[i];
  const energy = G.cheer / 100;
  const dz = Math.abs(c.z + G.distance); // distance along street to player
  // jump amplitude scales with cheer; a surge (big cheer gain / perfect
  // spin) sends a bigger jump wave out from the player, a negative surge
  // (stumble gasp) stills the crowd near the platform.
  const amp = (0.04 + energy * 0.16) * (1 + G.crowdSurge * Math.exp(-dz / 18));
  const bob = Math.abs(Math.sin(G.crowdClock + c.phase)) * amp * (c.front ? 1 : 0.7);
  const gasp = G.crowdGasp * Math.exp(-dz / 22);
  // lean in toward the road as cheer rises; recoil back on a gasp
  const lean = (0.035 + energy * 0.085) * (c.front ? 1 : 0.55) - gasp * 0.11
    + Math.sin(G.crowdClock + c.phase) * 0.015 * (0.3 + energy);
  const sway = Math.sin(G.crowdClock * 0.5 + c.phase * 1.7) * 0.028 * (0.35 + energy);
  dummy.rotation.order = 'YXZ'; // yaw first, then forward lean in local space
  dummy.scale.setScalar(c.scale);
  // place a part whose centre sits h (local units) up the leaned body axis
  const place = (h) => dummy.position.set(
    c.x + c.fx * Math.sin(lean) * h * c.scale,
    h * c.scale * Math.cos(lean) + bob,
    c.z + c.fz * Math.sin(lean) * h * c.scale);
  dummy.rotation.set(lean, c.yaw, sway);
  place(0.51); dummy.updateMatrix(); crowdBodies.setMatrixAt(i, dummy.matrix);
  place(1.23); dummy.updateMatrix(); crowdHeads.setMatrixAt(i, dummy.matrix);
  // udeng with a slight per-person tilt so the row doesn't look stamped
  dummy.rotation.set(lean + Math.sin(c.phase * 7.3) * 0.07, c.yaw,
    sway + Math.cos(c.phase * 5.1) * 0.07);
  place(1.38); dummy.updateMatrix(); crowdUdeng.setMatrixAt(i, dummy.matrix);
  if (c.arm >= 0) {
    // arms share the bob and wave a little harder as cheer rises
    dummy.rotation.set(lean, c.yaw,
      sway + Math.sin(G.crowdClock + c.phase) * 0.045 * (0.3 + energy));
    place(0); dummy.updateMatrix(); crowdArms.setMatrixAt(c.arm, dummy.matrix);
  }
  // role props ride the same bob/lean; guard for the first build pass
  // before the role meshes exist.
  if (c.phone >= 0 && crowdPhones) {
    dummy.rotation.set(lean - 0.25, c.yaw, sway);
    place(1.78);
    dummy.position.x += c.fx * 0.22; dummy.position.z += c.fz * 0.22;
    dummy.updateMatrix(); crowdPhones.setMatrixAt(c.phone, dummy.matrix);
  }
  if (c.offering >= 0 && crowdOfferings) {
    dummy.rotation.set(lean * 0.4, c.yaw, sway * 0.4); // balanced, steadier
    place(1.52); dummy.updateMatrix();
    crowdOfferings.setMatrixAt(c.offering, dummy.matrix);
  }
  if (c.kid >= 0 && crowdKids) {
    dummy.rotation.set(lean, c.yaw,
      sway + Math.sin(G.crowdClock * 1.3 + c.phase) * 0.06 * (0.3 + energy));
    place(1.28); dummy.updateMatrix();
    crowdKids.setMatrixAt(c.kid, dummy.matrix);
  }
}

// ---------------- player (platform + carriers + effigy) ----------------
const player = new THREE.Group();       // x = lane, z = -distance
const spinGroup = new THREE.Group();    // rotates during spins
const platformGroup = new THREE.Group();// bobs / ducks
const effigyAnchor = new THREE.Group(); // sway pivot at deck
let effigyPrim, platformPrim, auraRing;
const carriers = [];
scene.add(player);
player.add(spinGroup);
spinGroup.add(platformGroup);

function buildPlayer() {
  // golden aura ring under the platform: pulses with cheer, flares on combo
  auraRing = new THREE.Mesh(new THREE.RingGeometry(2.55, 3.05, 44),
    new THREE.MeshBasicMaterial({ color: 0xf7c948, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.04;
  player.add(auraRing);
  platformPrim = buildPlatform();
  platformGroup.add(platformPrim);
  effigyAnchor.position.y = 0.34;
  platformGroup.add(effigyAnchor);
  effigyPrim = buildEffigy();
  registerSlot('effigy', effigyAnchor, effigyPrim, 6.6);
  const shirtCols = [0xf3ead8, 0xf7c948, 0xf3ead8, 0xe4572e, 0xf3ead8, 0x4c9a52, 0xf3ead8, 0x3e7cb1];
  let ci = 0;
  for (const px of [-1.05, 1.05]) {
    for (const pz of [-2.7, -0.9, 0.9, 2.7]) {
      const anchor = new THREE.Group();
      anchor.position.set(px, 0, pz);
      const prim = buildCarrier(shirtCols[ci % shirtCols.length], Math.sign(px));
      registerSlot('carrier', anchor, prim, 2.4);
      spinGroup.add(anchor);
      carriers.push({ anchor, prim, phase: (ci % 2) * Math.PI + pz });
      ci++;
    }
  }
}

// ---------------- particles (confetti + petals) ----------------
function makeParticles(count, size) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false,
  }));
  points.frustumCulled = false;
  scene.add(points);
  return { points, geo, vel: new Float32Array(count * 3), life: new Float32Array(count), count, cursor: 0 };
}
const confetti = makeParticles(520, 0.17);
const CONFETTI_COLS = [0xf59a23, 0xf7c948, 0xe4572e, 0xf3ead8, 0x4c9a52, 0xe8a2c0].map((h) => new THREE.Color(h));
function burst(x, y, z, n = 90, spread = 3.4) {
  const pos = confetti.geo.attributes.position.array;
  const colArr = confetti.geo.attributes.color.array;
  for (let k = 0; k < n; k++) {
    const i = confetti.cursor; confetti.cursor = (confetti.cursor + 1) % confetti.count;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    confetti.vel[i * 3] = (Math.random() - 0.5) * spread * 2;
    confetti.vel[i * 3 + 1] = 3.4 + Math.random() * 4.2;
    confetti.vel[i * 3 + 2] = (Math.random() - 0.5) * spread * 2;
    confetti.life[i] = 1.6 + Math.random() * 1.2;
    const c = CONFETTI_COLS[(Math.random() * CONFETTI_COLS.length) | 0];
    colArr[i * 3] = c.r; colArr[i * 3 + 1] = c.g; colArr[i * 3 + 2] = c.b;
  }
  confetti.geo.attributes.color.needsUpdate = true;
}
// Ambient marigold petals drifting down around the parade; density and
// swirl scale with cheer, and celebrations call petalShower() for a burst
// thrown from the crowd. One Points draw call, recycled around the player.
const petals = makeParticles(380, 0.15);
petals.points.material.opacity = 0.9;
function seedPetal(i, scatterY) {
  const pos = petals.geo.attributes.position.array;
  const colArr = petals.geo.attributes.color.array;
  pos[i * 3] = G.sway.x + (Math.random() - 0.5) * 17;
  pos[i * 3 + 1] = scatterY ? Math.random() * 9 : 7.5 + Math.random() * 3.5;
  pos[i * 3 + 2] = -G.distance + 9 - Math.random() * 30;
  petals.vel[i * 3] = (Math.random() - 0.5) * 0.7;
  petals.vel[i * 3 + 1] = -(0.55 + Math.random() * 0.75);
  petals.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
  petals.life[i] = 4 + Math.random() * 5;
  const c = CONFETTI_COLS[(Math.random() * 4) | 0]; // marigold/gold/red/cream
  colArr[i * 3] = c.r; colArr[i * 3 + 1] = c.g; colArr[i * 3 + 2] = c.b;
}
for (let i = 0; i < petals.count; i++) seedPetal(i, true);
petals.geo.attributes.color.needsUpdate = true;
let petalBoost = 0;
function petalShower(n = 50) { petalBoost = Math.min(1, petalBoost + n / 90); }
function updatePetals(dt) {
  const pos = petals.geo.attributes.position.array;
  const active = Math.floor(petals.count * clamp(0.22 + G.cheer / 130 + petalBoost * 0.55, 0, 1));
  petalBoost = Math.max(0, petalBoost - dt * 0.35);
  for (let i = 0; i < petals.count; i++) {
    if (i >= active) { pos[i * 3 + 1] = -50; continue; }
    petals.life[i] -= dt;
    const swayX = Math.sin(G.time * 1.9 + i * 1.37) * 0.85;
    pos[i * 3] += (petals.vel[i * 3] + swayX) * dt;
    pos[i * 3 + 1] += petals.vel[i * 3 + 1] * dt;
    pos[i * 3 + 2] += petals.vel[i * 3 + 2] * dt;
    if (pos[i * 3 + 1] < 0.06 || petals.life[i] <= 0 ||
        pos[i * 3 + 2] > -G.distance + 13 || pos[i * 3 + 2] < -G.distance - 34) seedPetal(i, false);
  }
  petals.geo.attributes.position.needsUpdate = true;
}
// Firework: a high confetti shell with a screen flash, for perfect spins
// and the finale.
function firework(x, z, big = false) {
  burst(x, big ? 11.5 : 9.5, z, big ? 150 : 90, big ? 5.2 : 3.8);
  screenFlash(big ? 0.4 : 0.24);
  audio.chime(true);
}
function updateParticles(dt) {
  const pos = confetti.geo.attributes.position.array;
  for (let i = 0; i < confetti.count; i++) {
    if (confetti.life[i] <= 0) { pos[i * 3 + 1] = -50; continue; }
    confetti.life[i] -= dt;
    confetti.vel[i * 3 + 1] -= 5.2 * dt;
    confetti.vel[i * 3] *= (1 - 0.7 * dt); confetti.vel[i * 3 + 2] *= (1 - 0.7 * dt);
    pos[i * 3] += confetti.vel[i * 3] * dt;
    pos[i * 3 + 1] += confetti.vel[i * 3 + 1] * dt;
    pos[i * 3 + 2] += confetti.vel[i * 3 + 2] * dt;
    if (pos[i * 3 + 1] < 0.05) pos[i * 3 + 1] = 0.05;
  }
  confetti.geo.attributes.position.needsUpdate = true;
}

// ---------------- HUD helpers ----------------
function banner(text, sub = '', secs = 2.2) {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('hidden', 'pop'); void b.offsetWidth; b.classList.add('pop');
  G.bannerUntil = G.time + secs;
  const s = $('sub-banner');
  if (sub) { s.textContent = sub; s.classList.remove('hidden'); G.subUntil = G.time + secs; }
  else s.classList.add('hidden');
}
function addCheer(delta, why = '') {
  G.cheer = clamp(G.cheer + delta, 0, 100);
  // a big cheer gain makes the crowd surge: a jump wave from the player
  if (delta >= 6) G.crowdSurge = Math.max(G.crowdSurge, Math.min(0.8, delta * 0.07));
  if (why && delta !== 0) banner(why, `${delta > 0 ? '+' : ''}${delta} cheer`, 1.7);
  // cheer milestones: the village notices when the parade catches fire
  const band = G.cheer >= 92 ? 92 : G.cheer >= 80 ? 80 : G.cheer >= 60 ? 60 : 0;
  if (band > G.cheerMark && (G.mode === 'carry' || G.mode === 'spin')) {
    G.cheerMark = band;
    G.crowdSurge = Math.max(G.crowdSurge, 0.8);
    petalShower(70);
    audio.cheer(band >= 80);
    setTimeout(() => { if (G.mode === 'carry') banner(band >= 92 ? 'THE VILLAGE IS ROARING!' : band >= 80 ? 'THE CROWD IS ON FIRE!' : 'THE PARADE FINDS ITS RHYTHM!', '', 1.8); }, 1750);
  } else if (band < G.cheerMark) G.cheerMark = band;
}
// Combo: consecutive clean passes / good+perfect spins build a streak.
// Every streak step adds bonus cheer; a scrape, snag or stumble breaks it.
function comboHit(label) {
  G.combo++;
  G.bestCombo = Math.max(G.bestCombo, G.combo);
  const bonus = G.combo >= 2 ? Math.min(6, G.combo) : 0;
  if (bonus) {
    G.cheer = clamp(G.cheer + bonus, 0, 100);
    setTimeout(() => { if (G.mode === 'carry' || G.mode === 'spin') banner(`${label} ×${G.combo} COMBO!`, `+${bonus} bonus cheer`, 1.5); }, 1720);
    petalShower(26 + G.combo * 8);
  }
  const el = $('combo');
  el.classList.remove('hidden', 'pop'); void el.offsetWidth; el.classList.add('pop');
  el.classList.toggle('hot', G.combo >= 4);
  $('combo-num').textContent = `×${Math.max(2, G.combo)}`;
}
function comboBreak() {
  if (G.combo >= 3) banner('COMBO LOST!', `streak of ${G.combo} ends`, 1.4);
  G.combo = 0;
  $('combo').classList.add('hidden');
}
function screenFlash(strength = 0.35) { G.flash = Math.max(G.flash, strength); }
function currentScore() {
  return Math.max(0, Math.round(G.cheer * 10 + G.stats.perfects * 150 + G.stats.goods * 60
    + G.stats.cleans * 40 + G.stats.chants * 80 + G.stats.photos * 100 + G.stats.scooters * 60
    + G.bestCombo * 75 - G.stats.stumbles * 100));
}
// Chant beat: the leader calls, tap SPIN/SPACE when the needle crosses
// the gold zone. Perfect = team heave, surge + crowd eruption.
function beginChant() {
  G.chant = { t: 0, target: 1.15, judged: false };
  $('chant').classList.remove('hidden');
  $('btn-spin').classList.add('ready');
  audio.chantCall();
}
function judgeChant() {
  const c = G.chant; if (!c || c.judged) return;
  c.judged = true;
  const off = Math.abs(c.t - c.target);
  G.chantHop = 1;
  if (off <= 0.28) {
    G.stats.chants++; addCheer(8, 'PERFECT HEAVE!'); comboHit('HEAVE');
    G.crowdSurge = Math.max(G.crowdSurge, 0.85); G.surgeUntil = G.time + 2.4;
    G.sway.omega *= 0.45; petalShower(60); burst(G.sway.x, 6.8, -G.distance, 70, 3.2);
    audio.chantHit(true);
  } else if (off <= 0.62) {
    G.stats.chants++; addCheer(4, 'HEAVE!'); comboHit('HEAVE');
    G.crowdSurge = Math.max(G.crowdSurge, 0.5); petalShower(30);
    audio.chantHit(false);
  } else {
    addCheer(-2, c.t < c.target ? 'TOO EARLY!' : 'TOO LATE!');
    comboBreak(); audio.scrape();
  }
  setTimeout(() => { $('chant').classList.add('hidden'); if (G.mode === 'carry') $('btn-spin').classList.remove('ready'); }, 450);
  G.chant = null;
}

// ---------------- run control ----------------
function resetRun() {
  G.distance = 0; G.speed = 0; G.cheer = 72; G.runTime = 0;
  G.sway = createSway();
  G.duckAmount = 0; G.stumbleTimer = 0; G.stumbleCooldown = 0;
  G.shake = 0; G.jolt = 0; G.windTorque = 0; G.windUntil = -1;
  G.crowdSurge = 0; G.crowdGasp = 0;
  G.stats = { stumbles: 0, perfects: 0, goods: 0, cleans: 0, scrapes: 0, chants: 0, photos: 0, scooters: 0 };
  G.chant = null; G.chantHop = 0; G.newBest = false;
  $('chant').classList.add('hidden');
  for (const sc of scooters) sc.honked = false;
  G.combo = 0; G.bestCombo = 0; G.slowmo = 0; G.fovKick = 0; G.flash = 0;
  G.surgeUntil = -1; G.cheerMark = 72;
  $('combo').classList.add('hidden');
  G.spin = null;
  G.events = G.layout.events.map((e) => ({ ...e, done: false, warned: false }));
  spinGroup.rotation.y = 0;
  $('spin-ring').classList.add('hidden');
  $('btn-spin').classList.remove('ready');
}
function startRun() {
  audio.init(); audio.playing = true; audio.intensity = 0.6;
  resetRun();
  G.mode = 'carry';
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  $('pause-screen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('tutorial').classList.remove('hidden');
  G.tutorialUntil = G.time + 10;
  G.steerTime = 0;
  banner('THE PARADE BEGINS!', 'Shift your weight — catch the sway', 2.6);
  audio.cheer(false);
}
function endRun(won) {
  G.mode = won ? 'win' : 'lose';
  audio.playing = won;
  audio.intensity = 1;
  $('spin-ring').classList.add('hidden');
  $('btn-spin').classList.remove('ready');
  $('tutorial').classList.add('hidden');
  const score = currentScore();
  G.newBest = score > G.best;
  if (G.newBest) { G.best = score; try { localStorage.setItem('ogohBest', String(score)); } catch (_) {} }
  const rank = !won ? '—' : G.cheer >= 82 ? 'S' : G.cheer >= 64 ? 'A' : G.cheer >= 44 ? 'B' : 'C';
  $('end-kicker').textContent = won ? 'THE FINAL CROSSROADS' : 'THE CROWD GOES QUIET';
  $('end-title').textContent = won ? 'PARADE COMPLETE!' : 'THE CHEER FADES…';
  $('end-rank').textContent = rank;
  $('end-blurb').textContent = won
    ? 'Three final spins and the whole village erupts. The effigy stands tall above the crossroads — a parade to remember.'
    : 'The carriers set the platform down gently. Rest, regroup, and shoulder it again — the street is still waiting.';
  const mins = Math.floor(G.runTime / 60), secs = Math.round(G.runTime % 60);
  $('end-stats').innerHTML = [
    [score, G.newBest ? '★ NEW BEST!' : 'SCORE'], [`${G.best}`, 'BEST'], [`${Math.round(G.cheer)}`, 'CHEER LEFT'],
    [`${G.stats.perfects}★ ${G.stats.goods}☆`, 'SPINS'],
    [`${G.stats.stumbles}`, 'STUMBLES'],
    [`${G.stats.cleans}`, 'CLEAN PASSES'], [`${G.stats.chants}`, 'HEAVES'], [`${G.stats.photos}`, 'PHOTOS'], [`×${Math.max(0, G.bestCombo)}`, 'BEST COMBO'],
    [`${mins}:${String(secs).padStart(2, '0')}`, 'TIME'],
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  setTimeout(() => $('end-screen').classList.remove('hidden'), won ? 1400 : 700);
  if (won) {
    audio.cheer(true);
    for (let i = 0; i < 5; i++) {
      setTimeout(() => firework(G.sway.x + (Math.random() - 0.5) * 9, -G.distance - 4 + (Math.random() - 0.5) * 7, i === 4), i * 340);
    }
    petalShower(100);
  } else audio.thud();
}
function togglePause(force) {
  if (force === true && G.mode === 'pause') return;
  if ((G.mode === 'pause' && force !== true) || force === false) {
    if (G.mode !== 'pause') return;
    G.mode = G.prevMode;
    $('pause-screen').classList.add('hidden');
    audio.playing = true;
  } else if (G.mode === 'carry' || G.mode === 'spin') {
    G.prevMode = G.mode;
    G.mode = 'pause';
    $('pause-screen').classList.remove('hidden');
    audio.playing = false;
  }
}

// ---------------- obstacle / event logic ----------------
const WARN_TEXT = {
  gate: ['SPLIT GATE AHEAD', 'Centre the platform!'],
  cable: ['CABLES AHEAD', 'Hold DUCK / S to lower!'],
  penjor: (e) => ['PENJOR LEANING', e.side > 0 ? 'Keep left!' : 'Keep right!'],
  crowd: ['CROWD AHEAD', 'The lane narrows…'],
  spin: ['INTERSECTION AHEAD', 'Get ready to SPIN!'],
  finale: ['THE FINAL CROSSROADS', 'Triple spin to finish!'],
  wind: ['THE WIND PICKS UP…', 'A gust is coming!'],
  scooter: (e) => ['SCOOTER CROSSING!', e.side > 0 ? 'Stay right — behind it!' : 'Stay left — behind it!'],
  photo: ['PHOTO MOMENT!', 'Centre up and hold steady!'],
};
function warnFor(e) {
  const w = WARN_TEXT[e.type];
  if (!w) return;
  const [t, s] = typeof w === 'function' ? w(e) : w;
  banner(t, s, 2.0);
}
function stumble(big = false) {
  if (G.stumbleCooldown > 0 && !big) return;
  G.stumbleCooldown = 2.4;
  G.stumbleTimer = big ? 1.6 : 1.15;
  G.stats.stumbles++;
  G.sway.omega *= 0.22;
  G.sway.theta *= 0.5;
  G.shake = Math.max(G.shake, big ? 0.55 : 0.38);
  G.jolt = 1;
  comboBreak();
  addCheer(big ? -11 : -9, 'STUMBLE!');
  screenFlash(0.18);
  // crowd gasps: jumping stills and bodies recoil near the platform
  G.crowdSurge = -0.8; G.crowdGasp = 1;
  audio.thud();
}
function crossEvent(e) {
  const x = G.sway.x;
  switch (e.type) {
    case 'bump': {
      const dir = ((e.at * 7) | 0) % 2 ? 1 : -1;
      impulse(G.sway, dir * e.strength);
      G.jolt = Math.max(G.jolt, 0.7);
      banner('BUMP!', 'Catch the sway!', 1.1);
      audio.drum(audio.ctx ? audio.ctx.currentTime : 0, 0.25);
      break;
    }
    case 'wind': break; // handled by proximity below
    case 'gate':
      if (Math.abs(x) <= 0.52) { G.stats.cleans++; addCheer(7, Math.abs(x) > 0.38 ? 'THREADED THE GATE!' : 'CLEAN THROUGH THE GATE!'); comboHit('CLEAN'); audio.cheer(false); burst(x, 6.4, -e.at, 40, 2.4); }
      else if (Math.abs(x) <= 1.05) { G.stats.scrapes++; comboBreak(); addCheer(-6, 'SCRAPED THE GATE!'); impulse(G.sway, -Math.sign(x) * 0.34); G.shake = Math.max(G.shake, 0.25); audio.scrape(); }
      else { addCheer(-6, 'CLIPPED THE TOWER!'); impulse(G.sway, -Math.sign(x) * 0.5); stumble(true); }
      break;
    case 'cable':
      if (G.duckAmount > 0.55) { G.stats.cleans++; addCheer(5, G.duckAmount < 0.72 ? 'JUST UNDER THE CABLES!' : 'DUCKED UNDER!'); comboHit('CLEAN'); audio.cheer(false); }
      else { addCheer(-4, 'SNAGGED THE CABLES!'); impulse(G.sway, (x >= 0 ? -1 : 1) * 0.46); stumble(false); }
      break;
    case 'penjor':
      if (e.side * x > 1.12) { G.stats.scrapes++; comboBreak(); addCheer(-5, 'BRUSHED THE PENJOR!'); impulse(G.sway, -e.side * 0.4); G.shake = Math.max(G.shake, 0.22); audio.scrape(); }
      else { G.stats.cleans++; addCheer(3, e.side * x > 0.82 ? 'SO CLOSE TO THE PENJOR!' : 'UNDER THE PENJOR!'); comboHit('CLEAN'); }
      break;
    case 'crowd':
      if (e.side * x > 0.78) { G.stats.scrapes++; comboBreak(); addCheer(-5, 'INTO THE CROWD!'); impulse(G.sway, -e.side * 0.38); audio.scrape(); }
      else { G.stats.cleans++; addCheer(3, e.side * x > 0.5 ? 'BRUSHED PAST THE CROWD!' : 'THROUGH THE CROWD!'); comboHit('CLEAN'); impulse(G.sway, e.side * 0.16); }
      break;
    case 'chant':
      beginChant();
      break;
    case 'scooter':
      if (e.side * x > 0.35) { G.stats.scooters++; G.stats.cleans++; addCheer(5, 'DODGED THE SCOOTER!'); comboHit('CLEAN'); audio.cheer(false); }
      else if (e.side * x > -0.25) { G.stats.scrapes++; comboBreak(); addCheer(-5, 'TOO CLOSE TO THE SCOOTER!'); impulse(G.sway, e.side * 0.42); G.shake = Math.max(G.shake, 0.25); audio.horn(); }
      else { addCheer(-6, 'SCOOTER IN THE WAY!'); impulse(G.sway, e.side * 0.55); audio.horn(); stumble(false); }
      break;
    case 'photo':
      if (Math.abs(x) <= 0.48 && Math.abs(G.sway.theta) <= 0.13) {
        G.stats.photos++; addCheer(7, '📸 PERFECT PHOTO!'); comboHit('PHOTO');
        screenFlash(0.55); audio.shutter(); audio.cheer(true); petalShower(50);
      } else if (Math.abs(x) <= 0.85) {
        G.stats.photos++; addCheer(3, '📸 PHOTO MOMENT!'); screenFlash(0.35); audio.shutter();
      } else banner('MISSED THE PHOTO!', 'Centre up next time', 1.5);
      break;
    case 'spin': case 'finale':
      beginSpin(e);
      break;
  }
}
function beginSpin(e) {
  G.mode = 'spin';
  G.spin = {
    required: e.type === 'finale' ? 3 : 1,
    done: 0, progress: 0, needle: Math.random() * 360,
    finale: e.type === 'finale', at: e.at, holding: false, waitTime: 0, auto: false,
  };
  $('spin-ring').classList.remove('hidden');
  $('btn-spin').classList.add('ready');
  $('tutorial').classList.add('hidden');
  audio.intensity = 1;
  banner(e.type === 'finale' ? 'FINAL TRIPLE SPIN!' : 'SPIN THE EFFIGY!',
    'Hold SPACE / SPIN when the needle hits the gold', 2.6);
  audio.cheer(false);
}
function judgeSpin() {
  const s = G.spin;
  const deviation = Math.abs(((s.needle + 180) % 360) - 180); // 0 = needle at top
  if (deviation <= 35) {
    G.stats.perfects++;
    addCheer(12, s.finale ? `PERFECT SPIN ${s.done + 1}/3!` : 'PERFECT SPIN!');
    G.crowdSurge = Math.max(G.crowdSurge, 0.8); // the ring erupts
    G.sway.omega *= 0.25; G.sway.theta *= 0.45;
    audio.cheer(true);
    comboHit('PERFECT');
    firework(G.sway.x, -G.distance - 3, s.finale);
    burst(G.sway.x, 7.6, -G.distance, 110, 3.8);
    petalShower(80);
    G.slowmo = 0.55; G.fovKick = 1; // brief slow-mo + camera punch
    G.surgeUntil = G.time + 3.2; // carriers surge forward after the spin
  } else if (deviation <= 68) {
    G.stats.goods++;
    addCheer(6, 'GOOD SPIN!');
    G.sway.omega *= 0.45; G.sway.theta *= 0.65;
    audio.chime(false); audio.cheer(false);
    comboHit('GOOD');
    burst(G.sway.x, 7.2, -G.distance, 60, 3);
    petalShower(40);
    G.fovKick = Math.max(G.fovKick, 0.55);
  } else {
    comboBreak();
    addCheer(-5, 'MISTIMED SPIN!');
    impulse(G.sway, (s.needle % 360 < 180 ? 1 : -1) * 0.5);
    audio.scrape();
  }
  s.done++;
  s.progress = 0;
  if (s.done >= s.required) {
    const wasFinale = s.finale;
    G.spin = null;
    spinGroup.rotation.y = 0; // -2pi*k is the same facing; avoid unwinding
    $('spin-ring').classList.add('hidden');
    $('btn-spin').classList.remove('ready');
    audio.intensity = 0.6;
    if (wasFinale) { endRun(true); }
    else { G.mode = 'carry'; banner('ONWARD!', 'The parade rolls on', 1.6); }
  } else {
    banner(`SPIN AGAIN! ${s.done + 1} OF ${s.required}`, 'Wait for the gold window…', 1.8);
  }
}

// ---------------- per-frame update ----------------
function update(dt) {
  G.time += dt;
  const playing = G.mode === 'carry' || G.mode === 'spin';
  if (playing) G.runTime += dt;
  if (G.mode === 'carry') audio.intensity = clamp(0.42 + G.cheer / 130 + G.combo * 0.045, 0.42, 1.15);
  audio.update();

  // banners / tutorial expiry
  if (G.time > G.bannerUntil) $('banner').classList.add('hidden');
  if (G.time > G.subUntil) $('sub-banner').classList.add('hidden');
  if (playing && Math.abs(inputU()) > 0.3) G.steerTime = (G.steerTime || 0) + dt;
  if (G.time > G.tutorialUntil || (G.steerTime > 1.6 && G.runTime > 4)) $('tutorial').classList.add('hidden');

  G.stumbleCooldown = Math.max(0, G.stumbleCooldown - dt);
  G.stumbleTimer = Math.max(0, G.stumbleTimer - dt);
  G.shake = Math.max(0, G.shake - dt * 1.6);
  G.jolt = Math.max(0, G.jolt - dt * 2.6);

  const u = playing ? inputU() : 0;
  const spinEdge = inputSpin() && !G.prevSpin;
  G.prevSpin = inputSpin();
  if (G.mode !== 'carry') G.spinTapQueued = false;
  G.chantHop = Math.max(0, G.chantHop - dt * 2.2);
  const duck = playing && inputDuck();
  G.duckAmount = clamp(G.duckAmount + (duck ? dt * 3.2 : -dt * 2.6), 0, 1);

  if (G.mode === 'carry') {
    // auto-forward pace, easing near obstacles
    let target = 3.55 + 0.85 * Math.sin(G.distance * 0.008 + 1.2) + (G.layout ? G.distance / G.layout.street.length * 0.85 : 0);
    for (const e of G.events) {
      if (e.done) continue;
      const ahead = e.at - G.distance;
      if (ahead > 0 && ahead < 17 && ['gate', 'cable', 'spin', 'finale'].includes(e.type)) target *= 0.74;
      if (ahead > 0 && ahead < 20 && !e.warned && WARN_TEXT[e.type]) { e.warned = true; warnFor(e); }
      if (e.type === 'wind' && !e.done && ahead <= 0) {
        e.done = true;
        G.windTorque = e.dir * e.strength;
        G.windUntil = G.time + 1.7;
        banner('WIND GUST!', e.dir > 0 ? 'Pushing right — lean into it!' : 'Pushing left — lean into it!', 1.8);
        audio.whoosh();
      }
    }
    if (G.time < G.surgeUntil) target *= 1.28; // post-spin surge
    if (G.stumbleTimer > 0) target *= 0.42;
    if (duck) target *= 0.85;
    G.speed = lerp(G.speed, target, 1 - Math.exp(-dt * 2.2));
    const prevD = G.distance;
    G.distance += G.speed * dt * SPEED_MULT;

    // lane + sway physics (substepped for stability at high speed mult)
    const steps = Math.max(1, Math.ceil(SPEED_MULT));
    for (let i = 0; i < steps; i++) {
      stepSway(G.sway, dt / steps, { u, duck }, {
        windTorque: G.time < G.windUntil ? G.windTorque : 0,
      });
    }
    // crowd clusters physically narrow the lane
    for (const e of G.events) {
      if (e.type === 'crowd' && Math.abs(G.distance - e.at) < 4.5) {
        const limit = 1.32;
        if (e.side * G.sway.x > limit) { G.sway.x = e.side * limit; G.sway.vx = Math.min(0, e.side * G.sway.vx) * e.side; }
      }
    }
    for (const e of G.events) {
      if (!e.done && e.type !== 'wind' && prevD < e.at && G.distance >= e.at) {
        e.done = true;
        crossEvent(e);
        if (G.mode !== 'carry') break;
      }
    }
    // chant beat timing: needle sweeps 0->100% over 2.3 s, gold at centre
    if (G.chant) {
      G.chant.t += dt;
      $('chant-needle').style.left = `${clamp(G.chant.t / 2.3 * 100, 0, 100)}%`;
      if (spinEdge || G.spinTapQueued) judgeChant();
      else if (G.chant && G.chant.t > 2.3) { banner('THE CHANT FADES…', 'Tap SPIN on the gold', 1.4); $('chant').classList.add('hidden'); $('btn-spin').classList.remove('ready'); G.chant = null; }
    }
    G.spinTapQueued = false;
    G.cheer = clamp(G.cheer - dt * 0.20, 0, 100);
  } else if (G.mode === 'spin' && G.spin) {
    G.speed = lerp(G.speed, 0, 1 - Math.exp(-dt * 4));
    const s = G.spin;
    s.needle = (s.needle + 180 * dt) % 360; // one rev per 2 s spin: completion angle = start angle
    // anti-soft-lock: if the player never spins, the carriers eventually
    // start the turn themselves (judged by the needle like any spin)
    if (!s.holding && s.progress === 0) {
      s.waitTime += dt;
      if (s.waitTime > 18 && !s.auto) {
        s.auto = true;
        banner('THE CARRIERS SPIN!', 'Hold SPIN in the gold window next time', 2.2);
      }
    }
    if (inputSpin() || s.auto) {
      if (!s.holding) { s.holding = true; audio.whoosh(); }
      s.progress += dt / 2.0;
      if (s.progress >= 1) { s.progress = 0; s.holding = false; s.auto = false; s.waitTime = 0; judgeSpin(); }
    } else s.holding = false;
    // sway continues; weight shift still counters, lane position held
    const heldX = G.sway.x;
    stepSway(G.sway, dt, { u, duck: true }, { windTorque: 0 });
    G.sway.x = heldX; G.sway.vx = 0;
    G.cheer = clamp(G.cheer - dt * 0.12, 0, 100);
    // ring needle
    $('ring-needle').setAttribute('transform', `rotate(${s.needle} 60 60)`);
  } else {
    G.speed = lerp(G.speed, 0, 1 - Math.exp(-dt * 3));
    // idle sway on title / end screens: gentle breathing lean
    if (G.mode === 'title') {
      G.sway.theta = Math.sin(G.time * 0.55) * 0.055;
      G.sway.x = Math.sin(G.time * 0.22) * 0.5;
    } else if (G.mode === 'win' || G.mode === 'lose') {
      G.sway.theta *= (1 - dt * 1.4);
      G.sway.omega *= (1 - dt * 2);
    }
  }

  if (playing && Math.abs(G.sway.theta) > PHYS.stumbleAngle) stumble(false);
  // carriers catch the effigy before it can visually topple during cooldown
  if (Math.abs(G.sway.theta) > 0.55) { G.sway.theta = Math.sign(G.sway.theta) * 0.55; G.sway.omega *= 0.45; }
  if (playing && G.cheer <= 0) { endRun(false); }

  // ----- visuals from state -----
  const walking = G.mode === 'carry' ? clamp(G.speed / 3.6, 0, 1.25) : 0;
  G.walkPhase += dt * (2.2 + G.speed * 1.55) * (G.mode === 'carry' ? 1 : 0.25);
  player.position.set(G.sway.x, 0, -G.distance);
  const spinAngle = G.spin ? -(G.spin.done + G.spin.progress) * Math.PI * 2 : spinGroup.rotation.y;
  if (G.mode === 'spin' || G.spin) spinGroup.rotation.y = spinAngle;
  else if (G.mode === 'carry') spinGroup.rotation.y *= (1 - dt * 6);

  const bob = Math.sin(G.walkPhase * 2) * 0.055 * walking - G.jolt * 0.16 + Math.sin(G.chantHop * Math.PI) * 0.22;
  platformGroup.position.y = lerp(2.08, 1.42, G.duckAmount) + bob;
  platformGroup.rotation.z = -G.sway.theta * 0.22 + u * -0.03;
  platformGroup.rotation.x = Math.sin(G.walkPhase) * 0.012 * walking + G.jolt * 0.05;
  effigyAnchor.rotation.z = -G.sway.theta;
  effigyAnchor.rotation.x = Math.sin(G.time * 1.7) * 0.018 + G.jolt * 0.06;
  if (effigyPrim && effigyPrim.visible) {
    const wave = Math.sin(G.time * 2.1) * 0.07 + Math.abs(G.sway.theta) * 0.5;
    effigyPrim.userData.arms[0].rotation.z = wave;
    effigyPrim.userData.arms[1].rotation.z = -wave;
    effigyPrim.userData.head.rotation.z = G.sway.theta * 0.35;
    effigyPrim.userData.head.rotation.y = Math.sin(G.time * 0.8) * 0.1;
  }
  for (const c of carriers) {
    const step = Math.sin(G.walkPhase + c.phase);
    // bob mostly with the platform so the gripping hands stay on the pole;
    // duck squat depth matches the lowered platform for the same reason
    c.anchor.position.y = bob * 0.85 + Math.abs(Math.cos(G.walkPhase + c.phase)) * 0.025 * walking - G.jolt * 0.1;
    c.anchor.scale.y = lerp(1, 0.7, G.duckAmount);
    if (c.prim.visible) {
      c.prim.userData.legs[0].rotation.x = step * 0.62 * walking;
      c.prim.userData.legs[1].rotation.x = -step * 0.62 * walking;
    }
  }
  if (platformPrim) {
    platformPrim.userData.flames.forEach((f, i) => {
      const s = 1 + Math.sin(G.time * 11 + i * 2.4) * 0.22;
      f.scale.set(s, 1 + Math.sin(G.time * 13 + i) * 0.3, s);
    });
  }

  // scooters cross as the parade approaches: start edge at 16 m out,
  // far edge as the platform reaches the crossing line
  for (const sc of scooters) {
    const ahead = sc.at - G.distance;
    const t = clamp(1 - ahead / 16, 0, 1);
    const ease = t * t * (3 - 2 * t);
    sc.group.position.x = sc.side * (8.5 - ease * 17);
    sc.group.position.y = Math.abs(Math.sin(G.time * 22 + sc.at)) * 0.03 * (t > 0 && t < 1 ? 1 : 0);
    sc.group.visible = ahead < 70 && ahead > -25;
    if (!sc.honked && ahead < 17 && ahead > 0 && G.mode === 'carry') { sc.honked = true; audio.horn(); }
  }
  // distance culling for street dressing (fog hides beyond ~150 m)
  G.cullTimer = (G.cullTimer || 0) - dt;
  if (G.cullTimer <= 0) {
    G.cullTimer = 0.3;
    const pzNow = -G.distance;
    for (const c of cullables) c.obj.visible = c.z < pzNow + 22 && c.z > pzNow - 132;
  }

  // crowd bobbing near the player: jump frequency scales with cheer via an
  // accumulated clock (so cheer changes don't scramble everyone's phase),
  // surge/gasp decay back to neutral.
  G.crowdClock += dt * (2.4 + G.cheer * 0.018);
  if (G.crowdSurge > 0) G.crowdSurge = Math.max(0, G.crowdSurge - dt * 0.5);
  else if (G.crowdSurge < 0) G.crowdSurge = Math.min(0, G.crowdSurge + dt * 1.1);
  G.crowdGasp = Math.max(0, G.crowdGasp - dt * 1.6);
  if (crowdBodies) {
    let dirty = false;
    for (let i = 0; i < crowdData.length; i++) {
      if (Math.abs(crowdData[i].z + G.distance) < 58) { setCrowdMatrix(i); dirty = true; }
    }
    if (dirty) {
      crowdBodies.instanceMatrix.needsUpdate = true;
      crowdHeads.instanceMatrix.needsUpdate = true;
      crowdArms.instanceMatrix.needsUpdate = true;
      crowdUdeng.instanceMatrix.needsUpdate = true;
      if (crowdPhones) crowdPhones.instanceMatrix.needsUpdate = true;
      if (crowdOfferings) crowdOfferings.instanceMatrix.needsUpdate = true;
      if (crowdKids) crowdKids.instanceMatrix.needsUpdate = true;
    }
  }
  // torch flames + pooled lights
  const pz = -G.distance;
  const nearTorches = [];
  for (const t of torchFlames) {
    const dz = Math.abs(t.pos.z - pz);
    if (dz < 46) {
      const s = 1 + Math.sin(G.time * 12 + t.phase) * 0.24;
      if (t.flame) t.flame.scale.set(s, 1 + Math.sin(G.time * 14 + t.phase) * 0.32, s);
      if (t.core) t.core.scale.set(s, s, s);
      nearTorches.push([dz, t]);
    }
  }
  nearTorches.sort((a, b) => a[0] - b[0]);
  torchLights[0].position.set(G.sway.x - 1.45, platformGroup.position.y + 1.5, pz - 2.25);
  torchLights[1].position.set(G.sway.x + 1.45, platformGroup.position.y + 1.5, pz + 2.25);
  for (let i = 0; i < 2; i++) {
    const t = nearTorches[i] && nearTorches[i][1];
    if (t) torchLights[2 + i].position.copy(t.pos);
    torchLights[2 + i].visible = !!t;
  }
  torchLights.forEach((pl, i) => { pl.intensity = 24 + Math.sin(G.time * 13 + i * 3.1) * 5; });

  // moonlight follows for tight shadows
  moon.position.set(G.sway.x - 17, 27, pz + 13);
  moon.target.position.set(G.sway.x, 2, pz - 4);

  // camera
  const aspect = innerWidth / innerHeight;
  const portrait = aspect < 0.85;
  const back = portrait ? 16.5 : 12.2;
  const height = portrait ? 8.4 : 6.4;
  const shakeX = (Math.random() - 0.5) * G.shake * 0.7;
  const shakeY = (Math.random() - 0.5) * G.shake * 0.55;
  const titleOrbit = G.mode === 'title' ? Math.sin(G.time * 0.16) * 3.4 : 0;
  camera.position.set(
    G.sway.x * 0.62 + titleOrbit + shakeX,
    height + shakeY,
    pz + back,
  );
  camera.lookAt(G.sway.x * 0.78, 3.6, pz - 9);
  camera.rotation.z += -G.sway.theta * 0.10; // lean with the effigy
  const baseFov = aspect < 0.85 ? 69 : 55;
  const wantFov = baseFov + G.fovKick * 7 + clamp(G.speed - 3.6, 0, 1.6) * 1.6;
  if (Math.abs(camera.fov - wantFov) > 0.05) {
    camera.fov = lerp(camera.fov, wantFov, 1 - Math.exp(-dt * 7));
    camera.updateProjectionMatrix();
  }

  if (auraRing) {
    const pulse = 1 + Math.sin(G.time * 3.1) * 0.045 + G.combo * 0.012;
    auraRing.scale.setScalar(pulse);
    auraRing.material.opacity = clamp(0.16 + G.cheer / 260 + G.combo * 0.03 + Math.sin(G.time * 3.1) * 0.05, 0.12, 0.72);
    auraRing.material.color.setHex(G.combo >= 4 ? 0xffd76b : 0xf7c948);
  }
  G.flash = Math.max(0, G.flash - dt * 1.9);
  $('flash').style.opacity = G.flash.toFixed(3);
  G.fovKick = Math.max(0, G.fovKick - dt * 1.7);
  updateParticles(dt);
  updatePetals(dt);
}

let hudCache = {};
function updateHUD() {
  if (G.mode === 'title') return;
  const cheer = Math.round(G.cheer);
  if (hudCache.cheer !== cheer) {
    hudCache.cheer = cheer;
    const fill = $('cheer-fill');
    fill.style.width = `${cheer}%`;
    fill.className = cheer <= 25 ? 'low' : cheer >= 78 ? 'high' : '';
    fill.id = 'cheer-fill';
    $('cheer-num').textContent = cheer;
  }
  const score = currentScore();
  if (hudCache.score !== score) {
    hudCache.score = score;
    $('score-num').textContent = score;
    $('best-num').textContent = G.best ? `BEST ${Math.max(G.best, score)}` : '';
  }
  const needlePct = 50 + clamp(G.sway.theta / (PHYS.stumbleAngle * 1.18), -1, 1) * 50;
  $('sway-needle').style.left = `${needlePct}%`;
  if (G.layout) {
    $('progress-fill').style.width = `${clamp(G.distance / G.layout.street.length * 100, 0, 100)}%`;
  }
}

// ---------------- input wiring ----------------
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  input.keys.add(e.code);
  if (e.code === 'Space') G.spinTapQueued = true; // latch taps shorter than a frame
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'Enter') {
    if (G.mode === 'title') startRun();
    else if (G.mode === 'win' || G.mode === 'lose') startRun();
  }
  if (e.code === 'KeyR' && G.mode !== 'title') startRun();
});
addEventListener('keyup', (e) => input.keys.delete(e.code));
addEventListener('blur', () => { input.keys.clear(); input.dragU = 0; input.dragging = false; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (G.mode === 'carry' || G.mode === 'spin')) togglePause(true);
});

let dragStartX = 0, dragPointerId = null;
canvas.addEventListener('pointerdown', (e) => {
  if (dragPointerId !== null) return;
  dragPointerId = e.pointerId;
  dragStartX = e.clientX;
  input.dragging = true;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragPointerId) return;
  input.dragU = clamp((e.clientX - dragStartX) / 115, -1, 1);
});
const endDrag = (e) => {
  if (e.pointerId !== dragPointerId) return;
  dragPointerId = null; input.dragging = false; input.dragU = 0;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function holdButton(id, set) {
  const el = $(id);
  const on = (e) => { e.preventDefault(); set(true); el.classList.add('pressed'); };
  const off = (e) => { e.preventDefault(); set(false); el.classList.remove('pressed'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
holdButton('btn-left', (v) => input.btnLeft = v);
holdButton('btn-right', (v) => input.btnRight = v);
holdButton('btn-duck', (v) => input.btnDuck = v);
holdButton('btn-spin', (v) => { input.btnSpin = v; if (v) G.spinTapQueued = true; });

function toggleMute() {
  audio.init();
  audio.setMuted(!audio.muted);
  $('btn-mute').textContent = audio.muted ? '✕' : '♪';
  $('btn-mute').style.opacity = audio.muted ? 0.55 : 1;
}
$('btn-mute').addEventListener('click', toggleMute);
$('btn-pause').addEventListener('click', () => togglePause());
$('btn-start').addEventListener('click', startRun);
$('btn-resume').addEventListener('click', () => togglePause(false));
$('btn-restart').addEventListener('click', startRun);
$('btn-restart-pause').addEventListener('click', startRun);

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.85 ? 69 : 55;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------------- boot ----------------
(async () => {
  const { layout, source } = await loadLayout();
  G.layout = layout;
  G.layoutSource = source;
  buildWorld(layout);
  buildPlayer();
  resetRun();
  // progress markers
  const markers = $('progress-markers');
  for (const e of layout.events) {
    if (!['gate', 'spin', 'finale'].includes(e.type)) continue;
    const dot = document.createElement('div');
    dot.className = `progress-dot ${e.type === 'gate' ? '' : e.type}`;
    dot.style.left = `${e.at / layout.street.length * 100}%`;
    markers.appendChild(dot);
  }
  G.propSummary = await applyPropManifest();
  if (G.best) $('title-best').textContent = `★ Best parade so far: ${G.best} points — beat it!`;
  console.info('[ogoh-ogoh] layout:', source, '| props:', G.propSummary);
  if (params.get('autostart') === '1') startRun();
})();

// Debug / QA hooks (documented in README; harmless in normal play).
window.__OGOH__ = {
  get state() {
    return {
      mode: G.mode, distance: +G.distance.toFixed(1), cheer: +G.cheer.toFixed(1),
      x: +G.sway.x.toFixed(2), theta: +G.sway.theta.toFixed(3), omega: +G.sway.omega.toFixed(3),
      duck: +G.duckAmount.toFixed(2), speed: +G.speed.toFixed(2),
      spin: G.spin ? { done: G.spin.done, required: G.spin.required, progress: +G.spin.progress.toFixed(2), needle: Math.round(G.spin.needle) } : null,
      stats: { ...G.stats }, layoutSource: G.layoutSource, props: G.propSummary,
      keys: [...input.keys], u: +inputU().toFixed(2),
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      combo: G.combo, bestCombo: G.bestCombo, score: currentScore(), best: G.best,
      chant: G.chant ? { t: +G.chant.t.toFixed(2), target: G.chant.target } : null,
      crowdSurge: +G.crowdSurge.toFixed(2), crowdGasp: +G.crowdGasp.toFixed(2),
      crowdAmp: +(0.04 + G.cheer / 100 * 0.16).toFixed(3),
      crowdTotal: crowdData.length, crowdArms: crowdArms ? crowdArms.count : 0,
    };
  },
  start: startRun,
  teleport(d) { G.distance = d; for (const e of G.events) if (e.at < d - 2) { e.done = true; e.warned = true; } },
  setCheer(v) { G.cheer = clamp(v, 0, 100); },
  setSway(theta, omega = 0) { G.sway.theta = theta; G.sway.omega = omega; },
  setX(x) { G.sway.x = x; },
};

// Fixed-timestep simulation: game time tracks real time even on slow
// devices / software rendering, where render fps may be far below 60.
let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  const frameDt = clamp((now - last) / 1000, 0, 0.5);
  last = now;
  if (G.mode !== 'pause') {
    if (G.slowmo > 0) { G.slowmo -= frameDt; accumulator += frameDt * 0.32; }
    else accumulator += frameDt;
    let steps = 0;
    while (accumulator >= STEP && steps < 30) {
      update(STEP);
      accumulator -= STEP;
      steps++;
    }
    if (steps === 30) accumulator = 0; // drop backlog rather than spiral
  }
  updateHUD();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
