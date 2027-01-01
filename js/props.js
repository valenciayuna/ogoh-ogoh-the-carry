// Primitive-built props for OGOH-OGOH: The Carry, plus the Tripo GLB slot
// system. Every hero prop is built from primitives first and registered as a
// named slot; if props-manifest.json points that slot at a .glb file, the
// loader swaps the primitive group for the GLB (scaled to the slot's target
// height) once it loads. See TRIPO_PROPS.md for the slot list and briefs.
//
// Static parts are merged into a handful of meshes per prop (vertex colours
// for solid parts, one mesh per texture) to keep draw calls phone-friendly.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';

// ---------- procedural canvas textures ----------
function canvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const TEX = {
  get poleng() { // black-and-white checkered cloth
    return canvasTex(128, 128, (g) => {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        g.fillStyle = (x + y) % 2 ? '#17151c' : '#f3ead8';
        g.fillRect(x * 32, y * 32, 32, 32);
      }
    }, 6, 1);
  },
  get brick() {
    return canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#7c4636'; g.fillRect(0, 0, w, h);
      const bh = 21, bw = 62;
      for (let row = 0; row * bh < h; row++) {
        const off = row % 2 ? -bw / 2 : 0;
        for (let x = off; x < w; x += bw) {
          const v = 0.88 + ((row * 7 + x * 13) % 10) / 40;
          g.fillStyle = `rgb(${124 * v | 0},${70 * v | 0},${54 * v | 0})`;
          g.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4);
        }
      }
      g.fillStyle = 'rgba(40,20,16,0.25)';
      for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }, 3, 1.4);
  },
  get stone() {
    return canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#776c80'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const v = 0.88 + ((x * 5 + y * 11) % 10) / 36;
        g.fillStyle = `rgb(${122 * v | 0},${112 * v | 0},${126 * v | 0})`;
        g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58);
      }
      g.fillStyle = 'rgba(255,180,90,0.10)';
      for (let i = 0; i < 160; i++) g.fillRect(Math.random() * w, Math.random() * h, 4, 2);
    }, 2, 40);
  },
  get thatch() {
    return canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#4a3626'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        g.strokeStyle = `rgba(${120 + Math.random() * 70 | 0},${86 + Math.random() * 40 | 0},44,0.55)`;
        const x = Math.random() * w, y = Math.random() * h;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 14); g.stroke();
      }
    }, 3, 2);
  },
  get wood() {
    return canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#7a5636'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        g.strokeStyle = `rgba(52,34,18,${0.25 + Math.random() * 0.3})`;
        g.beginPath(); const y = Math.random() * h;
        g.moveTo(0, y); g.bezierCurveTo(w / 3, y + 4, w * 2 / 3, y - 4, w, y); g.stroke();
      }
    }, 1, 1);
  },
  get glow() { // radial sprite for torch / lamp glow
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,190,90,0.85)');
    grad.addColorStop(0.35, 'rgba(255,140,50,0.35)');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  },
};

// ---------- palette ----------
export const COL = {
  bamboo: 0xc9a55c, bambooDark: 0x9a7a3e, wood: 0x8a6238, stoneDark: 0x4c4450,
  gold: 0xe8a93c, red: 0xb8312a, cream: 0xf3ead8, black: 0x1c1a22,
  leaf: 0x3f7a3a, skin: 0xa06a42, effigySkin: 0xc94f38, effigyDark: 0xa03a2c,
  belly: 0xe08a5c, purple: 0x7a2e5e, horn: 0xe8dcc0, marigold: 0xf59a23,
  marigold2: 0xf7c948, flame: 0xe4572e,
  hair: 0x3a2745, hair2: 0x5d3d63, hair3: 0x2a1c38, teal: 0x1f7a6d,
};
// ---------- Pascal Studio textures (generated 2027-01-01, Max plan) ----------
// Woven poleng cloth + carved Balinese temple stone, loaded from
// assets/pascal/. Each call clones the cached texture so repeats can differ
// per surface; the image itself is fetched once by the browser.
const pascalTexCache = {};
function pascalTex(file, repeatX, repeatY) {
  if (!pascalTexCache[file]) {
    const t = new THREE.TextureLoader().load(`assets/pascal/${file}`);
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    pascalTexCache[file] = t;
  }
  const t = pascalTexCache[file].clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}

export const MAT = {
  gold: new THREE.MeshStandardMaterial({ color: COL.gold, roughness: 0.35, metalness: 0.55 }),
  red: new THREE.MeshStandardMaterial({ color: COL.red, roughness: 0.7 }),
  poleng: () => new THREE.MeshLambertMaterial({ map: TEX.poleng, roughness: 0.9 }),
  // Pascal woven poleng: platform cloth, guardian wraps, shrine cloth.
  // The source weave has ~5 checks across, so repeat 2x reads as cloth scale.
  polengPascal: (rx = 2, ry = 1) =>
    new THREE.MeshLambertMaterial({ map: pascalTex('texture-poleng.jpg', rx, ry) }),
  // finer check for the effigy skirt so it reads as woven cloth, not tiles
  polengFine: () =>
    new THREE.MeshLambertMaterial({ map: pascalTex('texture-poleng.jpg', 5, 1.1) }),
  // Pascal carved temple stone for gate towers / meru base / shrine accents.
  // Busy relief, so modest repeat; mirrored wrapping hides the seams.
  carvedStone: (rx = 1, ry = 1) =>
    new THREE.MeshLambertMaterial({ map: pascalTex('texture-carved-stone.jpg', rx, ry) }),
  brick: () => new THREE.MeshLambertMaterial({ map: TEX.brick, roughness: 0.95 }),
  thatch: () => new THREE.MeshLambertMaterial({ map: TEX.thatch, roughness: 1 }),
  woodTex: () => new THREE.MeshLambertMaterial({ map: TEX.wood, roughness: 0.9 }),
};

// ---------- merge helpers ----------
// tgeo(geo, x,y,z, rx,ry,rz, sx,sy,sz) -> transformed geometry
function tgeo(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz));
  geo.applyMatrix4(m);
  return geo;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const sph = (r, seg = 14) => new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4));
const cone = (r, h, seg = 10) => new THREE.ConeGeometry(r, h, seg);
// tapered limb segment between two points (for arms that must actually
// reach a grip point, shins, fingers)
function limb(ax, ay, az, bx, by, bz, r0, r1, seg = 8) {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a), len = dir.length();
  const geo = cyl(r1, r0, len, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), dir.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(
    a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

// parts: [{g: geometry, c: hex}] -> one vertex-coloured mesh
function mergedColored(parts, opts = {}) {
  const geos = parts.map(({ g, c }) => {
    const col = new THREE.Color(c);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  });
  const mat = opts.basic
    ? new THREE.MeshBasicMaterial({ vertexColors: true })
    : opts.standard
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: opts.roughness ?? 0.8, metalness: opts.metalness ?? 0 })
      : new THREE.MeshLambertMaterial({ vertexColors: true });
  return new THREE.Mesh(mergeGeometries(geos), mat);
}
function mergedMat(geos, mat) { return new THREE.Mesh(mergeGeometries(geos), mat); }
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m;
}
function glowSprite(scale = 2.6, opacity = 0.85) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: TEX.glow, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  s.scale.setScalar(scale);
  return s;
}
export { glowSprite };

