import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { hashString, verifyHash } from '../../common/utils/hash';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';

jest.mock('../../common/utils/hash', () => ({
  hashString: jest.fn(),
  verifyHash: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    userRole: {
      findMany: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    passwordResetToken: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const jwtMock = {
    sign: jest.fn(),
    verify: jest.fn(),
  };

  const configMock = {
    get: jest.fn((key: string) => {
      if (key === 'JWT_ACCESS_TTL_SECONDS') return 900;
      if (key === 'JWT_REFRESH_TTL_SECONDS') return 604800;
      return undefined;
    }),
    getOrThrow: jest.fn((key: string) => {
      if (key === 'JWT_ACCESS_SECRET') return 'access-secret';
      if (key === 'JWT_REFRESH_SECRET') return 'refresh-secret';
      throw new Error(`Unexpected config key ${key}`);
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtMock },
        { provide: ConfigService, useValue: configMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('login', () => {
    it('throws UnauthorizedException when credentials are invalid', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nope@example.com', password: 'pw' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('throws ForbiddenException when user is disabled', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'user@example.com',
        passwordHash: 'hash',
        status: 'DISABLED',
      });

      await expect(
        service.login({ email: 'user@example.com', password: 'pw' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('returns access and refresh token on valid login', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'user@example.com',
        passwordHash: 'stored-hash',
        status: 'ACTIVE',
      });
      prismaMock.userRole.findMany.mockResolvedValue([
        { role: { name: 'ADMIN' } },
      ]);
      (verifyHash as jest.Mock).mockResolvedValue(true);
      jwtMock.sign
        .mockReturnValueOnce('access-token')
        .mockReturnValueOnce('refresh-token');
      (hashString as jest.Mock).mockResolvedValue('refresh-token-hash');

      const result = await service.login({
        email: 'user@example.com',
        password: 'correct',
      });

      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        user: { id: 'u1' },
      });
      expect(prismaMock.refreshToken.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { lastLoginAt: expect.any(Date) },
      });
    });
  });

  describe('refresh', () => {
    it('throws UnauthorizedException when refresh token signature is invalid', async () => {
      jwtMock.verify.mockImplementation(() => {
        throw new Error('invalid');
      });

      await expect(
        service.refresh({ refreshToken: 'bad-token' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('throws UnauthorizedException when no stored token matches', async () => {
      jwtMock.verify.mockReturnValue({ sub: 'u1' });
      prismaMock.refreshToken.findMany.mockResolvedValue([
        { id: 't1', tokenHash: 'h1' },
      ]);
      (verifyHash as jest.Mock).mockResolvedValue(false);

      await expect(
        service.refresh({ refreshToken: 'unrecognized' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rotates token and returns new access + refresh tokens', async () => {
      jwtMock.verify.mockReturnValue({ sub: 'u1' });
      prismaMock.refreshToken.findMany.mockResolvedValue([
        { id: 't1', tokenHash: 'old-hash' },
      ]);
      (verifyHash as jest.Mock).mockResolvedValue(true);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'user@example.com',
        status: 'ACTIVE',
      });
      prismaMock.userRole.findMany.mockResolvedValue([
        { role: { name: 'ADMIN' } },
      ]);
      jwtMock.sign
        .mockReturnValueOnce('new-access-token')
        .mockReturnValueOnce('new-refresh-token');
      (hashString as jest.Mock).mockResolvedValue('new-refresh-token-hash');

      const result = await service.refresh({ refreshToken: 'valid-old-token' });

      expect(prismaMock.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 't1' },
        data: { revokedAt: expect.any(Date) },
      });
      expect(prismaMock.refreshToken.create).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      });
    });
  });

  describe('logoutAll', () => {
    it('revokes all active tokens for user', async () => {
      const result = await service.logoutAll('u1');

      expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(result).toEqual({ success: true });
    });
  });

  describe('resetPassword', () => {
    it('throws when reset token is invalid or expired', async () => {
      prismaMock.passwordResetToken.findMany.mockResolvedValue([
        { id: 'rt1', userId: 'u1', tokenHash: 'stored-token-hash' },
      ]);
      (verifyHash as jest.Mock).mockResolvedValue(false);

      await expect(
        service.resetPassword({
          resetToken: 'bad',
          newPassword: 'NewPass123!',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('updates password, marks token used, and revokes refresh tokens', async () => {
      prismaMock.passwordResetToken.findMany.mockResolvedValue([
        { id: 'rt1', userId: 'u1', tokenHash: 'stored-token-hash' },
      ]);
      (verifyHash as jest.Mock).mockResolvedValueOnce(true);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u1',
        status: 'ACTIVE',
      });
      (hashString as jest.Mock).mockResolvedValue('new-password-hash');

      const tx = {
        user: { update: jest.fn() },
        passwordResetToken: { update: jest.fn() },
        refreshToken: { updateMany: jest.fn() },
        auditLog: { create: jest.fn() },
      };

      prismaMock.$transaction.mockImplementation((fn: any) => fn(tx));

      const result = await service.resetPassword({
        resetToken: 'valid-token',
        newPassword: 'NewPass123!',
      });

      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { passwordHash: 'new-password-hash' },
      });
      expect(tx.passwordResetToken.update).toHaveBeenCalledWith({
        where: { id: 'rt1' },
        data: { usedAt: expect.any(Date) },
      });
      expect(tx.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ success: true });
    });
  });
});
