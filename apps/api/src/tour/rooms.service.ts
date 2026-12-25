import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  GUIDED_TOUR,
  guidePoint,
  ROOM_REGISTRY,
  type GuidePointProblem,
  type TourStop,
} from '@itla/scene-config';
import {
  RoomInputSchema,
  type AdminRoom,
  type FloorPoint,
  type LocalizedText,
  type RoomId,
  type RoomInput,
  type TourOrder,
} from '@itla/shared-types';
import { Database } from '../database/database.service';
import { Prisma, type Room } from '../generated/prisma/client';

export interface RoomText {
  id: RoomId;
  name: LocalizedText;
  description: LocalizedText;
}
export interface SpokenStop {
  roomId: RoomId;
  parts: LocalizedText[];
  guideAt: FloorPoint | null;
}

const PROBLEM: Record<GuidePointProblem, string> = {
  'no-tour-stop': 'This room has no stop in the tour',
  'not-on-the-floor': 'The guide cannot stand there: it is not free floor of this room',
  'too-close': 'The guide would stand too close to the visitor (less than 0.9 m)',
  'too-far': 'The guide would stand too far from the visitor (more than 4 m)',
};

const stopOf = (id: RoomId): TourStop | undefined => GUIDED_TOUR.find((stop) => stop.roomId === id);

/**
 * Names, descriptions and explanations of the rooms: the checked texts of the registry, with what staff changed in their
 * place. Used by the tour, by the answers of the receptionist and by the admin app.
 */
@Injectable()
export class RoomsService {
  constructor(private readonly db: Database) {}

  async texts(): Promise<RoomText[]> {
    const changes = await this.changes();
    return ROOM_REGISTRY.map(({ id, name, description }) => {
      const change = changes.get(id);
      return { id, name: change?.name ?? name, description: change?.description ?? description };
    });
  }

  /** The tour in its order, without the rooms that were taken out. */
  async stops(): Promise<SpokenStop[]> {
    const rooms = (await this.list()).filter((room) => room.tour?.included);
    return rooms.map(({ id, explanation, guideAt, standard }) => ({
      roomId: id,
      parts: explanation ?? standard.explanation,
      guideAt,
    }));
  }

  async list(): Promise<AdminRoom[]> {
    const changes = await this.changes();
    const rooms = ROOM_REGISTRY.map(({ id, name, description }): AdminRoom => {
      const change = changes.get(id);
      const stop = stopOf(id);
      return {
        id,
        name: change?.name ?? null,
        description: change?.description ?? null,
        explanation: change?.explanation ?? null,
        guideAt: change?.guideAt ?? null,
        tour: stop
          ? { position: change?.position ?? GUIDED_TOUR.indexOf(stop), included: change?.included ?? true }
          : null,
        standard: {
          name,
          description,
          explanation: stop?.parts.map((part) => part.text) ?? [],
          guideAt: stop ? { x: stop.guideAt[0], z: stop.guideAt[2] } : null,
        },
      };
    });
    return rooms.sort((a, b) => (a.tour?.position ?? -1) - (b.tour?.position ?? -1));
  }

  async update(id: RoomId, input: RoomInput): Promise<AdminRoom> {
    const stop = stopOf(id);
    if (!stop && (input.explanation || input.guideAt)) throw new BadRequestException(PROBLEM['no-tour-stop']);
    if (input.guideAt) {
      const place = guidePoint(id, input.guideAt.x, input.guideAt.z);
      if (typeof place === 'string') throw new BadRequestException(PROBLEM[place]);
    }
    const json = (value: unknown) => (value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue));
    const data = {
      title: json(input.name),
      description: json(input.description),
      explanation: json(input.explanation),
      guideX: input.guideAt?.x ?? null,
      guideZ: input.guideAt?.z ?? null,
    };
    await this.db.room.upsert({ where: { roomKey: id }, create: { roomKey: id, ...data }, update: data });
    return (await this.list()).find((room) => room.id === id)!;
  }

  async reorder({ stops }: TourOrder): Promise<AdminRoom[]> {
    const wanted = stops.map((stop) => stop.roomId);
    const known = GUIDED_TOUR.map((stop) => stop.roomId);
    if (wanted.length !== known.length || known.some((id) => !wanted.includes(id))) {
      throw new BadRequestException('The order has to name every stop of the tour exactly once');
    }
    if (!stops.some((stop) => stop.included))
      throw new BadRequestException('The tour needs at least one room');
    await this.db.$transaction(
      stops.map(({ roomId, included }, tourPosition) => {
        const data = { tourPosition, isEnabled: included };
        return this.db.room.upsert({
          where: { roomKey: roomId },
          create: { roomKey: roomId, ...data },
          update: data,
        });
      }),
    );
    return this.list();
  }

  /** One spoken part of a room, or 404. */
  async part(id: RoomId, index: number): Promise<LocalizedText> {
    const stop = (await this.stops()).find((candidate) => candidate.roomId === id);
    const part = stop?.parts[index];
    if (!part) throw new NotFoundException('There is no such part of the tour');
    return part;
  }

  private async changes() {
    const rows = await this.db.room.findMany();
    return new Map(rows.map((row) => [row.roomKey as RoomId, readChange(row)]));
  }
}

function readChange(row: Room) {
  // Written by `update` only, but a text that no longer fits must not break the whole tour.
  const field = <K extends keyof RoomInput>(key: K, value: unknown): RoomInput[K] | null => {
    const parsed = RoomInputSchema.shape[key].safeParse(value);
    return parsed.success ? (parsed.data as RoomInput[K]) : null;
  };
  const { guideX: x, guideZ: z } = row;
  const place = x !== null && z !== null ? guidePoint(row.roomKey as RoomId, x, z) : null;
  return {
    name: field('name', row.title),
    description: field('description', row.description),
    explanation: field('explanation', row.explanation),
    // The building may have been corrected since then.
    guideAt: place && typeof place !== 'string' ? { x: place.x, z: place.z } : null,
    position: row.tourPosition,
    included: row.isEnabled,
  };
}
