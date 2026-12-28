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
  buildCompoundWall, buildBale, buildMeru, buildBanjarHall, buildHouse,
} from './props.js';
import { ParadeAudio } from './audio.js';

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
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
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
  windTorque: 0, windUntil: -1,
  stats: { stumbles: 0, perfects: 0, goods: 0, cleans: 0, scrapes: 0 },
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
const crowdData = [];     // {x,y,z,phase,scale}
let crowdBodies, crowdHeads;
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
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 420);
    const col = new THREE.Color();
    for (let i = 0; i < 420; i++) {
      dummy.position.set((rand() * 2 - 1) * HW, 0.02, 8 - rand() * (L + 20));
      dummy.rotation.set(-Math.PI / 2, 0, rand() * Math.PI);
      dummy.scale.setScalar(0.7 + rand());
      dummy.updateMatrix();
      petals.setMatrixAt(i, dummy.matrix);
      petals.setColorAt(i, col.setHex(pick([0xf59a23, 0xf7c948, 0xe4572e, 0xf3ead8])));
    }
    world.add(petals);
  }

  // buildings along both sides
  for (let d = -14; d < L + 40; d += 12.5) {
    for (const side of [-1, 1]) {
      if (nearAny(d, spins, 12) && rand() < 0.85) continue; // open corners at intersections
      const r = rand();
      let b, xOff = HW + 3.6;
      if (Math.abs(d - 150) < 7 && side === -1 || Math.abs(d - 468) < 7 && side === 1) {
        b = buildBanjarHall(); xOff = HW + 5.2;
      } else if (r < 0.42) { b = buildCompoundWall(12.5); xOff = HW + 2.35; }
      else if (r < 0.66) { b = buildHouse(); }
      else if (r < 0.84) { b = buildBale(); }
      else if (r < 0.93) { b = buildMeru(3 + ((rand() * 4) | 0)); xOff = HW + 5.4; }
      else { b = buildCompoundWall(12.5); xOff = HW + 2.35; }
      b.position.set(side * xOff, 0, -d - rand() * 2);
      if (b.children.length && r >= 0.42) b.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (side < 0 && r < 0.42) b.scale.x = -1; // shrine peeks from behind left walls
      addCullable(b, b.position.z);
    }
  }

  // decorative penjor + torches + string lights
  const bulbPositions = [];
  const wirePoints = [];
  for (let d = 6; d < L + 30; d += 17) {
    const side = ((d / 17) | 0) % 2 ? 1 : -1;
    const anchor = new THREE.Group();
    anchor.position.set(side * (HW + 0.55), 0, -d);
    const prim = buildTorch();
    registerSlot('torch', anchor, prim, 3.2);
    addCullable(anchor, -d);
    torchFlames.push({ pos: new THREE.Vector3(side * (HW + 0.55), 2.9, -d), flame: prim.userData.flame, core: prim.userData.core, phase: rand() * 9 });
  }
  for (let d = 24; d < L + 20; d += 34) {
    const side = ((d / 34) | 0) % 2 ? -1 : 1;
    if (nearAny(d, gates, 6)) continue;
    const anchor = new THREE.Group();
    anchor.position.set(side * (HW + 0.6), 0, -d);
    if (side > 0) anchor.rotation.y = Math.PI; // arc toward street centre
    registerSlot('penjor', anchor, buildPenjor(0.95), 7.3);
    addCullable(anchor, -d);
  }
  for (let d = 16; d < L + 20; d += 23) {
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
      }
    }
  }

  // crowd: edge spectators + obstacle clusters (instanced bodies + heads)
  const addCrowd = (x, z) => crowdData.push({ x, z, phase: rand() * 9, scale: 0.92 + rand() * 0.18, shirt: pick(SHIRTS) });
  for (let d = 4; d < L + 16; d += 2.45) {
    for (const side of [-1, 1]) {
      if (rand() < 0.24) continue;
      if (nearAny(d, gates, 3.4)) continue;
      addCrowd(side * (HW + 1.55 + rand() * 1.5), -d + (rand() - 0.5) * 1.4);
      if (rand() < 0.4) addCrowd(side * (HW + 3.1 + rand() * 1.2), -d + (rand() - 0.5) * 1.6);
    }
  }
  for (const e of layout.events) {
    if (e.type !== 'crowd') continue;
    for (let i = 0; i < 26; i++) {
      const x = e.side * (HW - e.depth + 0.35 + rand() * (e.depth + 1.1));
      addCrowd(x, -e.at + (rand() - 0.5) * 7.5);
    }
  }
  crowdBodies = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.21, 0.26, 1.02, 7),
    new THREE.MeshLambertMaterial({}), crowdData.length);
  crowdHeads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.205, 0),
    new THREE.MeshLambertMaterial({ color: 0xa06a42 }), crowdData.length);
  const col = new THREE.Color();
  crowdData.forEach((c, i) => {
    crowdBodies.setColorAt(i, col.setHex(c.shirt));
    setCrowdMatrix(i, 0);
  });
  world.add(crowdBodies, crowdHeads);
}

