import { describe, expect, it } from 'vitest';
import type { CourseInput } from '@itla/shared-types';
import { fromForm, toForm } from './course-form';

const text = { uz: 'a', ru: 'b', en: 'c' };
const minimal = { ...toForm(null), slug: 'test', title: text, summary: text, description: text };

describe('course form', () => {
  it('leaves everything that was not entered empty instead of guessing it', () => {
    const { course } = fromForm(minimal) as { course: CourseInput };
    expect(course).toMatchObject({
      priceMinor: null,
      currency: null,
      priceVisible: false,
      minAge: null,
      scheduleNote: null,
      certificateNote: null,
    });
  });

  it('keeps a price through editing, in minor units', () => {
    const { course } = fromForm({ ...minimal, price: '1 250 000,50', priceVisible: true }) as {
      course: CourseInput;
    };
    expect(course).toMatchObject({ priceMinor: 125000050, currency: 'UZS' });
    const stored = { ...course, id: 'x', status: 'DRAFT', revision: 1, updatedAt: '' } as const;
    expect(fromForm(toForm(stored))).toEqual({ course });
  });

  it('names what is wrong', () => {
    const half = { ...text, ru: '' };
    expect(
      fromForm({ ...minimal, title: half, scheduleNote: half, minAge: 'x', priceVisible: true }),
    ).toEqual({
      wrong: ['title', 'minAge', 'scheduleNote'],
    });
    expect(fromForm({ ...minimal, priceVisible: true })).toEqual({ wrong: ['priceVisible'] });
  });
});
