const FE_LOGS_ON = process.env.NEXT_PUBLIC_FE_LOGS_ENABLED === 'true';
const IS_DEV = process.env.NODE_ENV !== 'production';

type LogMeta = Record<string, unknown> | undefined;

export const logger = {
  debug(msg: string, meta?: LogMeta) {
    if (IS_DEV && FE_LOGS_ON) console.log(`[debug] ${msg}`, meta ?? '');
  },
  info(msg: string, meta?: LogMeta) {
    if (IS_DEV && FE_LOGS_ON) console.info(`[info] ${msg}`, meta ?? '');
  },
  warn(msg: string, meta?: LogMeta) {
    if (IS_DEV && FE_LOGS_ON) console.warn(`[warn] ${msg}`, meta ?? '');
  },
  error(msg: string, error?: unknown, meta?: LogMeta) {
    console.error(`[error] ${msg}`, error, meta ?? '');
  },
};
