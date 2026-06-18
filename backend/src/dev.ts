import 'dotenv/config';
import { createApp } from './lambdas/api/app';
import { env } from './lib/env';
import { logger } from './lib/logger';
import { localEventBus } from './lib/eventbridge';
import { pollAllIntegrations } from './lambdas/email-worker/imapPoller';
import { syncAllCalendars } from './features/calendar/calendar.sync';
import { handler as scheduledHandler } from './lambdas/scheduled/index';
import { handler as aiWorkerHandler } from './lambdas/ai-worker/index';
import { generateBriefForUser } from './features/dashboard/brief.generator';
import { detectForWorkspace } from './features/dashboard/reminder.detector';
import { workspaceRepository } from './features/workspaces/workspace.repository';
import { membershipRepository } from './features/workspaces/membership.repository';
import type { EventBridgeEvent } from 'aws-lambda';

const app = createApp();
const PORT = env.PORT;

// ── In-process event bus (replaces AWS EventBridge in local dev) ──
// publishEvent() emits here instead of calling AWS when STAGE=dev.
// We route those events directly to the ai-worker handler so the full
// pipeline (email ingestion → classification → deal extraction, proposal
// generation, voice processing, etc.) works without any deployed Lambda.
localEventBus.on(
  'event',
  ({ source, detailType, detail }: { source: string; detailType: string; detail: unknown }) => {
    const event = {
      version: '0',
      id: `local-${Date.now()}`,
      source,
      account: 'local',
      time: new Date().toISOString(),
      region: env.AWS_REGION,
      resources: [],
      'detail-type': detailType,
      detail,
    } as EventBridgeEvent<string, unknown>;

    // Route email.send to the email worker; everything else (including
    // email.received which needs AI classification) to the AI worker.
    if (detailType === 'email.send') {
      import('./lambdas/email-worker/index').then(({ handler: emailHandler }) =>
        emailHandler(event as never).catch((err: unknown) => {
          logger.error('[dev] email-worker failed', err instanceof Error ? err : new Error(String(err)));
        }),
      ).catch((err: unknown) => {
        logger.error('[dev] email-worker import failed', err instanceof Error ? err : new Error(String(err)));
      });
    } else {
      aiWorkerHandler(event).catch((err: unknown) => {
        logger.error('[dev] ai-worker failed', err instanceof Error ? err : new Error(String(err)));
      });
    }
  },
);

// ── Worker runner ─────────────────────────────────────────────────
function makeWorker(name: string, fn: () => Promise<void>) {
  return async () => {
    logger.info(`[dev] ${name} started`);
    try {
      await fn();
      logger.info(`[dev] ${name} completed`);
    } catch (err) {
      logger.error(`[dev] ${name} failed`, err instanceof Error ? err : new Error(String(err)));
    }
  };
}

const runEmailPoll    = makeWorker('email-poller',  pollAllIntegrations);
const runCalendarSync = makeWorker('calendar-sync', syncAllCalendars);
const runScheduled    = makeWorker('scheduled-job', scheduledHandler);

// Force-generate briefs without the briefHour time-of-day guard (available for manual invocation)
export const runForceBrief = makeWorker('force-brief', async () => {
  const workspaces = await workspaceRepository.listAll();
  for (const ws of workspaces) {
    const members = await membershipRepository.listByWorkspace(ws.workspaceId);
    for (const m of members) {
      await generateBriefForUser(ws.workspaceId, m.userId);
    }
  }
});

// Force reminder detection without time guards (available for manual invocation)
export const runForceReminders = makeWorker('force-reminders', async () => {
  const workspaces = await workspaceRepository.listAll();
  for (const ws of workspaces) {
    await detectForWorkspace(ws.workspaceId);
  }
});

// ── Dev-only: reprocess existing emails through AI classification ──
// Publishes email.received events for all existing inbound emails that
// haven't been classified yet. Needed when emails were ingested before
// the AI worker routing was fixed.
app.post('/dev/reprocess-emails', async (_req, res) => {
  const { emailRepository } = await import('./features/email/email.repository');
  const { publishEvent } = await import('./lib/eventbridge');

  const workspaces = await workspaceRepository.listAll();
  let total = 0;

  for (const ws of workspaces) {
    let cursor: string | undefined;
    do {
      const page = await emailRepository.list(ws.workspaceId, { limit: 50, cursor });
      for (const email of page.items) {
        if (email.direction !== 'inbound') continue;
        await publishEvent('email.received', {
          workspaceId: ws.workspaceId,
          emailId: email.emailId,
          threadId: email.threadId,
          from: email.from,
          subject: email.subject,
          direction: email.direction,
        });
        total++;
      }
      cursor = page.cursor;
    } while (cursor);
  }

  logger.info('[dev] reprocess-emails complete', { total });
  res.json({ ok: true, total });
});

// ── Dev-only: diagnose IMAP mailbox ──
app.get('/dev/imap-diag', async (_req, res) => {
  const { integrationRepository } = await import('./features/integrations/integration.repository');
  const { decrypt } = await import('./lib/crypto');
  const { ImapFlow } = await import('imapflow');

  const integrations = await integrationRepository.listByType('gmail');
  if (integrations.length === 0) {
    res.json({ error: 'No Gmail integrations' });
    return;
  }

  const integration = integrations[0];
  const { email, appPassword } = JSON.parse(decrypt(integration.encryptedCredentials!)) as {
    email: string;
    appPassword: string;
  };

  const client = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: { user: email, pass: appPassword },
    logger: false,
  });

  try {
    await client.connect();

    // List all folders
    const folders = await client.list();
    const folderSummary: Record<string, { total: number; since30d: number }> = {};

    const since30d = new Date(Date.now() - 30 * 24 * 3600 * 1000);

    for (const folder of folders) {
      try {
        const lock = await client.getMailboxLock(folder.path);
        try {
          const total = client.mailbox && typeof client.mailbox === 'object'
            ? (client.mailbox.exists ?? 0)
            : 0;
          const uids = await client.search({ since: since30d });
          folderSummary[folder.path] = { total, since30d: Array.isArray(uids) ? uids.length : 0 };
        } finally {
          lock.release();
        }
      } catch {
        folderSummary[folder.path] = { total: -1, since30d: -1 };
      }
    }

    await client.logout();
    res.json({ email, folders: folderSummary });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── Dev-only: trigger email poll manually ──
app.post('/dev/poll-emails', async (_req, res) => {
  try {
    await runEmailPoll();
    res.json({ ok: true, note: 'Poll triggered. Check backend logs for ingested count.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── Start server + background workers ────────────────────────────
app.listen(PORT, () => {
  logger.info(`\nDev server: http://localhost:${String(PORT)}\n`);

  // Email poller — every 2 min (matches Lambda schedule)
  void runEmailPoll();
  setInterval(() => void runEmailPoll(), 2 * 60 * 1000);

  // Calendar sync — every 15 min (matches Lambda schedule)
  void runCalendarSync();
  setInterval(() => void runCalendarSync(), 15 * 60 * 1000);

  // Scheduled job (reminders + briefs + digests) — every hour
  // Brief generation inside still respects user.briefHour.
  // On a fresh workspace with no activity the brief will be skipped —
  // create a deal first, then wait for the next hourly run.
  void runScheduled();
  setInterval(() => void runScheduled(), 60 * 60 * 1000);
});
