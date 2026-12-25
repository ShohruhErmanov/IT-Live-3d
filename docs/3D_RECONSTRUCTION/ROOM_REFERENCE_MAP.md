# Room reference map

Plan coordinates in metres as in `blender/scripts/itla_lib/plan.py`: x to the east, y to the north, street in the south. **Every
number is estimated** from photos and videos on the assumption of 60 cm floor tiles; see UNCERTAINTIES.md. Confidence: A = several
readings agree, B = one good reading, C = estimated from furniture or assumed.

| Id (`ROOM_IDS`)     | No. | x             | y             | Entrance                       | Reference                        | Conf.     |
| ------------------- | --- | ------------- | ------------- | ------------------------------ | -------------------------------- | --------- |
| `entrance`          |     | −2.86 … −1.20 | −7.87         | from the street                | photos 12–16                     | A         |
| `staircase`         |     | −4.33 … 0.15  | −7.8 … −2.45  |                                | photos 09, 11, 13                | B         |
| `reception`         | 0   | −0.7 … 0.9    | −9.0 … −5.85  | north side, from the lobby     | photo 01, front only             | B         |
| `hr-room`           | 1   | 1.15 … 2.86   | −9.0 … −5.85  | north side, from the lobby     | photo 01, front only             | B         |
| lobby               |     | 1.16 … 2.86   | −5.85 … −0.70 | from the stairs                | v08/0–8, photo 01                | A         |
| main corridor       |     | 1.16 … 12.40  | −2.30 … −0.70 |                                | v08/9–22, v10/60, photos 04–06   | A         |
| `claude-room`       | 2   | 3.00 … 7.50   | −8.70 … −2.40 | door x 6.50–7.36               | v08/23–79                        | B         |
| `apple-room`        | 3   | 7.62 … 13.08  | −8.70 … −2.40 | door x 7.76–8.62               | v07, v01/32                      | B         |
| passage             |     | 11.20 … 13.20 | −3.70 … −2.51 |                                | v05/60–71, v01/5                 | B         |
| `study-room`        |     | 13.20 … 19.60 | −8.70 … −2.70 | west side, from the passage    | v05, v01/7–18, photos 17–20      | B         |
| `scratch-room`      | 5   | 12.50 … 19.60 | −2.56 … 1.39  | door y 0.32–1.25               | v02, v01/29                      | B         |
| `microsoft-room`    | 6   | 12.50 … 19.60 | 1.51 … 5.05   | door y 1.64–2.44               | v09, v01/23–28                   | B         |
| `hall`              |     | 8.70 … 12.40  | −0.70 … 6.30  |                                | v01/19–31, v10/20–50             | A         |
| narrow corridor     |     | 12.40 … 19.60 | 5.20 … 6.30   |                                | v04/0–12, v10/0–15, photo 07     | B         |
| `room-7` (Director) | 7   | 15.86 … 19.60 | 6.40 … 12.12  | door x 16.00–16.85             | v04/13–72, photo 07              | B         |
| `room-8`            | 8   | 11.72 … 15.74 | 6.40 … 12.12  | door x 11.85–12.74             | fronts only: v10/18, v04/2       | C         |
| `meta-room`         | 9   | 7.46 … 11.60  | 6.40 … 12.12  | door x 10.61–11.46             | v06/0–40                         | B         |
| `google-room`       | 10  | 4.66 … 8.58   | −0.60 … 5.15  | door x 4.75–5.60               | v01/40–107, v03/0–10             | C (depth) |
| `openai-room`       | 11  | 1.28 … 4.54   | −0.60 … 5.15  | door x 3.55–4.40               | front only: v03/12–18            | C         |
| `kitchen`           | 12  | −3.69 … 1.04  | −2.25 … −0.62 | east side, end of the corridor | v03/20–73, v10/64, photos 08, 10 | A         |

Orientation as confirmed by the academy on 23 December 2026: with the HR room behind you the co-working space is on the right and
the kitchen on the left.

Number 4 was not seen on any door. The co-working space has no number in the material.

## Windows, doors and equipment

| Room      | Windows and doors                                           | Equipment that was seen                                                |
| --------- | ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| Claude    | street glazing with curtains; frosted glass to the lobby    | TV and air conditioner on the east wall, whiteboard on wheels          |
| Apple     | street glazing with curtains; glass to corridor and passage | TV and whiteboard on the west wall                                     |
| Scratch   | window in the east wall                                     | TV, air conditioner, easel whiteboard, laptops, robot kits, shelf unit |
| Microsoft | brown window in the east wall                               | air conditioner, TV bracket, laptops, low cabinet                      |
| Meta      | brown window and door in the north wall                     | TV, shelf unit, laptops, robot football field                          |
| Google    | small high barred window and brown door in the north wall   | TV, air conditioner, whiteboard on wheels, fire call point             |
| Director  | brown window and door in the north wall                     | desk, air conditioner, printer box                                     |
| Kitchen   | none seen                                                   | sink, kettle, boiler, expansion tank, water bottles, extract fan       |