// ---------- Tripo slot registry ----------
// slot: { name, targetHeight, anchors: [{group, primitive}] }
const slots = new Map();
export function registerSlot(name, group, primitive, targetHeight) {
  if (!slots.has(name)) slots.set(name, { name, targetHeight, anchors: [] });
  slots.get(name).anchors.push({ group, primitive });
  group.add(primitive);
  return group;
}
export function slotNames() { return [...slots.keys()]; }

// Loads props-manifest.json; for each non-null entry, loads the GLB once and
// clones it into every anchor of that slot, hiding the primitive build.
// Failures keep the primitives and are reported in the returned summary.
export async function applyPropManifest(manifestUrl = 'props-manifest.json') {
  const summary = {};
  let manifest = {};
  try {
    const res = await fetch(manifestUrl, { cache: 'no-store' });
    if (res.ok) manifest = await res.json();
  } catch (_) { /* offline / file:// : all primitives */ }
  const wanted = Object.entries(manifest).filter(([k, v]) => v && slots.has(k));
  if (!wanted.length) {
    for (const name of slots.keys()) summary[name] = 'primitive';
    return summary;
  }
  const { GLTFLoader } = await import('../vendor/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  await Promise.all(wanted.map(async ([name, url]) => {
    try {
      const gltf = await loader.loadAsync(url);
      const slot = slots.get(name);
      const bounds = new THREE.Box3().setFromObject(gltf.scene);
      const height = Math.max(0.001, bounds.max.y - bounds.min.y);
      const scale = slot.targetHeight / height;
      for (const anchor of slot.anchors) {
        const clone = gltf.scene.clone(true);
        clone.scale.setScalar(scale);
        clone.position.y = -bounds.min.y * scale;
        clone.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        anchor.primitive.visible = false;
        anchor.group.add(clone);
      }
      summary[name] = `glb:${url}`;
    } catch (err) {
      summary[name] = `primitive (glb failed: ${err.message || err})`;
    }
  }));
  for (const name of slots.keys()) if (!summary[name]) summary[name] = 'primitive';
  return summary;
}

