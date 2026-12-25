# Uncertainties and contradictions

No size was measured on site. Camera positions were solved from floor tiles, door frames and panel joints
(`blender/scripts/analyze_references.py`, `analyze_video.py`); the scale rests on a tile of 60 cm.

Quality of the solution: focal length of the videos 854.6 px at 720 px width, one value for all frames; residuals 1.0–4.8 px per frame,
3.0 px over eight frames of the corridor and the hall.

| Subject                           | Readings                                                               | Used                              |
| --------------------------------- | ---------------------------------------------------------------------- | --------------------------------- |
| Width of the lobby                | 1.58, 1.66, 1.70, 1.73 m; one reading from far away 2.36 m             | 1.70, outlier rejected            |
| Width of the main corridor        | 1.55–1.70 m                                                            | 1.60                              |
| Width of the narrow corridor      | 0.94 m (photo 07), 1.11 m (v04), 1.22 m (v10)                          | 1.10                              |
| Width of the hall                 | 3.7 m in two frames                                                    | 3.70                              |
| Length of the co-working space    | 6.4 ± 0.7 m (photos), about 7.2 m (common east wall)                   | 6.4; door wall 0.8 m further east |
| Director room                     | 3.9 m wide in photo and video                                          | 3.74                              |
| Depth of Claude and Apple         | 6.7 m from the door in two videos, agrees with the street line         | 6.3 inside, up to the glazing     |
| Depth of Google                   | about four table rows and an aisle; ± 1 m                              | 5.75                              |
| Depth of OpenAI, room 8           | not visible                                                            | like the neighbour                |
| Recess north of the values wall   | depth not visible from any frame                                       | 0.8 m                             |
| West edge of Meta                 | only seen at an angle; ± 0.4 m                                         | 7.4                               |
| Wall between stairs and lobby     | thickness 0.9–1.0 m follows from both sides; what is inside is unknown | closed volume                     |
| Riser against width of the stairs | conflict known since phase 02, the videos do not show the stairs       | unchanged                         |

## Contradictions that the videos resolved

- **Room 7 and the co-working space.** Phase 02 placed both next to the lobby because photos 03, 04 and 07 were read as neighbours of
  photo 01. The continuous walks in v01, v04 and v10 show a hall of 7 m between them. The plan of phase 02 was wrong here.
- **Claude and Scratch.** They do not face each other; Claude is south of the corridor, Scratch east of the hall.
- **Side of the Claude room.** The note of 23 December 2026 put it on the left together with the kitchen. In v08 the camera leaves the lobby,
  turns right into the main corridor and enters Claude from there, so the model has it on the right. To be confirmed by the academy.

## Not known

- Inside of reception (0), HR (1), room 8 and OpenAI (11): empty shells behind frosted glass, no invented furniture.
- A room 4 was not found.
- A reception desk was not seen anywhere and is not modelled.
- What is taught in which room, how many places a room has, technical data of the equipment.
- Exact number of tables where they were seen only from the side (Microsoft, Google: about four rows).
