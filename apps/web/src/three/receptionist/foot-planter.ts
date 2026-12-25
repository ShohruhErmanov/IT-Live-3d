import { HEEL_FROM_ANKLE } from '@itla/scene-config';
import { MathUtils, type Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';

const SIDES = ['l', 'r'] as const;
type Side = (typeof SIDES)[number];

/** Where both feet are in the step cycle: 0 = the heel touches the floor. */
export interface Steps {
  u: Record<Side, number>;
  /** Share of the cycle that a foot stays on the floor. */
  stance: number;
  /** 0 = still stands, 1 = the walking clips move her alone. */
  going: number;
}

/** Standing: a foot that is this far from its place under the body is set down anew. Smaller errors only once she is at rest. */
const STEP_AT = { metres: 0.09, radians: 0.42 } as const;
const REST_AT = { metres: 0.018, radians: 0.07, after: 0.18 } as const;
const STEP_S = 0.42;
/** Turning, she puts the foot a little ahead of the body, which follows over it. */
const LEAD_S = 0.24;
const MAX_LEAD = 0.4;
const MAX_TWIST = 0.8;
/** A longer correction would be a leap, so a foot is rather moved to its new place. */
const MAX_OFFSET_M = 0.45;
/** The body leans over the foot that carries it while the other one is in the air. */
const WEIGHT_SHIFT_M = 0.028;
const REACH = 0.9985;
const RISE_SPRING = 32;

interface Foot {
  thigh: Object3D;
  calf: Object3D;
  foot: Object3D;
  ball: Object3D;
  /** End of the heel and ball of the foot, seen from the ankle. */
  heel: Vector3;
  toe: Vector3;
  length: { thigh: number; calf: number };
  /** Difference between the place the clip wants and the place on the floor. */
  offset: Vector3;
  twist: number;
  /** Null while it stands. Otherwise share of the way through the air that is left (1 to 0). */
  air: { left: number; from: { x: number; z: number; twist: number }; step: boolean } | null;
  /** Metres the shoe is above the place the clip gives it, and how fast that changes. */
  rise: number;
  riseSpeed: number;
  /** Ankle in the last frame, as it was drawn. */
  at: Vector3;
  turn: Quaternion;
}

const UP = new Vector3(0, 1, 0);
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Keeps the shoes where they touch the floor. The clips know nothing of curves, of starting, stopping and turning around; without this the
 * feet would slide in all these moments. A standing shoe holds its place in the building and the leg is bent to reach it; in the air it
 * returns to the way of the clip. While she stands, feet that no longer fit below the body are moved one after the other in small steps.
 */
export class FootPlanter {
  private readonly feet: Record<Side, Foot>;
  private readonly pelvis: Object3D;
  private readonly shift = new Vector3();
  private readonly lean = new Vector3();
  private readonly leanSpeed = new Vector3();
  private readonly drop = new Vector3();
  private readonly dropSpeed = new Vector3();
  private readonly inertia = new Vector3();
  private readonly inertiaSpeed = new Vector3();
  private readonly velocity = new Vector3();
  private readonly lastVelocity = new Vector3();
  private readonly before = new Vector3();
  private restFor = 0;
  private turnRate = 0;
  private facing: number | null = null;
  private readonly rootAt = new Vector3();

  /** Null for a model without such legs; it then simply plays its clips. */
  static for(root: Object3D, bones: readonly Bone[], inverses: readonly Matrix4[]): FootPlanter | null {
    const names = ['pelvis', ...SIDES.flatMap((s) => [`thigh_${s}`, `calf_${s}`, `foot_${s}`, `ball_${s}`])];
    return names.every((name) => bones.some((b) => b.name === name))
      ? new FootPlanter(root, bones, inverses)
      : null;
  }

  private constructor(
    private readonly root: Object3D,
    bones: readonly Bone[],
    inverses: readonly Matrix4[],
  ) {
    const bone = (name: string) => bones.find((b) => b.name === name)!;
    this.pelvis = bone('pelvis');
    this.feet = Object.fromEntries(
      SIDES.map((side): [Side, Foot] => {
        const [thigh, calf, foot, ball] = ['thigh', 'calf', 'foot', 'ball'].map((n) =>
          bone(`${n}_${side}`),
        ) as [Bone, Bone, Bone, Bone];
        // Only the direction may be read from the bind matrices: compression stores every mesh, and them with it, in a scale of its own.
        const rest = new Quaternion();
        inverses[bones.indexOf(foot)]!.clone().invert().decompose(new Vector3(), rest, new Vector3());
        return [
          side,
          {
            thigh,
            calf,
            foot,
            ball,
            heel: new Vector3(0, -HEEL_FROM_ANKLE.down, -HEEL_FROM_ANKLE.back).applyQuaternion(rest.invert()),
            toe: ball.position.clone(),
            length: { thigh: calf.position.length(), calf: foot.position.length() },
            offset: new Vector3(),
            twist: 0,
            air: null,
            rise: 0,
            riseSpeed: 0,
            at: new Vector3(),
            turn: new Quaternion(),
          },
        ];
      }),
    ) as Record<Side, Foot>;
  }

  /** Bones that are bent here; their pose from the clip has to be put back before the next frame. */
  get bones(): Object3D[] {
    return [this.pelvis, ...SIDES.flatMap((s) => [this.feet[s].thigh, this.feet[s].calf, this.feet[s].foot])];
  }

  /** She was not drawn or was put somewhere else: the feet start below the body again. */
  reset(): void {
    this.facing = null;
  }

  /**
   * Call it after the clips have been applied.
   *
   * @param steps null while she stands
   */
  update(dt: number, steps: Steps | null): void {
    const { root } = this;
    root.updateWorldMatrix(true, true);
    const origin = v0.setFromMatrixPosition(root.matrixWorld);
    root.getWorldQuaternion(q0);
    const facing = Math.atan2(2 * (q0.w * q0.y + q0.x * q0.z), 1 - 2 * (q0.y * q0.y + q0.x * q0.x));
    const moved = this.rootAt.distanceTo(origin);
    const isNew = this.facing === null || moved > 0.5;
    const turned = isNew ? 0 : wrap(facing - this.facing!);
    this.facing = facing;
    this.rootAt.copy(origin);
    this.restFor = moved < 1e-4 && Math.abs(turned) < 1e-4 ? this.restFor + dt : 0;

    for (const side of SIDES) {
      const foot = this.feet[side];
      foot.foot.getWorldPosition(clipAt[side]);
      foot.foot.getWorldQuaternion(clipTurn[side]);
      if (!isNew) continue;
      foot.offset.set(0, 0, 0);
      foot.twist = 0;
      foot.air = null;
      foot.at.copy(clipAt[side]);
      foot.turn.copy(clipTurn[side]);
    }
    if (dt <= 0) return;
    this.turnRate = MathUtils.damp(this.turnRate, turned / dt, 12, dt);
    if (steps) this.walk(steps, turned);
    else this.stand(dt, turned);
    for (const side of SIDES) this.raise(side, steps, dt);

    // A body has weight: when the way changes its speed or begins to rise, the hips follow a moment later.
    this.velocity
      .copy(origin)
      .sub(isNew ? origin : this.before)
      .divideScalar(dt);
    if (isNew) {
      this.inertia.set(0, 0, 0);
      this.inertiaSpeed.set(0, 0, 0);
    } else {
      this.inertiaSpeed.sub(this.velocity).add(this.lastVelocity);
      spring(this.inertia, this.inertiaSpeed, ZERO, 9, dt);
      this.inertia.clampLength(0, 0.05);
    }
    this.lastVelocity.copy(this.velocity);
    this.before.copy(origin);

    // Weight over the foot that stays on the floor, but only for the small steps: the walking clips do this themselves.
    const lifted = SIDES.find((s) => this.feet[s].air?.step);
    const lean = v1.set(0, 0, 0);
    if (lifted) {
      lean
        .copy(this.feet[lifted === 'l' ? 'r' : 'l'].at)
        .sub(origin)
        .setY(0);
      if (lean.lengthSq() > 1e-6) lean.setLength(WEIGHT_SHIFT_M);
    }
    spring(this.lean, this.leanSpeed, lean, 9, dt);
    this.shift.copy(this.lean).add(this.inertia);

    // Hips come down as far as the legs need it to reach both places.
    let need = 0;
    for (const side of SIDES) {
      const { thigh, length } = this.feet[side];
      thigh.getWorldPosition(v2).add(this.shift);
      const target = this.target(side);
      const flat = Math.hypot(target.x - v2.x, target.z - v2.z);
      const long = (length.thigh + length.calf) * REACH;
      need = Math.max(need, v2.y - target.y - Math.sqrt(Math.max(1e-6, long * long - flat * flat)));
    }
    spring(this.drop, this.dropSpeed, v1.set(0, Math.min(need, 0.09), 0), 16, dt);
    const lower = lowered.copy(this.shift).sub(this.drop);
    if (lower.lengthSq() > 1e-10) {
      const parent = this.pelvis.parent!;
      parent.getWorldQuaternion(q0).invert();
      this.pelvis.position.add(v2.copy(lower).applyQuaternion(q0));
    }
    for (const side of SIDES) this.bend(side, lower);
  }

  private walk({ u, stance }: Steps, turned: number): void {
    for (const side of SIDES) {
      const foot = this.feet[side];
      const end = stance - 0.012;
      if (u[side] < end) {
        foot.air = null;
        this.hold(side, turned);
        continue;
      }
      const left = (1 - u[side]) / (1 - end);
      const before = foot.air && !foot.air.step ? foot.air.left : 1;
      const keep = before > 1e-6 ? Math.min(1, left / before) ** 1.7 : 0;
      foot.offset.multiplyScalar(keep);
      foot.twist *= keep;
      foot.air = { left, from: { x: 0, z: 0, twist: 0 }, step: false };
      this.remember(side);
    }
  }

  private stand(dt: number, turned: number): void {
    const inAir = SIDES.find((s) => this.feet[s].air);
    if (!inAir) {
      const resting = this.restFor > REST_AT.after;
      const limit = resting ? REST_AT : STEP_AT;
      const error = (side: Side) => {
        const { offset, twist } = this.feet[side];
        const size = Math.max(offset.length() / limit.metres, Math.abs(twist) / limit.radians);
        // Turning to the left begins with the left foot, otherwise the legs would cross.
        return size + (turned !== 0 && turned > 0 === (side === 'l') ? 0.35 : 0);
      };
      const next = error('l') >= error('r') ? 'l' : 'r';
      const { offset, twist } = this.feet[next];
      if (offset.length() > limit.metres || Math.abs(twist) > limit.radians) this.lift(next, 1);
    }
    for (const side of SIDES) {
      const foot = this.feet[side];
      const { air } = foot;
      if (!air) {
        this.hold(side, turned);
        continue;
      }
      // Arrived from walking with a foot in the air: it is simply set down.
      if (!air.step) this.lift(side, Math.max(0.35, Math.min(0.75, air.left)));
      const now = foot.air!;
      now.left = Math.max(0, now.left - dt / STEP_S);
      const share = smooth(1 - now.left);
      const lead = MathUtils.clamp(this.turnRate * LEAD_S, -MAX_LEAD, MAX_LEAD);
      foot.offset.set(now.from.x * (1 - share), 0, now.from.z * (1 - share));
      foot.twist = now.from.twist * (1 - share) + lead * share;
      if (now.left === 0) foot.air = null;
      this.remember(side);
    }
  }

  private lift(side: Side, left: number): void {
    const { offset, twist } = this.feet[side];
    // What is still missing at this moment of the step belongs to a larger way at its beginning.
    const rest = Math.max(0.05, 1 - smooth(1 - left));
    this.feet[side].air = {
      left,
      from: { x: offset.x / rest, z: offset.z / rest, twist: twist / rest },
      step: true,
    };
  }

  /** The point that carries, heel or ball, stays exactly where it was in the last frame. */
  private hold(side: Side, turned: number): void {
    const foot = this.feet[side];
    foot.twist = MathUtils.clamp(foot.twist - turned, -MAX_TWIST, MAX_TWIST);
    q1.setFromAxisAngle(UP, foot.twist).multiply(clipTurn[side]);
    const heel = v1.copy(foot.heel).applyQuaternion(q1);
    const toe = v2.copy(foot.toe).applyQuaternion(q1);
    const share = MathUtils.smoothstep(heel.y - toe.y, -0.04, -0.03);
    const point = v3.copy(foot.heel).lerp(foot.toe, share);
    const was = v1.copy(point).applyQuaternion(foot.turn).add(foot.at);
    point.applyQuaternion(q1);
    foot.offset.set(was.x - point.x - clipAt[side].x, 0, was.z - point.z - clipAt[side].z);
    if (foot.offset.length() > MAX_OFFSET_M) foot.offset.setLength(MAX_OFFSET_M);
    this.remember(side);
  }

  private remember(side: Side): void {
    const foot = this.feet[side];
    foot.turn.setFromAxisAngle(UP, foot.twist).multiply(clipTurn[side]);
    foot.at.copy(this.target(side));
  }

  /** Height of the small steps, and of the first and last ones of a walk, in which the clip hardly lifts the shoe yet. */
  private raise(side: Side, steps: Steps | null, dt: number): void {
    const foot = this.feet[side];
    let wanted = 0;
    if (foot.air) {
      const arc = Math.sin(Math.PI * foot.air.left);
      const { from, step } = foot.air;
      const way = Math.hypot(from.x, from.z) + Math.abs(from.twist) * 0.1;
      wanted =
        arc * (step ? MathUtils.clamp(0.022 + 0.16 * way, 0.022, 0.06) : 0.05 * (1 - (steps?.going ?? 1)));
    }
    const off = foot.rise - wanted;
    const push = (foot.riseSpeed + RISE_SPRING * off) * dt;
    const fade = Math.exp(-RISE_SPRING * dt);
    foot.rise = Math.max(0, wanted + (off + push) * fade);
    foot.riseSpeed = (foot.riseSpeed - RISE_SPRING * push) * fade;
  }

  /** Ankle of this frame in the building. */
  private target(side: Side): Vector3 {
    const { offset, rise } = this.feet[side];
    const at = targets[side].copy(clipAt[side]).add(offset);
    at.y += rise;
    return at;
  }

  /** Two bones reach for the ankle; the knee keeps the direction it has in the clip, turned half as far as the shoe. */
  private bend(side: Side, moved: Vector3): void {
    const { thigh, calf, foot, length, twist, turn } = this.feet[side];
    const target = this.target(side);
    const hip = thigh.getWorldPosition(v0);
    const knee = calf.getWorldPosition(v1);
    const ankle = v2.copy(clipAt[side]).add(moved);
    if (ankle.distanceToSquared(target) < 1e-9 && Math.abs(twist) < 1e-4) return;
    thigh.parent!.getWorldQuaternion(q0);
    thigh.getWorldQuaternion(qThigh);
    calf.getWorldQuaternion(qCalf);

    const line = v3.copy(target).sub(hip);
    const reach = Math.min(line.length(), (length.thigh + length.calf) * 0.9996);
    line.normalize();
    const oldThigh = v4.copy(knee).sub(hip).normalize();
    const oldCalf = v5.copy(ankle).sub(knee).normalize();
    // Direction in which the knee stands out of the line between hip and ankle; a straight leg would not have one.
    const pole = v6.copy(oldThigh).sub(oldCalf);
    const ahead = v7.set(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(q2));
    pole.addScaledVector(ahead, 0.15);
    pole.applyAxisAngle(UP, twist / 2);
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    const cos = (length.thigh ** 2 + reach ** 2 - length.calf ** 2) / (2 * length.thigh * reach);
    const angle = Math.acos(MathUtils.clamp(cos, -1, 1));
    const newThigh = v7.copy(line).multiplyScalar(Math.cos(angle)).addScaledVector(pole, Math.sin(angle));
    const newKnee = v8.copy(hip).addScaledVector(newThigh, length.thigh);
    const newCalf = v9.copy(hip).addScaledVector(line, reach).sub(newKnee).normalize();

    qThigh.premultiply(q1.setFromUnitVectors(oldThigh, newThigh));
    qCalf.premultiply(q1.setFromUnitVectors(oldCalf, newCalf));
    thigh.quaternion.copy(q0.invert()).multiply(qThigh);
    calf.quaternion.copy(qThigh.invert()).multiply(qCalf);
    foot.quaternion.copy(qCalf.invert()).multiply(turn);
  }
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

// Reused in every frame.
const [v0, v1, v2, v3, v4, v5, v6, v7, v8, v9] = Array.from({ length: 10 }, () => new Vector3()) as [
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
];
const [q0, q1, q2, qThigh, qCalf] = Array.from({ length: 5 }, () => new Quaternion()) as [
  Quaternion,
  Quaternion,
  Quaternion,
  Quaternion,
  Quaternion,
];
const ZERO = new Vector3();
const lowered = new Vector3();
const [s0, s1] = [new Vector3(), new Vector3()];

/** Critically damped spring in its exact form: the same at every frame rate, without overshooting. */
function spring(at: Vector3, speed: Vector3, target: Vector3, stiffness: number, dt: number): void {
  const off = s0.copy(at).sub(target);
  const push = s1.copy(speed).addScaledVector(off, stiffness).multiplyScalar(dt);
  const fade = Math.exp(-stiffness * dt);
  at.copy(target).addScaledVector(off.add(push), fade);
  speed.addScaledVector(push, -stiffness).multiplyScalar(fade);
}

const clipAt = { l: new Vector3(), r: new Vector3() };
const clipTurn = { l: new Quaternion(), r: new Quaternion() };
const targets = { l: new Vector3(), r: new Vector3() };