// ---------- the effigy (hero prop) ----------
// Stylised, characterful ogoh-ogoh: layered poleng skirt, round belly,
// raised arms with claws, horned head, big eyes, fangs, gold headdress,
// decorated back (the camera mostly sees it from behind). Faces -z.
// Origin at the platform deck, so sway rotation pivots at the deck.
export function buildEffigy() {
  const g = new THREE.Group();
  const skin = [], gold = [], dark = [], creamParts = [], blackParts = [];

  // torso, belly, decorated back (the camera lives behind the effigy):
  // purple vest panel with gold border, petal medallion, crossed sash over
  // it, shoulder epaulettes, painted gold arcs on the shoulder blades.
  skin.push({ g: tgeo(sph(0.78, 18), 0, 3.35, 0, 0, 0, 0, 1, 1.12, 0.88), c: COL.effigySkin });
  skin.push({ g: tgeo(sph(0.6, 16), 0, 3.05, -0.38, 0, 0, 0, 1, 1.05, 0.72), c: COL.belly });
  skin.push({ g: tgeo(sph(0.66, 12), 0, 3.42, 0.34, 0.12, 0, 0, 0.92, 1.05, 0.62), c: COL.purple });
  for (const s of [-1, 1]) {
    // vest border piping + shoulder epaulette (layered gold petals)
    gold.push({ g: tgeo(box(0.07, 1.15, 0.07), s * 0.56, 3.42, 0.55, 0.1, 0, s * 0.16), c: COL.gold });
    for (let p = 0; p < 3; p++) {
      gold.push({ g: tgeo(sph(0.2 - p * 0.035, 8), s * (0.66 + p * 0.07), 3.94 - p * 0.13, 0.1, 0, 0, s * 0.5, 1, 0.55, 1), c: p % 2 ? COL.red : COL.gold });
    }
    // painted arcs on shoulder blades
    gold.push({ g: tgeo(new THREE.TorusGeometry(0.2, 0.028, 5, 14, Math.PI * 1.2), s * 0.34, 3.86, 0.66, 0, 0, s * 2.4), c: COL.gold });
    // crossed sash over the vest
    skin.push({ g: tgeo(box(0.19, 1.3, 0.07), s * 0.17, 3.32, 0.74, 0, 0, s * 0.6), c: COL.teal });
    gold.push({ g: tgeo(box(0.19, 0.07, 0.08), s * 0.42, 2.85, 0.72, 0, 0, s * 0.6), c: COL.gold });
  }
  gold.push({ g: tgeo(box(1.02, 0.07, 0.07), 0, 4.02, 0.52, 0.15), c: COL.gold });
  // back medallion: gold disc, red gem, ring of petals
  gold.push({ g: tgeo(cyl(0.3, 0.3, 0.1, 16), 0, 3.55, 0.76, Math.PI / 2), c: COL.gold });
  gold.push({ g: tgeo(sph(0.15, 10), 0, 3.55, 0.84, 0, 0, 0, 1, 1, 0.6), c: COL.red });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    gold.push({ g: tgeo(cone(0.07, 0.2, 6), Math.cos(a) * 0.4, 3.55 + Math.sin(a) * 0.4, 0.74, 0, 0, a - Math.PI / 2, 1, 1, 0.5), c: i % 2 ? COL.marigold : COL.gold });
  }
  // bead strand across the back of the neck
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 1.8;
    gold.push({ g: tgeo(sph(0.06, 6), Math.sin(a) * 0.52, 4.14 - Math.cos(a) * 0.16, 0.52), c: i % 2 ? COL.marigold2 : COL.gold });
  }
  // necklace beads
  for (let i = 0; i < 11; i++) {
    const a = (i / 10 - 0.5) * 1.9;
    gold.push({ g: tgeo(sph(0.085, 8), Math.sin(a) * 0.58, 3.78 - Math.cos(a) * 0.34, -0.62 - Math.cos(a) * 0.1), c: COL.gold });
  }
  // skirt trim rings + wide gold belt with back buckle and hanging sash
  // tails over the skirt (reads from behind, breaks up the cone silhouette)
  for (const [r, y] of [[1.52, 0.1], [1.1, 1.02], [0.84, 1.86]]) {
    gold.push({ g: tgeo(new THREE.TorusGeometry(r, 0.045, 6, 28), 0, y, 0, Math.PI / 2), c: COL.gold });
  }
  gold.push({ g: tgeo(cyl(0.68, 0.72, 0.36, 16), 0, 2.68, 0), c: COL.gold });
  gold.push({ g: tgeo(box(0.34, 0.26, 0.1), 0, 2.68, 0.72), c: COL.red });
  gold.push({ g: tgeo(sph(0.09, 8), 0, 2.68, 0.8), c: COL.marigold2 });
  for (const s of [-1, 1]) {
    skin.push({ g: tgeo(box(0.3, 1.5, 0.06), s * 0.24, 1.85, 0.92, 0.32, 0, s * 0.1), c: COL.purple });
    gold.push({ g: tgeo(cone(0.16, 0.34, 4), s * 0.32, 1.06, 1.16, Math.PI + 0.32, Math.PI / 4, 0, 1, 1, 0.4), c: COL.gold });
    skin.push({ g: tgeo(box(0.3, 0.09, 0.07), s * 0.24, 2.32, 0.82, 0.32, 0, s * 0.1), c: COL.teal });
  }
  // hem fringe: gold/red tassels around the bottom poleng layer
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    gold.push({ g: tgeo(cone(0.055, 0.24, 5), Math.sin(a) * 1.56, 0.02, Math.cos(a) * 1.56, Math.PI, 0, 0), c: i % 2 ? COL.red : COL.gold });
  }
  // scalloped petal trim on the purple layer
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    skin.push({ g: tgeo(sph(0.13, 6), Math.sin(a) * 1.1, 1.06, Math.cos(a) * 1.1, 0, 0, 0, 1, 0.7, 1), c: i % 2 ? COL.teal : COL.marigold });
  }

  // gold diamond pattern around the purple layer
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    gold.push({ g: tgeo(box(0.13, 0.13, 0.04), Math.sin(a) * 0.98, 1.5, Math.cos(a) * 0.98, 0, a, Math.PI / 4), c: i % 2 ? COL.marigold2 : COL.gold });
  }

  // layered skirts: fine-check poleng layers merged, purple layer coloured
  const polengMesh = mergedMat([
    tgeo(cyl(0.95, 1.55, 1.15, 14), 0, 0.58, 0),
    tgeo(cyl(0.62, 0.86, 0.8, 14), 0, 2.2, 0),
  ], MAT.polengFine());
  const purpleMesh = mergedColored([
    { g: tgeo(cyl(0.78, 1.12, 0.95, 14), 0, 1.45, 0), c: COL.purple },
  ], { standard: true });
  g.add(polengMesh, purpleMesh);

  // legs + feet planted on the deck, stepping out from under the skirt
  // (wide stance, toes gripping, gold ankle bracelets) so the effigy is
  // posed on the platform instead of floating as a cone.
  for (const s of [-1, 1]) {
    // splayed dancer stance: heel toward camera, toes pointing out-forward
    const heel = [s * 1.3, 0.14, 0.88], dir = [s * 0.55, -0.83]; // xz, ~unit
    const yaw = Math.atan2(dir[0], dir[1]);
    skin.push({ g: limb(s * 0.55, 1.05, 0.35, s * 1.27, 0.28, 0.84, 0.26, 0.17, 10), c: COL.effigySkin });
    skin.push({ g: tgeo(sph(0.3, 12), heel[0] + dir[0] * 0.24, 0.13, heel[2] + dir[1] * 0.24, 0, yaw, 0, 0.85, 0.42, 1.5), c: COL.effigyDark });
    gold.push({ g: tgeo(new THREE.TorusGeometry(0.19, 0.045, 6, 14), s * 1.25, 0.34, 0.82, 0.9, 0, s * 0.45), c: COL.gold });
    for (let tIdx = 0; tIdx < 4; tIdx++) {
      const off = (tIdx - 1.5) * 0.15; // across the foot (perp of dir)
      const tx = heel[0] + dir[0] * 0.52 - dir[1] * off;
      const tz = heel[2] + dir[1] * 0.52 + dir[0] * off;
      skin.push({ g: tgeo(sph(0.078, 6), tx, 0.08, tz, 0, yaw, 0, 1, 0.75, 1.6), c: COL.effigySkin });
      gold.push({ g: limb(tx, 0.08, tz, tx + dir[0] * 0.17, 0.05, tz + dir[1] * 0.17, 0.04, 0.006, 5), c: COL.cream });
    }
  }

  // arms (animated shoulders): each arm one merged mesh
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.72, 3.72, 0);
    // upper arm out, forearm up, open palm with spread fingers + claws;
    // stacked gold bracelets on wrist and upper arm (visible from behind)
    const elbow = [side * 1.02, 0.55, 0], wrist = [side * 1.38, 1.38, 0];
    const parts = [
      { g: limb(0, 0, 0, elbow[0], elbow[1], 0, 0.22, 0.16, 10), c: COL.effigySkin },
      { g: limb(elbow[0], elbow[1], 0, wrist[0], wrist[1], 0, 0.15, 0.12, 10), c: COL.effigyDark },
      { g: tgeo(sph(0.2, 10), side * 1.44, 1.52, 0, 0, 0, side * -0.3, 0.9, 1.15, 0.55), c: COL.effigySkin },
    ];
    for (let b = 0; b < 3; b++) { // wrist bracelets along the forearm axis
      const t = 0.78 + b * 0.09;
      parts.push({ g: tgeo(new THREE.TorusGeometry(0.145, 0.035, 5, 10),
        elbow[0] + (wrist[0] - elbow[0]) * t, elbow[1] + (wrist[1] - elbow[1]) * t, 0,
        0, 0, side * -0.42 + Math.PI / 2), c: b % 2 ? COL.red : COL.gold });
    }
    parts.push({ g: tgeo(new THREE.TorusGeometry(0.21, 0.05, 5, 10), side * 0.4, 0.22, 0, 0, 0, side * -1.05 + Math.PI / 2), c: COL.gold });
    for (let f = 0; f < 4; f++) { // fingers fan up/out, cream claw tips
      const fx = side * 1.44 + (f - 1.5) * 0.12, spread = (f - 1.5) * 0.16;
      parts.push({ g: limb(fx, 1.66, -0.02, fx + spread, 1.94, -0.08, 0.052, 0.04, 6), c: COL.effigySkin });
      parts.push({ g: limb(fx + spread, 1.94, -0.08, fx + spread * 1.5, 2.12, -0.16, 0.038, 0.006, 5), c: COL.cream });
    }
    // thumb on the inner side
    parts.push({ g: limb(side * 1.3, 1.48, -0.04, side * 1.14, 1.72, -0.1, 0.055, 0.04, 6), c: COL.effigySkin });
    parts.push({ g: limb(side * 1.14, 1.72, -0.1, side * 1.06, 1.88, -0.16, 0.036, 0.006, 5), c: COL.cream });
    shoulder.add(mergedColored(parts, { standard: true }));
    g.add(shoulder); arms.push(shoulder);
  }

  // head (animated group): merged coloured parts + gold crown
  const head = new THREE.Group(); head.position.set(0, 4.62, 0);
  const headParts = [
    { g: tgeo(sph(0.72, 20), 0, 0, 0, 0, 0, 0, 1, 1.06, 0.94), c: COL.effigySkin },
    { g: tgeo(sph(0.5, 14), 0, -0.42, -0.18, 0, 0, 0, 1.05, 0.72, 0.9), c: COL.effigyDark },
    { g: tgeo(box(0.72, 0.2, 0.12), 0, -0.34, -0.62, 0.15), c: COL.black },
    { g: tgeo(cone(0.16, 0.42, 8), 0, -0.02, -0.72, -Math.PI / 2.3), c: COL.effigyDark },
    // hair base: smaller and lifted so the red skull/ears frame it instead
    // of one flat black disc swallowing the whole back of the head
    { g: tgeo(sph(0.6, 12), 0, 0.22, 0.3, 0.3, 0, 0, 1.02, 1.05, 0.78), c: COL.hair },
  ];
  // layered hair strands down the back: flattened tapered locks in three
  // tones with gold bead tips, centre parting ornament, side locks
  for (let i = 0; i < 9; i++) {
    const t = i / 8 - 0.5, len = 1.3 - Math.abs(t) * 0.6;
    headParts.push({
      g: tgeo(cone(0.155, len, 6), t * 1.08, 0.42 - len / 2, 0.62 - Math.abs(t) * 0.22,
        Math.PI - 0.18, 0, t * 0.55, 1, 1, 0.5),
      c: [COL.hair, COL.hair2, COL.hair3][i % 3],
    });
    headParts.push({ g: tgeo(sph(0.055, 6), t * 1.34, 0.38 - len, 0.56 - Math.abs(t) * 0.2), c: COL.gold });
  }
  for (const s of [-1, 1]) { // long side locks in front of the ears
    headParts.push({ g: tgeo(cone(0.12, 0.95, 6), s * 0.66, -0.25, 0.28, Math.PI - 0.1, 0, s * 0.18, 1, 1, 0.55), c: COL.hair2 });
  }
  // sanggul bun with gold pin + marigold, centre-back
  headParts.push(
    { g: tgeo(sph(0.24, 12), 0, 0.72, 0.52, 0, 0, 0, 1, 0.9, 0.9), c: COL.hair3 },
    { g: tgeo(sph(0.09, 8), 0, 0.86, 0.68), c: COL.marigold },
    { g: limb(-0.3, 0.78, 0.6, 0.3, 0.66, 0.6, 0.022, 0.022, 5), c: COL.gold },
    { g: tgeo(sph(0.05, 6), -0.32, 0.79, 0.6), c: COL.red },
    { g: tgeo(sph(0.05, 6), 0.32, 0.65, 0.6), c: COL.red },
  );
  // gold bead arc across the back of the hair + red ribbons from the bun
  for (let i = 0; i < 11; i++) {
    const a = (i / 10 - 0.5) * 2.0;
    headParts.push({ g: tgeo(sph(0.05, 6), Math.sin(a) * 0.58, 0.52 - Math.abs(Math.sin(a)) * 0.34, 0.66 - Math.abs(Math.sin(a)) * 0.18), c: i % 2 ? COL.marigold2 : COL.gold });
  }
  for (const s of [-1, 1]) {
    headParts.push({ g: tgeo(box(0.13, 0.85, 0.04), s * 0.2, 0.18, 0.74, 0.14, 0, s * 0.16), c: COL.red });
    headParts.push({ g: tgeo(cone(0.09, 0.2, 4), s * 0.27, -0.32, 0.8, Math.PI + 0.14, Math.PI / 4, 0, 1, 1, 0.4), c: COL.gold });
  }
  for (const fx of [-0.26, -0.09, 0.09, 0.26]) {
    headParts.push({ g: tgeo(cone(0.055, 0.26, 6), fx, -0.48, -0.66, Math.PI), c: COL.cream });
  }
  for (const fx of [-0.17, 0.17]) headParts.push({ g: tgeo(cone(0.05, 0.2, 6), fx, -0.26, -0.66), c: COL.cream });
  const headGold = [{ g: tgeo(cyl(0.62, 0.7, 0.34, 14), 0, 0.66, 0.02), c: COL.gold }];
  for (const side of [-1, 1]) {
    headParts.push(
      { g: tgeo(sph(0.21, 14), side * 0.3, 0.22, -0.58), c: COL.cream },
      { g: tgeo(sph(0.095, 10), side * 0.3, 0.24, -0.75), c: COL.black },
      { g: tgeo(box(0.42, 0.09, 0.1), side * 0.31, 0.5, -0.6, 0, 0, side * 0.38), c: COL.black },
      { g: tgeo(cone(0.17, 0.62, 8), side * 0.78, 0.12, 0, 0, 0, side * -1.25), c: COL.effigyDark },
    );
    headGold.push({ g: tgeo(new THREE.TorusGeometry(0.16, 0.04, 6, 16), side * 0.94, -0.2, 0.02), c: COL.gold });
    headGold.push({ g: tgeo(sph(0.07, 8), side * 0.94, -0.38, 0.02), c: COL.red });
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.42, 0.52, 0.05),
      new THREE.Vector3(side * 0.78, 0.95, 0.22),
      new THREE.Vector3(side * 0.82, 1.5, 0.42),
      new THREE.Vector3(side * 0.6, 1.92, 0.5),
    ]);
    headParts.push({ g: new THREE.TubeGeometry(hornCurve, 12, 0.13, 8), c: COL.horn });
  }
  // gelungan crown fan behind/above the head: layered flame petals,
  // gold outer, red inner, marigold tips — the silhouette cue from behind
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 2.0, h = 0.95 - Math.abs(i - 3) * 0.13;
    headParts.push({
      g: tgeo(cone(0.17, h, 6), Math.sin(a) * 0.58, 0.78 + Math.cos(a) * 0.34, 0.3,
        -0.22, 0, -a * 0.72, 1, 1, 0.42),
      c: i % 2 ? COL.red : COL.gold,
    });
    headParts.push({
      g: tgeo(cone(0.1, h * 0.62, 5), Math.sin(a) * 0.5, 0.72 + Math.cos(a) * 0.3, 0.42,
        -0.22, 0, -a * 0.72, 1, 1, 0.42),
      c: i % 2 ? COL.gold : COL.purple,
    });
    headParts.push({ g: tgeo(sph(0.055, 6), Math.sin(a) * 0.58 - Math.sin(a * 0.72) * h * 0.42, 0.78 + Math.cos(a) * 0.34 + Math.cos(a * 0.72) * h * 0.42, 0.3), c: COL.marigold2 });
  }
  // crown band jewels (front + back so the spin view sparkles too)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    headParts.push({ g: tgeo(sph(0.065, 6), Math.sin(a) * 0.68, 0.66, Math.cos(a) * 0.68), c: i % 2 ? COL.teal : COL.red });
  }
  // Pascal key-art sunburst halo: a wide arc of colourful flame pennants
  // with gold orbs at the tips, framing the head from behind (the view
  // the player lives in), plus the key art's gold shoulder orbs.
  const haloCols = [COL.teal, COL.marigold, COL.red, COL.marigold2, COL.flame, COL.teal, COL.red, COL.marigold, COL.teal];
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.45; // arc angle from vertical
    const R = 1.62 - Math.abs(i - 4) * 0.07;
    const hx = Math.sin(a) * R, hy = 0.55 + Math.cos(a) * R * 0.82;
    headParts.push({
      g: tgeo(cone(0.21, 0.85, 5), hx, hy, 0.52, -0.16, 0, -a, 1, 1, 0.34),
      c: haloCols[i],
    });
    headGold.push({ g: tgeo(sph(0.095, 8), hx + Math.sin(a) * 0.5, hy + Math.cos(a) * 0.42, 0.46), c: COL.gold });
  }
  for (const s of [-1, 1]) {
    gold.push({ g: tgeo(sph(0.27, 12), s * 0.86, 3.86, 0.34), c: COL.gold }); // shoulder orb
    gold.push({ g: tgeo(new THREE.TorusGeometry(0.27, 0.035, 5, 14), s * 0.86, 3.86, 0.34, 0, s * 0.5, 0), c: COL.red });
  }
  head.add(mergedColored(headParts, { standard: true }), mergedColored(headGold, { standard: true, roughness: 0.4, metalness: 0.4 }));
  g.add(head);

  g.add(mergedColored([...skin, ...dark, ...creamParts, ...blackParts], { standard: true }));
  g.add(mergedColored(gold, { standard: true, roughness: 0.4, metalness: 0.4 }));
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.arms = arms;
  g.userData.head = head;
  return g;
}

