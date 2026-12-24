import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AdminCourse, CourseInput, Locale, LocalizedText, PublicCourse } from '@itla/shared-types';
import { isUniqueViolation } from '../common/database-errors';
import { Database } from '../database/database.service';
import { Prisma, type Course } from '../generated/prisma/client';

type CourseStatus = Course['status'];

/** Course catalogue. Visitors and the assistant only ever get published courses, and prices only if shown on purpose. */
@Injectable()
export class CoursesService {
  constructor(private readonly db: Database) {}

  async published(): Promise<Course[]> {
    return this.db.course.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }],
    });
  }

  async publishedById(id: string, locale: Locale): Promise<PublicCourse> {
    const course = await this.db.course.findFirst({ where: { id, status: 'PUBLISHED' } });
    if (!course) throw new NotFoundException('Course not found');
    return toPublicCourse(course, locale);
  }

  async listAll(): Promise<AdminCourse[]> {
    const courses = await this.db.course.findMany({ orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }] });
    return courses.map(toAdminCourse);
  }

  async create(input: CourseInput): Promise<AdminCourse> {
    return this.write(() => this.db.course.create({ data: { ...toColumns(input), audiences: [] } }));
  }

  async update(id: string, input: CourseInput): Promise<AdminCourse> {
    return this.write(() =>
      this.db.course.update({ where: { id }, data: { ...toColumns(input), revision: { increment: 1 } } }),
    );
  }

  async setStatus(id: string, status: CourseStatus): Promise<AdminCourse> {
    return this.write(() =>
      this.db.course.update({
        where: { id },
        data: {
          status,
          revision: { increment: 1 },
          ...(status === 'PUBLISHED' && { publishedAt: new Date() }),
        },
      }),
    );
  }

  /** The current status decides whether a change goes straight to visitors. */
  async status(id: string): Promise<CourseStatus> {
    const course = await this.db.course.findUnique({ where: { id }, select: { status: true } });
    if (!course) throw new NotFoundException('Course not found');
    return course.status;
  }

  private async write(change: () => Promise<Course>): Promise<AdminCourse> {
    try {
      return toAdminCourse(await change());
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('This slug is already in use');
      if ((error as { code?: unknown }).code === 'P2025') throw new NotFoundException('Course not found');
      throw error;
    }
  }
}

/** Json columns: "no text" is a database NULL. */
const json = (value: LocalizedText | null) => value ?? Prisma.DbNull;

function toColumns(input: CourseInput) {
  return {
    ...input,
    prerequisites: json(input.prerequisites),
    scheduleNote: json(input.scheduleNote),
    trialLessonPolicy: json(input.trialLessonPolicy),
    evaluationMethod: json(input.evaluationMethod),
    certificateNote: json(input.certificateNote),
  };
}

const text = (value: unknown) => value as LocalizedText | null;

function toAdminCourse(course: Course): AdminCourse {
  return {
    id: course.id,
    slug: course.slug,
    status: course.status,
    revision: course.revision,
    updatedAt: course.updatedAt.toISOString(),
    title: text(course.title)!,
    summary: text(course.summary)!,
    description: text(course.description)!,
    learningOutcomes: course.learningOutcomes as LocalizedText[],
    prerequisites: text(course.prerequisites),
    tags: course.tags,
    minAge: course.minAge,
    maxAge: course.maxAge,
    durationWeeks: course.durationWeeks,
    lessonsPerWeek: course.lessonsPerWeek,
    lessonMinutes: course.lessonMinutes,
    priceMinor: course.priceMinor,
    currency: course.currency,
    priceVisible: course.priceVisible,
    scheduleNote: text(course.scheduleNote),
    trialLessonPolicy: text(course.trialLessonPolicy),
    evaluationMethod: text(course.evaluationMethod),
    certificateNote: text(course.certificateNote),
    sortOrder: course.sortOrder,
  };
}

export function toPublicCourse(course: Course, locale: Locale): PublicCourse {
  const note = (value: unknown) => text(value)?.[locale] ?? null;
  return {
    id: course.id,
    slug: course.slug,
    title: note(course.title)!,
    summary: note(course.summary)!,
    description: note(course.description)!,
    learningOutcomes: (course.learningOutcomes as LocalizedText[]).map((o) => o[locale]),
    prerequisites: note(course.prerequisites),
    tags: course.tags,
    minAge: course.minAge,
    maxAge: course.maxAge,
    durationWeeks: course.durationWeeks,
    lessonsPerWeek: course.lessonsPerWeek,
    lessonMinutes: course.lessonMinutes,
    price:
      course.priceVisible && course.priceMinor !== null && course.currency
        ? { amountMinor: course.priceMinor, currency: course.currency }
        : null,
    schedule: note(course.scheduleNote),
    trialLesson: note(course.trialLessonPolicy),
    evaluation: note(course.evaluationMethod),
    certificate: note(course.certificateNote),
  };
}
