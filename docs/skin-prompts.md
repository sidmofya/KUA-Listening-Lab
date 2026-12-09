# Room skin prompts: the five regions of KwaZuri

Each collection can be heard in one of these rooms (Studio → collection → **Room**). A room skin is the
same listening room as `public/assets/scene-wide.jpg`, with the same camera and the same furniture in the
same places, restyled after one region of KwaZuri. The records, VU needles, power LED and the drum's
ripples are drawn live on top of the image, so **the furniture must not move**.

## How to make one

1. Attach today's render, `public/assets/scene-wide.jpg`, as the reference image (an image-edit or
   "image prompt" input, not just a style reference).
2. Paste the shared opening below, then the region's block.
3. 16:9, at least 3200 px wide (upscale if needed). Empty platters, needle-free blank VU meters.
4. Save as `public/assets/skins/<id>.jpg` (JPEG, quality ~82), replacing the draft.
5. Open `/?calibrate&skin=<id>`. If the platters, meter pivots, LED or drum have shifted, drag the copper
   handles onto them and paste the moved entries into that skin's `"overlays"` in `public/skins.json`.

`scripts/draft_skins.py` makes quick drafts of all five from the same text with OpenAI (see the README).

## Shared opening (use for every region)

```
Use the attached image as the exact composition reference. Keep the camera, lens, framing, horizon and
every object's position, size and outline identical: the wall disc, both speakers, the stacked amplifier
with its two blank cream VU meter windows, both concrete plinths with their black turntables, the records
in the left plinth and the books in the right plinth. Change only materials, colours, textures and light
as described below.

Photorealistic architectural interior render, 16:9, perfectly symmetrical, front-on, zero tilt,
everything in sharp focus. Bare matte-black platters with NO records. Meter faces completely blank cream,
no needles, no markings. Calm gallery stillness, subtle film grain, no lens flare.

EXCLUDE: people, plants indoors, cables, any text, logos or lettering anywhere, needles in the meters,
records on the turntables, tilted verticals, wide-angle distortion, any change to furniture positions.
```

## harmonic-plains: Harmonic Plains

Open grasslands with gently rolling hills; soft wind melodies and whistling grasses.

```
WALL: Warm wheat-straw lime plaster with fine fibres and faint horizontal striations like wind across
tall grass. Soft golden late-afternoon light washes up from the floor behind each speaker; the room feels
open and airy.
DISC: The wall disc becomes a matte sage-green and muted gold woven-grass surface, tightly hand-woven in
concentric rings, with a faint warm halo.
FLOOR: Pale bleached oak boards, a shade darker than the wall.
SPEAKERS: Same walnut cabinets; the grille fabric is a sage-green woven grass-cloth.
ACCENT: Brushed brass replaces copper on the amplifier trim.
PALETTE: wheat, sage, pale gold, cream, brass.
```

## rhythmic-ridge: Rhythmic Ridge

Volcanic mountains and hot springs; deep percussion, bass, syncopation.

```
WALL: Porous dark volcanic basalt with fine vesicles and subtle rough strata. Low ember-orange uplights
glow up behind each speaker; a faint warm haze hangs near the floor like hot-spring steam.
DISC: The wall disc becomes polished black obsidian with a thin glowing molten-orange rim and a soft
ember halo.
FLOOR: Polished black basalt, catching the warm light in soft reflections.
SPEAKERS: Same walnut cabinets; the grille fabric is a deep ember-red weave.
ACCENT: Hot copper trim with a faint glow.
PALETTE: basalt black, charcoal, ember orange, deep red, copper.
```

## melodic-forests: Melodic Forests

Dense, lush forest; layered melodies, woodwinds, shifting keys.

```
WALL: Deep moss-green lime plaster with soft mottling. Dappled green-gold light falls across the wall
as if through a forest canopy, leaf-shadow patterns moving over the plaster.
DISC: The wall disc becomes the end-grain cross-section of an ancient tree: visible growth rings in
warm honey and dark brown, oiled and smooth, with a faint green-gold halo.
FLOOR: Dark smoked oak boards.
SPEAKERS: Same walnut cabinets; the grille fabric is a deep forest-green weave.
ACCENT: Aged bronze trim with a green patina.
PALETTE: moss, forest green, honey wood, dark oak, bronze.
```

## silent-sands: Silent Sands

Vast desert dunes and rocky outcrops; minimal, ambient, meditative tones.

