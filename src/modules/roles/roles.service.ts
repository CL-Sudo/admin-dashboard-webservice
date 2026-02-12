import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureDefaultRoles() {
    const roles = ['ADMIN', 'STAFF', 'VIEWER'];
    for (const name of roles) {
      await this.prisma.role.upsert({
        where: { name },
        update: {},
        create: { name },
      });
    }
  }
}
