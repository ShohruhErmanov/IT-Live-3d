import { AGE_BAND_RANGE, type PublicCourse, type VisitorNeeds } from '@itla/shared-types';

export interface Recommendation {
  course: PublicCourse;
  /** What the choice rests on; everything else has to be left open in the explanation. */
  ageFits: boolean | null;
  sharedInterests: string[];
}

/**
 * Picks at most three published courses (docs/COURSE_RECOMMENDATION_FLOW.md): the published age range excludes, shared
 * interest tags rank. The input order (staff's own order) breaks ties. No model is involved.
 */
export function recommend(needs: VisitorNeeds, courses: readonly PublicCourse[]): Recommendation[] {
  const candidates = courses.map((course) => ({
    course,
    ageFits: ageFits(needs, course),
    sharedInterests: course.tags.filter((tag) => (needs.interests as string[] | undefined)?.includes(tag)),
  }));
  const possible = candidates.filter((c) => c.ageFits !== false);
  const matching = possible.filter((c) => c.sharedInterests.length > 0);
  const ranked = needs.interests?.length ? matching : possible;
  return ranked.toSorted((a, b) => b.sharedInterests.length - a.sharedInterests.length).slice(0, 3);
}

function ageFits(needs: VisitorNeeds, course: PublicCourse): boolean | null {
  if (!needs.ageBand || (course.minAge === null && course.maxAge === null)) return null;
  const [youngest, oldest] = AGE_BAND_RANGE[needs.ageBand];
  return oldest >= (course.minAge ?? 0) && youngest <= (course.maxAge ?? 999);
}