// ---------- carrier figure ----------
// Origin at feet, on the bamboo pole line (anchor x = pole x). The body
// stands OUTBOARD of the pole (side = which pole: -1 left, +1 right) so
// the pole rests beside the head, and both arms reach up-inward to grip
// it — hands wrap the bamboo at platform height (~2.08). Legs swing
// while walking (animated by main via userData). A swapped-in GLB carrier
// is centred on the anchor as before; only the primitive is offset.
export function buildCarrier(shirtColor = 0xf3ead8, side = 1) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.x = side * 0.34; // body clear of the pole
  g.add(inner);
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.13, 0.92, 0);
    hip.add(mergedColored([
      { g: limb(0, 0, 0, 0, -0.46, 0.02, 0.1, 0.08, 6), c: COL.skin }, // thigh
      { g: limb(0, -0.46, 0.02, 0, -0.86, -0.01, 0.075, 0.055, 6), c: COL.skin }, // calf
      { g: tgeo(box(0.11, 0.05, 0.27), 0, -0.9, -0.06), c: COL.skin }, // foot
      { g: tgeo(box(0.13, 0.025, 0.3), 0, -0.935, -0.06), c: 0x5a3d24 }, // sandal
    ], { standard: true }));
    inner.add(hip); legs.push(hip);
  }
  // grip points on the pole, in inner (body) space: pole is at x=-side*0.34
  const poleX = -side * 0.34, poleY = 2.06;
  const parts = [
    { g: tgeo(cyl(0.21, 0.26, 0.62, 9), 0, 1.5, 0), c: shirtColor },
    { g: tgeo(sph(0.24, 8), 0, 1.76, 0, 0, 0, 0, 1.15, 0.7, 0.9), c: shirtColor }, // shoulders
    { g: tgeo(cyl(0.27, 0.27, 0.12, 9), 0, 1.24, 0), c: COL.red }, // waist sash
    { g: tgeo(box(0.13, 0.62, 0.05), 0.02, 1.52, 0.24, 0, 0, 0.65), c: COL.red }, // back sash diagonal
    { g: tgeo(sph(0.19, 10), 0, 2.04, 0), c: COL.skin }, // head
    // udeng: wrap band + top fold + back tail flap + side knot
    { g: tgeo(cyl(0.205, 0.22, 0.16, 10), 0, 2.19, 0), c: COL.cream },
    { g: tgeo(sph(0.17, 8), 0, 2.28, 0, 0, 0, 0, 1, 0.62, 1), c: COL.cream },
    { g: tgeo(box(0.2, 0.3, 0.04), 0, 2.06, 0.2, 0.18), c: COL.cream },
    { g: tgeo(cone(0.085, 0.24, 6), side * 0.17, 2.34, 0.04, 0, 0, side * -0.5), c: COL.cream },
    { g: tgeo(new THREE.TorusGeometry(0.21, 0.028, 5, 10), 0, 2.12, 0, Math.PI / 2), c: COL.red },
  ];
  // both arms up to the pole: near hand grips ahead, far hand behind,
  // elbows bent out — the classic shoulder-carry hold, readable from behind
  const grips = [
    { sh: [-side * 0.2, 1.74, -0.05], el: [-side * 0.42, 1.86, -0.3], hand: [poleX, poleY, -0.34] },
    { sh: [side * 0.2, 1.74, 0.05], el: [side * 0.34, 1.98, 0.34], hand: [poleX, poleY, 0.36] },
  ];
  for (const gr of grips) {
    parts.push({ g: limb(gr.sh[0], gr.sh[1], gr.sh[2], gr.el[0], gr.el[1], gr.el[2], 0.075, 0.062, 7), c: shirtColor });
    parts.push({ g: limb(gr.el[0], gr.el[1], gr.el[2], gr.hand[0], gr.hand[1], gr.hand[2], 0.06, 0.05, 7), c: COL.skin });
    // hand wrapping the pole: palm blob + fingers curling over the top
    parts.push({ g: tgeo(sph(0.085, 7), gr.hand[0], gr.hand[1], gr.hand[2], 0, 0, 0, 1.15, 0.9, 1.3), c: COL.skin });
    for (let f = 0; f < 2; f++) {
      const fz = gr.hand[2] + (f - 0.5) * 0.09;
      parts.push({ g: limb(gr.hand[0] + side * 0.07, gr.hand[1] + 0.05, fz, gr.hand[0] - side * 0.08, gr.hand[1] + 0.09, fz, 0.03, 0.026, 5), c: COL.skin });
      parts.push({ g: limb(gr.hand[0] - side * 0.08, gr.hand[1] + 0.09, fz, gr.hand[0] - side * 0.1, gr.hand[1] - 0.03, fz, 0.026, 0.022, 5), c: COL.skin });
    }
  }
  const body = mergedColored(parts, { standard: true });
  const sarong = mesh(cyl(0.24, 0.33, 0.58, 10), MAT.poleng(), 0, 0.94, 0);
  const hem = mergedColored([
    { g: tgeo(new THREE.TorusGeometry(0.325, 0.03, 5, 12), 0, 0.66, 0, Math.PI / 2), c: COL.gold },
    { g: tgeo(box(0.16, 0.34, 0.04), 0.1, 1.02, 0.3, 0.15, 0, 0.2), c: COL.red }, // sarong tail
  ], { standard: true });
  inner.add(body, sarong, hem);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.legs = legs;
  return g;
}

