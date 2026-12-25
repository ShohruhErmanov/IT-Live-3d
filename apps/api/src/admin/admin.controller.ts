import {
  Body,
  ConflictException,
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
  ProviderKindSchema,
  QuestionUpdateSchema,
  ReceptionistSettingsSchema,
  RoomIdSchema,
  RoomInputSchema,
  TourOrderSchema,
  type CourseInput,
  type KnowledgeInput,
  type NotificationCheck,
  type PageMeta,
  type ProviderStatus,
  type ReceptionistSettings,
  type RoomId,
  type RoomInput,
  type TourOrder,
  type StaffProfile,
} from '@itla/shared-types';
import { z } from 'zod';
import { ProviderCheckService } from '../ai/provider-check.service';
import { Allow, Staff, StaffGuard } from '../auth/staff.guard';
import { ZodPipe } from '../common/zod.pipe';
import { CoursesService } from '../courses/courses.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { findGaps } from '../knowledge/readiness';
import { LeadsService } from '../leads/leads.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../receptionist/settings.service';
import { RoomsService } from '../tour/rooms.service';
import { AuditService } from './audit.service';
import { ErrorLogService } from './error-log.service';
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
    private readonly rooms: RoomsService,
    private readonly courses: CoursesService,
    private readonly knowledge: KnowledgeService,
    private readonly leads: LeadsService,
    private readonly audit: AuditService,
    private readonly errors: ErrorLogService,
    private readonly checks: ProviderCheckService,
    private readonly notifications: NotificationsService,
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

  @Get('errors')
  @Allow('viewOverview')
  async listErrors() {
    return { data: await this.errors.list() };
  }

  // ---- Outside services ------------------------------------------------------------------------------------------------

  /** Makes a real call, which the provider may charge for. */
  @Post('providers/:kind/check')
  @HttpCode(200)
  @Allow('manageSettings')
  async checkProvider(
    @Param('kind', new ZodPipe(ProviderKindSchema)) kind: ProviderStatus['kind'],
    @Staff() staff: StaffProfile,
  ) {
    const data = await this.checks.check(kind);
    await this.audit.record(staff.id, 'provider.check', 'provider', kind, { ok: data.ok });
    return { data };
  }

  @Post('notifications/test')
  @HttpCode(200)
  @Allow('manageSettings')
  async testNotification(@Staff() staff: StaffProfile): Promise<{ data: NotificationCheck }> {
    const reason = await this.notifications.test();
    await this.audit.record(staff.id, 'notification.test', 'notification', null, { ok: reason === null });
    return { data: reason === null ? { ok: true } : { ok: false, reason } };
  }

  @Post('notifications/retry')
  @HttpCode(200)
  @Allow('manageSettings')
  async retryNotifications(@Staff() staff: StaffProfile) {
    const count = await this.notifications.retryFailed();
    await this.audit.record(staff.id, 'notification.retry', 'notification', null, { count });
    return { data: { count } };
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

  /** Lets the voice say everything again, e.g. after a sentence that came out badly. Costs as much as the first time. */
  @Post('speech/renew')
  @HttpCode(204)
  @Allow('manageSettings')
  async renewSpeech(@Staff() staff: StaffProfile): Promise<void> {
    await this.settings.renewSpeech();
    await this.audit.record(staff.id, 'speech.renew', 'receptionist_settings', '1');
  }

  // ---- Rooms and guided tour -------------------------------------------------------------------------------------------

  @Get('rooms')
  @Allow('editContent')
  async listRooms() {
    return { data: await this.rooms.list() };
  }

  /** Visitors see and hear a change at once, so it needs the right to publish. */
  @Put('rooms/:id')
  @Allow('publishContent')
  async updateRoom(
    @Param('id', new ZodPipe(RoomIdSchema)) id: RoomId,
    @Body(new ZodPipe(RoomInputSchema)) body: RoomInput,
    @Staff() staff: StaffProfile,
  ) {
    const data = await this.rooms.update(id, body);
    const changed = Object.entries(body).flatMap(([field, value]) => (value === null ? [] : [field]));
    await this.audit.record(staff.id, 'room.update', 'room', id, { changed });
    return { data };
  }

  @Put('tour')
  @Allow('publishContent')
  async orderTour(@Body(new ZodPipe(TourOrderSchema)) body: TourOrder, @Staff() staff: StaffProfile) {
    const data = await this.rooms.reorder(body);
    await this.audit.record(staff.id, 'tour.order', 'tour', null, body);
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

  /** What the receptionist cannot answer yet. */
  @Get('readiness')
  @Allow('editContent')
  async readiness() {
    const [documents, courses, { locales }] = await Promise.all([
      this.knowledge.list(),
      this.courses.listAll(),
      this.settings.get(),
    ]);
    return { data: findGaps(documents, courses, locales) };
  }

  @Post('knowledge/index')
  @HttpCode(202)
  @Allow('publishContent')
  async reindexAll(@Staff() staff: StaffProfile) {
    const documents = await this.knowledge.reindexAll();
    if (documents === null) throw new ConflictException('Indexing is already running');
    await this.audit.record(staff.id, 'knowledge.reindex-all', 'knowledge', null, { documents });
    return { data: { documents } };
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
