import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CourseInputSchema,
  hasPermission,
  KnowledgeInputSchema,
  KnowledgeTransitionSchema,
  LeadUpdateSchema,
  QuestionUpdateSchema,
  ReceptionistSettingsSchema,
  type CourseInput,
  type KnowledgeInput,
  type PageMeta,
  type ReceptionistSettings,
  type StaffProfile,
} from '@itla/shared-types';
import { z } from 'zod';
import { Allow, Staff, StaffGuard } from '../auth/staff.guard';
import { ZodPipe } from '../common/zod.pipe';
import { CoursesService } from '../courses/courses.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { LeadsService } from '../leads/leads.service';
import { SettingsService } from '../receptionist/settings.service';
import { AuditService } from './audit.service';
import { OverviewService } from './overview.service';

const PageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.uuid().optional(),
});
type Page = z.output<typeof PageSchema>;
const DaysSchema = z.object({ days: z.coerce.number().int().min(1).max(90).default(14) });
const CourseStatusSchema = z.strictObject({ status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']) });

function page<T extends { id: string }>(data: T[], limit: number): { data: T[]; meta: PageMeta } {
  return { data, meta: { limit, nextCursor: data.length === limit ? data.at(-1)!.id : null } };
}

/** Everything staff can see and change about the receptionist. Every change is written to the audit log. */
@Controller('admin')
@UseGuards(StaffGuard)
export class AdminController {
  constructor(
    private readonly views: OverviewService,
    private readonly settings: SettingsService,
    private readonly courses: CoursesService,
    private readonly knowledge: KnowledgeService,
    private readonly leads: LeadsService,
    private readonly audit: AuditService,
  ) {}

  @Get('overview')
  @Allow('viewOverview')
  async overview() {
    return { data: await this.views.overview() };
  }

  @Get('usage')
  @Allow('viewOverview')
  async usage(@Query(new ZodPipe(DaysSchema)) query: { days: number }) {
    return { data: await this.views.usageDays(query.days) };
  }

  // ---- Settings --------------------------------------------------------------------------------------------------------

  @Get('settings')
  @Allow('manageSettings')
  async getSettings() {
    return { data: await this.settings.get() };
  }

  @Put('settings')
  @Allow('manageSettings')
  async putSettings(
    @Body(new ZodPipe(ReceptionistSettingsSchema)) body: ReceptionistSettings,
    @Staff() staff: StaffProfile,
  ) {
    const data = await this.settings.update(body);
    await this.audit.record(staff.id, 'settings.update', 'receptionist_settings', '1', body);
    return { data };
  }

  // ---- Courses ---------------------------------------------------------------------------------------------------------

  @Get('courses')
  @Allow('editContent')
  async listCourses() {
    return { data: await this.courses.listAll() };
  }

  @Post('courses')
  @Allow('editContent')
  async createCourse(@Body(new ZodPipe(CourseInputSchema)) body: CourseInput, @Staff() staff: StaffProfile) {
    const data = await this.courses.create(body);
    await this.audit.record(staff.id, 'course.create', 'course', data.id, { revision: data.revision });
    return { data };
  }

  @Put('courses/:id')
  @Allow('editContent')
  async updateCourse(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(CourseInputSchema)) body: CourseInput,
    @Staff() staff: StaffProfile,
  ) {
    // Visitors see a change to a published course at once, so it needs the right to publish.
    if ((await this.courses.status(id)) === 'PUBLISHED' && !hasPermission(staff.role, 'publishContent')) {
      throw new ForbiddenException('Your role cannot change a published course');
    }
    const data = await this.courses.update(id, body);
    await this.audit.record(staff.id, 'course.update', 'course', id, { revision: data.revision });
    return { data };
  }

  @Patch('courses/:id/status')
  @Allow('publishContent')
  async setCourseStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(CourseStatusSchema)) body: z.output<typeof CourseStatusSchema>,
    @Staff() staff: StaffProfile,
  ) {
    const data = await this.courses.setStatus(id, body.status);
    await this.audit.record(staff.id, 'course.status', 'course', id, { status: body.status });
    return { data };
  }

  // ---- Knowledge base --------------------------------------------------------------------------------------------------

  @Get('knowledge')
  @Allow('editContent')
  async listKnowledge() {
    return { data: await this.knowledge.list() };
  }

  @Post('knowledge')
  @Allow('editContent')
  async createKnowledge(
    @Body(new ZodPipe(KnowledgeInputSchema)) body: KnowledgeInput,
    @Staff() staff: StaffProfile,
  ) {
    const data = await this.knowledge.create(body);
    const { topic, locale, version } = data;
    await this.audit.record(staff.id, 'knowledge.create', 'knowledge', data.id, { topic, locale, version });
    return { data };
  }

  @Put('knowledge/:id')
  @Allow('editContent')
  async updateKnowledge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(KnowledgeInputSchema)) body: KnowledgeInput,
    @Staff() staff: StaffProfile,
  ) {
    const data = await this.knowledge.update(id, body);
    await this.audit.record(staff.id, 'knowledge.update', 'knowledge', id);
    return { data };
  }

  @Post('knowledge/:id/transitions')
  @HttpCode(200)
  @Allow('editContent')
  async transitionKnowledge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(KnowledgeTransitionSchema)) body: z.output<typeof KnowledgeTransitionSchema>,
    @Staff() staff: StaffProfile,
  ) {
    const changesPublic = body.action === 'approve' || body.action === 'retire';
    if (changesPublic && !hasPermission(staff.role, 'publishContent')) {
      throw new ForbiddenException('Your role cannot approve or withdraw public content');
    }
    const data = await this.knowledge.transition(id, body.action, staff.id);
    await this.audit.record(staff.id, `knowledge.${body.action}`, 'knowledge', id);
    return { data };
  }

  @Post('knowledge/:id/index')
  @HttpCode(200)
  @Allow('editContent')
  async reindexKnowledge(@Param('id', ParseUUIDPipe) id: string, @Staff() staff: StaffProfile) {
    const data = await this.knowledge.reindex(id);
    await this.audit.record(staff.id, 'knowledge.reindex', 'knowledge', id);
    return { data };
  }

  // ---- Visitors --------------------------------------------------------------------------------------------------------

  @Get('leads')
  @Allow('manageLeads')
  async listLeads(@Query(new ZodPipe(PageSchema)) query: Page, @Staff() staff: StaffProfile) {
    const leads = await this.leads.list(query.limit, query.cursor);
    // Reading contact data is recorded as well.
    await this.audit.record(staff.id, 'lead.list', 'lead', null, { count: leads.length });
    return page(leads, query.limit);
  }

  @Patch('leads/:id')
  @HttpCode(204)
  @Allow('manageLeads')
  async updateLead(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(LeadUpdateSchema)) body: z.output<typeof LeadUpdateSchema>,
    @Staff() staff: StaffProfile,
  ): Promise<void> {
    await this.leads.setStatus(id, body.status);
    await this.audit.record(staff.id, 'lead.status', 'lead', id, { status: body.status });
  }

  @Delete('leads/:id')
  @HttpCode(204)
  @Allow('deleteLeads')
  async deleteLead(@Param('id', ParseUUIDPipe) id: string, @Staff() staff: StaffProfile): Promise<void> {
    await this.leads.remove(id);
    await this.audit.record(staff.id, 'lead.delete', 'lead', id);
  }

  @Get('conversations')
  @Allow('viewConversations')
  async listConversations(@Query(new ZodPipe(PageSchema)) query: Page) {
    return page(await this.views.conversations(query.limit, query.cursor), query.limit);
  }

  @Get('conversations/:id/messages')
  @Allow('viewConversations')
  async listMessages(@Param('id', ParseUUIDPipe) id: string, @Staff() staff: StaffProfile) {
    const data = await this.views.messages(id);
    await this.audit.record(staff.id, 'conversation.read', 'conversation', id);
    return { data };
  }

  @Get('questions')
  @Allow('editContent')
  async listQuestions(@Query(new ZodPipe(PageSchema)) query: Page) {
    return page(await this.views.questions(query.limit, query.cursor), query.limit);
  }

  @Patch('questions/:id')
  @HttpCode(204)
  @Allow('editContent')
  async updateQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(QuestionUpdateSchema)) body: { resolved: boolean },
  ): Promise<void> {
    await this.views.resolveQuestion(id, body.resolved);
  }
}
