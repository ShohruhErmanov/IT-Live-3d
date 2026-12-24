import type { PublicCourse } from '@itla/shared-types';
import { describe, expect, it } from 'vitest';
import { recommend } from './recommend';

const course = (slug: string, rest: Partial<PublicCourse>) =>
  ({ slug, tags: [], minAge: null, maxAge: null, ...rest }) as unknown as PublicCourse;
const games = course('games', { tags: ['games', 'programming'], minAge: 8, maxAge: 12 });
const web = course('web', { tags: ['websites', 'programming'], minAge: 13 });
const open = course('open', { tags: ['design'] });
const slugs = (needs: Parameters<typeof recommend>[0]) =>
  recommend(needs, [web, games, open]).map((r) => r.course.slug);

describe('recommendation', () => {
  it('never proposes a course outside the published age', () => {
    expect(slugs({ ageBand: '7-9', interests: ['programming'] })).toEqual(['games']);
    expect(slugs({ ageBand: '16-17', interests: ['games'] })).toEqual([]);
  });

  it('ranks by shared interests and keeps the order of staff otherwise', () => {
    expect(slugs({ interests: ['programming', 'games'] })).toEqual(['games', 'web']);
    expect(slugs({})).toEqual(['web', 'games', 'open']);
  });

  it('marks an age that is not published as open instead of guessing', () => {
    expect(recommend({ ageBand: '10-12', interests: ['design'] }, [open])[0]!.ageFits).toBeNull();
  });
});
