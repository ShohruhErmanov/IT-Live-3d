# Material reference

Names are the materials of `blender/scripts/setup_materials.py`. Colours were taken by eye under the light of the recordings.

| Surface                    | Seen in                 | Material                               | Notes                                                |
| -------------------------- | ----------------------- | -------------------------------------- | ---------------------------------------------------- |
| Floor of the academy       | all                     | `MAT_Floor_ConcreteTile`               | grey concrete look, 60 cm, slightly glossy           |
| Kitchen floor              | v03/40, photo 08        | `MAT_Floor_BlackTile`                  | black, glossy                                        |
| Skirting under the glass   | v08/12, v10/40          | `MAT_Skirting_Concrete`                | 25 cm high plinth, 10 cm in front of the glass       |
| Glass partitions           | all                     | `MAT_Glass_Clear`, `MAT_Glass_Frosted` | frosted with a printed band at 1.06–1.25 m           |
| Panels of the fronts       | v04/5, v10/12, photo 07 | `MAT_Wall_BeigePanel`                  | beige, fine vertical structure                       |
| Plastered walls            | rooms                   | `MAT_Wall_White`                       | matt white                                           |
| Pillars between the doors  | v10/18, v03/14          | `MAT_Wall_BeigePanel`, `MAT_Leaf_Moss` | beige with black edges and tufts of moss             |
| Ceiling                    | all                     | `MAT_Ceiling_Graphite`                 | dark blue-grey, black tracks                         |
| Old windows and doors      | v04/50, v06/12, v09/40  | `MAT_Wood_DarkFrame`                   | red-brown varnish                                    |
| Street glazing from inside | v07/20, v08/50          | `MAT_Glass_FacadeTinted`               | very dark                                            |
| Curtains                   | v07/20, v08/50, v05     | `MAT_Curtain_Burgundy`                 | brown-burgundy                                       |
| Benches                    | v01/21, v10/40          | `MAT_Leather_Burgundy` (new)           | tufted artificial leather, black legs                |
| Value posters              | v10/30–38, v01/20       | `MAT_Values_*` (new)                   | white pentagons with coloured pictogram and one word |

The glass partitions reflect strongly in the recordings. That is reproduced in the Cycles renders; in the browser clear glass has a
reflection from one environment map only.
