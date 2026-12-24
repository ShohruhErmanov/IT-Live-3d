import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { LocaleSchema, type Locale, type PublicCourse } from '@itla/shared-types';
import { z } from 'zod';
import { ZodPipe } from '../common/zod.pipe';
import { CoursesService, toPublicCourse } from './courses.service';

const QuerySchema = z.object({ locale: LocaleSchema.default('uz') });

@Controller('courses')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get()
  async list(@Query(new ZodPipe(QuerySchema)) query: { locale: Locale }): Promise<{ data: PublicCourse[] }> {
    return { data: (await this.courses.published()).map((c) => toPublicCourse(c, query.locale)) };
  }

  @Get(':id')
  async one(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodPipe(QuerySchema)) query: { locale: Locale },
  ): Promise<{ data: PublicCourse }> {
    return { data: await this.courses.publishedById(id, query.locale) };
  }
}
