# Tripo GLB prop slots — OGOH-OGOH: The Carry

Every hero prop ships as a primitive build and is registered as a named
**slot**. To replace a prop with a Tripo-generated GLB:

1. Generate the model in Tripo (image-to-3D or text-to-3D) using the brief
   below, export **GLB**, and save it under `assets/props/`
   (e.g. `assets/props/effigy.glb`).
2. Point the slot at the file in `props-manifest.json`:
   ```json
   { "effigy": "assets/props/effigy.glb", "penjor": null, "...": null }
   ```
3. Reload. The loader (`applyPropManifest` in `js/props.js`) loads each
   registered GLB once, clones it into every anchor of that slot, scales it
   so its bounding-box height matches the slot's target height, grounds it
   on the anchor origin, and hides the primitive build. If a GLB fails to
   load, the primitive stays and the console summary says why.
   Check the summary any time via `window.__OGOH__.state.props`.

Conventions for all slots: **Y-up, origin at the base/feet, facing −Z**
(direction of travel) unless noted. Keep each GLB under ~2 MB and
~30k triangles; the game targets phones. Stylised, respectful treatment of
Balinese parade culture — festive and characterful, never mocking.

| Slot | Target height | Instances | Primitive today | Tripo brief |
|---|---|---|---|---|
| `effigy` | 6.6 m | 1 (on the platform) | Layered poleng skirt, round belly, raised clawed arms, horned head, big eyes, fangs, gold headdress, decorated back | "Giant Balinese ogoh-ogoh parade effigy, stylised game character, red skin, curved horns, gold headdress with flame crest, large expressive eyes, friendly fangs, layered black-and-white checkered poleng skirt with gold trim, arms raised, standing pose facing forward, hand-painted low-poly game style" |
| `penjor` | 7.3 m | ~20 (street dressing + 3 leaning obstacles) | Arched bamboo pole with palm-leaf strips, fruit, base shrine | "Balinese penjor, tall arched bamboo pole curving at the top, hanging palm-leaf ornaments and fruit, small brick shrine at the base, stylised low-poly game prop" |
| `gateOrnament` | 1.1 m | 4 (atop each split gate) | Gold/red flame crest | "Balinese temple gate crest ornament, gold flame motif with red accents, carved stone and gold leaf, stylised low-poly game prop" |
| `gamelanDrum` | 1.05 m | 8 (intersection corners) | Red kendang drum on a wooden stand | "Balinese kendang gamelan drum, red lacquered barrel body, cream drum skins, rope lacing, wooden X stand, stylised low-poly game prop" |
| `torch` | 3.2 m | ~38 (street edge) | Wooden torch pole with flame cone + glow sprite | "Bamboo parade torch on a wooden pole, stone cup, stylised flame, warm festival prop, low-poly game style" (flame animation is lost on swap; the pooled point lights still flicker) |
| `carrier` | 2.4 m | 8 (under the platform) | Carrier in udeng head cloth, shirt, poleng sarong, arms raised to the pole, animated stepping legs | "Balinese parade carrier man, white udeng head cloth, cream shirt, black-and-white checkered poleng sarong, arms raised overhead as if shouldering a bamboo pole, walking pose, stylised low-poly game character" (leg-step animation is lost on swap; the whole figure still bobs with the team) |

## Notes

- The effigy slot anchor is the **sway pivot** (platform deck). A swapped
  effigy sways, spins and ducks with the platform exactly like the
  primitive. Arm-wave and head-turn animation only exist on the primitive.
- Slot anchors for `penjor` obstacles are rotated so the arc leans over the
  street; a GLB penjor should arc toward **+X** in local space.
- Textures: Tripo GLBs usually embed PBR textures — fine as-is. The loader
  enables `castShadow` on swapped meshes.
- `props-manifest.json` ships with all slots `null` (all primitives), so
  the prototype is fully playable before any Tripo generation.
