import { Controller, Get } from '@nestjs/common';
import type { ReceptionistConfig } from '@itla/shared-types';
import { SettingsService } from './settings.service';

@Controller('receptionist')
export class ReceptionistController {
  constructor(private readonly settings: SettingsService) {}

  @Get('config')
  async config(): Promise<{ data: ReceptionistConfig }> {
    return { data: await this.settings.publicConfig() };
  }
}