// ---------- bamboo platform (the carry frame) ----------
export function buildPlatform() {
  const g = new THREE.Group();
  const bambooParts = [], darkParts = [];
  for (const side of [-1, 1]) {
    bambooParts.push({ g: tgeo(cyl(0.09, 0.09, 7.6, 10), side * 1.05, 0, 0, Math.PI / 2), c: COL.bamboo });
  }
  for (let i = 0; i < 5; i++) {
    darkParts.push({ g: tgeo(cyl(0.06, 0.06, 3.1, 8), 0, 0.1, -2.6 + i * 1.3, 0, 0, Math.PI / 2), c: COL.bambooDark });
  }
  g.add(mergedColored([...bambooParts, ...darkParts], { standard: true }));
  const deck = mesh(box(3.0, 0.14, 4.6), MAT.woodTex(), 0, 0.24, 0);
  const cloth = mesh(box(3.14, 0.42, 4.74), MAT.polengPascal(3, 1), 0, 0.02, 0);
  g.add(deck, cloth);
  // marigold garlands (instanced)
  const flowers = new THREE.InstancedMesh(sph(0.09, 7),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), 52);
  const dummy = new THREE.Object3D(); const col = new THREE.Color();
  let fi = 0;
  for (const zEdge of [-2.42, 2.42]) {
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      dummy.position.set(-1.5 + t * 3, -0.24 - Math.sin(t * Math.PI) * 0.12, zEdge);
      dummy.updateMatrix();
      flowers.setMatrixAt(fi, dummy.matrix);
      flowers.setColorAt(fi, col.setHex([COL.marigold, COL.marigold2, COL.flame][fi % 3]));
      fi++;
    }
  }
  g.add(flowers);
  // corner torches on the platform
  g.userData.flames = [];
  const sticks = [];
  for (const [cx, cz] of [[-1.45, -2.25], [1.45, -2.25], [-1.45, 2.25], [1.45, 2.25]]) {
    sticks.push({ g: tgeo(cyl(0.035, 0.045, 0.85, 6), cx, 0.65, cz), c: COL.wood });
    const flame = mesh(cone(0.13, 0.42, 8), new THREE.MeshBasicMaterial({ color: 0xffb03a }), cx, 1.28, cz);
    const glow = glowSprite(1.5, 0.7); glow.position.set(cx, 1.3, cz);
    g.add(flame, glow); g.userData.flames.push(flame);
  }
  g.add(mergedColored(sticks));
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- penjor (decorative arched bamboo pole) ----------
// Origin at base. lean: how far the tip arcs over the street toward +x local.
export function buildPenjor(lean = 0) {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 3.4, 0),
    new THREE.Vector3(lean * 0.35, 5.6, 0),
    new THREE.Vector3(lean * 0.85, 6.9, 0),
    new THREE.Vector3(lean * 1.25, 7.3, 0),
  ]);
  const parts = [{ g: new THREE.TubeGeometry(curve, 16, 0.07, 6), c: COL.bamboo }];
  // janur: paired hanging palm-leaf strips (cream + green) along the arc,
  // marigold clusters, and a leaf fan at the tip
  for (let i = 0; i < 8; i++) {
    const t = 0.38 + i * 0.075, p = curve.getPoint(t);
    for (const s of [-1, 1]) {
      parts.push({
        g: tgeo(box(0.08, 0.95 - i * 0.04, 0.02), p.x + s * 0.13, p.y - 0.5, p.z + s * 0.05,
          s * 0.12, s * 0.4, 0.18 * Math.sin(i * 2.4 + s)),
        c: (i + (s > 0 ? 1 : 0)) % 2 ? COL.leaf : 0xe6d69a,
      });
    }
    if (i % 2 === 0) {
      parts.push({ g: tgeo(sph(0.11, 6), p.x + 0.18, p.y - 0.32, p.z), c: COL.marigold });
      parts.push({ g: tgeo(sph(0.09, 6), p.x - 0.16, p.y - 0.42, p.z + 0.08), c: COL.marigold2 });
    }
    // poleng wrap band on the pole
    if (i % 3 === 0) parts.push({ g: tgeo(cyl(0.095, 0.095, 0.16, 8), p.x, p.y, p.z, 0, 0, lean * 0.12), c: i % 2 ? COL.black : COL.cream });
  }
  const tip = curve.getPoint(1);
  for (let i = 0; i < 5; i++) {
    const a = (i / 4 - 0.5) * 1.6;
    parts.push({ g: tgeo(cone(0.07, 0.7, 5), tip.x + Math.sin(a) * 0.3, tip.y + 0.22, tip.z, 0.5, 0, -a, 1, 1, 0.4), c: i % 2 ? 0xe6d69a : COL.leaf });
  }
  parts.push({ g: tgeo(sph(0.13, 6), tip.x, tip.y - 0.18, tip.z), c: COL.marigold });
  g.add(mergedColored(parts));
  g.add(mesh(box(0.55, 0.7, 0.55), MAT.carvedStone(0.6, 0.6), 0, 0.35, 0));
  const roof = mesh(cone(0.55, 0.45, 4), MAT.thatch(), 0, 0.95, 0);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  return g;
}

