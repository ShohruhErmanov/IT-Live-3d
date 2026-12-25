# Reference Analysis

> **Phase 05:** this analysis covers the twenty photos of phase 02. Ten videos of 25 December 2026 corrected the layout of the upper floor
> (hall, rooms 3 and 6 to 11, place of room 7 and of the co-working space); where the two differ, the
> [room reference map](3D_RECONSTRUCTION/ROOM_REFERENCE_MAP.md) and the [uncertainties](3D_RECONSTRUCTION/UNCERTAINTIES.md) apply.

Room-by-room reconstruction specification derived from the photos listed in [3D_REFERENCE_AUDIT](3D_REFERENCE_AUDIT.md).
All numbers live in one file, `blender/scripts/itla_lib/plan.py`; the tables here explain them.

## 1. Evidence classes

| Class     | Meaning                                                       | In the `.blend` / GLB                       |
| --------- | ------------------------------------------------------------- | ------------------------------------------- |
| VERIFIED  | Measured on site or taken from a drawing                      | none yet                                    |
| ESTIMATED | Visible in the photos, size computed or judged from them      | `itla_evidence = "estimated"`               |
| UNKNOWN   | Not visible; provisional geometry that only closes the volume | `itla_evidence = "unseen"` / `"simplified"` |

## 2. Measurement strategy

1. Floor-tile corners were picked in photos 01, 04, 05 and 06 (61 points).
2. One shared focal length and one camera pose per photo were fitted to a regular square grid.
3. The scale comes from **one assumption: the tiles are 0.60 × 0.60 m** (the common format; it gives a 2.07 m door).
4. Heights were read on wall planes with known floor lines and compared between photos.
5. The model was then rendered from the same camera poses and compared with the photos side by side.

Reproduce the numbers with Blender's own Python: `python blender/scripts/analyze_references.py`. Result on 23 December 2026:

| Quantity                   | Result                                            |
| -------------------------- | ------------------------------------------------- |
| Focal length               | 1376 px                                           |
| Reprojection error         | 3.1 px rms overall (1.9–2.1 px; photo 04: 5.3 px) |
| Frosted film / door height | 2.07 m (photo 06), 1.98 m (photo 05)              |
| Top of the glass           | 2.98 m (photo 06), 2.84 m (photo 05), 3.01 m (01) |
| Red band                   | 1.06–1.27 m (photo 06), 1.06–1.25 m (photo 05)    |
| Photo 08 (kitchen)         | Own fit on the black tiles: 1.8 px rms, 10 points |
| Photo 13 (lower flight)    | Riser 0.143 m if the flight is 1.45 m wide        |

The spread between photos suggests roughly ±5 % for these heights. These values are not exact measurements. If the real tile
is, say, 0.59 m, every length changes by the same factor.

Rough accuracy by area (judgement, not a computed bound): hall and corridors ±5 %; stairs ±5–10 %; study room 6.4 × 6.0 m
±0.7 m; kitchen ±5–10 %; facade heights ±10 %.

**Open conflict on the stairs.** Photo 13 gives a riser-to-width ratio of about 0.10 for every plausible focal length; the model has
0.114 (0.165 / 1.45 m). Either the risers are lower (about 0.143 m, which would put the academy floor near 3.3 m instead of 3.80 m) or
the flight is wider (about 1.65 m). The photos cannot decide which, so the model was left unchanged. Measuring one riser and the
flight width on site settles it.

**Open conflict on the sides of the hall.** Read together, photos 02, 04, 05, 06 and 09 put the kitchen corridor on the right and the study
room on the left of the hall (seen with the HR room behind you). The academy states the opposite, and that statement is what the model
follows since 23 December 2026. Consequences:

- Each block was turned by 180° as a whole, not mirrored, so photos 01, 02, 03, 08, 10 and 17–20 match as before.
- For the study room this means that its glazing faces the street, which the academy confirmed on 23 December 2026: its entrance is on the right when one looks at the windows
  (photo 17). The burgundy curtains and the point-fixed glass are the same as in the HR room and on the street front.
- Photos 04 and 05 look from one block to the other and match only partly: in the model the Scratch room door is visible at the end of
  the kitchen corridor, and the glass box in photo 04 has no recess.
- The distance from the hall to room 7 and the study room (1.20 m was added), the depth of the Claude room and the north end of the hall
  are UNKNOWN. A floor plan or one photo from the top of the stairs towards both corridors settles this.

## 3. Room specifications

### Street front and entrance — ref-12, 15, 16

Bays of about 5.2 m; academy entrance in one bay. Frameless double door 1.66 × 2.10 m under the red banner, stair visible
through the fixed pane on the left, two green WC doors on the right with gold letters "A" / "E" and the vertical gold word
"XOJATXONA" on the column between them. Lower cream canopy with the raised iTlive letters (about 1.9 m wide), tinted upper
glazing with one opening light per bay, cream roof canopy. Three black-fronted steps, basket-weave paving, brick kerb, steel grate.

### Staircase — ref-09, 11, 13, 14

23 risers of about 165 mm, 1.45 m wide, two winders turning right, 3.80 m total rise. Granite treads, concrete-look risers,
stepped skirting with a black edge. Beige panels below the upper floor level, brown wood above it, separated by a black band.
Moss strips and slats in both far corners, steel railing with four bars.

### Upper hall and corridors — ref-01 to 07, 09

Glass partitions on a 0.25 m upstand; frosted film to 2.07 m; glass to 2.98 m; ceiling 3.45 m. Main corridor 1.55 m wide,
narrow corridor 0.94 m wide with beige panels and a brown glazed timber door at its end.

### Rooms with signs

| Sign on the door   | No. | Door seen in   | Interior                                  |
| ------------------ | --- | -------------- | ----------------------------------------- |
| RECEPTION (partly) | 0   | ref-09         | UNKNOWN                                   |
| HR room            | 1   | ref-06, 09     | Partly seen: white walls, curtains beyond |
| Claude room        | 2   | ref-01, 05     | UNKNOWN                                   |
| Scratch room       | 5   | ref-02, 04, 05 | UNKNOWN                                   |
| none visible       | 7   | ref-03, 07     | UNKNOWN                                   |
| Kitchen            | –   | ref-01, 08, 10 | Photographed                              |
| none (study room)  | –   | ref-17 to 20   | Photographed                              |

### Study / co-working room — ref-17 to 20

White walls, graphite ceiling, full-height glazing with burgundy curtains towards the street, two beam-carrying pillars, timber door
and timber window in the east wall. Two rows of 3 × 2 tables (0.60 × 1.30 m). 26 chairs: counts and colours follow the photos,
exact offsets are estimated because the chairs were moved between shots.

### Kitchen — ref-08, 10

About 1.6 m wide and 4.7 m long, black floor tiles, white walls. Narrow breakfast counter with four chairs on the left, then the sink;
walnut cabinet with an open bay for water bottles at the end; boiler, expansion tank and pipes on the right. Positions were measured in
photo 08.

## 4. Materials and colours

Colours were judged by eye from photos with automatic exposure, so they are close but not colour-managed. Tileable textures are
generated by `make_textures.py`; signs and the logo are redrawn from the photos by `make_branding.py`. The logo is a tracing, **not
the official file**.

## 5. Temporary items not modelled

People, coats, bags, rubbish, food, balloons, garlands, wreath, third-party adverts and book titles.
