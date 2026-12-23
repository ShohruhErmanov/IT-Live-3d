"""IT LIVE Academy - single source of truth for every reconstructed dimension (metres).

Coordinate system (Blender, Z up). The compass names are PLAN directions, not surveyed bearings:
  +X = plan-east, +Y = plan-north, -Y = plan-south = street facade.
  z = 0 is the street-entrance floor; the academy itself is on the upper floor at z = F.
  x = 0 is the west side of the hall; y = 0 is the south skirting face of the kitchen corridor.

Two blocks of the upper floor are described in their own frame and placed by a half turn (geo.turned):
  EAST block: Scratch room (5), room 7, narrow corridor, study / co-working room -> right of the hall for a visitor who
              has the HR room and reception behind them
  WEST block: kitchen corridor, Claude room (2), kitchen, WC recess              -> left of the hall
The academy confirmed these sides, and that the study room windows face the street, on 23 December 2026. A half turn keeps left and right inside each block, so every photo
taken inside a block still matches; what the photos show ACROSS the two blocks (04, 05) no longer matches exactly.

Evidence classes:
  E  ESTIMATED - single-view metrology from the photos (analyze_references.py), scale assumes 0.60 m floor tiles
  C  CONFIRMED - stated by the academy (which side a block lies on, where the study room windows face), not measured
  U  UNKNOWN   - not visible in any photo; provisional value chosen only to close the building volume
Nothing is VERIFIED: no measurement was supplied by the academy.
"""

TILE = 0.60  # assumption that sets the scale of everything else

# --- levels -----------------------------------------------------------------
RISER = 0.1652  # E: 23 risers counted across photos 09/11/13
N_RISERS = 23
F = round(RISER * N_RISERS, 3)  # E: 3.80 upper finished floor level
SKIRT = 0.25  # E: concrete-look upstand below all glazing (photos 01 03 04 05 06)
DOOR_H = 2.07  # E: glass door / frosted film height
PANEL_H = 2.10  # E: beige wall panel height
GLASS_H = 2.98  # E: top of glass partitions, underside of beams
CEIL_H = 3.45  # E: dark ceiling between beams
BAND_Z = (1.06, 1.25)  # E: red logo band
STREET_Z = -0.48  # E: three porch steps

# --- upper floor plan ---------------------------------------------------------
X_EBOX = 2.86  # E: east side of the hall
Y_G = -5.85  # E: front of rooms 0 (reception) and 1 (HR)
HR_COL = (0.78, 1.15)  # E: black column between rooms 1 and 0
HALL_N = 4.40  # U: north end of the hall; photos 04 and 05 show that it continues beyond the kitchen corridor
Y_BACK = 8.80  # U: back of the building

# EAST block, own frame: x = 0 is the hall side of the Scratch room, the narrow corridor runs towards -x
EAST = (X_EBOX, 0.0)  # C: side of the hall
X_WEST = -9.37  # E: end of the narrow corridor
X_SCRATCH_7 = -5.47  # E: pillar between Scratch room (5) and room 7; distance to the hall U (1.20 m added for the room beside the hall)
SCRATCH_BACK = -2.45  # U
Y_SCRATCH_N = 1.72  # E
Y_CORR7 = 2.66  # E: panelled side of the narrow corridor (0.94 m wide)
STUDY = dict(x0=X_WEST, x1=X_WEST + 6.40, y0=2.80, y1=8.80)  # E 6.4 x 6.0 +-0.7; its glazing ends up just behind the street facade
STUB = (STUDY["x1"] + 0.12, STUDY["x1"] + 1.17)  # E: passage in front of the study room door

# WEST block, own frame: x = X_EBOX is the hall side, the kitchen corridor runs towards +x
WEST = (X_EBOX, 1.55)  # C: side of the hall
X_COL2 = (3.75, 4.18)  # E: free-standing column beside the Claude room door
X_CLAUDE_END = 8.70  # E: corridor widens towards the WC
X_KITCHEN = 10.35  # E: kitchen door wall
Y_CLAUDE = -2.20  # U (plan frame): back wall of the Claude room, against the stairwell
KITCHEN = dict(x0=10.47, x1=15.20, y0=-0.05, y1=1.58)  # E: photo 08, calibrated on its own floor tiles (analyze_references.py)

# --- staircase ------------------------------------------------------------------
ST_W, ST_WI = -4.33, -2.88  # E: lower flight between these walls
ST_E = 0.15  # E: east (wood) wall of upper flight
ST_POST = -1.20  # E: newel post / inner corner of the top winder
ST_N, ST_S = -2.45, -3.90  # E: upper flight between these lines
ST_START = -6.42  # E: first straight riser
GOING = 0.28  # E

# --- facade -----------------------------------------------------------------------
Y_GROUND_GLASS = -7.87  # E
Y_UPPER_GLASS = -9.17  # E
Y_FASCIA = -9.97  # E: lower canopy front
Y_PORCH = -10.87  # E
Y_ROOF_FASCIA = -10.70  # E
BAY = 5.20  # E: structural bay (four upper glass panels)
COL_W = 0.70  # E
BAY_X0 = -4.70  # centre of the column left of the academy entrance
FACADE_X = (-12.60, BAY_X0 + 4 * BAY)  # west end U: as far as the kitchen reaches behind the neighbour's front
X_GAP = -5.05  # E: joint between the academy building and its western neighbour (photo 12)
NEIGHBOUR = dict(glass_x=-5.31, dy=-1.0, dz=-0.13)  # E: the neighbour steps forward and sits slightly lower
UPPER_GLASS_TOP = 7.55  # E
ROOF_TOP = 9.15  # E


def east(x, y):
    """EAST block frame -> plan."""
    return (round(EAST[0] - x, 4), round(EAST[1] - y, 4))


def west(x, y):
    """WEST block frame -> plan."""
    return (round(WEST[0] - x, 4), round(WEST[1] - y, 4))


# --- real rooms, as signed on the doors ------------------------------------------------
# door centre on the hall/corridor side (plan frame), name, sign number, evidence for the interior
ROOMS = {
    "reception": dict(no="0", sign="RECEPTION", door=(-0.02, Y_G), look=180, interior="unseen"),
    "hr-room": dict(no="1", sign="HR room", door=(2.07, Y_G), look=180, interior="partly seen through glass"),
    "claude-room": dict(no="2", sign="Claude room", door=west(4.54, 1.55), look=180, interior="unseen"),
    "scratch-room": dict(no="5", sign="Scratch room", door=east(0.0, -1.53), look=-90, interior="unseen"),
    "room-7": dict(no="7", sign=None, door=east(X_SCRATCH_7 - 0.35, Y_SCRATCH_N), look=0, interior="unseen"),
    "study-room": dict(no=None, sign=None, door=east(STUDY["x1"], 3.35), look=-90, interior="photographed"),
    "kitchen": dict(no=None, sign="Kitchen", door=west(X_KITCHEN, 0.59), look=90, interior="photographed"),
}
