import * as winston from 'winston';

export function createWinstonLogger() {
  const isProd = process.env.NODE_ENV === 'production';

  const base = winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
  );

  const devFormat = winston.format.combine(
    base,
    winston.format.colorize(),
    winston.format.printf((info) => {
      const { timestamp, level, message, ...meta } = info as any;
      const metaStr =
        meta && Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
      return `${timestamp} ${level}: ${message}${metaStr}`;
    }),
  );

  const prodFormat = winston.format.combine(base, winston.format.json());

  return winston.createLogger({
    level: isProd ? 'info' : 'debug',
    format: isProd ? prodFormat : devFormat,
    transports: [new winston.transports.Console()],
  });
}