function setCrowdMatrix(i, t) {
  const c = crowdData[i];
  const bob = Math.abs(Math.sin(t * 3.4 + c.phase)) * 0.09;
  dummy.rotation.set(0, c.phase, 0);
  dummy.scale.setScalar(c.scale);
  dummy.position.set(c.x, 0.51 * c.scale + bob, c.z);
  dummy.updateMatrix(); crowdBodies.setMatrixAt(i, dummy.matrix);
  dummy.position.y = (1.02 + 0.24) * c.scale + bob;
  dummy.updateMatrix(); crowdHeads.setMatrixAt(i, dummy.matrix);
}

// ---------------- player (platform + carriers + effigy) ----------------
const player = new THREE.Group();       // x = lane, z = -distance
const spinGroup = new THREE.Group();    // rotates during spins
const platformGroup = new THREE.Group();// bobs / ducks
const effigyAnchor = new THREE.Group(); // sway pivot at deck
let effigyPrim, platformPrim;
const carriers = [];
scene.add(player);
player.add(spinGroup);
spinGroup.add(platformGroup);

function buildPlayer() {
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
      const prim = buildCarrier(shirtCols[ci % shirtCols.length]);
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
const confetti = makeParticles(360, 0.17);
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
  if (why && delta !== 0) banner(why, `${delta > 0 ? '+' : ''}${delta} cheer`, 1.7);
}

