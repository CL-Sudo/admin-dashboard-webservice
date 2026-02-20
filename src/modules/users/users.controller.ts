import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { JwtGuard } from '../../common/guards/jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../../common/decorators/audit.decorator';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { CurrentUser } from '../../common/decorators/user.decorator';
import type { RequestUser } from '../../common/decorators/user.decorator';
import { UsersService } from './users.service';
import { ListUsersQuery } from './dto/list-users.query';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdateUserRolesDto } from './dto/update-user-roles.dto';

@Controller('users')
@UseGuards(JwtGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('ADMIN', 'STAFF')
  list(@Query() q: ListUsersQuery) {
    return this.users.list(q);
  }

  @Get(':id')
  @Roles('ADMIN', 'STAFF')
  get(@Param('id') id: string) {
    return this.users.get(id);
  }

  @Post()
  @Roles('ADMIN', 'STAFF')
  @Audit({ action: 'USER_CREATE', entityType: 'User' })
  create(@Body() dto: CreateUserDto, @CurrentUser() actor: RequestUser) {
    return this.users.create(dto, actor.sub);
  }

  @Patch(':id')
  @Roles('ADMIN', 'STAFF')
  @Audit({ action: 'USER_UPDATE', entityType: 'User' })
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.users.update(id, dto);
  }

  @Patch(':id/status')
  @Roles('ADMIN')
  @Audit({ action: 'USER_STATUS_CHANGE', entityType: 'User' })
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: RequestUser,
  ) {
    return this.users.setStatus(id, dto.status, actor.sub);
  }

  @Patch(':id/roles')
  @Roles('ADMIN')
  @Audit({ action: 'USER_ROLE_CHANGE', entityType: 'User' })
  setRoles(
    @Param('id') id: string,
    @Body() dto: UpdateUserRolesDto,
    @CurrentUser() actor: RequestUser,
  ) {
    return this.users.setRoles(id, dto.roles, actor.sub);
  }

  // Admin-triggered reset request: returns a token ONLY in development for demo
  @Post(':id/password-reset')
  @Roles('ADMIN', 'STAFF')
  @Audit({ action: 'USER_PASSWORD_RESET_REQUEST', entityType: 'User' })
  requestPasswordReset(@Param('id') id: string) {
    return this.users.requestPasswordReset(id);
  }
}
