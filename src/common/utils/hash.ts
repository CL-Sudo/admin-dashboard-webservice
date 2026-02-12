import * as bcrypt from 'bcrypt';

const SALT_ROUNDS = 10;

export const hashString = (raw: string): Promise<string> => {
  return bcrypt.hash(raw, SALT_ROUNDS);
};

export const verifyHash = (raw: string, hashed: string): Promise<boolean> => {
  return bcrypt.compare(raw, hashed);
};
