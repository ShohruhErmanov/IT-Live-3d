"""How the receptionist moves. Pure mathematics without a scene; `build_receptionist.py` writes the clips into the model.

The walk follows measured people, not a drawn cycle (sources and measurements: docs/BLENDER_CHARACTER_PIPELINE.md, "Motion"):
hip, knee and ankle angles come from published regressions for a woman of 28 at the speed of the clip, the movement of pelvis, chest
and head from slow-motion footage. The shoes are solved backwards: what stands on the floor does not slide.

Room: X = her left, -Y = forward, Z = up. Angles in degrees; positive pitch: leaning forward, toes down, chin down.
"""

import math

import numpy as np
from mathutils import Matrix, Vector

SIDES = {"l": 1, "r": -1}

# ---- Curves ----------------------------------------------------------------------------------------------------------


def ease(t):
    """Movements of a hand towards a goal have this speed (minimum jerk)."""
    t = min(max(t, 0.0), 1.0)
    return t * t * t * (t * (t * 6 - 15) + 10)


def pulse(t, start, end, soft=0.35):
    return ease((t - start) / soft) * ease((end - t) / soft)


def wave(t, period, shift=0.0):
    return math.sin(2 * math.pi * (t / period + shift))


def cyclic(keys, x):
    """Smooth periodic curve through (share of the cycle, value) without overshooting."""
    xs, ys = np.array(keys, dtype=float).T
    n = len(xs)
    steps = np.diff(np.r_[xs, xs[0] + 1])
    slopes = np.diff(np.r_[ys, ys[0]]) / steps
    tangents = np.zeros(n)
    for i in range(n):
        a, b, ha, hb = slopes[i - 1], slopes[i], steps[i - 1], steps[i]
        if a * b > 0:
            tangents[i] = 3 * (ha + hb) / ((2 * hb + ha) / a + (hb + 2 * ha) / b)
    x = (x - xs[0]) % 1 + xs[0]
    i = min(max(int(np.searchsorted(xs, x, "right")) - 1, 0), n - 1)
    t, h, j = (x - xs[i]) / steps[i], steps[i], (i + 1) % n
    return float(
        (1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * h * tangents[i]
        + t * t * (3 - 2 * t) * ys[j] + t * t * (t - 1) * h * tangents[j]
    )


def spline(keys, x):
    """Periodic cubic spline: for joints, which never change their speed at once."""
    xs, ys = np.array(keys, dtype=float).T
    n = len(xs)
    h = np.diff(np.r_[xs, xs[0] + 1])
    d = np.diff(np.r_[ys, ys[0]]) / h
    matrix, right = np.zeros((n, n)), np.zeros(n)
    for i in range(n):
        matrix[i, i - 1] += h[i]
        matrix[i, i] += 2 * (h[i] + h[i - 1])
        matrix[i, (i + 1) % n] += h[i - 1]
        right[i] = 3 * (h[i] * d[i - 1] + h[i - 1] * d[i])
    m = np.linalg.solve(matrix, right)
    x = (x - xs[0]) % 1 + xs[0]
    i = min(max(int(np.searchsorted(xs, x, "right")) - 1, 0), n - 1)
    t, j = (x - xs[i]) / h[i], (i + 1) % n
    return float(
        (1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * h[i] * m[i]
        + t * t * (3 - 2 * t) * ys[j] + t * t * (t - 1) * h[i] * m[j]
    )


def between(v, a, b, ma, mb):
    return (2 * v**3 - 3 * v**2 + 1) * a + (v**3 - 2 * v**2 + v) * ma + (3 * v**2 - 2 * v**3) * b + (v**3 - v**2) * mb


# ---- Measured people -------------------------------------------------------------------------------------------------


def measured_angles(speed, age=28, bmi=21, leg=0.85):
    """
    Thigh against the pelvis, knee and ankle over one cycle, which begins when the heel touches the floor. Regressions of Moissenet,
    Leboeuf and Armand (Scientific Reports 2019, table 2) for a woman; the knee is kept a little bent, as it is in every shoe.
    """
    s = speed / math.sqrt(9.81 * leg)
    hip = [
        (1, 9.17 + 20.45 * s - 0.039 * age + 0.47 * bmi),
        (37.0 - 10.9 * s, -5.7 + 7.02 * s - 0.0345 * age + 0.304 * bmi),
        (58.45 - 14.77 * s + 0.083 * bmi, -11.95 - 17.1 * s - 0.0655 * age + 0.464 * bmi),
        (73.5 - 21.8 * s, 2.73 - 29.6 * s - 0.038 * age + 0.35 * bmi),
        (90.0 - 3.16 * s, 17.77 + 13.8 * s - 0.062 * age + 0.28 * bmi),
    ]
    knee = [
        (1, 4.0),
        (12.08 + 6.61 * s - 0.0234 * age, max(11.0, -8.6 + 31.36 * s + 0.109 * age + 0.117 * bmi)),
        (34.9 + 4.54 * s + 0.0395 * age, 4.0),
        (56.0 - 16.3 * s, 6.5),
        (73.5 - 21.8 * s, 35.5 - 12.3 * s + 0.03 * age + 0.198 * bmi),
        (77.07 - 7.49 * s, 41.6 + 21.7 * s + 0.166 * bmi),
        (94.3 - 5.55 * s, 9.0),
    ]
    ankle = [
        (1, -1.22),
        (7.2, -4.6 + 4.02 * s - 0.0965 * bmi),
        (37.0 - 10.9 * s, 7.0 + 1.04 * s - 0.0086 * age + 0.079 * bmi),
        (51.8 - 14.4 * s + 0.058 * age, 13.45 - 2.4 * s + 0.03 * age + 0.0765 * bmi),
        (72.1 - 15.7 * s + 0.02 * age, -9.3 - 15.6 * s),
        (84.8 + 0.016 * age - 0.047 * bmi, 7.43 - 2.86 * s - 0.033 * age),
    ]
    return tuple([(at / 100, angle) for at, angle in curve] for curve in (hip, knee, ankle))


# ---- Walking ---------------------------------------------------------------------------------------------------------


class Gait:
    """
    One cycle of steps on the level. Everything that the measurements leave open (height and place of the pelvis, roll of the foot) was
    fitted so that the joints stay as close as possible to `measured_angles` while the shoes stand still on the floor.
    """

    def __init__(self, speed, cycle, stance, touch, height, bob, top, tilt, surge, pitch, heel):
        self.speed, self.cycle, self.stance = speed, cycle, stance
        self.stride = speed * cycle
        #: Place of the ankle ahead of the hip when the heel touches the floor.
        self.touch = touch
        self.height, self.bob, self.top, self.surge = height, bob, top, surge
        hip, self.knee, self.ankle = measured_angles(speed)
        self.hip = [(at, angle - tilt) for at, angle in hip]
        a, b, c, d, e, f, g = pitch
        self.pitch = [
            (0, heel), (0.045, heel * 0.5), (0.09, heel * 0.1), (0.13, 0), (0.30, 0), (0.36, a * 0.25), (0.44, a), (0.52, b),
            (0.58, c), (stance + 0.005, d), (stance + 0.05, e), (0.78, f), (0.86, g), (0.93, heel * 0.75),
        ]


#: Speeds in metres per second, times in seconds. WALK_CLIPS in packages/scene-config/src/character.ts repeats speed and cycle.
WALK = Gait(
    speed=1.15, cycle=1.08, stance=0.63, touch=0.2814, height=0.8415, bob=0.0204, top=0.2408, tilt=6.96, surge=0.012,
    pitch=(4.1, 16.5, 34.4, 60.1, 68.0, 39.2, 0.8), heel=-19.6,
)
STROLL = Gait(
    speed=0.55, cycle=1.42, stance=0.66, touch=0.1721, height=0.8559, bob=0.009, top=0.24, tilt=4.99, surge=-0.0064,
    pitch=(2.2, 10.5, 21.0, 46.5, 40.8, 34.5, 2.6), heel=-13.0,
)

#: Two treads of the staircase per cycle (plan.py: GOING, RISER).
STAIR_GOING, STAIR_RISER = 0.28, 0.1652
STAIR_STANCE, STAIR_TOUCH = 0.62, 0.153
#: Pitch of the shoe over the cycle, by "goes up".
STAIR_PITCH = {
    True: [(0, 4), (0.08, 0), (0.36, 0), (0.48, 8), (0.56, 20), (0.62, 34), (0.68, 40), (0.80, 22), (0.92, 6)],
    False: [(0, 17), (0.09, 0), (0.30, 0), (0.42, 9), (0.54, 26), (0.62, 38), (0.70, 30), (0.82, 8), (0.93, 15)],
}


class Body:
    """Knows the skeleton and turns movements of pelvis, chest, head, hands and shoes into rotations of its bones."""

    #: Points of the sole beside the ankle in the resting pose: end of the heel, ball of the foot, tip of the shoe (Y, Z of the room).
    SOLE = ((0.012, 0.003), (-0.150, -0.019), (-0.205, -0.012))

    def __init__(self, bones, parent, rest, head):
        self.bones, self.parent, self.rest, self.head = bones, parent, rest, head
        self.palm = {s: rest[f"hand_{s}"].transposed() @ self._palm_normal(s) for s in SIDES}
        thigh, calf, foot = (head[f"{n}_l"] for n in ("thigh", "calf", "foot"))
        self.long, self.short = (calf - thigh).length, (foot - calf).length
        heel, ball = self.SOLE[0], self.SOLE[1]
        #: The model stands on slightly raised heels; this turn puts the sole flat on the floor.
        self.flat = math.degrees(math.atan2(ball[1] - heel[1], heel[0] - ball[0]))
        self.sole = [self._turned(-(y - foot.y), z - foot.z, self.flat) for y, z in self.SOLE]
        self.ankle = -self.sole[1][1]
        #: Where the ankles stand, a little closer together than in the A-pose of the model.
        self.stand = {s: Vector((0.088 * sign, foot.y + 0.012 * (1 if s == "l" else -1), self.ankle)) for s, sign in SIDES.items()}

    @staticmethod
    def _turned(forward, up, pitch):
        c, s = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
        return forward * c + up * s, up * c - forward * s

    def _palm_normal(self, side):
        a = self.head[f"index_01_{side}"] - self.head[f"hand_{side}"]
        b = self.head[f"pinky_01_{side}"] - self.head[f"hand_{side}"]
        return (a.cross(b) * -SIDES[side]).normalized()

    # ---- Feet of a step cycle

    def _on_floor(self, gait, u, pitch):
        """Ankle (ahead of the hip, above the floor) while the shoe rolls from the heel over the ball to its tip."""
        heel, ball, tip = self.sole
        if pitch < 0:
            at = self._turned(*heel, pitch)
            return gait.touch - gait.stride * u + heel[0] - at[0], -at[1]
        toe = (tip[0] - ball[0], tip[1] - ball[1])
        rolled = self._turned(*toe, self.toes(pitch))
        at = self._turned(*ball, pitch)
        return gait.touch - gait.stride * u + ball[0] + toe[0] - rolled[0] - at[0], toe[1] - rolled[1] - at[1]

    @staticmethod
    def toes(pitch):
        """The front of the shoe stays on the floor when the heel rises, and follows at the end of the push."""
        return 0.62 * 4 * math.log1p(math.exp((pitch - 28) / 4)) if pitch > 0 else pitch

    def _hip(self, gait, u):
        turn = 4 * math.pi * (u - gait.top)
        return gait.surge * math.sin(turn), gait.height + gait.bob * math.cos(turn)

    def step(self, gait, u):
        """Ankle (ahead, up), pitch of the foot and of the toes at a share of the cycle after the touch of the heel."""
        u %= 1.0
        pitch = cyclic(gait.pitch, u)
        if u < gait.stance:
            return (*self._on_floor(gait, u, pitch), pitch, self.toes(pitch))
        # Through the air on the way that the measured angles give, joined to both ends without a jerk.
        share, small = 1 - gait.stance, 1e-3
        v = (u - gait.stance) / share

        def measured(at):
            thigh = math.radians(spline(gait.hip, at))
            shin = thigh - math.radians(spline(gait.knee, at))
            ahead, up = self._hip(gait, at)
            return (
                ahead + self.long * math.sin(thigh) + self.short * math.sin(shin),
                up - self.long * math.cos(thigh) - self.short * math.cos(shin),
            )

        def missing(at):
            floor, free = self._on_floor(gait, at, cyclic(gait.pitch, at)), measured(at)
            return np.array(floor) - np.array(free)

        off, on = missing(gait.stance), missing(0.0)
        out = (off - missing(gait.stance - small)) / small * share
        down = (missing(small) - on) / small * share * 0.5
        ahead, up = np.array(measured(u)) + between(v, off, on, out, down)
        lowest = up + min(self._turned(*point, pitch)[1] for point in (self.sole if v > 0.15 else self.sole[:2]))
        arch = math.sin(math.pi * v)
        need = 0.012 * arch**0.8 - lowest
        up += 0.004 * math.log1p(math.exp(min(max(need / 0.004, -40), 40))) * arch**0.5
        toes = self.toes(pitch)
        return ahead, up, pitch, toes + (pitch - toes) * ease(v / 0.3)

    def stair_step(self, u, up):
        """The same on the staircase: a whole shoe on every tread, over the edge on the way up, toes first on the way down."""
        u %= 1.0
        stride, slope = 2 * STAIR_GOING, STAIR_RISER / STAIR_GOING * (1 if up else -1)
        keys = STAIR_PITCH[up]
        pitch = cyclic(keys, u)

        def floor(at, tilt):
            ball = self.sole[1]
            turned = self._turned(*ball, tilt)
            ahead = STAIR_TOUCH - self.reach_of_ball - stride * at
            # The body moves along the slope, therefore the tread moves down (or up) steadily below it.
            return ahead + ball[0] - turned[0], -turned[1] + (STAIR_TOUCH - stride * at) * slope

        if u < STAIR_STANCE:
            return (*floor(u, pitch), pitch, 0.0)
        share, small = 1 - STAIR_STANCE, 1e-3
        v = (u - STAIR_STANCE) / share
        at = lambda x: np.array(floor(x, cyclic(keys, x)))
        a, b = at(STAIR_STANCE - 1e-9), at(0.0)
        ma = (a - at(STAIR_STANCE - small)) / small * share
        mb = np.array([-stride * share * 0.4, 0.0])
        ahead = between(v, a[0], b[0], ma[0], mb[0])
        # Up: high above the next tread before it gets there. Down: forward first, then down.
        rise = ease(v * 1.45) if up else ease(v * 1.5 - 0.5)
        height = a[1] + (b[1] - a[1]) * rise + ma[1] * v * (1 - v) ** 3 + (0.075 if up else 0.045) * math.sin(math.pi * v) ** 2
        return ahead, height, pitch, pitch * ease(v / 0.3)

    @property
    def reach_of_ball(self):
        """Distance of the middle of the shoe from the ankle."""
        return (self.sole[0][0] + self.sole[2][0]) / 2

    # ---- Skeleton

    def _leg(self, side, hip, foot, pitch, toes, yaw):
        """Two bones between hip and ankle; the knee points where the shoe points."""
        way = foot - hip
        reach = min(way.length, (self.long + self.short) * 0.9996)
        line = way.normalized()
        toe_out = Matrix.Rotation(math.radians(yaw), 3, "Z")
        front = toe_out @ Vector((0, -1, 0))
        axis = front.cross(line).normalized()  # knees bend around it
        front = line.cross(axis)
        bend = (self.long**2 + reach**2 - self.short**2) / (2 * self.long * reach)
        angle = math.acos(min(1, max(-1, bend)))
        thigh = (line * math.cos(angle) + front * math.sin(angle)).normalized()
        knee = hip + thigh * self.long
        shin = (hip + line * reach - knee).normalized()

        def turned(name, end, direction):
            old = (self.head[end] - self.head[name]).normalized()
            side_axis = Vector((1, 0, 0))
            side_axis = (side_axis - old * side_axis.dot(old)).normalized()
            across = -axis if axis.x < 0 else axis
            across = (across - direction * across.dot(direction)).normalized()
            before = Matrix((old, side_axis, old.cross(side_axis))).transposed()
            after = Matrix((direction, across, direction.cross(across))).transposed()
            return after @ before.transposed() @ self.rest[name]

        level = lambda angle: toe_out @ Matrix.Rotation(math.radians(self.flat + angle), 3, "X")
        # In the resting pose the shoes point outwards by themselves.
        return {
            f"thigh_{side}": turned(f"thigh_{side}", f"calf_{side}", thigh),
            f"calf_{side}": turned(f"calf_{side}", f"foot_{side}", shin),
            f"foot_{side}": level(pitch) @ self.rest[f"foot_{side}"],
            f"ball_{side}": level(toes) @ self.rest[f"ball_{side}"],
        }

    def solve(self, trunk, arms, feet):
        """
        Rotation of every bone and the place of the pelvis.
        trunk: "place" (X, Y, height of the hips) and (pitch, roll, yaw) of "pelvis", "chest" and "head" in the room; "shrug" optional.
        feet: per side (ankle in the room, pitch, pitch of the toes, yaw).
        """
        rest, head = self.rest, self.head

        def turn(angles):
            pitch, roll, yaw = (math.radians(a) for a in angles)
            return Matrix.Rotation(yaw, 3, "Z") @ Matrix.Rotation(roll, 3, "Y") @ Matrix.Rotation(pitch, 3, "X")

        pelvis, chest, skull = trunk["pelvis"], trunk["chest"], trunk["head"]
        mix = lambda a, b, t: tuple(x + (y - x) * t for x, y in zip(a, b))
        fixed = {
            "pelvis": turn(pelvis), "spine_01": turn(mix(pelvis, chest, 0.3)), "spine_02": turn(mix(pelvis, chest, 0.65)),
            "spine_03": turn(chest), "neck_01": turn(mix(chest, skull, 0.45)), "Head": turn(skull),
        }
        hips = (head["thigh_l"] + head["thigh_r"]) / 2
        place = trunk["place"]
        # The place is given for the middle between both hips.
        pelvis_at = Vector((place[0], hips.y + place[1], place[2])) + fixed["pelvis"] @ (head["pelvis"] - hips)
        legs = {}
        for side in SIDES:
            hip = pelvis_at + fixed["pelvis"] @ (head[f"thigh_{side}"] - head["pelvis"])
            legs.update(self._leg(side, hip, *feet[side]))

        posed, basis = {}, {}

        def aim(carried, direction):
            axis = (carried @ Vector((0, 1, 0))).normalized()
            return axis.rotation_difference(direction).to_matrix() @ carried

        shrug = trunk.get("shrug", {"l": 0, "r": 0})
        for name in self.bones:
            parent = self.parent[name]
            carried = posed[parent] @ (rest[parent].transposed() @ rest[name]) if parent else rest[name].copy()
            result = carried
            base, _, side = name.rpartition("_")
            if name in fixed:
                result = fixed[name] @ rest[name]
            elif name in legs:
                result = legs[name]
            elif side in SIDES and base == "clavicle":
                result = Matrix.Rotation(math.radians(-shrug[side] * SIDES[side]), 3, "Y") @ carried
            elif side in SIDES and base in ("upperarm", "lowerarm", "hand"):
                mirror = SIDES[side]
                directions = [Vector((d.x * mirror, d.y, d.z)) for d in arms[side][:4]]
                # Arms belong to the chest: they come along when it turns.
                follow = Matrix.Rotation(math.radians(chest[2]), 3, "Z")
                directions = [follow @ d for d in directions]
                index = ("upperarm", "lowerarm", "hand").index(base)
                result = aim(carried, directions[index])
                if base != "upperarm":
                    axis = (result @ Vector((0, 1, 0))).normalized()
                    # The forearm takes part of the turn of the hand, otherwise the sleeve would wring at the wrist.
                    probe = result
                    if base == "lowerarm":
                        probe = result @ (rest[name].transposed() @ rest[f"hand_{side}"])
                    angle = twist_between(probe, axis, self.palm[side], directions[3])
                    result = Matrix.Rotation(angle * (0.55 if base == "lowerarm" else 1), 3, axis) @ result
            elif side in SIDES and base.endswith(("_01", "_02", "_03")):
                curl = arms[side][4]
                thumb = base.startswith("thumb")
                more = 0.45 if thumb else 1 + 0.12 * ("index", "middle", "ring", "pinky").index(base[:-3])
                angle = curl * more * (40 if base.endswith("_03") else 55)
                finger = (carried @ Vector((0, 1, 0))).normalized()
                axis = finger.cross(posed[f"hand_{side}"] @ self.palm[side])
                if axis.length > 1e-4 and not (thumb and base.endswith("_01")):
                    result = Matrix.Rotation(math.radians(angle), 3, axis.normalized()) @ carried
            posed[name] = result
            basis[name] = (carried.transposed() @ result).to_quaternion()
        return basis, rest["pelvis"].transposed() @ (pelvis_at - head["pelvis"])


def twist_between(matrix, axis, local, wanted):
    """Angle around `axis` that turns the local vector as far as possible towards `wanted`."""
    have = matrix @ local
    have = (have - axis * have.dot(axis)).normalized()
    want = (wanted - axis * wanted.dot(axis)).normalized()
    return math.atan2(axis.dot(have.cross(want)), have.dot(want))


# ---- Step clips ------------------------------------------------------------------------------------------------------
# t runs from 0 to 1 over the cycle. The left heel touches the floor at 0.25, the right one at 0.75.


def _vec(*values):
    return Vector(values).normalized()


def swinging_arms(t, amount, lean=0.0):
    """
    Each arm goes forward with the opposite leg. The elbow bends on the way forward only and the hand follows late, as in the
    footage; the size is that of a calm indoor walk (Mirelman et al. 2015: 50 degrees at 1.4 m/s, less when slower).
    """
    arms = {}
    for side, sign in SIDES.items():
        front = 0.75 if side == "l" else 0.25
        swing = lambda late: math.cos(2 * math.pi * (t - front - late))
        upper = math.radians(-5 + lean + 14.5 * amount * swing(0.0))
        fore = upper + math.radians(17 + 13 * amount * swing(0.05))
        hand = fore + math.radians(5 + 7 * amount * swing(0.10))
        inward = 0.03 + 0.05 * amount * swing(0.05)
        arms[side] = (
            _vec(0.15, -math.sin(upper), -math.cos(upper)), _vec(0.09 - inward, -math.sin(fore), -math.cos(fore)),
            _vec(0.02 - inward, -math.sin(hand), -math.cos(hand)), _vec(-1, 0.25, 0), 0.62 + 0.06 * swing(0.12),
        )
    return arms


def walking(body, gait, t):
    share = gait.speed / WALK.speed
    phase = 2 * math.pi * t
    middle = body.head["thigh_l"].y
    feet = {}
    for side, sign in SIDES.items():
        ahead, up, pitch, toes = body.step(gait, t - 0.25 * sign)
        # Heels land close to one line; the shoe swings past the other ankle.
        feet[side] = (Vector((0.048 * sign, middle - ahead, up)), pitch, toes, 4 * sign)
    # Left leg in front at 0.25: its hip is forward, a moment later the right side sinks while the left leg carries.
    yaw = -5 * share * math.sin(phase)
    left = math.sin(phase - 2 * math.pi * 0.14)
    surge, height = body._hip(gait, t - 0.25)
    trunk = {
        "place": (0.019 * math.sin(phase - 2 * math.pi * 0.31 + math.pi / 2), -surge, height),
        "pelvis": (2 + 0.8 * math.cos(2 * phase), -3.6 * share * left, yaw),
        "chest": (2.2 - 0.6 * math.cos(2 * phase - 0.6), 1.3 * share * left, 3.6 * share * math.sin(phase - 0.35)),
        # The head stays level and looks ahead while everything below it moves.
        "head": (1.5 + 0.7 * math.cos(2 * phase - 1.2), 0.4 * share * left, 0.5 * share * math.sin(phase - 0.6)),
        "shrug": {"l": 0.8 * math.cos(2 * phase), "r": 0.8 * math.cos(2 * phase)},
    }
    return body.solve(trunk, swinging_arms(t, 0.35 + 0.65 * share), feet)


def stairs(body, t, up):
    phase = 2 * math.pi * t
    middle = body.head["thigh_l"].y
    feet = {}
    for side, sign in SIDES.items():
        ahead, height, pitch, toes = body.stair_step(t - 0.25 * sign, up)
        feet[side] = (Vector((0.062 * sign, middle - ahead, height)), pitch, toes, 5 * sign)
    left = math.sin(phase - 2 * math.pi * 0.14)
    trunk = {
        "place": (0.021 * math.sin(phase - 2 * math.pi * 0.31 + math.pi / 2), -0.02 if up else 0.012,
                  (0.832 if up else 0.812) + 0.008 * math.cos(2 * phase - 4 * math.pi * 0.52)),
        "pelvis": (6 if up else 1, -3.2 * left, -3 * math.sin(phase)),
        "chest": (9 if up else 1.5, 1.2 * left, 2.4 * math.sin(phase - 0.35)),
        # Eyes on the next treads.
        "head": (9 if up else 11, 0.4 * left, 0.4 * math.sin(phase)),
    }
    return body.solve(trunk, swinging_arms(t, 0.55, 3 if up else 0), feet)


# ---- Standing and speaking -------------------------------------------------------------------------------------------

#: Directions of upper arm, forearm and hand, direction the palm faces, curl of the fingers. Written for the left arm;
#: +X points away from the body, -Y to the visitor.
ARMS = {
    "clasp": (_vec(0.24, -0.02, -1), _vec(-0.55, -0.86, -0.12), _vec(-0.95, -0.42, -0.12), _vec(0, 0.85, 0.5), 0.35),
    "open": (_vec(0.2, -0.2, -1), _vec(0.40, -1, 0.02), _vec(0.52, -1, 0.0), _vec(-0.45, -0.1, 1), 0.24),
    "low": (_vec(0.2, -0.1, -1), _vec(0.16, -1, -0.12), _vec(0.18, -1, -0.12), _vec(-0.8, -0.1, 0.75), 0.30),
    "wide": (_vec(0.34, -0.2, -0.95), _vec(0.72, -1, 0.02), _vec(0.9, -0.9, 0.0), _vec(-0.35, -0.25, 1), 0.18),
    "hold": (_vec(0.2, -0.26, -1), _vec(0.02, -1, 0.16), _vec(-0.02, -1, 0.2), _vec(-1, 0, 0.12), 0.26),
    "high": (_vec(0.28, -0.36, -0.95), _vec(0.26, -1, 0.34), _vec(0.34, -1, 0.3), _vec(-0.6, -0.25, 1), 0.2),
    "offer": (_vec(0.42, -0.5, -0.8), _vec(0.85, -0.75, 0.2), _vec(0.95, -0.6, 0.12), _vec(-0.1, -0.55, 1), 0.1),
    "wave": (_vec(0.55, -0.4, -0.55), _vec(0.12, -0.42, 1), _vec(0.05, -0.2, 1), _vec(0, -1, 0), 0.08),
    "chin": (_vec(-0.02, -0.42, -0.9), _vec(-0.36, -0.42, 1), _vec(-0.4, 0.25, 0.9), _vec(-0.2, 1, 0.1), 0.6),
    "support": (_vec(0.16, -0.12, -1), _vec(-0.86, -0.62, 0.06), _vec(-0.95, -0.2, 0.05), _vec(0, 0.7, -0.7), 0.3),
}


def blend(a, b, t):
    """Between two arm poses. Directions are interpolated, so hands move on arcs."""
    if t <= 0:
        return a
    if t >= 1:
        return b
    return tuple(x.slerp(y, t) if isinstance(x, Vector) else x + (y - x) * t for x, y in zip(a, b))


def keyed(keys, time):
    """Arm pose from a list of (second, name). The elbow leads, wrist and fingers arrive a moment later."""

    def at(moment):
        for (t0, a), (t1, b) in zip(keys, keys[1:]):
            if moment <= t1:
                return blend(ARMS[a], ARMS[b], ease((moment - t0) / (t1 - t0)))
        return ARMS[keys[-1][1]]

    lead, middle, late = at(time), at(time - 0.05), at(time - 0.10)
    return lead[0], middle[1], late[2], late[3], late[4]


def beat(arm, amount):
    """A small stress with forearm and hand, down and back."""
    upper, fore, hand, palm, curl = arm
    return upper, _vec(fore.x, fore.y, fore.z - 0.16 * amount), _vec(hand.x, hand.y, hand.z - 0.26 * amount), palm, curl


def beats(t, moments, length=0.42):
    """1 at the stressed moments: quickly down, slower back."""
    total = 0.0
    for moment in moments:
        x = (t - moment) / length
        if -0.4 < x < 1:
            total += ease((x + 0.4) / 0.4) if x < 0 else ease(1 - x)
    return total


def standing(body, t, seconds, arms, weight=0.0, chest=(0, 0, 0), head=(0, 0, 0), breath=4.0):
    """
    Both shoes stay on the floor, everything above them lives: breath, a slow sway of a few millimetres and the weight, which rests on the
    left (+1), on both (0) or on the right leg (-1). All periods divide the length of the clip, so that it can be repeated.
    """
    air = wave(t, seconds / max(1, round(seconds / breath)))
    drift = lambda n, shift: wave(t, seconds / n, shift)
    sway = 0.6 * drift(1, 0.1) + 0.4 * drift(3, 0.45)
    side = 0.026 * weight + 0.0025 * sway
    trunk = {
        "place": (side, 0.004 + 0.003 * drift(2, 0.3), 0.8605 - 0.0045 * abs(weight)),
        "pelvis": (1.0, -2.6 * weight, -2.0 * weight),
        "chest": (1.0 + chest[0] - 0.5 * air, 1.5 * weight + chest[1], 0.6 * weight + chest[2] + 0.4 * drift(1, 0.6)),
        "head": (1.0 + head[0] - 0.15 * air, 0.6 * weight + head[1] + 0.5 * drift(1, 0.35), head[2] + 0.7 * drift(1, 0.0)),
        "shrug": {"l": 0.5 * air, "r": 0.5 * air},
    }
    feet = {s: (body.stand[s], 0.0, 0.0, 7 * sign) for s, sign in SIDES.items()}
    return body.solve(trunk, arms, feet)


def shifted(t, keys):
    """Value of a list of (second, value) that rests at each value and changes softly before the next one."""
    for (t0, a, end), (t1, b, _) in zip(keys, keys[1:]):
        if t < t1:
            return a + (b - a) * ease((t - end) / max(1e-6, t1 - end))
    return keys[-1][1]


CLASP = {s: ARMS["clasp"] for s in SIDES}


def idle(body, t):
    # (reaches the value at, value, rests until)
    weight = shifted(t, [(0, 0.55, 3.6), (5.0, -0.6, 9.2), (10.6, 0.55, 12)])
    gaze = shifted(t, [(0, 0, 2.4), (2.8, 6, 4.0), (4.5, 0, 7.4), (7.9, -5, 9.0), (9.6, 0, 12)])
    return standing(body, t, 12, CLASP, weight, head=(0, 0.8 * wave(t, 12, 0.2), gaze))


def listening(body, t):
    nods = 5 * beats(t, [1.3, 1.85, 5.6], 0.5) + 3 * beats(t, [6.2], 0.45)
    tilt = shifted(t, [(0, 4, 3.4), (4.2, -2, 7.2), (8.2, 4, 9)])
    return standing(body, t, 9, CLASP, 0.35, chest=(2.5, 0, 0), head=(2.5 + nods, tilt, 0), breath=4.5)


def thinking(body, t):
    gaze = shifted(t, [(0, -9, 2.6), (3.2, -4, 5.0), (5.7, -9, 6)])
    arms = {"r": ARMS["chin"], "l": ARMS["support"]}
    return standing(body, t, 6, arms, -0.5, chest=(1, 0, -1), head=(-3, -4, gaze), breath=3)


def talking(body, t):
    """Moves for a second, holds, comes to rest: the rhythm of a real speaker, not a steady swing."""
    both = [1.55, 2.3]
    single = [6.0, 6.75]
    left = keyed([(0, "clasp"), (0.55, "clasp"), (1.1, "open"), (2.9, "open"), (3.5, "clasp"), (9.0, "clasp"), (9.5, "low"),
                  (10.6, "low"), (11.2, "clasp"), (12, "clasp")], t)
    right = keyed([(0, "clasp"), (0.6, "clasp"), (1.15, "open"), (2.9, "open"), (3.5, "clasp"), (5.0, "clasp"), (5.5, "hold"),
                   (7.3, "open"), (7.7, "open"), (8.3, "clasp"), (12, "clasp")], t)
    left = beat(left, beats(t, both + [10.0]))
    right = beat(right, beats(t, both + single))
    nods = beats(t, [1.5, 5.95, 9.9], 0.5)
    weight = shifted(t, [(0, 0.3, 3.8), (5.2, -0.5, 8.6), (10.0, 0.3, 12)])
    tilt = shifted(t, [(0, 0, 0.8), (1.4, 2, 4.6), (5.6, -2.5, 8.6), (9.6, 1, 11), (11.8, 0, 12)])
    turn = shifted(t, [(0, 0, 0.7), (1.3, 1.5, 4.7), (5.7, -3, 8.0), (9.0, 0, 12)])
    return standing(body, t, 12, {"l": left, "r": right}, weight, chest=(1 + nods, 0, turn), head=(3.2 * nods, tilt, turn * 0.6))


def explaining(body, t):
    left = keyed([(0, "low"), (0.8, "low"), (1.3, "wide"), (3.1, "wide"), (3.7, "low"), (6.2, "low"), (6.7, "high"), (8.0, "open"),
                  (9.2, "open"), (9.9, "low"), (12, "low")], t)
    right = keyed([(0, "low"), (0.85, "low"), (1.35, "wide"), (3.1, "wide"), (3.7, "hold"), (5.4, "hold"), (6.0, "low"), (8.6, "low"),
                   (9.1, "open"), (10.7, "open"), (11.4, "low"), (12, "low")], t)
    left = beat(left, beats(t, [1.9, 2.6, 7.2, 8.5]))
    right = beat(right, beats(t, [1.9, 4.2, 4.95, 9.6, 10.3]))
    nods = beats(t, [1.85, 4.15, 7.15, 9.55], 0.5)
    weight = shifted(t, [(0, -0.4, 2.8), (4.0, 0.45, 7.8), (9.0, -0.4, 12)])
    tilt = shifted(t, [(0, 0, 0.9), (1.5, -2, 3.2), (4.0, 2, 6.2), (6.9, -1, 8.6), (9.4, 2, 10.8), (11.6, 0, 12)])
    turn = shifted(t, [(0, 0, 0.9), (1.5, 1, 3.2), (4.1, -4, 5.6), (6.6, 4, 8.2), (9.2, -2, 10.6), (11.6, 0, 12)])
    return standing(body, t, 12, {"l": left, "r": right}, weight, chest=(1.5 + nods, 0, turn), head=(3 * nods, tilt, turn * 0.6))


def waved(t, start, end, arm):
    """Side to side from the elbow while the hand is up; the hand trails behind the forearm."""
    size = pulse(t, start, end, 0.35)
    swing = math.sin((t - start) * 2 * math.pi * 1.55) * size * 0.27
    late = math.sin((t - start - 0.07) * 2 * math.pi * 1.55) * size * 0.40
    upper, fore, hand, palm, curl = arm
    return upper, _vec(fore.x + swing, fore.y, fore.z), _vec(hand.x + late, hand.y, hand.z), palm, curl


def waving(body, t):
    right = waved(t, 0.5, 1.9, keyed([(0, "clasp"), (0.6, "wave"), (1.8, "wave"), (2.45, "clasp"), (2.6, "clasp")], t))
    up = pulse(t, 0.05, 2.4, 0.5)
    return standing(body, t, 2.6, {"l": ARMS["clasp"], "r": right}, 0.4 * up, chest=(0, 1.0 * up, 0), head=(-1.5 * up, 4 * up, 0),
                    breath=2.6)


def greeting(body, t):
    right = waved(t, 0.55, 1.85, keyed([(0, "clasp"), (0.6, "wave"), (1.75, "wave"), (2.5, "open"), (3.2, "open"), (3.85, "clasp"),
                                        (4, "clasp")], t))
    left = keyed([(0, "clasp"), (1.95, "clasp"), (2.5, "open"), (3.2, "open"), (3.85, "clasp"), (4, "clasp")], t)
    up, bow = pulse(t, 0.05, 2.0, 0.5), pulse(t, 2.05, 3.5, 0.5)
    return standing(body, t, 4, {"l": left, "r": right}, 0.4 * up, chest=(3 * bow, up, 0), head=(6 * bow - 1.5 * up, 4 * up, 0))


def goodbye(body, t):
    bow, up = pulse(t, 0.05, 1.25, 0.5), pulse(t, 1.25, 3.2, 0.5)
    right = waved(t, 1.6, 2.8, keyed([(0, "clasp"), (1.0, "clasp"), (1.6, "wave"), (2.7, "wave"), (3.35, "clasp"), (3.5, "clasp")], t))
    return standing(body, t, 3.5, {"l": ARMS["clasp"], "r": right}, 0.4 * up, chest=(9 * bow, up, 0), head=(9 * bow, 4 * up, 0),
                    breath=3.5)


def pointing(body, t):
    """The eyes go to the thing first, then the arm; the eyes come back to the listener before the arm does."""
    left = keyed([(0, "clasp"), (0.2, "clasp"), (0.85, "offer"), (2.5, "offer"), (3.2, "clasp"), (3.4, "clasp")], t)
    left = beat(left, 0.5 * beats(t, [1.35]))
    shown, look = pulse(t, 0.12, 3.1, 0.65), ease(t / 0.5) * ease((2.35 - t) / 0.55)
    return standing(body, t, 3.4, {"l": left, "r": ARMS["clasp"]}, 0.5 * shown, chest=(0.5 * shown, 0, 8 * shown),
                    head=(0, 0, 24 * look + 3 * shown), breath=3.4)


#: Name: (function of the body and the second, length in seconds).
CLIPS = {
    "idle": (idle, 12), "listening": (listening, 9), "thinking": (thinking, 6), "talking": (talking, 12),
    "explaining": (explaining, 12), "waving": (waving, 2.6), "greeting": (greeting, 4), "goodbye": (goodbye, 3.5),
    "pointing": (pointing, 3.4),
    "walking": (lambda body, t: walking(body, WALK, t / WALK.cycle), WALK.cycle),
    "strolling": (lambda body, t: walking(body, STROLL, t / STROLL.cycle), STROLL.cycle),
    "climbing": (lambda body, t: stairs(body, t, True), 1), "descending": (lambda body, t: stairs(body, t, False), 1),
}