```
WALL: Layered sandstone or rammed earth with fine horizontal strata in pale ochre, sand and rose. Very
soft, diffuse, even light with long gentle shadows; the stillest and quietest of the rooms.
DISC: The wall disc becomes a pale sand surface raked with fine concentric dune-ripple lines, barely
darker than the wall, with a faint warm halo.
FLOOR: Smooth pale sandstone, a shade darker than the wall.
SPEAKERS: Same walnut cabinets; the grille fabric is undyed natural linen.
ACCENT: Pale satin brass trim.
PALETTE: sand, pale ochre, dusty rose, bone, pale brass.
```

## vibrato-valleys: Vibrato Valleys

Deep winding valleys, caves and underground rivers; resonance, echo, reverb.

```
WALL: Wet dark slate cave stone with natural fissures and a slight sheen. Cool teal light rises from
the floor behind each speaker and plays across the wall as shimmering water caustics.
DISC: The wall disc becomes deep teal stone polished like still water, carved with concentric ripple
rings radiating from the centre, with a cool teal halo.
FLOOR: Dark wet slate with soft reflections of the teal light.
SPEAKERS: Same walnut cabinets; the grille fabric is a deep indigo weave.
ACCENT: Cool silver trim.
PALETTE: slate, deep teal, indigo, silver, wet stone.
```

# Special rooms

Rooms outside the KwaZuri map. Their prompts are **standalone**: paste the block on its own, without the
shared opening above (which asks for a photoreal render). `scripts/draft_skins.py` does the same for any
block that starts with "Use the attached image".

## sketchbook: Sketchbook

The room drawn as a flat line illustration: black ink outlines, one flat orange, grey line work for the
supporting pieces, on grey textured paper. It sets `"style": "sketch"` in `public/skins.json`, so the
records, VU needles, power LED and drum ripples are drawn live as ink strokes and dashed rings to match.

Palette: ink `#111111`, orange `#df6c3b`, line grey `#9a9a9a`, paper grey `#cfd0cb`, white `#ffffff`.

```
Use the attached image as the exact composition reference. Keep the camera, lens, framing, horizon and
every object's position, size and outline identical: the wall disc, both speakers, the stacked amplifier
with its two blank VU meter windows, both plinths with their turntables, the records in the left plinth
and the books in the right plinth. Change only the rendering style and colours as described below.

STYLE: A flat vector-style line illustration, like a hand-inked icon set: clean monoline black outlines
of even weight with softly rounded corners and ends, flat solid fills, no gradients, no shading, no
reflections. Only one colour besides black, white and grey: a single flat warm orange (#df6c3b). The
hero pieces are drawn in black ink with orange; supporting pieces are drawn in thin mid-grey line work
(#9a9a9a) with white fills. A faint rubber-stamp roughness on the black line edges, as if printed.
16:9, perfectly symmetrical, front-on, zero tilt.
WALL: Matte grey paper (#cfd0cb) with a soft natural paper grain and faint creases; no other detail.
DISC: The wall disc becomes a flat solid orange (#df6c3b) circle with one crisp black outline.
FLOOR: White, separated from the wall by a single clean black ink line; a row of small evenly spaced
grey dots runs along that line between the plinths and the speakers.
SPEAKERS: Black outlines, white cabinets, woofers as solid black circles with a white ring, the lower
slatted third as evenly spaced vertical black lines.
AMPLIFIER: Black outlines; the upper unit solid black with two white meter windows and white knobs;
the lower unit white with black-outlined knobs and slider.
TURNTABLES: Solid black, flat, with bare black platters; tonearms as single black lines.
PLINTHS: Thin grey line drawings of open boxes with white fills, like line-art shoe boxes; the records
and books inside them in the same thin grey line work.
PALETTE: ink black #111111, orange #df6c3b, line grey #9a9a9a, paper grey #cfd0cb, white #ffffff.

EXCLUDE: people, plants indoors, cables, any text, logos, swooshes or lettering anywhere, needles in the
meters, records on the turntables, photorealism, 3D shading, gradients, glossy reflections, watercolour,
lens effects, tilted verticals, wide-angle distortion, any change to furniture positions.
```

## Listener styles

Sketchbook and the rooms below are **listener styles**: anyone listening can switch to them from
the Change room menu in the top left (`"audience": "listener"` in `public/skins.json`). The KwaZuri regions stay
Studio-only. Each prompt below is standalone, like Sketchbook's: attach `public/assets/scene-wide.jpg`
as the reference image and paste the block alone.

## graffiti: Graffiti

Palette: ink `#111111`, hot pink `#ff3d8b`, electric cyan `#3de0ff`, lime `#b6ff3b`, white `#f5f5f5`.

