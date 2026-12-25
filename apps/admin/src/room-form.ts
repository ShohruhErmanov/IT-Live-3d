import {
  RoomInputSchema,
  TOUR_LIMITS,
  type AdminRoom,
  type FloorPoint,
  type LocalizedText,
  type RoomInput,
  type TourOrder,
} from '@itla/shared-types';

/** Texts as staff see them: their own or, where nothing was changed, the checked ones. */
export interface RoomForm {
  name: LocalizedText;
  description: LocalizedText;
  explanation: LocalizedText[];
  /** As typed; both empty = the standard place. */
  guideX: string;
  guideZ: string;
}

export function toForm({ name, description, explanation, guideAt, standard }: AdminRoom): RoomForm {
  return {
    name: name ?? standard.name,
    description: description ?? standard.description,
    explanation: explanation ?? standard.explanation,
    guideX: guideAt ? String(guideAt.x) : '',
    guideZ: guideAt ? String(guideAt.z) : '',
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const trimmed = ({ uz, ru, en }: LocalizedText): LocalizedText => ({
  uz: uz.trim(),
  ru: ru.trim(),
  en: en.trim(),
});

function readPlace(x: string, z: string): FloorPoint | null {
  const read = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(',', '.')));
  return x.trim() === '' && z.trim() === '' ? null : { x: read(x), z: read(z) };
}

export type RoomField = keyof RoomInput;

/** Only what differs from the checked text is stored; so later corrections of the building reach unchanged fields. */
export function fromForm(
  form: RoomForm,
  { standard, tour }: AdminRoom,
): { input: RoomInput } | { wrong: RoomField[] } {
  const own = <T>(value: T, checked: T) => (same(value, checked) ? null : value);
  const result = RoomInputSchema.safeParse({
    name: own(trimmed(form.name), standard.name),
    description: own(trimmed(form.description), standard.description),
    explanation: tour ? own(form.explanation.map(trimmed), standard.explanation) : null,
    guideAt: tour ? readPlace(form.guideX, form.guideZ) : null,
  });
  if (result.success) return { input: result.data };
  return { wrong: [...new Set(result.error.issues.map((issue) => issue.path[0] as RoomField))] };
}

export const canAddPart = (form: RoomForm) => form.explanation.length < TOUR_LIMITS.maxParts;

/** Moves a stop one place up (-1) or down (1). */
export function moveStop(stops: TourOrder['stops'], index: number, by: -1 | 1): TourOrder['stops'] {
  const target = index + by;
  if (target < 0 || target >= stops.length) return stops;
  const moved = [...stops];
  [moved[index], moved[target]] = [moved[target]!, moved[index]!];
  return moved;
}
