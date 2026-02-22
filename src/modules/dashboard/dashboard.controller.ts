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

  @Get('kpis')
  @Roles('ADMIN', 'STAFF')
  kpis() {
    return this.dashboard.kpis();
  }

  @Get('audit-trend')
  @Roles('ADMIN', 'STAFF')
  auditTrend(@Query('days') days?: string) {
    return this.dashboard.auditTrend(parseInt(days ?? '30', 10));
  }

  @Get('audit-breakdown')
  @Roles('ADMIN', 'STAFF')
  auditBreakdown(@Query('days') days?: string) {
    return this.dashboard.auditBreakdown(parseInt(days ?? '30', 10));
  }

  @Get('product-status')
  @Roles('ADMIN', 'STAFF')
  productStatus() {
    return this.dashboard.productStatus();
  }

  @Get('category-coverage')
  @Roles('ADMIN', 'STAFF')
  categoryCoverage() {
    return this.dashboard.categoryCoverage();
  }

  @Get('needs-attention')
  @Roles('ADMIN', 'STAFF')
  needsAttention() {
    return this.dashboard.needsAttention();
  }
}
