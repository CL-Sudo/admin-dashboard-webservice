import * as bcrypt from 'bcrypt';
import { createHash, timingSafeEqual } from 'crypto';

const SALT_ROUNDS = 10;

export const bcryptHash = (raw: string): Promise<string> => {
  return bcrypt.hash(raw, SALT_ROUNDS);
};

export const verifyBcryptHash = (
  raw: string,
  hashed: string,
): Promise<boolean> => {
  return bcrypt.compare(raw, hashed);
};

const REFRESH_HASH_PREFIX = 'sha256:';

export const sha256Hash = (raw: string): string => {
  const digest = createHash('sha256').update(raw, 'utf8').digest('hex');
  return `${REFRESH_HASH_PREFIX}${digest}`;
};

export const verifysha256Hash = (raw: string, hashed: string): boolean => {
  if (!hashed.startsWith(REFRESH_HASH_PREFIX)) {
    return false;
  }

  const expected = sha256Hash(raw);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const hashedBuf = Buffer.from(hashed, 'utf8');

  if (expectedBuf.length !== hashedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, hashedBuf);
};
