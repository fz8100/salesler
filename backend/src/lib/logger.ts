const REDACT_FIELDS = new Set([
  'password',
  'currentpassword',
  'newpassword',
  'confirmpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'secret',
  'apppassword',
  'webhooksecret',
  'clientsecret',
  'masterkey',
  'encryptionkey',
  'jwtprivatekey',
  'authorization',
  'cookie',
  'set-cookie',
]);

const PARTIAL_MASK_FIELDS: Record<string, (v: string) => string> = {
  email: maskEmail,
  phonenumber: maskPhone,
  phone: maskPhone,
  creditcard: maskCard,
  cardnumber: maskCard,
};

function maskEmail(v: string): string {
  const [local, domain] = v.split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

function maskPhone(v: string): string {
  const digits = v.replace(/\D/g, '');
  return digits.length < 4 ? '***' : `***-***-${digits.slice(-4)}`;
}

function maskCard(v: string): string {
  const digits = v.replace(/\D/g, '');
  return digits.length < 4 ? '***' : `**** **** **** ${digits.slice(-4)}`;
}

function maskValue(value: unknown, depth = 0): unknown {
  if (depth > 10) return '[DEPTH_LIMIT]';
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(v => maskValue(v, depth + 1));

  const result: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    const lowerKey = key.toLowerCase();
    if (REDACT_FIELDS.has(lowerKey)) {
      result[key] = '[REDACTED]';
    } else if (lowerKey in PARTIAL_MASK_FIELDS && typeof v === 'string') {
      result[key] = PARTIAL_MASK_FIELDS[lowerKey]!(v);
    } else if (typeof v === 'object') {
      result[key] = maskValue(v, depth + 1);
    } else {
      result[key] = v;
    }
  }
  return result;
}

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

function log(level: LogLevel, msg: string, meta?: Record<string, unknown>, err?: unknown) {
  const entry: Record<string, unknown> = {
    level,
    msg,
    timestamp: new Date().toISOString(),
    ...(meta ? (maskValue(meta) as Record<string, unknown>) : {}),
  };
  if (err instanceof Error) {
    entry.error = { name: err.name, message: err.message, stack: err.stack };
  } else if (err !== undefined) {
    entry.error = maskValue(err);
  }
  const out = level === 'error' || level === 'warn' ? console.error : console.log;
  out(JSON.stringify(entry));
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => log('debug', msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => log('info', msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>, err?: unknown) =>
    log('warn', msg, meta, err),
  error: (msg: string, err?: unknown, meta?: Record<string, unknown>) =>
    log('error', msg, meta, err),
};
