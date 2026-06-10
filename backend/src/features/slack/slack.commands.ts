// S18.01: Slack slash command handler (/salesos deal <name>, /salesos brief)

import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { decrypt } from '@/lib/crypto';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { dealRepository } from '@/features/deals/deal.repository';
import { stagesRepository } from '@/features/deals/stages.repository';
import { dashboardRepository } from '@/features/dashboard/dashboard.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { getTodayInTimezone } from '@/lib/timestamps';
import type { SlackCredentials } from './slack.types';

interface SlashCommandInput {
  text: string;
  teamId: string;
  userId: string;
  responseUrl: string;
}

async function respondToSlack(responseUrl: string, text: string): Promise<void> {
  try {
    await fetch(responseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ response_type: 'ephemeral', text }),
    });
  } catch (err) {
    logger.warn('Failed to send Slack response', { err });
  }
}

async function resolveWorkspace(teamId: string): Promise<{ workspaceId: string; userId: string } | null> {
  const integrations = await integrationRepository.listByType('slack');
  for (const integration of integrations) {
    if (!integration.encryptedCredentials) continue;
    try {
      const creds: SlackCredentials = JSON.parse(decrypt(integration.encryptedCredentials));
      if (creds.teamId === teamId) {
        return { workspaceId: integration.workspaceId, userId: integration.userId };
      }
    } catch {
      continue;
    }
  }
  return null;
}

export async function processSlashCommand(input: SlashCommandInput): Promise<void> {
  const { text, teamId, responseUrl } = input;
  const trimmed = text.trim();

  const ws = await resolveWorkspace(teamId);
  if (!ws) {
    await respondToSlack(responseUrl, 'Salesler is not connected to this workspace.');
    return;
  }

  // Parse command
  if (trimmed.startsWith('deal ')) {
    const dealName = trimmed.slice(5).trim();
    if (!dealName) {
      await respondToSlack(responseUrl, 'Usage: `/salesos deal <deal name>`');
      return;
    }

    // Get first non-terminal stage
    const stagesRecord = await stagesRepository.get(ws.workspaceId);
    const firstStage = stagesRecord.stages.find((s) => !s.isTerminal);
    if (!firstStage) {
      await respondToSlack(responseUrl, 'No pipeline stages configured.');
      return;
    }

    const dealId = `dl_${ulid()}`;
    const now = new Date().toISOString();
    await dealRepository.create({
      dealId,
      workspaceId: ws.workspaceId,
      name: dealName,
      value: 0,
      stage: firstStage.id,
      stageName: firstStage.name,
      tags: [],
      source: 'slack_command',
      status: 'open',
      daysInStage: 0,
      stageEnteredAt: now,
      _search: dealName.toLowerCase(),
      createdAt: now,
      updatedAt: now,
    });

    await respondToSlack(responseUrl, `Deal "${dealName}" created successfully.`);
    logger.info('Deal created via Slack slash command', { workspaceId: ws.workspaceId, dealId });
  } else if (trimmed === 'brief') {
    // Get most recent daily brief
    const members = await membershipRepository.listByWorkspace(ws.workspaceId);
    const owner = members.find((m) => m.role === 'owner');
    if (!owner) {
      await respondToSlack(responseUrl, 'No workspace owner found.');
      return;
    }

    const today = getTodayInTimezone('UTC');
    const brief = await dashboardRepository.getBrief(ws.workspaceId, owner.userId, today);
    if (!brief) {
      await respondToSlack(responseUrl, 'No daily brief available yet. Check back later.');
      return;
    }

    await respondToSlack(responseUrl, `*Daily Brief*\n\n${brief.narrative}\n\n_${brief.totalOpenDeals} open deals | $${(brief.totalOpenValue / 100).toLocaleString()} pipeline_`);
  } else {
    await respondToSlack(
      responseUrl,
      'Available commands:\n`/salesos deal <name>` — Create a new deal\n`/salesos brief` — Get your daily brief',
    );
  }
}
