# Lighting reference

| Place           | Seen                                                                         | Model                                                                |
| --------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| All rooms       | short linear luminaires (about 60 cm) on black ceiling tracks, neutral white | `track()` in `setup_lighting.py`, emissive luminaire plus area light |
| Main corridor   | one line of luminaires along the axis                                        | track along x                                                        |
| Hall            | tracks in north-south direction                                              | two tracks along y                                                   |
| Classrooms      | two tracks each, luminaires every 1.5–2 m                                    | two tracks per room                                                  |
| Narrow corridor | one line, darker than the hall                                               | track with less power                                                |
| Street windows  | recorded in the evening: black glass, no daylight                            | the model keeps the winter daylight of the photos                    |

The videos were recorded in the evening, the photos of the facade and the co-working space by day. The model keeps daylight, so
street-side rooms are brighter at the windows than in the videos. The exposure of a phone changes all the time; brightness was
matched by comparing renders with frames, not measured.
