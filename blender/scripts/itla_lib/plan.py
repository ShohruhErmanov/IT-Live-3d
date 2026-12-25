"""IT LIVE Academy - single source of truth for every reconstructed dimension (metres).

Coordinate system (Blender, Z up). The compass names are PLAN directions, not surveyed bearings:
  +X = plan-east, +Y = plan-north, -Y = plan-south = street facade.
  z = 0 is the street-entrance floor; the academy itself is on the upper floor at z = F.
  x = 0 is the west side of the hall; y = 0 is the south skirting face of the kitchen corridor.

The upper floor follows the ten videos of 25 December 2026 (docs/3D_RECONSTRUCTION); analyze_video.py solves the camera of the key
frames from the floor tiles. Two rooms were modelled earlier in a frame of their own and are placed by a half turn (geo.turned):
  EAST: co-working / study room, WEST: kitchen. That the co-working space is on the right and the kitchen on the left of somebody
  who has the HR room behind them was confirmed by the academy on 23 December 2026; the videos show the same.

Evidence classes:
  E  ESTIMATED - single-view metrology from photos and video frames (analyze_*.py), scale assumes 0.60 m floor tiles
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
WALL = 0.12  # U: thickness of the white partition walls
X_EBOX = 2.86  # E: glass of the Claude room, east side of the lobby
X_LOBBY = 1.16  # E: west side of the lobby (four readings: 1.58 .. 1.73 m wide)
Y_G = -5.85  # E: front of rooms 0 (reception) and 1 (HR)
HR_COL = (0.78, 1.15)  # E: black column between rooms 1 and 0
Y_S = -2.30  # E: south line of the main corridor, fronts of Claude (2) and Apple (3)
Y_N = -0.70  # E: north line of the main corridor, fronts of OpenAI (11) and Google (10)
X_HALL_W = 8.70  # E: wall with the values, west side of the hall
X_HALL_E = 12.40  # E: fronts of Scratch (5) and Microsoft (6), east side of the hall
Y_NORTH = 6.30  # E: fronts of Meta (9), room 8 and Director (7)
Y_CORR = 5.20  # E: south side of the narrow corridor (1.10 m wide)
Y_VALUES = 5.30  # E: north end of the wall with the values
X_RECESS = 7.90  # U: depth of the recess behind it is not visible
X_E = 19.60  # E: inner face of the east wall
Y_BACK_W = 5.27  # U: back of the building behind rooms 10 and 11 (their depth is +-1 m)
X_META_W = 7.46  # E: west wall of the Meta room, +-0.4 m
Y_BACK = 12.30  # E: back of the building behind rooms 9, 8 and 7
Y_ROOMS_N = 12.12  # E: inner face of the back wall of these rooms
Y_STREET = -8.70  # E: glazing of the rooms on the street side, right behind the facade

# doors: (start, end) along the corridor
DOOR_CLAUDE, DOOR_APPLE = (6.50, 7.36), (7.76, 8.62)  # E: x
DOOR_OPENAI, DOOR_GOOGLE = (3.55, 4.40), (4.75, 5.60)  # E: x
DOOR_SCRATCH, DOOR_MICROSOFT = (0.32, 1.25), (1.64, 2.44)  # E: y
DOOR_META, DOOR_8, DOOR_DIRECTOR = (10.61, 11.46), (11.85, 12.74), (16.00, 16.85)  # E: x
X_APPLE_E = 11.20  # E: Apple glass beside the passage
Y_PASSAGE = (-3.70, -2.51)  # E: glass of Apple and of Scratch on both sides of the passage
X_COWORK = 13.20  # E: door wall of the co-working space; the passage is 2.0-2.2 m long
X_DIR_GLASS = 18.90  # E: glass of the Director room steps back here

# rooms as (x0, x1, y0, y1) between the inner wall faces
CLAUDE = (3.00, 7.50, Y_STREET, Y_S - 0.10)
APPLE = (7.62, 13.08, Y_STREET, Y_S - 0.10)
SCRATCH = (12.50, X_E, -2.56, 1.39)
MICROSOFT = (12.50, X_E, 1.51, 5.05)
GOOGLE = (4.66, 8.58, -0.60, 5.15)
OPENAI = (1.28, 4.54, -0.60, 5.15)
META = (X_META_W, 11.60, 6.40, Y_ROOMS_N)
ROOM8 = (11.72, 15.74, 6.40, Y_ROOMS_N)
DIRECTOR = (15.86, X_E, 6.40, Y_ROOMS_N)

# co-working / study room, own frame: its corridor side looks to +y, the street is at y1
EAST = (10.23, 0.10)
STUDY = dict(x0=-9.37, x1=-2.97, y0=2.80, y1=8.80)  # E 6.4 x 6.0 +-0.7

# kitchen, own frame: x = X_KITCHEN is the door wall at the west end of the main corridor
WEST = (11.51, -0.67)
X_KITCHEN = 10.35  # E: kitchen door wall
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
N_BAYS = 5  # U: the front of the academy covers the rooms behind it; photos show three bays
FACADE_X = (-12.60, BAY_X0 + N_BAYS * BAY)  # U: both ends
LIGHTWELL = (X_E + 0.19, FACADE_X[1] - 0.20, Y_STREET, Y_BACK)  # U: open strip that the east windows look into
X_GAP = -5.05  # E: joint between the academy building and its western neighbour (photo 12)
NEIGHBOUR = dict(glass_x=-5.31, dy=-1.0, dz=-0.13)  # E: the neighbour steps forward and sits slightly lower
UPPER_GLASS_TOP = 7.55  # E
ROOF_TOP = 9.15  # E


def east(x, y):
    """Frame of the co-working space -> plan."""
    return (round(EAST[0] - x, 4), round(EAST[1] - y, 4))


def west(x, y):
    """Frame of the kitchen -> plan."""
    return (round(WEST[0] - x, 4), round(WEST[1] - y, 4))
