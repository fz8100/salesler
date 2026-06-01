import { createHash } from 'node:crypto';
import { GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { sesService } from '@/lib/ses';
import { auditLog } from '@/features/audit/audit.service';
import type { AuthContext } from '@/features/auth/auth.types';

function hashIp(ip: string): string {
  return createHash('sha256').update(ip).digest('hex');
}

/**
 * Check if this IP is known for the superadmin.
 * If new, record it and send a notification email.
 * Fire-and-forget — caller should `.catch()` this.
 */
export async function checkSuperadminDevice(
  ctx: AuthContext,
  user: { userId: string; name: string; email: string },
  ipAddress: string,
  userAgent: string,
): Promise<void> {
  const ipHash = hashIp(ipAddress);
  const pk = `USER#${user.userId}`;
  const sk = `ADMIN_DEVICE#${ipHash}`;
  const now = new Date().toISOString();
  const ttl = Math.floor(Date.now() / 1000) + 365 * 24 * 3600;

  const existing = await ddb.send(
    new GetCommand({ TableName: TABLE, Key: { PK: pk, SK: sk } }),
  );

  if (existing.Item) {
    // Known device — update lastSeenAt
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: pk, SK: sk },
        UpdateExpression: 'SET lastSeenAt = :now, userAgent = :ua',
        ExpressionAttributeValues: { ':now': now, ':ua': userAgent },
      }),
    );
    return;
  }

  // New device — record it
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: pk,
        SK: sk,
        ipHash,
        firstSeenAt: now,
        lastSeenAt: now,
        userAgent,
        expiresAt: ttl,
      },
    }),
  );

  // Send notification email
  await sesService.sendEmail({
    to: user.email,
    subject: 'New login to your Salesler admin account',
    html: sesService.templates.notification({
      name: user.name,
      title: 'New admin login detected',
      body: `A login to your superadmin account was detected from a new IP address. If this was you, no action is needed. If not, change your password immediately.\n\nIP: ${ipAddress}\nTime: ${now}\nBrowser: ${userAgent.slice(0, 100)}`,
    }),
  });

  // Audit log
  await auditLog(ctx, {
    eventType: 'auth.superadmin_login_new_device',
    ipAddress,
    userAgent,
    metadata: { actorType: 'superadmin', ipHash },
  });

  logger.info('Superadmin new device login', { userId: user.userId, ipHash });
}
