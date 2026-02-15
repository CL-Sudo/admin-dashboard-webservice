import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { LoggerService } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';

@Injectable()
export class HttpLoggerInterceptor implements NestInterceptor {
  constructor(private readonly logger: LoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const start = Date.now();

    const method = req.method;
    const url = req.originalUrl || req.url;
    const requestId = req.requestId;
    const ip = req.ip;
    const ua = req.headers['user-agent'];

    return next.handle().pipe(
      tap(() => {
        const ms = Date.now() - start;
        const status = res.statusCode;

        // meta as object is fine when using Winston Nest provider
        this.logger.log(`[HTTP] ${method} ${url} ${status} ${ms}ms`, {
          requestId,
          // ip,
          // ua,
        } as any);
      }),
      catchError((err) => {
        const ms = Date.now() - start;
        const status = res.statusCode || 500;

        this.logger.error(
          `[HTTP] ${method} ${url} ${status} ${ms}ms (error)`,
          err?.stack || String(err),
          {
            requestId,
            ip,
            ua,
          } as any,
        );
        throw err;
      }),
    );
  }
}
