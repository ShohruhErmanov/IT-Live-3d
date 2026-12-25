# Academy Architecture Plan

How the reconstructed academy is laid out. Evidence and accuracy are explained in [REFERENCE_ANALYSIS](REFERENCE_ANALYSIS.md);
every dimension is ESTIMATED unless marked UNKNOWN.

## 1. Overview

The entrance is at street level; the academy occupies the upper floor, reached by one staircase. The stairs end in a lobby with reception (0)
and the HR room (1). From it the main corridor runs east, with OpenAI (11) and Google (10) on the north side and Claude (2) and Apple (3) on the
south side; the kitchen (12) is at its west end. The corridor opens into the hall with Scratch (5) and Microsoft (6) on the east side and Meta
(9) in the north; a narrow corridor leads on to room 8 and the Director (7). A short glass passage between Apple and Scratch leads to the
co-working space.

**Version of phase 05:** the upper floor was laid out again after the ten videos of 25 December 2026
([3D_RECONSTRUCTION](3D_RECONSTRUCTION/ROOM_REFERENCE_MAP.md)). The plan of phase 02 lacked the hall and put room 7 and the co-working space beside the
lobby.

**Sides, confirmed by the academy on 23 December 2026:** with the HR room and reception behind you, the co-working space is on the
**right** and the kitchen on the **left**.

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

| Place (GLB zone)                     | Size W × D (m)  | Evidence                        | Connected to                    |
| ------------------------------------ | --------------- | ------------------------------- | ------------------------------- |
| Vestibule (`exterior`)               | 1.8 × 1.6       | ESTIMATED                       | Street, stairs                  |
| Staircase (`stairs`)                 | flights 1.45    | ESTIMATED                       | Vestibule, lobby                |
| Lobby (`hall`)                       | 1.70 × 5.15     | ESTIMATED                       | Stairs, rooms 0 and 1, corridor |
| Main corridor (`hall`)               | 11.2 × 1.60     | ESTIMATED                       | Lobby, 2, 3, 10, 11, 12, hall   |
| Hall (`hall`)                        | 3.70 × 7.0      | ESTIMATED                       | Corridors, 5, 6, 9, passage     |
| Narrow corridor (`hall`)             | 7.2 × 1.10      | ESTIMATED                       | Hall, rooms 7 and 8             |
| Claude 2, Apple 3                    | 4.5 / 5.5 × 6.3 | ESTIMATED                       | Main corridor                   |
| Co-working space (`study-room`)      | 6.4 × 6.0       | ESTIMATED ±0.7                  | Glass passage                   |
| Scratch 5, Microsoft 6               | 7.1 × 4.0 / 3.5 | ESTIMATED                       | Hall                            |
| Director 7, Meta 9                   | 3.7 / 4.1 × 5.7 | ESTIMATED                       | Narrow corridor, hall           |
| Google 10                            | 3.9 × 5.8       | depth ±1 m                      | Main corridor                   |
| Reception 0, HR 1, room 8, OpenAI 11 | shells          | front ESTIMATED, inside UNKNOWN | Lobby, corridors                |
| Kitchen 12 (`kitchen`)               | 4.7 × 1.6       | ESTIMATED                       | West end of the main corridor   |

## 4. Doors and windows

| Element                         | W × H (m)                 | Notes                                                   |
| ------------------------------- | ------------------------- | ------------------------------------------------------- |
| Street double door              | 1.66 × 2.10               | Frameless glass, chrome fittings                        |
| Glass room doors                | 0.70–0.93 × 2.07          | Frosted, pull handle z 0.80–1.40, sign at 1.58          |
| Kitchen door                    | 0.70 × 2.07               | Black frame, fixed side pane with the WC arrow          |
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

23 presentation cameras (every important place), two overviews and 23 cameras that repeat the position of a photo or video frame, all in
`blender/scripts/setup_cameras.py`.

## 9. Anchors

| Anchor                                               | Place                                  | Status                                      |
| ---------------------------------------------------- | -------------------------------------- | ------------------------------------------- |
| `academy_entrance`                                   | Porch in front of the doors            | created                                     |
| `visitor_spawn`                                      | Top of the stairs                      | created                                     |
| `reception_spawn`, `reception_interaction`           | In front of / on door 0                | created                                     |
| `salesperson_spawn`                                  | Hall next to reception                 | created; the spot is a product decision     |
| `classroom_01_spawn`                                 | Study room                             | created                                     |
| `classroom_02_spawn`, `classroom_03_spawn`           | In front of Claude room / Scratch room | created                                     |
| `hr_room_spawn`, `room_07_spawn`, `kitchen_spawn`    | Doors 1, 7 and inside the kitchen      | created (extra)                             |
| `parent_consultation_spawn`, `project_gallery_spawn` | –                                      | **not created**: no photo shows such a room |

## 10. Mapping to the application registry

Since 22 December 2026 `@itla/scene-config` describes the real places: `academy-exterior`, `staircase`, `hall`, `study-room` and
`kitchen`. Since phase 05 the hall also has floor inside rooms 2, 3, 5, 6, 7, 9 and 10; rooms 0, 1, 8 and 11 are viewpoints in front of
their doors ([SCENE_MANAGEMENT](SCENE_MANAGEMENT.md)).

The planned teaching rooms (frontend, backend and cybersecurity labs), the project gallery and the consultation room have no
confirmed real place. They were removed from the registry and return when the academy names their rooms.

## 11. Open questions

1. One real measurement: floor tile size, a door width or the ceiling height. For the stairs: one riser and the flight width
   ([REFERENCE_ANALYSIS §2](REFERENCE_ANALYSIS.md) explains the conflict).
2. Is there a floor plan? Is there a room 4?
3. Photos or a video of rooms 0, 1, 8 and 11 from inside.
4. The official logo as SVG, AI or PDF.
