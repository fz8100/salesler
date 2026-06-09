import {
  PutCommand,
  GetCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type {
  ProposalViewEventRecord,
  ProposalAcceptanceRecord,
} from './proposal.types';

export const proposalAnalyticsRepository = {
  // ─── View Events ───

  async createViewEvent(event: ProposalViewEventRecord): Promise<void> {
    const reverseTs = (9999999999999 - new Date(event.createdAt).getTime())
      .toString()
      .padStart(13, '0');

    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${event.workspaceId}`,
          SK: `VIEWEVENT#${event.proposalId}#${reverseTs}#${event.eventId}`,
          ...event,
        },
      }),
    );
  },

  async listViewEvents(
    workspaceId: string,
    proposalId: string,
    limit = 50,
  ): Promise<ProposalViewEventRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': `VIEWEVENT#${proposalId}#`,
        },
        Limit: limit,
        ScanIndexForward: true,
      }),
    );
    return (result.Items ?? []) as ProposalViewEventRecord[];
  },

  // ─── Acceptance ───

  async createAcceptance(acceptance: ProposalAcceptanceRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${acceptance.workspaceId}`,
          SK: `ACCEPTANCE#${acceptance.proposalId}`,
          ...acceptance,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    );
  },

  async getAcceptance(
    workspaceId: string,
    proposalId: string,
  ): Promise<ProposalAcceptanceRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `ACCEPTANCE#${proposalId}`,
        },
      }),
    );
    return (result.Item as ProposalAcceptanceRecord) ?? null;
  },

  // ─── Stats ───

  async getStats(workspaceId: string): Promise<{
    total: number;
    draft: number;
    sent: number;
    viewed: number;
    accepted: number;
    rejected: number;
    totalValueCents: number;
  }> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'PROPOSAL#',
        },
        ProjectionExpression: '#status, pricing',
        ExpressionAttributeNames: {
          '#status': 'status',
        },
      }),
    );

    const items = (result.Items ?? []) as Array<{
      status: string;
      pricing: { totalCents: number };
    }>;

    const stats = {
      total: items.length,
      draft: 0,
      sent: 0,
      viewed: 0,
      accepted: 0,
      rejected: 0,
      totalValueCents: 0,
    };

    for (const item of items) {
      switch (item.status) {
        case 'draft':
        case 'generating':
          stats.draft++;
          break;
        case 'sent':
          stats.sent++;
          break;
        case 'viewed':
          stats.viewed++;
          break;
        case 'accepted':
          stats.accepted++;
          break;
        case 'rejected':
          stats.rejected++;
          break;
      }
      stats.totalValueCents += item.pricing?.totalCents ?? 0;
    }

    return stats;
  },
};
