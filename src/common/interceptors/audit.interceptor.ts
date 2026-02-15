/* eslint-disable @typescript-eslint/no-misused-promises */
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AUDIT_KEY, AuditMeta } from '../decorators/audit.decorator';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<any> {
    const meta = this.reflector.getAllAndOverride<AuditMeta>(AUDIT_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);

    if (!meta) return next.handle();

    const req = ctx.switchToHttp().getRequest();
    // const actorUserId: string | null = req.user?.sub ?? null;

    return next.handle().pipe(
      tap(async (result) => {
        // Try to infer entityId from common response shapes
        const entityId =
          result.id ?? result?.data?.id ?? result?.data?.[0]?.id ?? null;

        const actorUserId =
          req.user?.sub ??
          result?.id ??
          result?.user?.id ??
          result?.data?.user?.id ??
          result?.data?.id ??
          null;

        await this.prisma.auditLog.create({
          data: {
            actorUserId,
            action: meta.action as any, // matches your Prisma enum; keep consistent names
            entityType: meta.entityType,
            entityId,
            metadata: {
              path: req.originalUrl,
              method: req.method,
            },
          },
        });
      }),
    );
  }
}
