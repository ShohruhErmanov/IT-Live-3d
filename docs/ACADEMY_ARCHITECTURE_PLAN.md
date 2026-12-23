# Academy Architecture Plan

How the reconstructed academy is laid out. Evidence and accuracy are explained in [REFERENCE_ANALYSIS](REFERENCE_ANALYSIS.md);
every dimension is ESTIMATED unless marked UNKNOWN.

## 1. Overview

The entrance is at street level; the academy occupies the upper floor, reached by one staircase. The hall at the top connects
to reception, the HR room, the teaching rooms, the study room and the kitchen.

**Sides, confirmed by the academy on 23 December 2026:** at the top of the stairs, with the HR room and reception behind you, the
study / co-working room, the Scratch room and room 7 are on the **right**; the kitchen and the Claude room are on the **left**. The first
version had these two blocks the other way round ([REFERENCE_ANALYSIS §2](REFERENCE_ANALYSIS.md)).

![Plan cut 2 m above the academy floor](../blender/renders/interior/overview_plan.jpg)

![Cutaway from the street side](../blender/renders/interior/overview_cutaway.jpg)

Coordinates (Blender, metres): +X plan-east, +Y plan-north, street to the south, z = 0 street-entrance floor, z = 3.80 academy
floor. In glTF this becomes `(x, z, −y)`.

The two blocks are written in their own frame in `plan.py` and placed by a half turn (`geo.turned`). A half turn keeps left and right,
so signs stay readable and each block still matches the photos taken inside it.

## 2. Levels

| Level                     | z (m) |
| ------------------------- | ----- |
| Paving                    | −0.48 |
| Entrance floor            | 0.00  |
| Academy floor             | 3.80  |
| Top of doors / film       | 5.87  |
| Top of glass, beams below | 6.78  |
| Ceiling                   | 7.25  |
| Roof canopy top           | 9.15  |

## 3. Rooms and connections

| Room (GLB zone)               | Size W × D (m) | Evidence                           | Connected to                                      |
| ----------------------------- | -------------- | ---------------------------------- | ------------------------------------------------- |
| Vestibule (`exterior`)        | 1.8 × 1.6      | ESTIMATED                          | Street, stairs                                    |
| Staircase (`stairs`)          | flights 1.45   | ESTIMATED                          | Vestibule, hall                                   |
| Hall (`hall`)                 | 2.86 × 10.25   | width ESTIMATED, north end UNKNOWN | Stairs, rooms 0, 1, 5, both corridors             |
| Kitchen corridor (`hall`)     | 7.5 × 1.55     | ESTIMATED                          | West of the hall: room 2, two rooms, kitchen      |
| Narrow corridor (`hall`)      | 9.4 × 0.94     | ESTIMATED                          | East of the hall: room 7, study room, timber door |
| Study room (`study-room`)     | 6.4 × 6.0      | ESTIMATED ±0.7                     | Passage off the narrow corridor                   |
| Kitchen (`kitchen`)           | 4.7 × 1.6      | ESTIMATED                          | End of the kitchen corridor                       |
| Reception 0 (`back-rooms`)    | 5.1 × 3.3      | front ESTIMATED, rest UNKNOWN      | Hall                                              |
| HR room 1 (`back-rooms`)      | 1.75 × 3.3     | ESTIMATED through glass            | Hall                                              |
| Claude room 2 (`back-rooms`)  | 5.8 × 2.2      | front ESTIMATED, depth UNKNOWN     | Kitchen corridor                                  |
| Scratch room 5 (`back-rooms`) | 5.5 × 4.2      | front ESTIMATED, depth UNKNOWN     | Hall                                              |
| Room 7 (`back-rooms`)         | 3.9 × 4.2      | UNKNOWN                            | Narrow corridor                                   |
| Three rooms without a sign    | shells         | UNKNOWN                            | Kitchen corridor (2), beside the hall (1)         |

## 4. Doors and windows