```
Use the attached image as the exact composition reference. Keep the camera, lens, framing, horizon and
every object's position, size and outline identical: the wall disc, both speakers, the stacked amplifier
with its two blank VU meter windows, both plinths with their turntables, the records in the left plinth
and the books in the right plinth. Change only the rendering style, materials and colours as described.

STYLE: A street-art illustration of this room: every surface hand-painted with spray cans and paint
pens. Thick black marker outlines on every object, bold flat fills, white paint-pen highlights, soft
overspray halos and a few paint drips. Energetic but tidy; the furniture stays clearly readable.
16:9, perfectly symmetrical, front-on, zero tilt.
WALL: Raw concrete covered in layered spray paint: abstract bubble shapes, arrows, stars, crowns,
splatters and fades in hot pink (#ff3d8b), electric cyan (#3de0ff) and lime (#b6ff3b), with black
outlines. Absolutely no letters, words, tags or signatures: shapes only.
DISC: The wall disc becomes a perfect sprayed circle in hot pink with a thick black outline, a cyan
overspray halo and two or three short drips running from its lower edge.
FLOOR: Dark asphalt grey with faint sprayed stencil dots, a clean black line where it meets the wall.
SPEAKERS: Black outlines, cabinets painted cyan, woofers solid black with a white paint-pen ring, the
slatted lower third as bold vertical black stripes.
AMPLIFIER: Black outlines; the upper unit solid black with two plain white meter windows and white
knobs; the lower unit white with black knobs and slider, a hot pink trim line between them.
TURNTABLES: Solid black with white paint-pen edge highlights; platters bare and empty.
PLINTHS: Painted lime with black outlines; records and books inside drawn in black marker.
PALETTE: black #111111, hot pink #ff3d8b, electric cyan #3de0ff, lime #b6ff3b, white #f5f5f5, asphalt grey.

EXCLUDE: any letters, words, tags, signatures, numbers or logos anywhere, people, hands, spray cans,
cables, needles in the meters, records on the turntables, photorealism, tilted verticals, wide-angle
distortion, any change to furniture positions.
```

## cubist: Cubist

Palette: ink `#1a1a1a`, ochre `#c0862f`, slate blue `#6f8fb3`, warm grey `#9a9389`, cream `#efe6d2`.

```
Use the attached image as the exact composition reference. Keep the camera, lens, framing, horizon and
every object's position, size and outline identical: the wall disc, both speakers, the stacked amplifier
with its two blank VU meter windows, both plinths with their turntables, the records in the left plinth
and the books in the right plinth. Change only the rendering style and colours as described below.

STYLE: An early-20th-century Cubist painting of this room: every surface broken into flat, overlapping
geometric planes, each object shown from two or three facets at once, bold black contour lines,
visible oil-paint brushwork inside the planes, a muted palette. Every object keeps its exact position,
size and silhouette; the fragmentation happens inside the outlines and across the wall. 16:9,
perfectly symmetrical, front-on, zero tilt.
WALL: Interlocking angular planes of cream (#efe6d2), warm grey (#9a9389) and pale slate blue, with a
few faceted shadows.
DISC: The wall disc becomes a circle built from wedge-shaped planes of ochre (#c0862f) and deeper
amber, with one strong black outline.
FLOOR: Tan and ochre planes meeting the wall in a firm black line.
SPEAKERS: Faceted cabinets in slate blue (#6f8fb3) and grey, woofers as black circles split into
light and dark halves, the lower third as angled black slats.
AMPLIFIER: Faceted dark grey and black planes, two plain cream meter windows, knobs as split circles.
TURNTABLES: Black and charcoal planes; platters bare and empty.
PLINTHS: Cream and grey planes with black edges; records and books as stacked angular planes.
PALETTE: black #1a1a1a, ochre #c0862f, slate blue #6f8fb3, warm grey #9a9389, cream #efe6d2.

EXCLUDE: any text, letters, signatures, numbers or logos anywhere, people, faces, guitars, bottles,
newspapers, cables, needles in the meters, records on the turntables, photorealism, tilted verticals,
wide-angle distortion, any change to furniture positions.
```

## sona: Sona

After sona (singular lusona), the sand-drawing tradition of the Chokwe people of Angola, Zambia and
the DR Congo: a single continuous line traced with the fingertip through sand around a grid of dots.

Palette: line white `#f3ead8`, deep earth `#5a2e1c`, red sand `#8a4a2a`, ochre `#d9a05b`, pale ochre `#f0cf9a`.