// ---------- candi bentar split gate ----------
// Two mirrored stepped towers leaving a centre gap of halfGap*2.
export function buildGate(halfGap = 2.05) {
  const g = new THREE.Group();
  const brickGeos = [], stoneParts = [], flowerParts = [];
  for (const side of [-1, 1]) {
    let w = 2.6, y = 0;
    const tiers = [2.4, 2.0, 1.7, 1.35, 1.0, 0.68, 0.4];
    for (let i = 0; i < tiers.length; i++) {
      const h = tiers[i];
      brickGeos.push(tgeo(box(w, h, 1.7 - i * 0.14), side * (halfGap + (w / 2) * 0.92), y + h / 2, 0));
      stoneParts.push({ g: tgeo(box(w + 0.16, 0.14, 1.86 - i * 0.14), side * (halfGap + (w / 2) * 0.92), y + h, 0), c: COL.stoneDark });
      y += h; w *= 0.8;
    }
    // guardian statue at the foot of each tower
    const gx = side * (halfGap + 0.4), gz = -1.7;
    stoneParts.push(
      { g: tgeo(box(0.7, 0.5, 0.7), gx, 0.25, gz), c: COL.stoneDark },
      { g: tgeo(sph(0.34, 10), gx, 0.85, gz, 0, 0, 0, 1, 1.15, 1), c: COL.stoneDark },
      { g: tgeo(sph(0.26, 10), gx, 1.42, gz), c: COL.stoneDark },
      { g: tgeo(cone(0.2, 0.42, 7), gx, 1.82, gz), c: COL.stoneDark }, // crown
    );
    // flame finials + gold discs up the inner edge of each tower
    for (let i = 0; i < 5; i++) {
      const fy = 1.6 + i * 1.55, fx = side * (halfGap + 0.12 + i * 0.1);
      flowerParts.push({ g: tgeo(cone(0.13, 0.5, 5), fx, fy, -0.55, -0.15, 0, side * -0.2, 1, 1, 0.5), c: i % 2 ? COL.gold : COL.red });
      flowerParts.push({ g: tgeo(cyl(0.14, 0.14, 0.06, 8), side * (halfGap + 0.55), fy - 0.7, -0.92, Math.PI / 2), c: COL.gold });
    }
  }
  // marigold swag sagging between the towers under the sign board
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    flowerParts.push({ g: tgeo(sph(0.1, 6), -2.1 + t * 4.2, 5.95 - Math.sin(t * Math.PI) * 0.5, -0.35), c: i % 2 ? COL.marigold2 : COL.marigold });
  }
  g.add(mergedMat(brickGeos, MAT.carvedStone(1, 1))); // Pascal carved-stone gate towers
  g.add(mergedColored(stoneParts));
  for (const side of [-1, 1]) {
    g.add(mesh(box(0.8, 0.16, 0.8), MAT.polengPascal(1, 0.5), side * (halfGap + 0.4), 0.62, -1.7));
  }
  // lintel sign board + marigold row (visual centre marker)
  g.add(mesh(box(2.4, 0.5, 0.12), MAT.woodTex(), 0, 6.4, 0));
  for (let i = 0; i < 9; i++) {
    flowerParts.push({ g: tgeo(sph(0.1, 7), -1 + i * 0.25, 6.05, -0.1), c: i % 2 ? COL.marigold2 : COL.marigold });
  }
  g.add(mergedColored(flowerParts, { basic: true }));
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------- overhead cables + awning (duck obstacle) ----------
export function buildCableSpan(halfWidth = 4.4) {
  const g = new THREE.Group();
  const woodParts = [], cableGeos = [], flowerParts = [];
  for (const side of [-1, 1]) {
    woodParts.push(
      { g: tgeo(cyl(0.09, 0.11, 6.4, 8), side * (halfWidth + 0.5), 3.2, 0), c: COL.wood },
      { g: tgeo(box(1.3, 0.09, 0.09), side * (halfWidth + 0.5), 6.0, 0), c: COL.wood },
    );
  }
  for (let i = 0; i < 4; i++) {
    const y = 5.55 + i * 0.28, sag = 0.55 + i * 0.1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-halfWidth - 0.5, y, (i - 1.5) * 0.22),
      new THREE.Vector3(0, y - sag, (i - 1.5) * 0.3),
      new THREE.Vector3(halfWidth + 0.5, y, (i - 1.5) * 0.22),
    ]);
    cableGeos.push(new THREE.TubeGeometry(curve, 16, 0.028, 5));
  }
  g.add(mergedColored(woodParts));
  g.add(mergedMat(cableGeos, new THREE.MeshBasicMaterial({ color: 0x14121c })));
  const banner = mesh(box(3.4, 0.85, 0.05),
    new THREE.MeshStandardMaterial({ color: COL.purple, roughness: 0.9, side: THREE.DoubleSide }), 0, 4.72, 0.55);
  g.add(banner);
  for (let i = 0; i < 7; i++) {
    flowerParts.push({ g: tgeo(sph(0.09, 7), -1.5 + i * 0.5, 4.24, 0.55), c: COL.marigold2 });
  }
  g.add(mergedColored(flowerParts, { basic: true }));
  return g;
}