// ---------------- run control ----------------
function resetRun() {
  G.distance = 0; G.speed = 0; G.cheer = 72; G.runTime = 0;
  G.sway = createSway();
  G.duckAmount = 0; G.stumbleTimer = 0; G.stumbleCooldown = 0;
  G.shake = 0; G.jolt = 0; G.windTorque = 0; G.windUntil = -1;
  G.stats = { stumbles: 0, perfects: 0, goods: 0, cleans: 0, scrapes: 0 };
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
  const score = Math.max(0, Math.round(G.cheer * 10 + G.stats.perfects * 150 + G.stats.goods * 60 + G.stats.cleans * 40 - G.stats.stumbles * 100));
  const rank = !won ? '—' : G.cheer >= 82 ? 'S' : G.cheer >= 64 ? 'A' : G.cheer >= 44 ? 'B' : 'C';
  $('end-kicker').textContent = won ? 'THE FINAL CROSSROADS' : 'THE CROWD GOES QUIET';
  $('end-title').textContent = won ? 'PARADE COMPLETE!' : 'THE CHEER FADES…';
  $('end-rank').textContent = rank;
  $('end-blurb').textContent = won
    ? 'Three final spins and the whole village erupts. The effigy stands tall above the crossroads — a parade to remember.'
    : 'The carriers set the platform down gently. Rest, regroup, and shoulder it again — the street is still waiting.';
  const mins = Math.floor(G.runTime / 60), secs = Math.round(G.runTime % 60);
  $('end-stats').innerHTML = [
    [score, 'SCORE'], [`${Math.round(G.cheer)}`, 'CHEER LEFT'],
    [`${G.stats.perfects}★ ${G.stats.goods}☆`, 'SPINS'],
    [`${G.stats.stumbles}`, 'STUMBLES'],
    [`${G.stats.cleans}`, 'CLEAN PASSES'], [`${mins}:${String(secs).padStart(2, '0')}`, 'TIME'],
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  setTimeout(() => $('end-screen').classList.remove('hidden'), won ? 1400 : 700);
  if (won) {
    audio.cheer(true);
    for (let i = 0; i < 4; i++) {
      setTimeout(() => burst(G.sway.x + (Math.random() - 0.5) * 6, 7.5, -G.distance + (Math.random() - 0.5) * 6, 110, 4.2), i * 320);
    }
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
  addCheer(big ? -11 : -9, 'STUMBLE!');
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
      if (Math.abs(x) <= 0.52) { G.stats.cleans++; addCheer(7, 'CLEAN THROUGH THE GATE!'); audio.cheer(false); burst(x, 6.4, -e.at, 40, 2.4); }
      else if (Math.abs(x) <= 1.05) { G.stats.scrapes++; addCheer(-6, 'SCRAPED THE GATE!'); impulse(G.sway, -Math.sign(x) * 0.34); G.shake = Math.max(G.shake, 0.25); audio.scrape(); }
      else { addCheer(-6, 'CLIPPED THE TOWER!'); impulse(G.sway, -Math.sign(x) * 0.5); stumble(true); }
      break;
    case 'cable':
      if (G.duckAmount > 0.55) { G.stats.cleans++; addCheer(5, 'DUCKED UNDER!'); audio.cheer(false); }
      else { addCheer(-4, 'SNAGGED THE CABLES!'); impulse(G.sway, (x >= 0 ? -1 : 1) * 0.46); stumble(false); }
      break;
    case 'penjor':
      if (e.side * x > 1.12) { G.stats.scrapes++; addCheer(-5, 'BRUSHED THE PENJOR!'); impulse(G.sway, -e.side * 0.4); G.shake = Math.max(G.shake, 0.22); audio.scrape(); }
      else { G.stats.cleans++; addCheer(3, 'UNDER THE PENJOR!'); }
      break;
    case 'crowd':
      if (e.side * x > 0.78) { G.stats.scrapes++; addCheer(-5, 'INTO THE CROWD!'); impulse(G.sway, -e.side * 0.38); audio.scrape(); }
      else { G.stats.cleans++; addCheer(3, 'THROUGH THE CROWD!'); impulse(G.sway, e.side * 0.16); }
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
    G.sway.omega *= 0.25; G.sway.theta *= 0.45;
    audio.chime(true); audio.cheer(true);
    burst(G.sway.x, 7.6, -G.distance, 110, 3.8);
  } else if (deviation <= 68) {
    G.stats.goods++;
    addCheer(6, 'GOOD SPIN!');
    G.sway.omega *= 0.45; G.sway.theta *= 0.65;
    audio.chime(false); audio.cheer(false);
    burst(G.sway.x, 7.2, -G.distance, 60, 3);
  } else {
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
  const duck = playing && inputDuck();
  G.duckAmount = clamp(G.duckAmount + (duck ? dt * 3.2 : -dt * 2.6), 0, 1);

  if (G.mode === 'carry') {
    // auto-forward pace, easing near obstacles
    let target = 3.55 + 0.85 * Math.sin(G.distance * 0.008 + 1.2);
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

  const bob = Math.sin(G.walkPhase * 2) * 0.055 * walking - G.jolt * 0.16;
  platformGroup.position.y = lerp(2.08, 1.22, G.duckAmount) + bob;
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
    c.anchor.position.y = Math.abs(Math.cos(G.walkPhase + c.phase)) * 0.07 * walking - G.jolt * 0.1;
    c.anchor.scale.y = lerp(1, 0.8, G.duckAmount);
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

  // distance culling for street dressing (fog hides beyond ~150 m)
  G.cullTimer = (G.cullTimer || 0) - dt;
  if (G.cullTimer <= 0) {
    G.cullTimer = 0.3;
    const pzNow = -G.distance;
    for (const c of cullables) c.obj.visible = c.z < pzNow + 22 && c.z > pzNow - 132;
  }

  // crowd bobbing near the player
  if (crowdBodies) {
    let dirty = false;
    for (let i = 0; i < crowdData.length; i++) {
      if (Math.abs(crowdData[i].z + G.distance) < 58) { setCrowdMatrix(i, G.time); dirty = true; }
    }
    if (dirty) { crowdBodies.instanceMatrix.needsUpdate = true; crowdHeads.instanceMatrix.needsUpdate = true; }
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

  updateParticles(dt);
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
holdButton('btn-spin', (v) => input.btnSpin = v);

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
    accumulator += frameDt;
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
