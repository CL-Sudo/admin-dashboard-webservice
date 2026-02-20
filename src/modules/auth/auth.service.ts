import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { hashString, verifyHash } from '../../common/utils/hash';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

function nowPlusSeconds(seconds: number): Date {
  return new Date(Date.now() + seconds * 1000);
}

@Injectable()
export class AuthService {
  private accessTtl: number;
  private refreshTtl: number;
  private accessSecret: string;
  private refreshSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.accessTtl = Number(config.get('JWT_ACCESS_TTL_SECONDS') ?? 900);
    this.refreshTtl = Number(config.get('JWT_REFRESH_TTL_SECONDS') ?? 604800);
    this.accessSecret = config.getOrThrow('JWT_ACCESS_SECRET');
    this.refreshSecret = config.getOrThrow('JWT_REFRESH_SECRET');
  }

  private async buildRoles(userId: string): Promise<string[]> {
    const rows = await this.prisma.userRole.findMany({
      where: { userId },
      include: { role: true },
    });
    return rows.map((r) => r.role.name);
  }

  private signAccessToken(payload: {
    sub: string;
    email: string;
    roles: string[];
  }) {
    return this.jwt.sign(payload, {
      secret: this.accessSecret,
      expiresIn: this.accessTtl,
    });
  }

  private signRefreshToken(payload: { sub: string }) {
    return this.jwt.sign(payload, {
      secret: this.refreshSecret,
      expiresIn: this.refreshTtl,
    });
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    if (user.status !== 'ACTIVE') throw new ForbiddenException('User disabled');

    const ok = await verifyHash(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    const roles = await this.buildRoles(user.id);

    const accessToken = this.signAccessToken({
      sub: user.id,
      email: user.email,
      roles,
    });
    const refreshToken = this.signRefreshToken({ sub: user.id });

    // store hashed refresh token
    const tokenHash = await hashString(refreshToken);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: nowPlusSeconds(this.refreshTtl),
      },
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return { accessToken, refreshToken, user: { id: user.id } };
  }

  async refresh(dto: RefreshDto) {
    // verify signature
    let decoded: any;
    try {
      decoded = this.jwt.verify(dto.refreshToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const userId = decoded?.sub as string | undefined;
    if (!userId) throw new UnauthorizedException('Invalid refresh token');

    // find a matching stored token by comparing hashes
    // (bcrypt is slow; we check all active tokens for this user – OK for portfolio)
    const tokens = await this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const match = await this.findMatchingToken(dto.refreshToken, tokens);
    if (!match) throw new UnauthorizedException('Refresh token not recognized');

    // rotation: revoke old, issue new
    await this.prisma.refreshToken.update({
      where: { id: match.id },
      data: { revokedAt: new Date() },
    });

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'ACTIVE')
      throw new UnauthorizedException('User invalid');

    const roles = await this.buildRoles(userId);

    const newAccess = this.signAccessToken({
      sub: userId,
      email: user.email,
      roles,
    });
    const newRefresh = this.signRefreshToken({ sub: userId });

    const newHashedRefresh = await hashString(newRefresh);
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: newHashedRefresh,
        expiresAt: nowPlusSeconds(this.refreshTtl),
      },
    });

    return { accessToken: newAccess, refreshToken: newRefresh };
  }

  private async findMatchingToken(
    raw: string,
    candidates: { id: string; tokenHash: string }[],
  ) {
    for (const t of candidates) {
      if (await verifyHash(raw, t.tokenHash)) return t;
    }
    return null;
  }

  async logoutAll(userId: string) {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  async resetPassword(dto: ResetPasswordDto) {
    // 1) Find recent/valid tokens (portfolio-friendly approach: scan & bcrypt compare)
    // In production, you'd store a SHA256 token hash for indexed lookup + use bcrypt for secrets separately.
    const candidates = await this.prisma.passwordResetToken.findMany({
      where: {
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    let match: { id: string; userId: string; tokenHash: string } | null = null;

    for (const t of candidates) {
      const ok = await verifyHash(dto.resetToken, t.tokenHash);
      if (ok) {
        match = { id: t.id, userId: t.userId, tokenHash: t.tokenHash };
        break;
      }
    }

    if (!match) throw new BadRequestException('Invalid or expired reset token');

    // 2) Verify user still valid
    const user = await this.prisma.user.findUnique({
      where: { id: match.userId },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new BadRequestException('User not valid for reset');
    }

    // 3) Update password, mark token used, revoke refresh tokens (force logout)
    const newHash = await hashString(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: match.userId },
        data: { passwordHash: newHash },
      });

      await tx.passwordResetToken.update({
        where: { id: match.id },
        data: { usedAt: new Date() },
      });

      await tx.refreshToken.updateMany({
        where: { userId: match.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: null,
          action: 'AUTH_PASSWORD_RESET' as any,
          entityType: 'Auth',
          entityId: match.userId,
          metadata: {
            reason: 'reset_token',
          },
        },
      });
    });

    return { success: true };
  }
}
