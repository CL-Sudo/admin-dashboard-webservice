import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtGuard } from '../../common/guards/jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('dashboard')
@UseGuards(JwtGuard, RolesGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('metrics')
  @Roles('ADMIN', 'STAFF', 'VIEWER')
  metrics() {
    return this.dashboard.metrics();
  }

  @Get('activity')
  @Roles('ADMIN', 'STAFF', 'VIEWER')
  activity(@Query('limit') limit?: string) {
    const n = Math.max(1, Math.min(50, Number(limit ?? 20)));
    return this.dashboard.activity(n);
  }
}
