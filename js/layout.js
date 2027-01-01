// Level layout schema for OGOH-OGOH: The Carry.
//
// A layout is JSON with this shape (see level-layout.json in the project root):
// {
//   "version": 1,
//   "name": "Banjar Dusk Parade",
//   "street": { "halfWidth": 4.4, "length": 640 },
//   "events": [
//     { "type": "bump",   "at": 40,  "strength": 0.240 },
//     { "type": "gate",   "at": 70 },                                  // candi bentar, stay centred
//     { "type": "crowd",  "at": 95,  "side": -1, "depth": 2.1 },       // cluster narrowing the lane
//     { "type": "cable",  "at": 120 },                                 // overhead cables, duck (hold S)
//     { "type": "penjor", "at": 150, "side": 1 },                      // leaning penjor, keep to other side
//     { "type": "spin",   "at": 175 },                                 // intersection, 360 spin prompt
//     { "type": "wind",   "at": 205, "dir": 1, "strength": 0.7 },     // telegraphed gust
//     { "type": "finale", "at": 605 }                                  // crossroads triple spin, then win
//     chant = tap SPIN on the beat, scooter = cross traffic (stay on its start side),
//     photo = pass centred + steady for a photo moment
//   ]
// }
// "at" is metres from the start line along the street. side: -1 left, +1 right.
// If level-layout.json exists next to index.html it is used; otherwise the
// embedded default below (identical content) is used, so the game also runs
// from file:// where fetch of a local JSON may be blocked.

export const DEFAULT_LAYOUT = {
  version: 1,
  name: 'Banjar Dusk Parade',
  street: { halfWidth: 4.4, length: 640 },
  events: [
    { type: "chant", at: 20 },
    { type: "bump", at: 42, strength: 0.24 },
    { type: "photo", at: 58 },
    { type: "gate", at: 72 },
    { type: "scooter", at: 88, side: -1 },
    { type: "crowd", at: 98, side: -1, depth: 2.1 },
    { type: "cable", at: 124 },
    { type: "chant", at: 140 },
    { type: "penjor", at: 150, side: 1 },
    { type: "photo", at: 164 },
    { type: "spin", at: 178 },
    { type: "wind", at: 206, dir: 1, strength: 0.7 },
    { type: "scooter", at: 216, side: 1 },
    { type: "crowd", at: 226, side: 1, depth: 2 },
    { type: "gate", at: 248 },
    { type: "chant", at: 262 },
    { type: "bump", at: 270, strength: 0.3 },
    { type: "cable", at: 292 },
    { type: "penjor", at: 316, side: -1 },
    { type: "scooter", at: 330, side: -1 },
    { type: "spin", at: 342 },
    { type: "bump", at: 368, strength: 0.27 },
    { type: "bump", at: 382, strength: 0.27 },
    { type: "photo", at: 396 },
    { type: "gate", at: 406 },
    { type: "crowd", at: 430, side: -1, depth: 2.3 },
    { type: "crowd", at: 430, side: 1, depth: 2.3 },
    { type: "chant", at: 444 },
    { type: "cable", at: 456 },
    { type: "penjor", at: 478, side: 1 },
    { type: "scooter", at: 492, side: 1 },
    { type: "spin", at: 504 },
    { type: "wind", at: 530, dir: -1, strength: 0.9 },
    { type: "chant", at: 544 },
    { type: "gate", at: 554 },
    { type: "bump", at: 576, strength: 0.24 },
    { type: "photo", at: 590 },
    { type: "finale", at: 606 },
  ],
};

export async function loadLayout() {
  try {
    const res = await fetch('level-layout.json', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (json && Array.isArray(json.events) && json.street) {
        return { layout: json, source: 'level-layout.json' };
      }
    }
  } catch (_) { /* file:// or missing file: fall through to embedded default */ }
  return { layout: structuredClone(DEFAULT_LAYOUT), source: 'embedded default' };
}