// ---------- torch ----------
export function buildTorch() {
  const g = new THREE.Group();
  g.add(mergedColored([
    { g: tgeo(cyl(0.05, 0.07, 2.3, 7), 0, 1.15, 0), c: COL.wood },
    { g: tgeo(cyl(0.16, 0.09, 0.34, 8), 0, 2.42, 0), c: COL.stoneDark },
  ]));
  const flame = mesh(cone(0.2, 0.62, 8), new THREE.MeshBasicMaterial({ color: 0xffa63a }), 0, 2.9, 0);
  const core = mesh(cone(0.1, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0xffe6a3 }), 0, 2.84, 0);
  const glow = glowSprite(2.2, 0.75); glow.position.y = 2.92;
  g.add(flame, core, glow);
  g.userData.flame = flame; g.userData.core = core;
  return g;
}

// ---------- gamelan drum (kendang) on a stand ----------
export function buildDrum() {
  const g = new THREE.Group();
  const redParts = [
    { g: tgeo(cyl(0.34, 0.34, 0.95, 14), 0, 0.62, 0, 0, 0, Math.PI / 2), c: COL.red },
    { g: tgeo(cyl(0.26, 0.34, 0.3, 14), -0.6, 0.62, 0, 0, 0, Math.PI / 2), c: COL.red },
  ];
  const creamParts = [], woodParts = [];
  for (const sx of [-0.48, 0.48]) {
    creamParts.push({ g: tgeo(cyl(0.35, 0.35, 0.05, 14), sx, 0.62, 0, 0, 0, Math.PI / 2), c: COL.cream });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    creamParts.push({ g: tgeo(cyl(0.02, 0.02, 0.95, 5), 0, 0.62 + Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0, 0, Math.PI / 2), c: COL.cream });
  }
  for (const sx of [-0.35, 0.35]) {
    woodParts.push(
      { g: tgeo(box(0.08, 0.55, 0.08), sx, 0.2, -0.22, 0.4), c: COL.wood },
      { g: tgeo(box(0.08, 0.55, 0.08), sx, 0.2, 0.22, -0.4), c: COL.wood },
    );
  }
  g.add(mergedColored([...redParts, ...creamParts, ...woodParts]));
  return g;
}

// ---------- buildings ----------
export function buildCompoundWall(len = 12) {
  const g = new THREE.Group();
  const wall = mesh(box(0.5, 2.6, len), MAT.brick(), 0, 1.3, 0);
  wall.receiveShadow = true;
  g.add(wall);
  g.add(mergedMat([
    tgeo(box(0.85, 0.28, len + 0.2), 0, 2.75, 0),
    tgeo(cone(0.85, 0.7, 4), -0.9, 4.55, len * 0.28, 0, Math.PI / 4),
  ], MAT.thatch()));
  g.add(mergedColored([
    { g: tgeo(box(0.8, 1.6, 0.8), -0.9, 3.4, len * 0.28), c: COL.stoneDark },
  ]));
  return g;
}

export function buildBale() { // open pavilion
  const g = new THREE.Group();
  const parts = [{ g: tgeo(box(4.6, 0.5, 4.6), 0, 0.25, 0), c: COL.stoneDark }];
  for (const [px, pz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) {
    parts.push({ g: tgeo(cyl(0.13, 0.15, 2.6, 8), px, 1.8, pz), c: COL.wood });
  }
  g.add(mergedColored(parts));
  g.add(mergedMat([
    tgeo(cone(3.9, 1.7, 4), 0, 3.95, 0, 0, Math.PI / 4),
    tgeo(cone(2.3, 1.3, 4), 0, 5.15, 0, 0, Math.PI / 4),
  ], MAT.thatch()));
  const lamp = mesh(sph(0.22, 10), new THREE.MeshBasicMaterial({ color: 0xffc46b }), 0, 2.7, 0);
  const glow = glowSprite(3.2, 0.55); glow.position.y = 2.7;
  g.add(lamp, glow);
  return g;
}

export function buildMeru(tiers = 5) { // tiered temple tower
  const g = new THREE.Group();
  g.add(mesh(box(3.4, 1.2, 3.4), MAT.carvedStone(1.4, 0.7), 0, 0.6, 0));
  const roofGeos = [];
  let w = 3.6, y = 1.2;
  for (let i = 0; i < tiers; i++) {
    roofGeos.push(tgeo(cone(w * 0.78, 1.05, 4), 0, y + 0.52, 0, 0, Math.PI / 4));
    y += 0.92; w *= 0.8;
  }
  g.add(mergedMat(roofGeos, MAT.thatch()));
  g.add(mergedColored([{ g: tgeo(cone(0.16, 0.7, 6), 0, y + 0.5, 0), c: COL.gold }]));
  return g;
}

export function buildBanjarHall() { // community hall with wide roof + sign
  const g = new THREE.Group();
  const parts = [{ g: tgeo(box(9, 0.6, 6), 0, 0.3, 0), c: COL.stoneDark }];
  for (let i = 0; i < 5; i++) {
    parts.push({ g: tgeo(cyl(0.14, 0.16, 3.4, 8), -4 + i * 2, 2.3, -2.6), c: COL.wood });
  }
  g.add(mergedColored(parts));
  g.add(mesh(box(9, 3.2, 0.4), MAT.brick(), 0, 2.2, 2.8));
  const roof = mesh(cone(7.6, 2.6, 4), MAT.thatch(), 0, 5.3, 0);
  roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.72);
  g.add(roof);
  g.add(mesh(box(4.6, 0.7, 0.14), MAT.woodTex(), 0, 3.9, -2.85));
  const lampParts = [];
  for (let i = 0; i < 8; i++) {
    lampParts.push({ g: tgeo(sph(0.11, 7), -3.5 + i, 3.35, -2.9), c: 0xffc46b });
  }
  g.add(mergedColored(lampParts, { basic: true }));
  return g;
}

export function buildHouse() {
  const g = new THREE.Group();
  g.add(mergedColored([
    { g: tgeo(box(5.4, 3.0, 5), 0, 1.5, 0), c: 0xd8c3a5 },
    { g: tgeo(cone(4.6, 2.0, 4), 0, 4.0, 0, 0, Math.PI / 4, 0, 1.05, 1, 0.95), c: 0x9a4438 },
    { g: tgeo(box(1.1, 2.1, 0.1), 0, 1.05, -2.54), c: COL.wood },
    { g: tgeo(box(1.05, 0.1, 0.1), -1.6, 2.32, -2.54), c: COL.wood },
    { g: tgeo(box(1.05, 0.1, 0.1), 1.6, 2.32, -2.54), c: COL.wood },
  ]));
  g.add(mergedColored([
    { g: tgeo(box(0.95, 1.15, 0.08), -1.6, 1.7, -2.54), c: 0xffc46b },
    { g: tgeo(box(0.95, 1.15, 0.08), 1.6, 1.7, -2.54), c: 0xffc46b },
  ], { basic: true }));
  return g;
}