| Element                         | W × H (m)                 | Notes                                                   |
| ------------------------------- | ------------------------- | ------------------------------------------------------- |
| Street double door              | 1.66 × 2.10               | Frameless glass, chrome fittings                        |
| Glass room doors 0, 1, 2, 5, 7  | 0.70–0.84 × 2.07          | Frosted, pull handle z 0.80–1.40, sign at 1.58          |
| Kitchen door                    | 0.70 × 2.07               | Black frame, fixed side pane with the WC arrow          |
| Narrow corridor end door        | 0.80 × 2.40               | Brown timber, glazed top, side light                    |
| Study room timber door / window | 0.90 × 2.45 / 1.45 × 1.50 | Open to a light well (backdrop is UNKNOWN)              |
| Study room glazing              | 6.4 × 2.95                | Faces the street (CONFIRMED); curtains leave three gaps |
| Upper facade glazing            | 1.30 × 3.53 panes         | One opening light per bay                               |

Doors are modelled closed, except the study-room leaf, which stands open as photographed.

## 5. Furniture placement

Only photographed areas are furnished; see [3D_REFERENCE_AUDIT §3](3D_REFERENCE_AUDIT.md). Unseen rooms stay empty rather than being
filled with invented furniture. Placement is defined in `blender/scripts/create_furniture.py`.

## 6. Materials

64 `MAT_*` materials: concrete-look tile, granite, black tile, beige panel, wood panel, brick, moss, frosted / clear / tinted glass,
chrome, black steel, painted surfaces and the branding set. Procedural glass is used for Cycles renders and replaced by simple
alpha-blended glass in the GLBs.

## 7. Lighting strategy

- **Renders:** short linear luminaires on black tracks (positions follow the photos where visible), an area light under each, sun
  plus sky with broken clouds. Lights in unseen rooms are provisional.
- **Web:** GLBs contain no lights. The luminaires are emissive only. Baked lightmaps, one per module, carry the light of the
  renders into the browser ([GLB_EXPORT_SPECIFICATION](GLB_EXPORT_SPECIFICATION.md)).

## 8. Cameras

`CAM_exterior_front`, `CAM_exterior_perspective`, `CAM_entrance`, `CAM_stair_lower`, `CAM_stair_upper`, `CAM_hall_reception`,
`CAM_hall_scratch`, `CAM_corridor_main`, `CAM_corridor_kitchen_end`, `CAM_corridor_room7`, `CAM_study_room_wide`,
`CAM_study_room_reverse`, `CAM_kitchen`, `CAM_detail_study_table`, `CAM_overview_cutaway`, `CAM_overview_plan`. Twelve more
(`CAM_match_refNN`) repeat the viewpoints of reference photos for side-by-side checks.

## 9. Anchors

| Anchor                                               | Place                                  | Status                                      |
| ---------------------------------------------------- | -------------------------------------- | ------------------------------------------- |
| `academy_entrance`                                   | Porch in front of the doors            | created                                     |
| `visitor_spawn`                                      | Top of the stairs                      | created                                     |
| `reception_spawn`, `reception_interaction`           | In front of / on door 0                | created                                     |
| `salesperson_spawn`                                  | Hall next to reception                 | created; the spot is a product decision     |
| `classroom_01_spawn`                                 | Study room                             | created                                     |
| `classroom_02_spawn`, `classroom_03_spawn`           | In front of Claude room / Scratch room | created; interiors UNKNOWN                  |
| `hr_room_spawn`, `room_07_spawn`, `kitchen_spawn`    | Doors 1, 7 and inside the kitchen      | created (extra)                             |
| `parent_consultation_spawn`, `project_gallery_spawn` | –                                      | **not created**: no photo shows such a room |

## 10. Mapping to the application registry

Since 22 December 2026 `@itla/scene-config` describes the real places: `academy-exterior`, `staircase`, `hall`, `study-room` and
`kitchen`. Rooms 0, 1, 2, 5 and 7 are viewpoints in front of their doors ([SCENE_MANAGEMENT](SCENE_MANAGEMENT.md)).

The planned teaching rooms (frontend, backend and cybersecurity labs), the project gallery and the consultation room have no
confirmed real place. They were removed from the registry and return when the academy names their rooms.

## 11. Open questions

1. One real measurement: floor tile size, a door width or the ceiling height. For the stairs: one riser and the flight width
   ([REFERENCE_ANALYSIS §2](REFERENCE_ANALYSIS.md) explains the conflict).
2. Is there a floor plan? Which rooms are 3, 4 and 6?
3. Photos of rooms 0, 1, 2, 5 and 7 from inside.
4. The official logo as SVG, AI or PDF.