```
Use the attached image as the exact composition reference. Keep the camera, lens, framing, horizon and
every object's position, size and outline identical: the wall disc, both speakers, the stacked amplifier
with its two blank VU meter windows, both plinths with their turntables, the records in the left plinth
and the books in the right plinth. Change only the rendering style and colours as described below.

STYLE: The whole room drawn into smooth, fine red-brown sand, in the manner of sona (lusona), the
Chokwe sand-drawing tradition: every object traced as clean, continuous, flowing pale lines of even
width pressed into the sand, curving and looping smoothly, with rounded ends. A faint regular grid of
small dots pressed into the sand shows across the wall. Soft low light rakes across the sand so the
line grooves catch a little shadow. Flat, graphic, calm. 16:9, perfectly symmetrical, front-on, zero tilt.
WALL: Smooth deep red-brown sand (#8a4a2a to #5a2e1c) with the faint dot grid; nothing else on it.
DISC: The wall disc becomes a circular lusona pattern: one unbroken pale line weaving in symmetrical
loops around a square grid of dots inside a pale circular outline, filled with a light ochre (#d9a05b)
sand tint.
FLOOR: Slightly lighter ochre sand, smoothed flat, meeting the wall in one long pale traced line.
SPEAKERS, AMPLIFIER, TURNTABLES, PLINTHS: Outlines and details all traced in the same pale line
(#f3ead8), filled with gently darker or lighter sand tones; woofers as concentric traced circles;
the meter windows as plain pale-sand rectangles, blank; platters bare and empty.
PALETTE: line white #f3ead8, deep earth #5a2e1c, red sand #8a4a2a, ochre #d9a05b, pale ochre #f0cf9a.

EXCLUDE: any text, letters, numbers or logos anywhere, people, hands, fingers, footprints, animals,
masks, cables, needles in the meters, records on the turntables, photorealistic objects, tilted
verticals, wide-angle distortion, any change to furniture positions.
```

## hieroglyph: Hieroglyph

Palette: carved umber `#3b2414`, sandstone `#e8d3a8`, lapis `#1f4e8c`, gold `#d9a441`, malachite `#2f8a6b`.

```
Use the attached image as the exact composition reference. Keep the camera, lens, framing, horizon and
every object's position, size and outline identical: the wall disc, both speakers, the stacked amplifier
with its two blank VU meter windows, both plinths with their turntables, the records in the left plinth
and the books in the right plinth. Change only the rendering style, materials and colours as described.

STYLE: The room as a painted ancient Egyptian temple relief: every object carved in shallow sunk relief
into one flat sandstone wall, shown in strict flat profile and frontal views, crisp carved outlines,
flat mineral-pigment colour inside each carving, slightly weathered. Even, soft light. 16:9, perfectly
symmetrical, front-on, zero tilt.
WALL: Warm sandstone (#e8d3a8) of fitted blocks; along the top edge and the floor line, narrow
decorative borders of repeating lotus, feather and wave ornament in lapis and malachite. No columns of
glyphs, no cartouches, no legible inscriptions anywhere.
DISC: The wall disc becomes a gilded sun disc (#d9a441) in raised relief with a carved umber outline,
flanked by nothing; a thin lapis ring around it.
FLOOR: Darker sandstone with a carved border band, meeting the wall in a crisp carved line.
SPEAKERS: Carved tall cabinets painted lapis (#1f4e8c) with gold edges; woofers as carved concentric
rings; the lower third as vertical carved reeds.
AMPLIFIER: Carved umber upper unit with two plain sandstone meter windows and gold knobs; lower unit
sandstone with carved knobs and slider; a malachite (#2f8a6b) trim band between them.
TURNTABLES: Carved umber shapes in profile; platters bare and empty.
PLINTHS: Carved sandstone blocks with lapis borders; records and books inside as carved flat slabs.
PALETTE: umber #3b2414, sandstone #e8d3a8, lapis #1f4e8c, gold #d9a441, malachite #2f8a6b.

EXCLUDE: hieroglyphic text, cartouches, letters, numbers or logos anywhere, people, gods, animals,
eyes, pyramids, cables, needles in the meters, records on the turntables, photorealistic objects,
tilted verticals, wide-angle distortion, any change to furniture positions.
```

## Rendered by Sid: White Room, Signal Room, Soft Room

These three came as finished renders (1672×941, upscaled to 3200×1800), so there is no prompt.
They keep the standard layout (empty platters, blank meter faces) and use the realistic overlays.

- **white-room: White Room** – the whole room as one matte white plaster cast, warm backlight
  behind the disc and speakers. Light floor, so `"controls": "ink"`.
- **signal-room: Signal Room** – the hi-fi as translucent blue X-ray glass on a near-black grid,
  the disc a glowing set of rings. Dark floor, glass controls.
- **soft-room: Soft Room** – stitched felt and wool: mauve wall, terracotta rug drum, olive
  speakers, leather amp. Pale floor, so `"controls": "ink"`.