// ---------- warung stall (street dressing, faces -z toward road) ----------
export function buildStall(canopyColor = 0xb8312a) {
  const g = new THREE.Group();
  const parts = [
    { g: tgeo(box(2.6, 0.12, 1.1), 0, 0.95, 0), c: COL.wood },          // counter top
    { g: tgeo(box(2.4, 0.8, 0.9), 0, 0.45, 0.05), c: 0x6b4a2e },        // counter body
    { g: tgeo(cyl(0.05, 0.05, 2.5, 6), -1.25, 1.25, -0.5), c: COL.bambooDark },
    { g: tgeo(cyl(0.05, 0.05, 2.5, 6), 1.25, 1.25, -0.5), c: COL.bambooDark },
    { g: tgeo(cyl(0.05, 0.05, 2.9, 6), -1.25, 1.45, 0.55), c: COL.bambooDark },
    { g: tgeo(cyl(0.05, 0.05, 2.9, 6), 1.25, 1.45, 0.55), c: COL.bambooDark },
    { g: tgeo(box(3.0, 0.08, 1.7), 0, 2.72, 0, 0.18), c: canopyColor }, // tarp canopy
    { g: tgeo(box(3.0, 0.34, 0.05), 0, 2.42, -0.78, 0.18), c: canopyColor }, // valance
    { g: tgeo(box(0.55, 0.4, 0.55), -1.55, 0.2, -0.2), c: COL.wood },   // crates
    { g: tgeo(box(0.45, 0.34, 0.45), -1.5, 0.57, -0.15, 0, 0.4), c: COL.bamboo },
    { g: tgeo(cyl(0.16, 0.2, 0.5, 8), 1.55, 0.25, -0.1), c: 0x3e7cb1 }, // water jug
    { g: tgeo(cyl(0.13, 0.16, 0.42, 8), 1.85, 0.21, 0.25), c: COL.red },
  ];
  // goods on the counter: jars, fruit piles, snack stacks
  const goods = [COL.marigold, COL.marigold2, 0x4c9a52, COL.red, 0xe8a2c0, COL.teal];
  for (let i = 0; i < 6; i++) {
    const gx = -1.05 + i * 0.42;
    if (i % 2) parts.push({ g: tgeo(cyl(0.13, 0.15, 0.34, 8), gx, 1.18, -0.15), c: goods[i] });
    else parts.push({ g: tgeo(sph(0.19, 8), gx, 1.12, -0.1, 0, 0, 0, 1, 0.75, 1), c: goods[i] });
  }
  g.add(mergedColored(parts));
  // poleng cloth draped on the counter front (Pascal woven texture)
  g.add(mesh(box(2.2, 0.5, 0.04), MAT.polengPascal(2.5, 0.6), 0, 0.62, -0.42));
  const lamp = mesh(sph(0.13, 8), new THREE.MeshBasicMaterial({ color: 0xffc46b }), 0, 2.25, -0.45);
  const glow = glowSprite(2.4, 0.6); glow.position.set(0, 2.25, -0.45);
  g.add(lamp, glow);
  return g;
}

// ---------- crossing scooter + rider (dynamic incident prop) ----------
// Built facing +x; main.js flips it for the crossing direction.
export function buildScooter(color = 0x3e7cb1) {
  const g = new THREE.Group();
  g.add(mergedColored([
    { g: tgeo(cyl(0.30, 0.30, 0.12, 12), 0.62, 0.30, 0, Math.PI / 2), c: 0x1c1a22 }, // front wheel
    { g: tgeo(cyl(0.30, 0.30, 0.12, 12), -0.62, 0.30, 0, Math.PI / 2), c: 0x1c1a22 }, // rear wheel
    { g: tgeo(cyl(0.13, 0.13, 0.14, 10), 0.62, 0.30, 0, Math.PI / 2), c: 0xd8d3c8 },
    { g: tgeo(cyl(0.13, 0.13, 0.14, 10), -0.62, 0.30, 0, Math.PI / 2), c: 0xd8d3c8 },
    { g: tgeo(box(1.15, 0.16, 0.34), -0.05, 0.52, 0), c: color },                    // floorboard/body
    { g: tgeo(box(0.34, 0.72, 0.42), 0.55, 0.78, 0, 0, 0, -0.22), c: color },         // leg shield
    { g: tgeo(box(0.78, 0.16, 0.40), -0.38, 0.92, 0), c: 0x2a2438 },                  // seat
    { g: tgeo(cyl(0.035, 0.035, 0.62, 6), 0.66, 1.18, 0, 0, 0, 0.35), c: 0x8a8a92 },  // stem
    { g: tgeo(cyl(0.03, 0.03, 0.58, 6), 0.56, 1.42, 0, Math.PI / 2), c: 0x2a2438 },   // handlebar
    { g: tgeo(box(0.42, 0.34, 0.46), -0.86, 1.02, 0), c: COL.marigold },              // delivery box
    // rider: torso, head + helmet, arms to bars, legs
    { g: tgeo(cyl(0.17, 0.21, 0.62, 8), -0.30, 1.32, 0, 0, 0, 0.18), c: 0xe4572e },
    { g: tgeo(sph(0.165, 10), -0.18, 1.78, 0), c: COL.skin },
    { g: tgeo(sph(0.19, 10), -0.20, 1.86, 0, 0, 0, 0, 1, 0.72, 1), c: 0xf7c948 },     // helmet
    { g: limb(-0.24, 1.52, 0.16, 0.52, 1.40, 0.24, 0.055, 0.045), c: COL.skin },
    { g: limb(-0.24, 1.52, -0.16, 0.52, 1.40, -0.24, 0.055, 0.045), c: COL.skin },
    { g: limb(-0.36, 1.05, 0.15, 0.05, 0.62, 0.20, 0.075, 0.06), c: 0x2e3a5c },
    { g: limb(-0.36, 1.05, -0.15, 0.05, 0.62, -0.20, 0.075, 0.06), c: 0x2e3a5c },
  ]));
  const lamp = mesh(sph(0.09, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), 0.76, 1.22, 0);
  const glow = glowSprite(1.7, 0.75); glow.position.set(0.85, 1.22, 0);
  g.add(lamp, glow);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- photo-moment arch: marigold garland + phone flashes ----------
// Pass centred and steady under it for the snapshot bonus.
export function buildPhotoArch(halfWidth = 4.4) {
  const g = new THREE.Group();
  const parts = [];
  for (const side of [-1, 1]) {
    parts.push({ g: tgeo(cyl(0.07, 0.09, 5.6, 7), side * (halfWidth - 0.15), 2.8, 0), c: COL.bambooDark });
    parts.push({ g: tgeo(box(0.5, 0.34, 0.12), side * (halfWidth - 0.15), 3.15, 0.1), c: 0x1c1a22 }); // phone
  }
  // garland swag across the street: marigold + cream beads on a sag curve
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, x = (t - 0.5) * 2 * (halfWidth - 0.15);
    const y = 5.55 - Math.sin(t * Math.PI) * 0.85;
    parts.push({ g: tgeo(sph(0.13, 7), x, y, 0), c: i % 3 === 0 ? COL.cream : (i % 3 === 1 ? COL.marigold : COL.marigold2) });
  }
  g.add(mergedColored(parts));
  // golden ring on the road marking the sweet spot
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.95, 36),
    new THREE.MeshBasicMaterial({ color: 0xf7c948, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  g.add(ring);
  for (const side of [-1, 1]) {
    const glow = glowSprite(1.5, 0.55);
    glow.position.set(side * (halfWidth - 0.15), 3.15, 0.25);
    g.add(glow);
  }
  return g;
}
