# Pascal Assets — OGOH-OGOH: The Carry

Generated 2027-01-01 via Pascal Editor / Pascal Studio (Max plan).
**Paused mid-run per user instruction: no further Pascal credit spend after 14:55 WITA.**

## Pascal project

- URL: https://editor.pascal.app/editor/project_4u2AXxusdsQX1UU4
- Project id: `project_4u2AXxusdsQX1UU4`
- Name: "OGOH-OGOH: The Carry — banners crowd halo upgrade v2"
- Checkpoint version 5, 30 nodes (was 27), `verify_scene` valid: true
- Scene improvements added this run (3 new authored objects):
  1. **Umbul-umbul festival banners** — 8 tapered banner poles (red/gold/teal/purple)
     with poleng black-white checkered base wraps along both street edges.
  2. **Crowd onlookers and offering bearers** — ~36 stylized figures lining the street:
     udeng headcloth, kebaya, sarongs, gold sashes, banten offering stacks on heads.
  3. **Effigy halo and poleng platform skirt** — flame-petal halo fan (red/gold/orange/teal)
     behind the effigy crown, gold shoulder ornaments, poleng checkered skirt around the
     bamboo carrying platform.
- Note: first halo placement landed at street centre (add_object normalizes geometry
  bounds); it was deleted and re-added at the effigy, banners shifted back 5 m. Verified
  visually in the view renders below.

## Credits spent

Studio generations (quote flow used; each quoted then submitted with quoteToken).
API-key Studio media must use a project frame as source, so every generation used a
`view_scene` frame of this set as its reference source.

| # | Asset | Model | Aspect | Credits | Render id | Status |
|---|-------|-------|--------|---------|-----------|--------|
| 1 | keyart-wide | nano-banana-3 | 16:9 | 6 | render_t0Ctzvl8SdpJAXsZ | completed, inspected OK |
| 2 | keyart-portrait | nano-banana-3 | 9:16 | 6 | render_FERWbA6aFvTqAwcp | completed, inspected OK |
| 3 | texture-poleng (v1, saved as alt) | patina-material | 1:1 | 6 | render_Bw2Zqc15JPjVAhiU | completed, inspected |
| 4 | texture-carved-stone (v1) | patina-material | 1:1 | 6 | render_7TcECHe7xMKN27rt | completed, inspected OK |
| 5 | banner-panel | nano-banana-3 | 3:4 | 6 | render_MEnoRHM3PNKR7pu2 | completed, inspected OK |
| 6 | texture-poleng (v2, main) | patina-material | 1:1 | 6 | render_TKU9ElhXVV6LInHV | completed, inspected OK |
| 7 | texture-carved-stone v2 | patina-material | 1:1 | 6 | render_P9fr29DzCDM3HBaK | **still pending at pause** (charged at submit; not downloaded) |

**Total Studio credits spent: 42** (7 generations × 6). Nothing bought beyond the plan.
Refused/off-topic attempts charged 0 (see Limitations). `view_scene` renders were also
taken under the user's use-Pascal-freely approval; Pascal does not report a per-view
credit figure in the tool result.

## Files (all < 1.5 MB, JPEG)

| File | Dimensions | Size | Suggested in-game use |
|------|-----------|------|-----------------------|
| `keyart-wide.jpg` | 1920×1080 | 470 KB | Hero key art / store banner / loading backdrop (effigy + carriers from behind-side, dusk street) |
| `keyart-portrait.jpg` | 1080×1920 | 414 KB | Phone title screen backdrop (dark sky at top for title text) |
| `banner-panel.jpg` | 1200×1600 | 351 KB | Menu / level-select side panel, poster art (banner-forward street) |
| `texture-poleng.jpg` | 1024×1024 | 456 KB | Poleng cloth texture: platform skirt, sarongs, shrine wraps, UI borders (repeat with mirroring for best seams) |
| `texture-poleng-alt.jpg` | 1024×1024 | 478 KB | Alt poleng (plaid-leaning, stronger gold lines) |
| `texture-carved-stone.jpg` | 1024×1024 | 461 KB | Candi bentar / compound wall texture (red brick + carved volcanic stone; seams visible on large repeats — use at modest repeat or as accent panels) |
| `view-effigy-close.jpg` | 1600×1000 | 190 KB | Pascal set render, dusk-graded: effigy + halo + carriers |
| `view-street.jpg` | 1600×1000 | 177 KB | Pascal set render, dusk-graded: gate, penjor, banners, crowd |
| `view-crossroads.jpg` | 1600×1000 | 91 KB | Pascal set render, dusk-graded: crossroads shrine + offerings |

Original Studio PNGs were 2720×1530 / 1530×2720 / 1752×2336 / 1024×1024; shipped files
are resized/compressed copies. View renders are 1920×1200 WebP captures, warm dusk grade
+ vignette via ffmpeg, shipped at 1600×1000.

## Prompts (summary)

- Key art wide/portrait: "Render this exact village street scene as a rich detailed dusk
  image, keeping the same composition: giant Balinese ogoh-ogoh effigy with golden crown
  and colorful flame-petal halo, arms raised, carried on a bamboo platform by carriers in
  white udeng headcloth, red-brick candi bentar split gates, curved penjor poles,
  umbul-umbul banners… deep blue twilight, torches, string lights, crowd… no text, no
  watermark, no burning effigy." (portrait: tall vertical, darker sky above)
- Poleng v2: "Perfectly seamless tileable fabric… only alternating pure black and pure
  white woven squares in a strict checkerboard grid, thin gold thread line… no grey, no
  plaid…" (result still shows woven grey mid-tones, inherent to the weave look; grid is
  clean and edges match well)
- Carved stone v1: "Seamless tileable material… carved Balinese temple wall, weathered
  red brick courses and dark volcanic stone blocks with floral/flame relief carvings,
  moss in joints…" (gorgeous, but large carvings are cut at edges — not perfectly seamless)
- Banner panel: street at dusk with umbul-umbul banners as foreground subject, effigy
  behind, 3:4.

## Limitations / defects found

- Pascal Studio via API key refuses text-only prompts (`project_frame_required`): every
  generation must reference a project frame. Key art is therefore a render-transform of
  the actual set — which also keeps it on-model.
- Studio off-topic filter refused several phrasings at 0 credits ("video game key art",
  "mobile game title screen", flat banner-panel/UI wording, and a front-facing effigy
  prompt with fangs/bulging eyes). Scene-first rewordings passed. Consequence: no
  front-facing hero shot; wide key art shows the effigy from behind-side (portrait shows
  its face in three-quarter view).
- Textures are "seamless-ish", not perfect: poleng v2 tiles well; carved stone v1 has
  edge-cut carvings. A stricter stone v2 was submitted (6 credits) but was still pending
  when the user paused spend; it may complete in the project's Studio gallery
  (render_P9fr29DzCDM3HBaK) and can be downloaded later without new spend.
- Effigy in the 3D set itself is still the original plain brown figure (face not modeled);
  the halo/ornaments and Studio key art carry the "fierce colorful" read.
- Game JS/CSS/HTML were not touched.
